import { Decimal } from 'decimal.js';
import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { AppError } from '../../errors/AppError.js';
import { allocateNextDocumentNumber } from '../../utils/documentNumbering.js';
import {
  evaluateStockMovement,
  mapTransactionReasonToCanonicalType,
  selectFefoOrFifoBatches,
  type TransactionReasonKey,
} from './inventory.movements.js';
import {
  computeWeightedAverageOnReceipt,
  consumeFifoLayers,
  resolveEffectiveValuationMethod,
} from './inventory.valuation.js';
import type { InventoryValuationMethod } from './inventory.types.js';

export interface PostStockTransactionParams {
  idempotencyKey?: string | null;
  inventoryItemId: number;
  warehouseId: number;
  locationId?: number | null;
  batchId?: number | null;
  transactionReason: TransactionReasonKey;
  quantity: number; // Always positive in item base unit
  originalQuantity?: number | null;
  originalUnitId?: number | null;
  conversionFactor?: number | null;
  unitCostOverride?: number | null; // Required for IN movements (GRN / opening / FGR)
  referenceType: string;
  referenceId: number | null;
  notes?: string | null;
  actorUserId: number | null;
  sourceBatchNumber?: string | null;
  supplierId?: number | null;
  goodsReceiptId?: number | null;
  expiryDate?: string | null;
}

export interface PostedStockTransactionResult {
  movementId: number;
  movementNumber: string;
  deduplicated: boolean;
  unitCostApplied: number;
  totalCost: number;
  balanceAfter: number;
  batchId: number | null;
}

export async function getInventoryPolicyFlagsTx(conn: PoolConnection): Promise<{
  globalValuationMethod: 'weighted_average' | 'fifo' | 'unconfigured';
  allowNegativeStock: boolean;
  grnOverReceiptTolerancePercent: number;
}> {
  const [rows] = await conn.query<RowDataPacket[]>(
    `SELECT setting_key, setting_value FROM settings
     WHERE setting_key IN ('inventory_valuation_method', 'allow_negative_stock', 'grn_over_receipt_tolerance_percent')`,
  );
  const map = new Map(rows.map((r) => [String(r.setting_key), String(r.setting_value ?? '')]));
  const rawVal = map.get('inventory_valuation_method');
  const globalValuationMethod =
    rawVal === 'weighted_average' || rawVal === 'fifo' ? rawVal : 'unconfigured';

  return {
    globalValuationMethod,
    allowNegativeStock: map.get('allow_negative_stock') === '1',
    grnOverReceiptTolerancePercent: Number(map.get('grn_over_receipt_tolerance_percent') ?? 0) || 0,
  };
}

export async function postStockTransactionTx(
  conn: PoolConnection,
  params: PostStockTransactionParams,
): Promise<PostedStockTransactionResult> {
  // 1. Idempotency check
  if (params.idempotencyKey) {
    const [existing] = await conn.execute<RowDataPacket[]>(
      `SELECT id, movement_number, unit_cost, total_cost, balance_after, batch_id
       FROM stock_movements
       WHERE idempotency_key = ? LIMIT 1`,
      [params.idempotencyKey],
    );
    if (existing[0]) {
      return {
        movementId: Number(existing[0].id),
        movementNumber: String(existing[0].movement_number),
        deduplicated: true,
        unitCostApplied: Number(existing[0].unit_cost ?? 0),
        totalCost: Number(existing[0].total_cost ?? 0),
        balanceAfter: Number(existing[0].balance_after ?? 0),
        batchId: existing[0].batch_id ? Number(existing[0].batch_id) : null,
      };
    }
  }

  const { movementTypeKey, direction } = mapTransactionReasonToCanonicalType(
    params.transactionReason,
  );
  const policy = await getInventoryPolicyFlagsTx(conn);

  // 2. Lock item & ensure stock_balance row exists, then lock stock_balance row deterministically
  const [itemRows] = await conn.execute<RowDataPacket[]>(
    `SELECT id, sku, name_en, valuation_method, average_unit_cost, last_purchase_cost, track_batches
     FROM inventory_items
     WHERE id = ? FOR UPDATE`,
    [params.inventoryItemId],
  );
  const item = itemRows[0];
  if (!item) {
    throw new AppError(`Inventory item #${params.inventoryItemId} not found.`, 404, 'ITEM_NOT_FOUND');
  }

  await conn.execute(
    `INSERT INTO stock_balances (
       inventory_item_id, warehouse_id, quantity_on_hand, quantity_reserved, valuation_amount, valuation_method
     ) VALUES (?, ?, 0.0000, 0.0000, 0.00, ?)
     ON DUPLICATE KEY UPDATE inventory_item_id = inventory_item_id`,
    [params.inventoryItemId, params.warehouseId, policy.globalValuationMethod],
  );

  const [balRows] = await conn.execute<RowDataPacket[]>(
    `SELECT id, quantity_on_hand, quantity_reserved, quantity_quarantined, quantity_damaged,
            quantity_in_transit, valuation_amount
     FROM stock_balances
     WHERE inventory_item_id = ? AND warehouse_id = ? FOR UPDATE`,
    [params.inventoryItemId, params.warehouseId],
  );
  const bal = balRows[0];
  const currentOnHand = Number(bal.quantity_on_hand ?? 0);
  const currentValuation = Number(bal.valuation_amount ?? 0);

  const effectiveMethod = resolveEffectiveValuationMethod({
    itemMethod: (item.valuation_method || 'inherit') as InventoryValuationMethod,
    globalMethod: policy.globalValuationMethod,
  });

  // 3. Determine unit cost & batch handling
  let unitCostApplied = new Decimal(params.unitCostOverride ?? item.average_unit_cost ?? 0);
  let resolvedBatchId: number | null = params.batchId ?? null;
  let newValuationAmount = new Decimal(currentValuation);
  let nextAvgCost = new Decimal(item.average_unit_cost ?? 0);

  if (direction === 'in') {
    if (params.unitCostOverride !== undefined && params.unitCostOverride !== null) {
      unitCostApplied = new Decimal(params.unitCostOverride);
    }

    // Create or top-up batch when batch number or batchId is provided
    if (params.batchId) {
      await conn.execute(
        `UPDATE inventory_batches
         SET remaining_qty = remaining_qty + ?, received_qty = received_qty + ?
         WHERE id = ?`,
        [params.quantity, params.quantity, params.batchId],
      );
    } else if (params.sourceBatchNumber) {
      const [bExist] = await conn.execute<RowDataPacket[]>(
        `SELECT id FROM inventory_batches
         WHERE inventory_item_id = ? AND warehouse_id = ? AND batch_number = ? FOR UPDATE`,
        [params.inventoryItemId, params.warehouseId, params.sourceBatchNumber],
      );
      if (bExist[0]) {
        resolvedBatchId = Number(bExist[0].id);
        await conn.execute(
          `UPDATE inventory_batches
           SET remaining_qty = remaining_qty + ?, received_qty = received_qty + ?,
               unit_cost = ?
           WHERE id = ?`,
          [params.quantity, params.quantity, unitCostApplied.toFixed(4), resolvedBatchId],
        );
      } else {
        const [bIns] = await conn.execute<ResultSetHeader>(
          `INSERT INTO inventory_batches (
             batch_number, inventory_item_id, warehouse_id, location_id, goods_receipt_id,
             supplier_id, expiry_date, received_qty, remaining_qty, unit_cost, quality_status
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'released')`,
          [
            params.sourceBatchNumber,
            params.inventoryItemId,
            params.warehouseId,
            params.locationId ?? null,
            params.goodsReceiptId ?? null,
            params.supplierId ?? null,
            params.expiryDate ?? null,
            params.quantity,
            params.quantity,
            unitCostApplied.toFixed(4),
          ],
        );
        resolvedBatchId = Number(bIns.insertId);
      }
    }

    // Insert FIFO / receipt cost layer
    await conn.execute(
      `INSERT INTO inventory_cost_layers (
         inventory_item_id, warehouse_id, batch_id, source_type, source_id,
         received_qty, remaining_qty, unit_cost, landed_unit_cost
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        params.inventoryItemId,
        params.warehouseId,
        resolvedBatchId,
        params.transactionReason,
        params.referenceId,
        params.quantity,
        params.quantity,
        unitCostApplied.toFixed(4),
        unitCostApplied.toFixed(4),
      ],
    );

    const wac = computeWeightedAverageOnReceipt({
      existingQty: currentOnHand,
      existingTotalValuation: currentValuation,
      incomingQty: params.quantity,
      incomingUnitCost: Number(unitCostApplied.toFixed(4)),
    });
    nextAvgCost = new Decimal(wac.newAverageUnitCost);
    newValuationAmount = new Decimal(wac.newTotalValuation);
  } else {
    // OUTBOUND: validate negative stock, consume batch (or auto FEFO if batch tracked), and apply FIFO/WAC valuation
    if (Boolean(item.track_batches) && !resolvedBatchId) {
      const [bRows] = await conn.execute<RowDataPacket[]>(
        `SELECT id, batch_number, remaining_qty, reserved_qty, expiry_date, quality_status
         FROM inventory_batches
         WHERE inventory_item_id = ? AND warehouse_id = ? AND quality_status = 'released' AND remaining_qty > 0
         FOR UPDATE`,
        [params.inventoryItemId, params.warehouseId],
      );
      if (bRows.length > 0) {
        const picked = selectFefoOrFifoBatches({
          requiredQty: params.quantity,
          batches: bRows.map((b) => ({
            id: Number(b.id),
            batchNumber: String(b.batch_number),
            remainingQty: Number(b.remaining_qty),
            reservedQty: Number(b.reserved_qty),
            expiryDate: b.expiry_date ? String(b.expiry_date).slice(0, 10) : null,
            qualityStatus: String(b.quality_status),
          })),
        });
        resolvedBatchId = picked[0]?.batchId ?? null;
        for (const p of picked) {
          await conn.execute(
            `UPDATE inventory_batches SET remaining_qty = GREATEST(0, remaining_qty - ?) WHERE id = ?`,
            [p.allocateQty, p.batchId],
          );
        }
      }
    } else if (resolvedBatchId) {
      const [bRows] = await conn.execute<RowDataPacket[]>(
        `SELECT id, remaining_qty, quality_status FROM inventory_batches WHERE id = ? FOR UPDATE`,
        [resolvedBatchId],
      );
      const b = bRows[0];
      if (!b || b.quality_status !== 'released') {
        throw new AppError('Selected inventory batch is not released for issue.', 409, 'BATCH_NOT_RELEASED');
      }
      if (!policy.allowNegativeStock && Number(b.remaining_qty) < params.quantity) {
        throw new AppError(
          `Insufficient quantity in selected batch (remaining ${b.remaining_qty}).`,
          409,
          'INSUFFICIENT_BATCH_STOCK',
        );
      }
      await conn.execute(
        `UPDATE inventory_batches SET remaining_qty = GREATEST(0, remaining_qty - ?) WHERE id = ?`,
        [params.quantity, resolvedBatchId],
      );
    }

    if (effectiveMethod === 'fifo') {
      const [layerRows] = await conn.execute<RowDataPacket[]>(
        `SELECT id, remaining_qty, landed_unit_cost, received_at, batch_id
         FROM inventory_cost_layers
         WHERE inventory_item_id = ? AND warehouse_id = ? AND remaining_qty > 0
         ORDER BY received_at ASC, id ASC FOR UPDATE`,
        [params.inventoryItemId, params.warehouseId],
      );
      const fifo = consumeFifoLayers({
        consumeQty: params.quantity,
        fallbackUnitCost: Number(unitCostApplied.toFixed(4)),
        layers: layerRows.map((l) => ({
          id: Number(l.id),
          remainingQty: Number(l.remaining_qty),
          unitCost: Number(l.landed_unit_cost),
          receivedAt: new Date(l.received_at).toISOString(),
          batchId: l.batch_id ? Number(l.batch_id) : null,
        })),
      });
      for (const alloc of fifo.allocations) {
        await conn.execute(
          `UPDATE inventory_cost_layers SET remaining_qty = GREATEST(0, remaining_qty - ?) WHERE id = ?`,
          [alloc.consumedQty, alloc.layerId],
        );
      }
      unitCostApplied = new Decimal(fifo.effectiveUnitCost);
      newValuationAmount = Decimal.max(0, new Decimal(currentValuation).minus(fifo.totalCost));
    } else {
      const outVal = new Decimal(params.quantity).mul(unitCostApplied);
      newValuationAmount = Decimal.max(0, new Decimal(currentValuation).minus(outVal));
    }
  }

  let evaluated;
  try {
    evaluated = evaluateStockMovement({
      movementTypeKey,
      transactionReason: params.transactionReason,
      direction,
      quantity: params.quantity,
      currentOnHand,
      allowNegativeStock: policy.allowNegativeStock,
      unitCost: Number(unitCostApplied.toFixed(4)),
    });
  } catch (err) {
    throw new AppError(
      err instanceof Error ? err.message : 'Stock movement rejected.',
      409,
      'STOCK_MOVEMENT_REJECTED',
    );
  }

  // 4. Allocate sequential movement number and insert immutable stock_movements row
  const movementNumber = await allocateNextDocumentNumber(conn, 'stock_movement');
  const [movRes] = await conn.execute<ResultSetHeader>(
    `INSERT INTO stock_movements (
       movement_number, idempotency_key, inventory_item_id, warehouse_id, location_id, batch_id,
       movement_type_key, transaction_reason, direction, quantity_delta,
       original_quantity, original_unit_id, conversion_factor,
       unit_cost, total_cost, balance_after, reference_type, reference_id, notes, created_by
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      movementNumber,
      params.idempotencyKey ?? null,
      params.inventoryItemId,
      params.warehouseId,
      params.locationId ?? null,
      resolvedBatchId,
      movementTypeKey,
      params.transactionReason,
      direction,
      evaluated.quantityDelta,
      params.originalQuantity ?? params.quantity,
      params.originalUnitId ?? null,
      params.conversionFactor ?? 1,
      Number(unitCostApplied.toFixed(4)),
      evaluated.totalCost,
      evaluated.balanceAfter,
      params.referenceType,
      params.referenceId,
      params.notes ?? null,
      params.actorUserId,
    ],
  );
  const movementId = Number(movRes.insertId);

  // 5. Update location balance if locationId specified
  if (params.locationId) {
    await conn.execute(
      `INSERT INTO inventory_location_balances (inventory_item_id, warehouse_id, location_id, quantity_on_hand)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE quantity_on_hand = GREATEST(0, quantity_on_hand + VALUES(quantity_on_hand))`,
      [params.inventoryItemId, params.warehouseId, params.locationId, evaluated.quantityDelta],
    );
  }

  // 6. Update stock_balances and item cost summary
  await conn.execute(
    `UPDATE stock_balances
     SET quantity_on_hand = ?,
         valuation_amount = ?,
         valuation_method = ?,
         last_cost_snapshot = ?,
         last_movement_at = NOW()
     WHERE id = ?`,
    [
      evaluated.balanceAfter,
      Number(newValuationAmount.toFixed(2)),
      effectiveMethod,
      Number(unitCostApplied.toFixed(4)),
      Number(bal.id),
    ],
  );

  if (direction === 'in') {
    await conn.execute(
      `UPDATE inventory_items
       SET average_unit_cost = ?,
           last_purchase_cost = CASE WHEN ? IN ('purchase_grn', 'opening_stock') THEN ? ELSE last_purchase_cost END
       WHERE id = ?`,
      [
        Number(nextAvgCost.toFixed(4)),
        params.transactionReason,
        Number(unitCostApplied.toFixed(4)),
        params.inventoryItemId,
      ],
    );
  }

  return {
    movementId,
    movementNumber,
    deduplicated: false,
    unitCostApplied: Number(unitCostApplied.toFixed(4)),
    totalCost: evaluated.totalCost,
    balanceAfter: evaluated.balanceAfter,
    batchId: resolvedBatchId,
  };
}
