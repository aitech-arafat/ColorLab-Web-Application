import crypto from 'node:crypto';
import { Decimal } from 'decimal.js';
import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import {
  executeStatement,
  queryRows,
  withDeadlockRetry,
  withTransaction,
  type SqlParam,
} from '../../config/database.js';
import { env } from '../../config/env.js';
import { AppError } from '../../errors/AppError.js';
import { allocateNextDocumentNumber } from '../../utils/documentNumbering.js';
import type { AuthContextData } from '../auth/auth.types.js';
import {
  computeStockAvailability,
  validateReservationQuantity,
} from './inventory.balances.js';
import {
  renderCode128BSvg,
  renderPrintableBarcodeLabelSvg,
  renderQrSvg,
} from './inventory.barcode.js';
import {
  readPrivateInventoryDocument,
  savePrivateInventoryDocument,
} from './inventory.documents.js';
import {
  buildSingleSheetXlsx,
  buildUtf8BomCsv,
  parseCsvRows,
  parseXlsxRows,
} from './inventory.importExport.js';
import {
  getInventoryPolicyFlagsTx,
  postStockTransactionTx,
} from './inventory.ledger.js';
import {
  computeStockCountVariance,
  reconcileProductionMaterial,
  validateReturnQuantityAgainstIssued,
} from './inventory.reconciliation.js';
import {
  canActorViewInventoryCosts,
  getActorWarehouseScope,
  inventoryRepository,
} from './inventory.repository.js';
import type { UnitDimensionCategory } from './inventory.types.js';
import { convertQuantity } from './inventory.units.js';
import { postAccountingEventTx, toIsoDate } from '../accounting/accounting.posting.js';
import { roundMoney } from '../accounting/accounting.pure.js';

export interface RequestActorMeta {
  actor: AuthContextData;
  ipAddress: string;
  userAgent: string;
}

function escapeHtml(text: unknown): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function assertWarehouseInScope(scope: number[] | null, warehouseId: number): void {
  if (scope && !scope.includes(warehouseId)) {
    throw new AppError(
      'You do not have access permissions for the selected warehouse.',
      403,
      'WAREHOUSE_SCOPE_DENIED',
    );
  }
}

export class InventoryService {
  async getOverview(actor: AuthContextData) {
    return inventoryRepository.getOverview(actor);
  }

  async updatePolicy(
    meta: RequestActorMeta,
    input: {
      valuationMethod: 'weighted_average' | 'fifo';
      allowNegativeStock?: boolean;
      grnOverReceiptTolerancePercent?: number;
    },
  ) {
    await withTransaction(async (conn) => {
      const updates: Array<[string, string]> = [
        ['inventory_valuation_method', input.valuationMethod],
      ];
      if (input.allowNegativeStock !== undefined) {
        updates.push(['allow_negative_stock', input.allowNegativeStock ? '1' : '0']);
      }
      if (input.grnOverReceiptTolerancePercent !== undefined) {
        updates.push([
          'grn_over_receipt_tolerance_percent',
          String(input.grnOverReceiptTolerancePercent),
        ]);
      }

      for (const [key, val] of updates) {
        await conn.execute(
          `INSERT INTO settings (setting_key, setting_value, category)
           VALUES (?, ?, 'inventory')
           ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
          [key, val],
        );
      }

      await inventoryRepository.writeAuditLogTx(conn, {
        actorUserId: meta.actor.user.id,
        actionType: 'inventory_policy_updated',
        entityType: 'settings',
        entityId: 'inventory_policy',
        summary: `Updated inventory valuation method to ${input.valuationMethod}`,
        newValues: input,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
    });

    return inventoryRepository.getOverview(meta.actor);
  }

  async listItems(
    actor: AuthContextData,
    query: Parameters<typeof inventoryRepository.listItems>[1],
  ) {
    return inventoryRepository.listItems(actor, query);
  }

  async getItemDetail(actor: AuthContextData, itemId: number) {
    const detail = await inventoryRepository.getItemDetail(actor, itemId);
    if (!detail) {
      throw new AppError('Inventory item not found.', 404, 'ITEM_NOT_FOUND');
    }
    return detail;
  }

  async createItem(meta: RequestActorMeta, input: Record<string, unknown>) {
    const itemId = await withTransaction(async (conn) => {
      const itemCode = await allocateNextDocumentNumber(conn, 'inventory_item');
      const qrToken = crypto.randomUUID();
      const barcodeVal = input.barcode ? String(input.barcode).trim() : itemCode;

      const [res] = await conn.execute<ResultSetHeader>(
        `INSERT INTO inventory_items (
           item_code, inventory_category_id, unit_id, purchase_unit_id, issue_unit_id,
           sku, item_classification, material_subtype, name_en, name_bn,
           description_en, description_bn, brand, manufacturer, barcode, qr_token,
           preferred_warehouse_id, preferred_supplier_id, lead_time_days,
           reorder_level, min_stock_level, max_stock_level, reorder_quantity, safety_stock,
           track_batches, track_expiry, requires_qc, valuation_method,
           paper_type_id, gsm, sheet_width, sheet_height, dimension_unit,
           dimensions_text, sheet_size_label, finish_type, paper_color, grain_direction,
           sheets_per_ream, sheets_per_pack, roll_width, roll_length,
           compatible_technology, compatible_machine_id, density_g_per_ml, package_size_text,
           internal_notes, is_active, created_by, updated_by
         ) VALUES (
           ?, ?, ?, ?, ?,
           ?, ?, ?, ?, ?,
           ?, ?, ?, ?, ?, ?,
           ?, ?, ?,
           ?, ?, ?, ?, ?,
           ?, ?, ?, ?,
           ?, ?, ?, ?, ?,
           ?, ?, ?, ?, ?,
           ?, ?, ?, ?,
           ?, ?, ?, ?,
           ?, ?, ?, ?
         )`,
        [
          itemCode,
          Number(input.inventoryCategoryId),
          Number(input.unitId),
          input.purchaseUnitId ? Number(input.purchaseUnitId) : null,
          input.issueUnitId ? Number(input.issueUnitId) : null,
          String(input.sku).trim(),
          String(input.itemClassification ?? 'raw_material'),
          input.materialSubtype ? String(input.materialSubtype) : null,
          String(input.nameEn).trim(),
          String(input.nameBn).trim(),
          input.descriptionEn ? String(input.descriptionEn) : null,
          input.descriptionBn ? String(input.descriptionBn) : null,
          input.brand ? String(input.brand) : null,
          input.manufacturer ? String(input.manufacturer) : null,
          barcodeVal,
          qrToken,
          input.preferredWarehouseId ? Number(input.preferredWarehouseId) : null,
          input.preferredSupplierId ? Number(input.preferredSupplierId) : null,
          input.leadTimeDays !== undefined && input.leadTimeDays !== null
            ? Number(input.leadTimeDays)
            : null,
          Number(input.reorderLevel ?? 0),
          Number(input.minStockLevel ?? 0),
          input.maxStockLevel !== undefined && input.maxStockLevel !== null
            ? Number(input.maxStockLevel)
            : null,
          Number(input.reorderQuantity ?? 0),
          Number(input.safetyStock ?? 0),
          input.trackBatches ? 1 : 0,
          input.trackExpiry ? 1 : 0,
          input.requiresQc ? 1 : 0,
          String(input.valuationMethod ?? 'inherit'),
          input.paperTypeId ? Number(input.paperTypeId) : null,
          input.gsm ? Number(input.gsm) : null,
          input.sheetWidth ? Number(input.sheetWidth) : null,
          input.sheetHeight ? Number(input.sheetHeight) : null,
          input.dimensionUnit ? String(input.dimensionUnit) : null,
          input.dimensionsText ? String(input.dimensionsText) : null,
          input.sheetSizeLabel ? String(input.sheetSizeLabel) : null,
          input.finishType ? String(input.finishType) : null,
          input.paperColor ? String(input.paperColor) : null,
          String(input.grainDirection ?? 'not_applicable'),
          input.sheetsPerReam ? Number(input.sheetsPerReam) : null,
          input.sheetsPerPack ? Number(input.sheetsPerPack) : null,
          input.rollWidth ? Number(input.rollWidth) : null,
          input.rollLength ? Number(input.rollLength) : null,
          input.compatibleTechnology ? String(input.compatibleTechnology) : null,
          input.compatibleMachineId ? Number(input.compatibleMachineId) : null,
          input.densityGPerMl ? Number(input.densityGPerMl) : null,
          input.packageSizeText ? String(input.packageSizeText) : null,
          input.internalNotes ? String(input.internalNotes) : null,
          input.isActive === false ? 0 : 1,
          meta.actor.user.id,
          meta.actor.user.id,
        ],
      );

      const newId = Number(res.insertId);
      await conn.execute(
        `INSERT INTO inventory_item_barcodes (
           inventory_item_id, barcode_value, barcode_format, label, is_primary
         ) VALUES (?, ?, 'code128', 'Primary SKU Label', 1)`,
        [newId, barcodeVal],
      );

      await inventoryRepository.writeAuditLogTx(conn, {
        actorUserId: meta.actor.user.id,
        actionType: 'inventory_item_created',
        entityType: 'inventory_items',
        entityId: newId,
        summary: `Created inventory item ${itemCode} (${String(input.sku)})`,
        newValues: { itemCode, sku: input.sku, nameEn: input.nameEn },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      return newId;
    });

    return this.getItemDetail(meta.actor, itemId);
  }

  async updateItem(meta: RequestActorMeta, itemId: number, input: Record<string, unknown>) {
    const columnMap: Array<[string, string, 'str' | 'num' | 'bool']> = [
      ['inventoryCategoryId', 'inventory_category_id', 'num'],
      ['unitId', 'unit_id', 'num'],
      ['purchaseUnitId', 'purchase_unit_id', 'num'],
      ['issueUnitId', 'issue_unit_id', 'num'],
      ['sku', 'sku', 'str'],
      ['itemClassification', 'item_classification', 'str'],
      ['materialSubtype', 'material_subtype', 'str'],
      ['nameEn', 'name_en', 'str'],
      ['nameBn', 'name_bn', 'str'],
      ['descriptionEn', 'description_en', 'str'],
      ['descriptionBn', 'description_bn', 'str'],
      ['brand', 'brand', 'str'],
      ['manufacturer', 'manufacturer', 'str'],
      ['barcode', 'barcode', 'str'],
      ['preferredWarehouseId', 'preferred_warehouse_id', 'num'],
      ['preferredSupplierId', 'preferred_supplier_id', 'num'],
      ['leadTimeDays', 'lead_time_days', 'num'],
      ['reorderLevel', 'reorder_level', 'num'],
      ['minStockLevel', 'min_stock_level', 'num'],
      ['maxStockLevel', 'max_stock_level', 'num'],
      ['reorderQuantity', 'reorder_quantity', 'num'],
      ['safetyStock', 'safety_stock', 'num'],
      ['trackBatches', 'track_batches', 'bool'],
      ['trackExpiry', 'track_expiry', 'bool'],
      ['requiresQc', 'requires_qc', 'bool'],
      ['valuationMethod', 'valuation_method', 'str'],
      ['paperTypeId', 'paper_type_id', 'num'],
      ['gsm', 'gsm', 'num'],
      ['sheetWidth', 'sheet_width', 'num'],
      ['sheetHeight', 'sheet_height', 'num'],
      ['dimensionUnit', 'dimension_unit', 'str'],
      ['dimensionsText', 'dimensions_text', 'str'],
      ['sheetSizeLabel', 'sheet_size_label', 'str'],
      ['finishType', 'finish_type', 'str'],
      ['paperColor', 'paper_color', 'str'],
      ['grainDirection', 'grain_direction', 'str'],
      ['sheetsPerReam', 'sheets_per_ream', 'num'],
      ['sheetsPerPack', 'sheets_per_pack', 'num'],
      ['rollWidth', 'roll_width', 'num'],
      ['rollLength', 'roll_length', 'num'],
      ['compatibleTechnology', 'compatible_technology', 'str'],
      ['compatibleMachineId', 'compatible_machine_id', 'num'],
      ['densityGPerMl', 'density_g_per_ml', 'num'],
      ['packageSizeText', 'package_size_text', 'str'],
      ['internalNotes', 'internal_notes', 'str'],
      ['isActive', 'is_active', 'bool'],
    ];

    const sets: string[] = ['updated_by = ?'];
    const args: SqlParam[] = [meta.actor.user.id];

    for (const [prop, col, kind] of columnMap) {
      if (!(prop in input)) continue;
      const val = input[prop];
      sets.push(`${col} = ?`);
      if (val === null || val === undefined) {
        args.push(null);
      } else if (kind === 'bool') {
        args.push(val ? 1 : 0);
      } else if (kind === 'num') {
        args.push(Number(val));
      } else {
        args.push(String(val));
      }
    }

    await withTransaction(async (conn) => {
      const [exist] = await conn.execute<RowDataPacket[]>(
        `SELECT id, sku, name_en FROM inventory_items WHERE id = ? AND deleted_at IS NULL FOR UPDATE`,
        [itemId],
      );
      if (!exist[0]) {
        throw new AppError('Inventory item not found.', 404, 'ITEM_NOT_FOUND');
      }

      await conn.execute(`UPDATE inventory_items SET ${sets.join(', ')} WHERE id = ?`, [
        ...args,
        itemId,
      ]);

      await inventoryRepository.writeAuditLogTx(conn, {
        actorUserId: meta.actor.user.id,
        actionType: 'inventory_item_updated',
        entityType: 'inventory_items',
        entityId: itemId,
        summary: `Updated inventory item ${String(exist[0].sku)}`,
        newValues: input,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
    });

    return this.getItemDetail(meta.actor, itemId);
  }

  async archiveItem(meta: RequestActorMeta, itemId: number) {
    await withTransaction(async (conn) => {
      const [bal] = await conn.execute<RowDataPacket[]>(
        `SELECT COALESCE(SUM(quantity_on_hand), 0) AS qty, COALESCE(SUM(quantity_reserved), 0) AS res
         FROM stock_balances WHERE inventory_item_id = ?`,
        [itemId],
      );
      if (Number(bal[0]?.qty ?? 0) > 0 || Number(bal[0]?.res ?? 0) > 0) {
        throw new AppError(
          'Cannot archive an item that still has stock on hand or active reservations.',
          409,
          'ITEM_HAS_ACTIVE_STOCK',
        );
      }
      await conn.execute(
        `UPDATE inventory_items SET archived_at = NOW(), is_active = 0, updated_by = ? WHERE id = ? AND deleted_at IS NULL`,
        [meta.actor.user.id, itemId],
      );
      await inventoryRepository.writeAuditLogTx(conn, {
        actorUserId: meta.actor.user.id,
        actionType: 'inventory_item_archived',
        entityType: 'inventory_items',
        entityId: itemId,
        summary: `Archived inventory item #${itemId}`,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
    });
    return this.getItemDetail(meta.actor, itemId);
  }

  async restoreItem(meta: RequestActorMeta, itemId: number) {
    await withTransaction(async (conn) => {
      await conn.execute(
        `UPDATE inventory_items SET archived_at = NULL, is_active = 1, updated_by = ? WHERE id = ? AND deleted_at IS NULL`,
        [meta.actor.user.id, itemId],
      );
      await inventoryRepository.writeAuditLogTx(conn, {
        actorUserId: meta.actor.user.id,
        actionType: 'inventory_item_restored',
        entityType: 'inventory_items',
        entityId: itemId,
        summary: `Restored inventory item #${itemId}`,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
    });
    return this.getItemDetail(meta.actor, itemId);
  }

  async getBarcodeAssets(itemId: number, batchId?: number) {
    const [item] = await queryRows<RowDataPacket[]>(
      `SELECT ii.id, ii.item_code, ii.sku, ii.barcode, ii.qr_token, ii.name_en, ii.name_bn,
              ii.gsm, ii.dimensions_text, w.code AS warehouse_code
       FROM inventory_items ii
       LEFT JOIN warehouses w ON w.id = ii.preferred_warehouse_id
       WHERE ii.id = ? AND ii.deleted_at IS NULL`,
      [itemId],
    );
    if (!item) {
      throw new AppError('Inventory item not found.', 404, 'ITEM_NOT_FOUND');
    }

    let batchNumber: string | null = null;
    if (batchId) {
      const [b] = await queryRows<RowDataPacket[]>(
        `SELECT batch_number FROM inventory_batches WHERE id = ? AND inventory_item_id = ?`,
        [batchId, itemId],
      );
      if (b) batchNumber = String(b.batch_number);
    }

    const barcodeVal = String(item.barcode || item.item_code || item.sku);
    const qrVal = JSON.stringify({
      t: 'CLP-INV',
      sku: String(item.sku),
      code: item.item_code ? String(item.item_code) : String(item.sku),
      b: batchNumber ?? undefined,
    });

    const payload = {
      sku: String(item.sku),
      itemCode: String(item.item_code || item.sku),
      nameEn: String(item.name_en),
      nameBn: item.name_bn ? String(item.name_bn) : null,
      barcodeValue: barcodeVal,
      qrValue: qrVal,
      gsm: item.gsm ? Number(item.gsm) : null,
      dimensionsText: item.dimensions_text ? String(item.dimensions_text) : null,
      warehouseCode: item.warehouse_code ? String(item.warehouse_code) : null,
      batchNumber,
    };

    const code128Svg = renderCode128BSvg(barcodeVal);
    const qrSvg = renderQrSvg(qrVal);
    const labelSvg = renderPrintableBarcodeLabelSvg(payload);

    return {
      payload,
      barcodeValue: barcodeVal,
      qrPayload: qrVal,
      code128Svg,
      qrSvg,
      labelSvg,
      printableLabelSvg: labelSvg,
      printableHtml: `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeHtml(
        payload.sku,
      )} Label</title><style>body{margin:0;padding:16px;font-family:sans-serif;background:#f8fafc} .sheet{display:inline-block;background:#fff;padding:8px;border:1px solid #cbd5e1} @media print{body{background:#fff;padding:0} .no-print{display:none}}</style></head><body><div class="no-print" style="margin-bottom:12px"><button onclick="window.print()">Print Label</button></div><div class="sheet">${labelSvg}</div></body></html>`,
    };
  }

  async listCategoriesAndUnits() {
    return inventoryRepository.listCategoriesAndUnits();
  }

  async createCategory(meta: RequestActorMeta, input: Record<string, unknown>) {
    const res = await executeStatement(
      `INSERT INTO inventory_categories (parent_id, code, name_en, name_bn, description_en, description_bn, sort_order, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.parentId ? Number(input.parentId) : null,
        String(input.code).trim(),
        String(input.nameEn).trim(),
        String(input.nameBn).trim(),
        input.descriptionEn ? String(input.descriptionEn) : null,
        input.descriptionBn ? String(input.descriptionBn) : null,
        Number(input.sortOrder ?? 0),
        input.isActive === false ? 0 : 1,
      ],
    );
    await executeStatement(
      `INSERT INTO system_audit_logs (actor_user_id, module_key, action_type, entity_type, entity_id, summary, ip_address, user_agent)
       VALUES (?, 'inventory_management', 'inventory_category_created', 'inventory_categories', ?, ?, ?, ?)`,
      [meta.actor.user.id, String(res.insertId), `Created category ${String(input.code)}`, meta.ipAddress, meta.userAgent],
    ).catch(() => undefined);
    return this.listCategoriesAndUnits();
  }

  async createUnit(meta: RequestActorMeta, input: {
    unitCode: string;
    nameEn: string;
    nameBn: string;
    symbol: string;
    dimensionCategory: UnitDimensionCategory;
    baseReferenceUnitCode?: string | null;
    baseMultiplier: number;
  }) {
    const res = await executeStatement(
      `INSERT INTO measurement_units (unit_code, name_en, name_bn, symbol, dimension_category, base_reference_unit_code, base_multiplier, is_system, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, 1)`,
      [
        input.unitCode.trim().toLowerCase(),
        input.nameEn.trim(),
        input.nameBn.trim(),
        input.symbol.trim(),
        input.dimensionCategory,
        input.baseReferenceUnitCode ?? null,
        input.baseMultiplier,
      ],
    );
    await executeStatement(
      `INSERT INTO system_audit_logs (actor_user_id, module_key, action_type, entity_type, entity_id, summary, ip_address, user_agent)
       VALUES (?, 'inventory_management', 'measurement_unit_created', 'measurement_units', ?, ?, ?, ?)`,
      [meta.actor.user.id, String(res.insertId), `Created unit ${input.unitCode}`, meta.ipAddress, meta.userAgent],
    ).catch(() => undefined);
    return this.listCategoriesAndUnits();
  }

  async createUnitConversion(meta: RequestActorMeta, input: {
    inventoryItemId?: number | null;
    fromUnitId: number;
    toUnitId: number;
    conversionFactor: number;
    isBidirectional: boolean;
    notes?: string | null;
  }) {
    if (input.fromUnitId === input.toUnitId) {
      throw new AppError('Source and target units must differ.', 422, 'INVALID_UNIT_CONVERSION');
    }
    const res = await executeStatement(
      `INSERT INTO inventory_unit_conversions (inventory_item_id, from_unit_id, to_unit_id, conversion_factor, is_bidirectional, notes, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        input.inventoryItemId ?? null,
        input.fromUnitId,
        input.toUnitId,
        input.conversionFactor,
        input.isBidirectional ? 1 : 0,
        input.notes ?? null,
        meta.actor.user.id,
      ],
    );
    await executeStatement(
      `INSERT INTO system_audit_logs (actor_user_id, module_key, action_type, entity_type, entity_id, summary, ip_address, user_agent)
       VALUES (?, 'inventory_management', 'unit_conversion_created', 'inventory_unit_conversions', ?, ?, ?, ?)`,
      [meta.actor.user.id, String(res.insertId), `Created conversion #${res.insertId}`, meta.ipAddress, meta.userAgent],
    ).catch(() => undefined);
    return this.listCategoriesAndUnits();
  }

  async listOpeningStocks(actor: AuthContextData) {
    const canViewCosts = canActorViewInventoryCosts(actor);
    const scope = await getActorWarehouseScope(actor);
    const whCond = scope ? `AND os.warehouse_id IN (${scope.map(() => '?').join(',')})` : '';
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT os.*, w.code AS warehouse_code, w.name AS warehouse_name,
              u1.full_name AS submitted_by_name, u2.full_name AS approved_by_name,
              (SELECT COUNT(*) FROM opening_stock_items osi WHERE osi.opening_stock_id = os.id) AS item_count,
              (SELECT COALESCE(SUM(osi.line_total), 0) FROM opening_stock_items osi WHERE osi.opening_stock_id = os.id) AS total_value
       FROM opening_stocks os
       JOIN warehouses w ON w.id = os.warehouse_id
       LEFT JOIN users u1 ON u1.id = os.submitted_by
       LEFT JOIN users u2 ON u2.id = os.approved_by
       WHERE 1=1 ${whCond}
       ORDER BY os.created_at DESC`,
      scope ?? [],
    );

    const items = rows.map((r) => ({
      id: Number(r.id),
      openingNumber: String(r.opening_number),
      warehouseId: Number(r.warehouse_id),
      warehouseCode: String(r.warehouse_code),
      warehouseName: String(r.warehouse_name),
      status: String(r.status),
      entryDate: String(r.entry_date).slice(0, 10),
      itemCount: Number(r.item_count ?? 0),
      totalValue: canViewCosts ? Number(r.total_value ?? 0) : null,
      submittedByName: r.submitted_by_name ? String(r.submitted_by_name) : null,
      approvedByName: r.approved_by_name ? String(r.approved_by_name) : null,
      notes: r.notes ? String(r.notes) : null,
      createdAt: new Date(r.created_at).toISOString(),
    }));
    return { canViewCosts, items };
  }

  async createOpeningStock(meta: RequestActorMeta, input: {
    warehouseId: number;
    locationId?: number | null;
    entryDate: string;
    notes?: string | null;
    submitImmediately: boolean;
    items: Array<{
      inventoryItemId: number;
      batchNumber?: string | null;
      expiryDate?: string | null;
      quantity: number;
      unitId: number;
      unitCost: number;
      notes?: string | null;
    }>;
  }) {
    const scope = await getActorWarehouseScope(meta.actor);
    assertWarehouseInScope(scope, input.warehouseId);

    const openingId = await withTransaction(async (conn) => {
      const openingNumber = await allocateNextDocumentNumber(conn, 'opening_stock');
      const status = input.submitImmediately ? 'pending_approval' : 'draft';
      const [hdrRes] = await conn.execute<ResultSetHeader>(
        `INSERT INTO opening_stocks (opening_number, warehouse_id, location_id, status, entry_date, notes, submitted_by)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          openingNumber,
          input.warehouseId,
          input.locationId ?? null,
          status,
          input.entryDate,
          input.notes ?? null,
          meta.actor.user.id,
        ],
      );
      const id = Number(hdrRes.insertId);
      for (const line of input.items) {
        const lineTotal = Number(new Decimal(line.quantity).mul(line.unitCost).toFixed(2));
        await conn.execute(
          `INSERT INTO opening_stock_items (
             opening_stock_id, inventory_item_id, batch_number, expiry_date, quantity, unit_id, unit_cost, line_total, notes
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            id,
            line.inventoryItemId,
            line.batchNumber ?? null,
            line.expiryDate ?? null,
            line.quantity,
            line.unitId,
            line.unitCost,
            lineTotal,
            line.notes ?? null,
          ],
        );
      }

      await inventoryRepository.writeAuditLogTx(conn, {
        actorUserId: meta.actor.user.id,
        actionType: 'opening_stock_created',
        entityType: 'opening_stocks',
        entityId: id,
        summary: `Created opening stock ${openingNumber} (${input.items.length} lines)`,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
      return id;
    });

    return { openingStockId: openingId };
  }

  async approveOpeningStock(meta: RequestActorMeta, openingStockId: number) {
    return withDeadlockRetry(() =>
      withTransaction(async (conn) => {
        const [hdrRows] = await conn.execute<RowDataPacket[]>(
          `SELECT * FROM opening_stocks WHERE id = ? FOR UPDATE`,
          [openingStockId],
        );
        const hdr = hdrRows[0];
        if (!hdr) {
          throw new AppError('Opening stock entry not found.', 404, 'OPENING_STOCK_NOT_FOUND');
        }
        if (hdr.status !== 'pending_approval' && hdr.status !== 'draft') {
          throw new AppError(
            `Opening stock ${hdr.opening_number} is already ${hdr.status}.`,
            409,
            'INVALID_STATE',
          );
        }
        const scope = await getActorWarehouseScope(meta.actor);
        assertWarehouseInScope(scope, Number(hdr.warehouse_id));

        const [lines] = await conn.execute<RowDataPacket[]>(
          `SELECT osi.*, ii.unit_id AS base_unit_id, ii.sheets_per_ream, ii.density_g_per_ml,
                  ii.roll_width, ii.roll_length, mu_line.unit_code AS line_unit_code,
                  mu_base.unit_code AS base_unit_code,
                  mu_line.dimension_category AS line_dim, mu_base.dimension_category AS base_dim,
                  mu_line.base_reference_unit_code AS line_ref, mu_base.base_reference_unit_code AS base_ref,
                  mu_line.base_multiplier AS line_mult, mu_base.base_multiplier AS base_mult
           FROM opening_stock_items osi
           JOIN inventory_items ii ON ii.id = osi.inventory_item_id
           JOIN measurement_units mu_line ON mu_line.id = osi.unit_id
           JOIN measurement_units mu_base ON mu_base.id = ii.unit_id
           WHERE osi.opening_stock_id = ?`,
          [openingStockId],
        );

        for (const line of lines) {
          let baseQty = Number(line.quantity);
          let factor = 1;
          let baseUnitCost = Number(line.unit_cost);
          if (Number(line.unit_id) !== Number(line.base_unit_id)) {
            const itemSpecificConversions = await inventoryRepository.loadItemUnitConversionsTx(
              conn,
              Number(line.inventory_item_id),
            );
            const conv = convertQuantity(Number(line.quantity), {
              fromUnit: {
                id: Number(line.unit_id),
                unitCode: String(line.line_unit_code),
                nameEn: '',
                nameBn: '',
                symbol: '',
                dimensionCategory: String(line.line_dim) as UnitDimensionCategory,
                baseReferenceUnitCode: line.line_ref ? String(line.line_ref) : null,
                baseMultiplier: Number(line.line_mult ?? 1),
              },
              toUnit: {
                id: Number(line.base_unit_id),
                unitCode: String(line.base_unit_code),
                nameEn: '',
                nameBn: '',
                symbol: '',
                dimensionCategory: String(line.base_dim) as UnitDimensionCategory,
                baseReferenceUnitCode: line.base_ref ? String(line.base_ref) : null,
                baseMultiplier: Number(line.base_mult ?? 1),
              },
              itemSpecificConversions,
              sheetsPerReam: line.sheets_per_ream ? Number(line.sheets_per_ream) : null,
              densityGPerMl: line.density_g_per_ml ? Number(line.density_g_per_ml) : null,
              rollWidthMeters: line.roll_width ? Number(line.roll_width) : null,
              rollLengthMeters: line.roll_length ? Number(line.roll_length) : null,
            });
            baseQty = conv.convertedQuantity;
            factor = conv.factor;
            baseUnitCost = Number(
              new Decimal(line.unit_cost).div(factor).toFixed(4),
            );
          }

          const posted = await postStockTransactionTx(conn, {
            idempotencyKey: `opening-stock:${openingStockId}:${line.id}`,
            inventoryItemId: Number(line.inventory_item_id),
            warehouseId: Number(hdr.warehouse_id),
            locationId: hdr.location_id ? Number(hdr.location_id) : null,
            transactionReason: 'opening_stock',
            quantity: baseQty,
            originalQuantity: Number(line.quantity),
            originalUnitId: Number(line.unit_id),
            conversionFactor: factor,
            unitCostOverride: baseUnitCost,
            referenceType: 'opening_stock',
            referenceId: openingStockId,
            sourceBatchNumber: line.batch_number ? String(line.batch_number) : null,
            expiryDate: line.expiry_date ? String(line.expiry_date).slice(0, 10) : null,
            notes: `Opening stock ${String(hdr.opening_number)}`,
            actorUserId: meta.actor.user.id,
          });

          await conn.execute(
            `UPDATE opening_stock_items SET stock_movement_id = ? WHERE id = ?`,
            [posted.movementId, Number(line.id)],
          );
        }

        await conn.execute(
          `UPDATE opening_stocks
           SET status = 'posted', approved_by = ?, approved_at = NOW(), posted_by = ?, posted_at = NOW()
           WHERE id = ?`,
          [meta.actor.user.id, meta.actor.user.id, openingStockId],
        );

        await inventoryRepository.writeAuditLogTx(conn, {
          actorUserId: meta.actor.user.id,
          actionType: 'opening_stock_posted',
          entityType: 'opening_stocks',
          entityId: openingStockId,
          summary: `Approved and posted opening stock ${String(hdr.opening_number)}`,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        });

        return { openingStockId, status: 'posted', postedLines: lines.length };
      }),
    );
  }

  async rejectOpeningStock(meta: RequestActorMeta, openingStockId: number) {
    await executeStatement(
      `UPDATE opening_stocks SET status = 'rejected', approved_by = ?, approved_at = NOW()
       WHERE id = ? AND status IN ('draft', 'pending_approval')`,
      [meta.actor.user.id, openingStockId],
    );
    return { openingStockId, status: 'rejected' };
  }

  async listMovements(
    actor: AuthContextData,
    query: Parameters<typeof inventoryRepository.listMovements>[1],
  ) {
    return inventoryRepository.listMovements(actor, query);
  }

  async listProductionMaterialQueue(actor: AuthContextData) {
    const canViewCosts = canActorViewInventoryCosts(actor);
    const scope = await getActorWarehouseScope(actor);
    const whCond = scope ? `AND sb.warehouse_id IN (${scope.map(() => '?').join(',')})` : '';

    const [requests, issues, fgrs] = await Promise.all([
      queryRows<RowDataPacket[]>(
        `SELECT pmreq.id AS request_id, pmreq.status AS request_status, pmreq.requested_quantity,
                pmreq.measurement_unit_code AS request_unit_code, pmreq.notes AS request_notes,
                pmreq.created_at AS requested_at,
                pmr.id AS requirement_id, pmr.material_name, pmr.planned_quantity,
                pmr.issued_quantity, pmr.returned_quantity, pmr.wasted_quantity,
                pmr.measurement_unit_code, pmr.inventory_item_id, pmr.availability_status,
                jc.id AS job_card_id, jc.job_card_number, pj.id AS production_job_id, pj.job_number,
                ii.sku, ii.name_en AS item_name_en,
                COALESCE(SUM(GREATEST(0, sb.quantity_on_hand - sb.quantity_reserved - sb.quantity_damaged)), 0) AS usable_available
         FROM production_material_requests pmreq
         JOIN production_material_requirements pmr ON pmr.id = pmreq.material_requirement_id
         JOIN job_cards jc ON jc.id = pmr.job_card_id
         JOIN production_jobs pj ON pj.id = jc.production_job_id
         LEFT JOIN inventory_items ii ON ii.id = pmr.inventory_item_id
         LEFT JOIN stock_balances sb ON sb.inventory_item_id = pmr.inventory_item_id ${whCond}
         GROUP BY pmreq.id, pmr.id, jc.id, pj.id, ii.id
         ORDER BY pmreq.created_at DESC
         LIMIT 60`,
        scope ?? [],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT mi.*, pj.job_number, jc.job_card_number, w.code AS warehouse_code, w.name AS warehouse_name,
                u.full_name AS issued_by_name,
                (SELECT COUNT(*) FROM material_issue_items mii WHERE mii.material_issue_id = mi.id) AS line_count,
                (SELECT COALESCE(SUM(mii.total_cost_snapshot), 0) FROM material_issue_items mii WHERE mii.material_issue_id = mi.id) AS total_cost
         FROM material_issues mi
         JOIN production_jobs pj ON pj.id = mi.production_job_id
         JOIN job_cards jc ON jc.id = mi.job_card_id
         JOIN warehouses w ON w.id = mi.warehouse_id
         LEFT JOIN users u ON u.id = mi.issued_by
         ORDER BY mi.issued_at DESC LIMIT 40`,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT fgr.*, pj.job_number, jc.job_card_number, o.order_number, w.code AS warehouse_code, ii.sku
         FROM finished_goods_receipts fgr
         JOIN production_jobs pj ON pj.id = fgr.production_job_id
         JOIN job_cards jc ON jc.id = fgr.job_card_id
         JOIN orders o ON o.id = fgr.order_id
         JOIN warehouses w ON w.id = fgr.warehouse_id
         LEFT JOIN inventory_items ii ON ii.id = fgr.inventory_item_id
         ORDER BY fgr.created_at DESC LIMIT 30`,
      ),
    ]);

    return {
      canViewCosts,
      materialRequests: requests.map((r) => ({
        requestId: Number(r.request_id),
        requestStatus: String(r.request_status),
        requestedQty: Number(r.requested_quantity),
        requestedAt: new Date(r.requested_at).toISOString(),
        requirementId: Number(r.requirement_id),
        materialName: String(r.material_name || r.item_name_en || ''),
        requiredQty: Number(r.planned_quantity ?? 0),
        issuedQty: Number(r.issued_quantity ?? 0),
        wastedQty: Number(r.wasted_quantity ?? 0),
        unitCode: String(r.measurement_unit_code || r.request_unit_code || 'sheet'),
        inventoryItemId: r.inventory_item_id ? Number(r.inventory_item_id) : null,
        itemSku: r.sku ? String(r.sku) : null,
        itemNameEn: r.item_name_en ? String(r.item_name_en) : null,
        usableAvailable: Number(r.usable_available ?? 0),
        jobCardId: Number(r.job_card_id),
        jobCardNumber: String(r.job_card_number),
        productionJobId: Number(r.production_job_id),
        jobNumber: r.job_number ? String(r.job_number) : String(r.job_card_number),
      })),
      recentIssues: issues.map((i) => ({
        id: Number(i.id),
        issueNumber: String(i.issue_number),
        jobNumber: String(i.job_number),
        jobCardNumber: String(i.job_card_number),
        jobCardId: Number(i.job_card_id),
        warehouseId: Number(i.warehouse_id),
        warehouseCode: String(i.warehouse_code),
        status: String(i.status),
        lineCount: Number(i.line_count ?? 0),
        totalCost: canViewCosts ? Number(i.total_cost ?? 0) : null,
        issuedByName: i.issued_by_name ? String(i.issued_by_name) : null,
        issuedAt: new Date(i.issued_at).toISOString(),
      })),
      finishedGoodsReceipts: fgrs.map((f) => ({
        id: Number(f.id),
        receiptNumber: String(f.receipt_number),
        jobNumber: String(f.job_number),
        jobCardNumber: String(f.job_card_number),
        orderNumber: String(f.order_number),
        warehouseCode: String(f.warehouse_code),
        itemSku: f.sku ? String(f.sku) : null,
        quantityReceived: Number(f.quantity_received),
        unitCostSnapshot: canViewCosts ? Number(f.unit_cost_snapshot ?? 0) : null,
        status: String(f.status),
        createdAt: new Date(f.created_at).toISOString(),
      })),
    };
  }

  async reserveStock(meta: RequestActorMeta, input: {
    inventoryItemId: number;
    warehouseId: number;
    locationId?: number | null;
    batchId?: number | null;
    jobCardId: number;
    materialRequirementId?: number | null;
    quantity: number;
    expiresAt?: string | null;
    notes?: string | null;
  }) {
    const scope = await getActorWarehouseScope(meta.actor);
    assertWarehouseInScope(scope, input.warehouseId);

    return withDeadlockRetry(() =>
      withTransaction(async (conn) => {
        const [balRows] = await conn.execute<RowDataPacket[]>(
          `SELECT id, quantity_on_hand, quantity_reserved, quantity_quarantined, quantity_damaged, quantity_in_transit
           FROM stock_balances WHERE inventory_item_id = ? AND warehouse_id = ? FOR UPDATE`,
          [input.inventoryItemId, input.warehouseId],
        );
        const bal = balRows[0];
        if (!bal) {
          throw new AppError(
            'No stock balance exists in this warehouse for the selected item.',
            409,
            'INSUFFICIENT_AVAILABLE_STOCK',
          );
        }

        const avail = computeStockAvailability({
          inventoryItemId: input.inventoryItemId,
          warehouseId: input.warehouseId,
          onHand: Number(bal.quantity_on_hand),
          reserved: Number(bal.quantity_reserved),
          quarantined: Number(bal.quantity_quarantined),
          damaged: Number(bal.quantity_damaged),
          inTransit: Number(bal.quantity_in_transit),
        });

        const resCheck = validateReservationQuantity({
          availableQty: avail.available,
          requestedQty: input.quantity,
        });
        if (!resCheck.ok) {
          throw new AppError(
            resCheck.errorMessage ?? 'Insufficient available stock for reservation.',
            409,
            'INSUFFICIENT_AVAILABLE_STOCK',
          );
        }

        const [res] = await conn.execute<ResultSetHeader>(
          `INSERT INTO stock_reservations (
             inventory_item_id, warehouse_id, location_id, batch_id,
             reference_type, reference_id, material_requirement_id, job_card_id,
             quantity_reserved, status, expires_at, notes, created_by
           ) VALUES (?, ?, ?, ?, 'job_card', ?, ?, ?, ?, 'active', ?, ?, ?)`,
          [
            input.inventoryItemId,
            input.warehouseId,
            input.locationId ?? null,
            input.batchId ?? null,
            input.jobCardId,
            input.materialRequirementId ?? null,
            input.jobCardId,
            input.quantity,
            input.expiresAt ?? null,
            input.notes ?? null,
            meta.actor.user.id,
          ],
        );

        await conn.execute(
          `UPDATE stock_balances SET quantity_reserved = quantity_reserved + ? WHERE id = ?`,
          [input.quantity, Number(bal.id)],
        );

        if (input.batchId) {
          await conn.execute(
            `UPDATE inventory_batches SET reserved_qty = reserved_qty + ? WHERE id = ?`,
            [input.quantity, input.batchId],
          );
        }

        if (input.materialRequirementId) {
          await conn.execute(
            `UPDATE production_material_requirements
             SET inventory_item_id = COALESCE(inventory_item_id, ?),
                 reserved_quantity = reserved_quantity + ?,
                 availability_status = 'verified_available'
             WHERE id = ?`,
            [input.inventoryItemId, input.quantity, input.materialRequirementId],
          );
        }

        await inventoryRepository.writeAuditLogTx(conn, {
          actorUserId: meta.actor.user.id,
          actionType: 'stock_reserved',
          entityType: 'stock_reservations',
          entityId: Number(res.insertId),
          summary: `Reserved ${input.quantity} of item #${input.inventoryItemId} for Job Card #${input.jobCardId}`,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        });

        return { reservationId: Number(res.insertId), status: 'active' };
      }),
    );
  }

  async releaseReservation(meta: RequestActorMeta, reservationId: number) {
    return withTransaction(async (conn) => {
      const [rows] = await conn.execute<RowDataPacket[]>(
        `SELECT * FROM stock_reservations WHERE id = ? FOR UPDATE`,
        [reservationId],
      );
      const r = rows[0];
      if (!r || r.status !== 'active') {
        throw new AppError('Active reservation not found.', 404, 'RESERVATION_NOT_FOUND');
      }
      const remaining = Math.max(
        0,
        Number(r.quantity_reserved) - Number(r.consumed_qty ?? 0) - Number(r.released_qty ?? 0),
      );
      await conn.execute(
        `UPDATE stock_reservations SET status = 'released', released_qty = released_qty + ? WHERE id = ?`,
        [remaining, reservationId],
      );
      await conn.execute(
        `UPDATE stock_balances SET quantity_reserved = GREATEST(0, quantity_reserved - ?)
         WHERE inventory_item_id = ? AND warehouse_id = ?`,
        [remaining, Number(r.inventory_item_id), Number(r.warehouse_id)],
      );
      if (r.batch_id) {
        await conn.execute(
          `UPDATE inventory_batches SET reserved_qty = GREATEST(0, reserved_qty - ?) WHERE id = ?`,
          [remaining, Number(r.batch_id)],
        );
      }
      if (r.material_requirement_id) {
        await conn.execute(
          `UPDATE production_material_requirements
           SET reserved_quantity = GREATEST(0, reserved_quantity - ?)
           WHERE id = ?`,
          [remaining, Number(r.material_requirement_id)],
        );
      }
      await inventoryRepository.writeAuditLogTx(conn, {
        actorUserId: meta.actor.user.id,
        actionType: 'stock_reservation_released',
        entityType: 'stock_reservations',
        entityId: reservationId,
        summary: `Released remaining reservation quantity ${remaining}`,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
      return { reservationId, releasedQty: remaining, status: 'released' };
    });
  }

  async issueMaterialsToProduction(
    meta: RequestActorMeta,
    input: {
      jobCardId: number;
      warehouseId: number;
      issuedToUserId?: number | null;
      idempotencyKey?: string;
      notes?: string | null;
      lines: Array<{
        materialRequirementId?: number | null;
        inventoryItemId: number;
        batchId?: number | null;
        locationId?: number | null;
        reservationId?: number | null;
        quantity: number;
        unitId?: number;
      }>;
    },
  ) {
    const scope = await getActorWarehouseScope(meta.actor);
    assertWarehouseInScope(scope, input.warehouseId);

    return withDeadlockRetry(() =>
      withTransaction(async (conn) => {
        if (input.idempotencyKey) {
          const [dup] = await conn.execute<RowDataPacket[]>(
            `SELECT id, issue_number FROM material_issues WHERE idempotency_key = ? LIMIT 1`,
            [input.idempotencyKey],
          );
          if (dup[0]) {
            return {
              materialIssueId: Number(dup[0].id),
              issueNumber: String(dup[0].issue_number),
              deduplicated: true,
            };
          }
        }

        const [jcRows] = await conn.execute<RowDataPacket[]>(
          `SELECT id, production_job_id, job_card_number FROM job_cards WHERE id = ? FOR UPDATE`,
          [input.jobCardId],
        );
        const jc = jcRows[0];
        if (!jc) {
          throw new AppError('Job card not found.', 404, 'JOB_CARD_NOT_FOUND');
        }

        const issueNumber = await allocateNextDocumentNumber(conn, 'material_issue');
        const policy = await getInventoryPolicyFlagsTx(conn);

        const [hdrRes] = await conn.execute<ResultSetHeader>(
          `INSERT INTO material_issues (
             issue_number, idempotency_key, production_job_id, job_card_id, warehouse_id,
             status, issued_to_user_id, issued_by, notes
           ) VALUES (?, ?, ?, ?, ?, 'issued', ?, ?, ?)`,
          [
            issueNumber,
            input.idempotencyKey ?? null,
            Number(jc.production_job_id),
            input.jobCardId,
            input.warehouseId,
            input.issuedToUserId ?? null,
            meta.actor.user.id,
            input.notes ?? null,
          ],
        );
        const issueId = Number(hdrRes.insertId);
        let totalIssueCost = new Decimal(0);

        for (const [idx, line] of input.lines.entries()) {
          const [itemRows] = await conn.execute<RowDataPacket[]>(
            `SELECT ii.id, ii.unit_id, ii.item_classification, ii.sheets_per_ream, ii.density_g_per_ml,
                    ii.roll_width, ii.roll_length, mu.unit_code AS base_unit_code,
                    mu.dimension_category AS base_dim, mu.base_reference_unit_code AS base_ref,
                    mu.base_multiplier AS base_mult
             FROM inventory_items ii
             JOIN measurement_units mu ON mu.id = ii.unit_id
             WHERE ii.id = ? AND ii.deleted_at IS NULL FOR UPDATE`,
            [line.inventoryItemId],
          );
          const item = itemRows[0];
          if (!item) {
            throw new AppError(`Inventory item #${line.inventoryItemId} not found.`, 404, 'ITEM_NOT_FOUND');
          }

          const lineUnitId = line.unitId ?? Number(item.unit_id);
          let baseQty = line.quantity;
          let factor = 1;
          if (lineUnitId !== Number(item.unit_id)) {
            const [uRows] = await conn.execute<RowDataPacket[]>(
              `SELECT id, unit_code, dimension_category, base_reference_unit_code, base_multiplier
               FROM measurement_units WHERE id = ?`,
              [lineUnitId],
            );
            const u = uRows[0];
            if (!u) throw new AppError('Invalid issue unit specified.', 422, 'INVALID_UNIT');
            const itemSpecificConversions = await inventoryRepository.loadItemUnitConversionsTx(
              conn,
              line.inventoryItemId,
            );
            const conv = convertQuantity(line.quantity, {
              fromUnit: {
                id: Number(u.id),
                unitCode: String(u.unit_code),
                nameEn: '',
                nameBn: '',
                symbol: '',
                dimensionCategory: String(u.dimension_category) as UnitDimensionCategory,
                baseReferenceUnitCode: u.base_reference_unit_code ? String(u.base_reference_unit_code) : null,
                baseMultiplier: Number(u.base_multiplier ?? 1),
              },
              toUnit: {
                id: Number(item.unit_id),
                unitCode: String(item.base_unit_code),
                nameEn: '',
                nameBn: '',
                symbol: '',
                dimensionCategory: String(item.base_dim) as UnitDimensionCategory,
                baseReferenceUnitCode: item.base_ref ? String(item.base_ref) : null,
                baseMultiplier: Number(item.base_mult ?? 1),
              },
              itemSpecificConversions,
              sheetsPerReam: item.sheets_per_ream ? Number(item.sheets_per_ream) : null,
              densityGPerMl: item.density_g_per_ml ? Number(item.density_g_per_ml) : null,
              rollWidthMeters: item.roll_width ? Number(item.roll_width) : null,
              rollLengthMeters: item.roll_length ? Number(item.roll_length) : null,
            });
            baseQty = conv.convertedQuantity;
            factor = conv.factor;
          }

          // Consume reservation first if present
          if (line.reservationId) {
            const [resRows] = await conn.execute<RowDataPacket[]>(
              `SELECT * FROM stock_reservations WHERE id = ? AND status = 'active' FOR UPDATE`,
              [line.reservationId],
            );
            const r = resRows[0];
            if (r) {
              const resRem = Math.max(
                0,
                Number(r.quantity_reserved) - Number(r.consumed_qty ?? 0) - Number(r.released_qty ?? 0),
              );
              const consumeFromRes = Math.min(resRem, baseQty);
              const nextStatus = consumeFromRes >= resRem ? 'consumed' : 'active';
              await conn.execute(
                `UPDATE stock_reservations SET consumed_qty = consumed_qty + ?, status = ? WHERE id = ?`,
                [consumeFromRes, nextStatus, Number(r.id)],
              );
              await conn.execute(
                `UPDATE stock_balances SET quantity_reserved = GREATEST(0, quantity_reserved - ?)
                 WHERE inventory_item_id = ? AND warehouse_id = ?`,
                [consumeFromRes, line.inventoryItemId, input.warehouseId],
              );
            }
          }

          const posted = await postStockTransactionTx(conn, {
            idempotencyKey: input.idempotencyKey
              ? `${input.idempotencyKey}:line:${idx}`
              : `mat-issue:${issueId}:line:${idx}`,
            inventoryItemId: line.inventoryItemId,
            warehouseId: input.warehouseId,
            locationId: line.locationId ?? null,
            batchId: line.batchId ?? null,
            transactionReason: 'production_issue',
            quantity: baseQty,
            originalQuantity: line.quantity,
            originalUnitId: lineUnitId,
            conversionFactor: factor,
            referenceType: 'material_issue',
            referenceId: issueId,
            notes: `Issued to Job Card ${String(jc.job_card_number)} (${issueNumber})`,
            actorUserId: meta.actor.user.id,
          });

          totalIssueCost = totalIssueCost.plus(posted.totalCost);

          await conn.execute(
            `INSERT INTO material_issue_items (
               material_issue_id, material_requirement_id, inventory_item_id, batch_id, location_id,
               reservation_id, requested_qty, issued_qty, unit_id, base_issued_qty,
               unit_cost_snapshot, total_cost_snapshot, stock_movement_id
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              issueId,
              line.materialRequirementId ?? null,
              line.inventoryItemId,
              posted.batchId,
              line.locationId ?? null,
              line.reservationId ?? null,
              baseQty,
              line.quantity,
              lineUnitId,
              baseQty,
              posted.unitCostApplied,
              posted.totalCost,
              posted.movementId,
            ],
          );

          if (line.materialRequirementId) {
            await conn.execute(
              `UPDATE production_material_requirements
               SET inventory_item_id = COALESCE(inventory_item_id, ?),
                   issued_quantity = issued_quantity + ?,
                   availability_status = CASE WHEN issued_quantity + ? >= planned_quantity THEN 'verified_available' ELSE 'partially_available' END
               WHERE id = ?`,
              [line.inventoryItemId, baseQty, baseQty, line.materialRequirementId],
            );
            await conn.execute(
              `UPDATE production_material_requests
               SET status = 'approved'
               WHERE material_requirement_id = ? AND status IN ('requested', 'pending_phase_11_inventory')`,
              [line.materialRequirementId],
            );
          }
        }

        // Write verified operational material cost record back to Phase 10 Production Costing
        if (policy.globalValuationMethod !== 'unconfigured' && totalIssueCost.gt(0)) {
          await conn.execute(
            `INSERT INTO production_cost_records (
               job_card_id, cost_stage, cost_category, description,
               amount, valuation_status, source_ref, recorded_by
             ) VALUES (?, 'recorded_operational', 'material', ?, ?, 'verified', ?, ?)`,
            [
              input.jobCardId,
              `Material Issue ${issueNumber} (${policy.globalValuationMethod.toUpperCase()})`,
              Number(totalIssueCost.toFixed(2)),
              issueNumber,
              meta.actor.user.id,
            ],
          );
        }

        let glStatus: string = 'ignored';
        const issueCostVal = roundMoney(totalIssueCost);
        if (issueCostVal > 0) {
          const evt = await postAccountingEventTx(conn, {
            eventKey: 'production_material_issued',
            idempotencyKey: `material-issue:${issueId}`,
            sourceModule: 'inventory_management',
            sourceType: 'material_issue',
            sourceId: issueId,
            eventDate: toIsoDate(new Date()),
            amount: issueCostVal,
            voucherType: 'journal',
            referenceNumber: issueNumber,
            productionJobId: Number(jc.production_job_id),
            description: `Material Issue ${issueNumber} to Job Card ${String(jc.job_card_number)}`,
            payload: { materialIssueId: issueId, jobCardId: input.jobCardId, amount: issueCostVal },
            actorUserId: meta.actor.user.id,
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
            linesBuilder: (mapping) => [
              {
                accountId: Number(mapping.debit_account_id),
                debitAmount: issueCostVal,
                creditAmount: 0,
                memo: `WIP material issue — ${issueNumber}`,
                productionJobId: Number(jc.production_job_id),
              },
              {
                accountId: Number(mapping.credit_account_id),
                debitAmount: 0,
                creditAmount: issueCostVal,
                memo: `Raw material inventory reduction — ${issueNumber}`,
                productionJobId: Number(jc.production_job_id),
              },
            ],
          });
          glStatus = evt.status;
        }

        await inventoryRepository.writeAuditLogTx(conn, {
          actorUserId: meta.actor.user.id,
          actionType: 'production_materials_issued',
          entityType: 'material_issues',
          entityId: issueId,
          summary: `Issued ${input.lines.length} material line(s) via ${issueNumber} to ${String(jc.job_card_number)} (GL: ${glStatus})`,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        });

        return {
          materialIssueId: issueId,
          issueNumber,
          deduplicated: false,
          accountingStatus: glStatus,
          totalCost: canActorViewInventoryCosts(meta.actor) ? issueCostVal : null,
        };
      }),
    );
  }

  async returnMaterialsFromProduction(
    meta: RequestActorMeta,
    input: {
      jobCardId: number;
      materialIssueId?: number | null;
      warehouseId: number;
      conditionStatus: 'usable' | 'damaged' | 'quarantined';
      notes?: string | null;
      lines: Array<{
        materialIssueItemId?: number | null;
        materialRequirementId?: number | null;
        inventoryItemId: number;
        batchId?: number | null;
        locationId?: number | null;
        quantity: number;
        unitId?: number;
      }>;
    },
  ) {
    const scope = await getActorWarehouseScope(meta.actor);
    assertWarehouseInScope(scope, input.warehouseId);

    return withDeadlockRetry(() =>
      withTransaction(async (conn) => {
        const [jcRows] = await conn.execute<RowDataPacket[]>(
          `SELECT id, production_job_id, job_card_number FROM job_cards WHERE id = ? FOR UPDATE`,
          [input.jobCardId],
        );
        const jc = jcRows[0];
        if (!jc) throw new AppError('Job card not found.', 404, 'JOB_CARD_NOT_FOUND');

        const returnNumber = await allocateNextDocumentNumber(conn, 'material_return');
        const [retRes] = await conn.execute<ResultSetHeader>(
          `INSERT INTO material_returns (
             return_number, material_issue_id, production_job_id, job_card_id, warehouse_id,
             condition_status, status, returned_by, approved_by, approved_at, notes
           ) VALUES (?, ?, ?, ?, ?, ?, 'posted', ?, ?, NOW(), ?)`,
          [
            returnNumber,
            input.materialIssueId ?? null,
            Number(jc.production_job_id),
            input.jobCardId,
            input.warehouseId,
            input.conditionStatus,
            meta.actor.user.id,
            meta.actor.user.id,
            input.notes ?? null,
          ],
        );
        const returnId = Number(retRes.insertId);
        let totalReturnCost = new Decimal(0);

        for (const [idx, line] of input.lines.entries()) {
          const [itemRows] = await conn.execute<RowDataPacket[]>(
            `SELECT id, unit_id, average_unit_cost FROM inventory_items WHERE id = ?`,
            [line.inventoryItemId],
          );
          const item = itemRows[0];
          if (!item) throw new AppError('Inventory item not found.', 404, 'ITEM_NOT_FOUND');

          if (line.materialIssueItemId) {
            const [issRow] = await conn.execute<RowDataPacket[]>(
              `SELECT base_issued_qty, unit_cost_snapshot FROM material_issue_items WHERE id = ?`,
              [line.materialIssueItemId],
            );
            const [prevRet] = await conn.execute<RowDataPacket[]>(
              `SELECT COALESCE(SUM(base_returned_qty), 0) AS qty FROM material_return_items WHERE material_issue_item_id = ?`,
              [line.materialIssueItemId],
            );
            const retCheck = validateReturnQuantityAgainstIssued({
              issuedQty: Number(issRow[0]?.base_issued_qty ?? 0),
              consumedGoodQty: 0,
              wastedQty: 0,
              alreadyReturnedQty: Number(prevRet[0]?.qty ?? 0),
              attemptReturnQty: line.quantity,
            });
            if (!retCheck.ok) {
              throw new AppError(
                retCheck.errorMessage ?? 'Return exceeds issued quantity.',
                409,
                'RETURN_EXCEEDS_ISSUED',
              );
            }
          }

          let movementId: number | null = null;
          let unitCost = Number(item.average_unit_cost ?? 0);
          let totalCost = Number(new Decimal(line.quantity).mul(unitCost).toFixed(2));

          if (input.conditionStatus === 'usable') {
            const posted = await postStockTransactionTx(conn, {
              idempotencyKey: `mat-ret:${returnId}:line:${idx}`,
              inventoryItemId: line.inventoryItemId,
              warehouseId: input.warehouseId,
              locationId: line.locationId ?? null,
              batchId: line.batchId ?? null,
              transactionReason: 'material_return_usable',
              quantity: line.quantity,
              unitCostOverride: unitCost,
              referenceType: 'material_return',
              referenceId: returnId,
              notes: `Usable return ${returnNumber} from ${String(jc.job_card_number)}`,
              actorUserId: meta.actor.user.id,
            });
            movementId = posted.movementId;
            unitCost = posted.unitCostApplied;
            totalCost = posted.totalCost;
          } else {
            await conn.execute(
              `INSERT INTO stock_balances (inventory_item_id, warehouse_id, quantity_on_hand, quantity_reserved)
               VALUES (?, ?, 0, 0)
               ON DUPLICATE KEY UPDATE inventory_item_id = inventory_item_id`,
              [line.inventoryItemId, input.warehouseId],
            );
            if (input.conditionStatus === 'quarantined') {
              await conn.execute(
                `UPDATE stock_balances SET quantity_quarantined = quantity_quarantined + ?
                 WHERE inventory_item_id = ? AND warehouse_id = ?`,
                [line.quantity, line.inventoryItemId, input.warehouseId],
              );
              const qNum = await allocateNextDocumentNumber(conn, 'quarantine');
              await conn.execute(
                `INSERT INTO quarantine_records (
                   quarantine_number, inventory_item_id, warehouse_id, location_id, batch_id,
                   source_type, source_id, quantity, remaining_quarantined_qty, reason, created_by
                 ) VALUES (?, ?, ?, ?, ?, 'material_return', ?, ?, ?, ?, ?)`,
                [
                  qNum,
                  line.inventoryItemId,
                  input.warehouseId,
                  line.locationId ?? null,
                  line.batchId ?? null,
                  returnId,
                  line.quantity,
                  line.quantity,
                  `Production return quarantine (${returnNumber})`,
                  meta.actor.user.id,
                ],
              );
            } else {
              await conn.execute(
                `UPDATE stock_balances SET quantity_damaged = quantity_damaged + ?
                 WHERE inventory_item_id = ? AND warehouse_id = ?`,
                [line.quantity, line.inventoryItemId, input.warehouseId],
              );
            }
          }

          await conn.execute(
            `INSERT INTO material_return_items (
               material_return_id, material_issue_item_id, material_requirement_id, inventory_item_id,
               batch_id, location_id, returned_qty, unit_id, base_returned_qty,
               unit_cost_snapshot, total_cost_snapshot, stock_movement_id
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              returnId,
              line.materialIssueItemId ?? null,
              line.materialRequirementId ?? null,
              line.inventoryItemId,
              line.batchId ?? null,
              line.locationId ?? null,
              line.quantity,
              line.unitId ?? Number(item.unit_id),
              line.quantity,
              unitCost,
              totalCost,
              movementId,
            ],
          );

          totalReturnCost = totalReturnCost.plus(totalCost);

          if (line.materialRequirementId && input.conditionStatus === 'usable') {
            await conn.execute(
              `UPDATE production_material_requirements
               SET issued_quantity = GREATEST(0, issued_quantity - ?),
                   returned_quantity = returned_quantity + ?
               WHERE id = ?`,
              [line.quantity, line.quantity, line.materialRequirementId],
            );
          }
        }

        let returnGlStatus: string = 'ignored';
        const returnCostVal = roundMoney(totalReturnCost);
        if (returnCostVal > 0 && (input.conditionStatus === 'usable' || input.conditionStatus === 'damaged')) {
          const eventKey =
            input.conditionStatus === 'usable'
              ? 'production_material_returned'
              : 'production_wastage_posted';
          const evt = await postAccountingEventTx(conn, {
            eventKey,
            idempotencyKey: `material-return:${returnId}`,
            sourceModule: 'inventory_management',
            sourceType: 'material_return',
            sourceId: returnId,
            eventDate: toIsoDate(new Date()),
            amount: returnCostVal,
            voucherType: 'journal',
            referenceNumber: returnNumber,
            productionJobId: Number(jc.production_job_id),
            description: `Material Return ${returnNumber} (${input.conditionStatus}) from ${String(jc.job_card_number)}`,
            payload: { materialReturnId: returnId, conditionStatus: input.conditionStatus, amount: returnCostVal },
            actorUserId: meta.actor.user.id,
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
            linesBuilder: (mapping) => [
              {
                accountId: Number(mapping.debit_account_id),
                debitAmount: returnCostVal,
                creditAmount: 0,
                memo: `${input.conditionStatus === 'usable' ? 'Returned stock' : 'Production spoilage'} — ${returnNumber}`,
                productionJobId: Number(jc.production_job_id),
              },
              {
                accountId: Number(mapping.credit_account_id),
                debitAmount: 0,
                creditAmount: returnCostVal,
                memo: `WIP reduction — ${returnNumber}`,
                productionJobId: Number(jc.production_job_id),
              },
            ],
          });
          returnGlStatus = evt.status;
        }

        await inventoryRepository.writeAuditLogTx(conn, {
          actorUserId: meta.actor.user.id,
          actionType: 'production_materials_returned',
          entityType: 'material_returns',
          entityId: returnId,
          summary: `Recorded material return ${returnNumber} (${input.conditionStatus}, GL: ${returnGlStatus})`,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        });

        return { materialReturnId: returnId, returnNumber, status: 'posted', accountingStatus: returnGlStatus };
      }),
    );
  }

  async reconcileProductionMaterialConsumption(
    meta: RequestActorMeta,
    input: {
      jobCardId: number;
      materialRequirementId: number;
      consumedQuantity: number;
      wastedQuantity: number;
      notes?: string | null;
    },
  ) {
    return withTransaction(async (conn) => {
      const [reqRows] = await conn.execute<RowDataPacket[]>(
        `SELECT pmr.*, jc.production_job_id, jc.job_card_number
         FROM production_material_requirements pmr
         JOIN job_cards jc ON jc.id = pmr.job_card_id
         WHERE pmr.id = ? AND pmr.job_card_id = ? FOR UPDATE`,
        [input.materialRequirementId, input.jobCardId],
      );
      const req = reqRows[0];
      if (!req) {
        throw new AppError('Material requirement not found for job card.', 404, 'REQUIREMENT_NOT_FOUND');
      }

      const [issSum] = await conn.execute<RowDataPacket[]>(
        `SELECT COALESCE(SUM(base_issued_qty), 0) AS qty FROM material_issue_items
         WHERE material_requirement_id = ?`,
        [input.materialRequirementId],
      );
      const [retSum] = await conn.execute<RowDataPacket[]>(
        `SELECT COALESCE(SUM(base_returned_qty), 0) AS qty FROM material_return_items
         WHERE material_requirement_id = ?`,
        [input.materialRequirementId],
      );

      let summary;
      try {
        summary = reconcileProductionMaterial({
          plannedQty: Number(req.planned_quantity ?? 0),
          reservedQty: Number(req.reserved_quantity ?? 0),
          issuedQty: Number(issSum[0]?.qty ?? req.issued_quantity ?? 0),
          consumedGoodQty: input.consumedQuantity,
          wastedQty: input.wastedQuantity,
          returnedQty: Number(retSum[0]?.qty ?? 0),
        });
      } catch (err) {
        throw new AppError(
          err instanceof Error ? err.message : 'Consumption reconciliation rejected.',
          409,
          'RECONCILIATION_MISMATCH',
        );
      }

      await conn.execute(
        `UPDATE production_material_requirements
         SET consumed_quantity = ?, wasted_quantity = ?
         WHERE id = ?`,
        [input.consumedQuantity, input.wastedQuantity, input.materialRequirementId],
      );

      if (input.wastedQuantity > 0) {
        await conn.execute(
          `INSERT INTO wastage_records (
             job_card_id, material_requirement_id, inventory_item_id, wastage_type,
             wastage_quantity, measurement_unit_code, estimated_cost, reason, reported_by
           ) VALUES (?, ?, ?, 'material_defect', ?, ?, 0, ?, ?)`,
          [
            input.jobCardId,
            input.materialRequirementId,
            req.inventory_item_id ? Number(req.inventory_item_id) : null,
            input.wastedQuantity,
            String(req.measurement_unit_code || 'sheet'),
            input.notes ?? 'Reconciled material wastage from issued stock (no double stock deduction)',
            meta.actor.user.id,
          ],
        );
      }

      await inventoryRepository.writeAuditLogTx(conn, {
        actorUserId: meta.actor.user.id,
        actionType: 'production_material_reconciled',
        entityType: 'production_material_requirements',
        entityId: input.materialRequirementId,
        summary: `Reconciled Job Card ${String(req.job_card_number)}: consumed=${input.consumedQuantity}, wasted=${input.wastedQuantity}`,
        newValues: summary,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      return { materialRequirementId: input.materialRequirementId, summary };
    });
  }

  async receiveFinishedGoods(
    meta: RequestActorMeta,
    input: {
      productionJobId: number;
      jobCardId: number;
      warehouseId: number;
      locationId?: number | null;
      inventoryItemId?: number | null;
      quantityReceived: number;
      notes?: string | null;
    },
  ) {
    const scope = await getActorWarehouseScope(meta.actor);
    assertWarehouseInScope(scope, input.warehouseId);

    return withDeadlockRetry(() =>
      withTransaction(async (conn) => {
        const [jobRows] = await conn.execute<RowDataPacket[]>(
          `SELECT pj.id, pj.order_id, pj.job_number, jc.job_card_number
           FROM production_jobs pj
           JOIN job_cards jc ON jc.id = ? AND jc.production_job_id = pj.id
           WHERE pj.id = ? FOR UPDATE`,
          [input.jobCardId, input.productionJobId],
        );
        const job = jobRows[0];
        if (!job) throw new AppError('Production job or job card not found.', 404, 'JOB_NOT_FOUND');

        const [costRow] = await conn.execute<RowDataPacket[]>(
          `SELECT COALESCE(SUM(pcr.amount), 0) AS total_cost
           FROM production_cost_records pcr
           JOIN job_cards jc ON jc.id = pcr.job_card_id
           WHERE jc.production_job_id = ? AND pcr.cost_stage = 'recorded_operational'`,
          [input.productionJobId],
        );
        const unitCost =
          Number(costRow[0]?.total_cost ?? 0) > 0
            ? Number(new Decimal(costRow[0].total_cost).div(input.quantityReceived).toFixed(4))
            : 0;

        const receiptNumber = await allocateNextDocumentNumber(conn, 'finished_goods_receipt');
        const [fgrRes] = await conn.execute<ResultSetHeader>(
          `INSERT INTO finished_goods_receipts (
             receipt_number, production_job_id, job_card_id, order_id, inventory_item_id,
             warehouse_id, location_id, quantity_received, unit_cost_snapshot, status, notes, received_by
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'reserved_for_dispatch', ?, ?)`,
          [
            receiptNumber,
            input.productionJobId,
            input.jobCardId,
            Number(job.order_id),
            input.inventoryItemId ?? null,
            input.warehouseId,
            input.locationId ?? null,
            input.quantityReceived,
            unitCost,
            input.notes ?? null,
            meta.actor.user.id,
          ],
        );
        const fgrId = Number(fgrRes.insertId);

        let movementId: number | null = null;
        if (input.inventoryItemId) {
          const posted = await postStockTransactionTx(conn, {
            idempotencyKey: `fgr:${fgrId}`,
            inventoryItemId: input.inventoryItemId,
            warehouseId: input.warehouseId,
            locationId: input.locationId ?? null,
            transactionReason: 'finished_goods_receipt',
            quantity: input.quantityReceived,
            unitCostOverride: unitCost,
            referenceType: 'finished_goods_receipt',
            referenceId: fgrId,
            notes: `Finished goods receipt ${receiptNumber} for Order #${job.order_id}`,
            actorUserId: meta.actor.user.id,
          });
          movementId = posted.movementId;
          await conn.execute(
            `UPDATE finished_goods_receipts SET stock_movement_id = ? WHERE id = ?`,
            [movementId, fgrId],
          );
        }

        let fgrGlStatus: string = 'ignored';
        const fgrTotalVal = roundMoney(new Decimal(unitCost).mul(input.quantityReceived));
        if (fgrTotalVal > 0) {
          const evt = await postAccountingEventTx(conn, {
            eventKey: 'production_finished_goods_completed',
            idempotencyKey: `fgr:${fgrId}`,
            sourceModule: 'production_management',
            sourceType: 'finished_goods_receipt',
            sourceId: fgrId,
            eventDate: toIsoDate(new Date()),
            amount: fgrTotalVal,
            voucherType: 'journal',
            referenceNumber: receiptNumber,
            productionJobId: input.productionJobId,
            description: `Finished Goods Receipt ${receiptNumber} for Job ${String(job.job_number)}`,
            payload: { finishedGoodsReceiptId: fgrId, productionJobId: input.productionJobId, amount: fgrTotalVal },
            actorUserId: meta.actor.user.id,
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
            linesBuilder: (mapping) => [
              {
                accountId: Number(mapping.debit_account_id),
                debitAmount: fgrTotalVal,
                creditAmount: 0,
                memo: `Finished Goods completion — ${receiptNumber}`,
                productionJobId: input.productionJobId,
                orderId: Number(job.order_id),
              },
              {
                accountId: Number(mapping.credit_account_id),
                debitAmount: 0,
                creditAmount: fgrTotalVal,
                memo: `WIP transferred to Finished Goods — ${receiptNumber}`,
                productionJobId: input.productionJobId,
                orderId: Number(job.order_id),
              },
            ],
          });
          fgrGlStatus = evt.status;
        }

        await inventoryRepository.writeAuditLogTx(conn, {
          actorUserId: meta.actor.user.id,
          actionType: 'finished_goods_received',
          entityType: 'finished_goods_receipts',
          entityId: fgrId,
          summary: `Received ${input.quantityReceived} finished goods via ${receiptNumber} (GL: ${fgrGlStatus})`,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        });

        return {
          finishedGoodsReceiptId: fgrId,
          receiptNumber,
          stockMovementId: movementId,
          accountingStatus: fgrGlStatus,
        };
      }),
    );
  }

  async listTransfers(actor: AuthContextData) {
    const scope = await getActorWarehouseScope(actor);
    const whCond = scope
      ? `AND (st.source_warehouse_id IN (${scope.map(() => '?').join(',')}) OR st.destination_warehouse_id IN (${scope.map(() => '?').join(',')}))`
      : '';
    const args: SqlParam[] = scope ? [...scope, ...scope] : [];

    const rows = await queryRows<RowDataPacket[]>(
      `SELECT st.*, sw.code AS source_code, sw.name AS source_name,
              dw.code AS dest_code, dw.name AS dest_name,
              u1.full_name AS requested_by_name, u2.full_name AS received_by_name
       FROM stock_transfers st
       JOIN warehouses sw ON sw.id = st.source_warehouse_id
       JOIN warehouses dw ON dw.id = st.destination_warehouse_id
       LEFT JOIN users u1 ON u1.id = st.requested_by
       LEFT JOIN users u2 ON u2.id = st.received_by
       WHERE 1=1 ${whCond}
       ORDER BY st.created_at DESC LIMIT 50`,
      args,
    );

    const ids = rows.map((r) => Number(r.id));
    const linesMap = new Map<number, RowDataPacket[]>();
    if (ids.length > 0) {
      const lineRows = await queryRows<RowDataPacket[]>(
        `SELECT sti.*, ii.sku, ii.name_en, mu.unit_code
         FROM stock_transfer_items sti
         JOIN inventory_items ii ON ii.id = sti.inventory_item_id
         JOIN measurement_units mu ON mu.id = sti.unit_id
         WHERE sti.stock_transfer_id IN (${ids.map(() => '?').join(',')})`,
        ids,
      );
      for (const l of lineRows) {
        const tid = Number(l.stock_transfer_id);
        const arr = linesMap.get(tid) ?? [];
        arr.push(l);
        linesMap.set(tid, arr);
      }
    }

    return {
      items: rows.map((r) => ({
        id: Number(r.id),
        transferNumber: String(r.transfer_number),
        sourceWarehouseId: Number(r.source_warehouse_id),
        sourceCode: String(r.source_code),
        sourceName: String(r.source_name),
        destinationWarehouseId: Number(r.destination_warehouse_id),
        destCode: String(r.dest_code),
        destName: String(r.dest_name),
        status: String(r.status),
        requestedByName: r.requested_by_name ? String(r.requested_by_name) : null,
        receivedByName: r.received_by_name ? String(r.received_by_name) : null,
        notes: r.notes ? String(r.notes) : null,
        createdAt: new Date(r.created_at).toISOString(),
        lines: (linesMap.get(Number(r.id)) ?? []).map((l) => ({
          id: Number(l.id),
          inventoryItemId: Number(l.inventory_item_id),
          sku: String(l.sku),
          itemNameEn: String(l.name_en),
          unitCode: String(l.unit_code),
          requestedQty: Number(l.requested_qty),
          dispatchedQty: Number(l.dispatched_qty ?? 0),
          receivedQty: Number(l.received_qty ?? 0),
          varianceQty: Number(l.variance_qty ?? 0),
        })),
      })),
    };
  }

  async createTransfer(meta: RequestActorMeta, input: {
    sourceWarehouseId: number;
    destinationWarehouseId: number;
    notes?: string | null;
    lines: Array<{
      inventoryItemId: number;
      sourceLocationId?: number | null;
      destinationLocationId?: number | null;
      batchId?: number | null;
      requestedQty: number;
      unitId?: number;
    }>;
  }) {
    if (input.sourceWarehouseId === input.destinationWarehouseId) {
      throw new AppError('Source and destination warehouses must be different.', 422, 'SAME_WAREHOUSE_TRANSFER');
    }
    const scope = await getActorWarehouseScope(meta.actor);
    assertWarehouseInScope(scope, input.sourceWarehouseId);

    const transferId = await withTransaction(async (conn) => {
      const transferNumber = await allocateNextDocumentNumber(conn, 'stock_transfer');
      const [hdr] = await conn.execute<ResultSetHeader>(
        `INSERT INTO stock_transfers (transfer_number, source_warehouse_id, destination_warehouse_id, status, requested_by, notes)
         VALUES (?, ?, ?, 'pending_approval', ?, ?)`,
        [transferNumber, input.sourceWarehouseId, input.destinationWarehouseId, meta.actor.user.id, input.notes ?? null],
      );
      const id = Number(hdr.insertId);
      for (const l of input.lines) {
        const [itemRows] = await conn.execute<RowDataPacket[]>(
          `SELECT unit_id FROM inventory_items WHERE id = ? AND deleted_at IS NULL`,
          [l.inventoryItemId],
        );
        if (!itemRows[0]) throw new AppError('Inventory item not found.', 404, 'ITEM_NOT_FOUND');
        await conn.execute(
          `INSERT INTO stock_transfer_items (
             stock_transfer_id, inventory_item_id, source_location_id, destination_location_id,
             batch_id, requested_qty, unit_id
           ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            id,
            l.inventoryItemId,
            l.sourceLocationId ?? null,
            l.destinationLocationId ?? null,
            l.batchId ?? null,
            l.requestedQty,
            l.unitId ?? Number(itemRows[0].unit_id),
          ],
        );
      }

      await inventoryRepository.writeAuditLogTx(conn, {
        actorUserId: meta.actor.user.id,
        actionType: 'stock_transfer_created',
        entityType: 'stock_transfers',
        entityId: id,
        summary: `Created stock transfer ${transferNumber}`,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      return id;
    });

    return { transferId, status: 'pending_approval' };
  }

  async dispatchTransfer(meta: RequestActorMeta, transferId: number) {
    return withDeadlockRetry(() =>
      withTransaction(async (conn) => {
        const [rows] = await conn.execute<RowDataPacket[]>(
          `SELECT * FROM stock_transfers WHERE id = ? FOR UPDATE`,
          [transferId],
        );
        const trf = rows[0];
        if (!trf) throw new AppError('Stock transfer not found.', 404, 'TRANSFER_NOT_FOUND');
        if (trf.status !== 'pending_approval' && trf.status !== 'approved' && trf.status !== 'draft') {
          throw new AppError(`Transfer is already ${trf.status}.`, 409, 'INVALID_STATE');
        }

        const [lines] = await conn.execute<RowDataPacket[]>(
          `SELECT * FROM stock_transfer_items WHERE stock_transfer_id = ?`,
          [transferId],
        );

        for (const l of lines) {
          const postedOut = await postStockTransactionTx(conn, {
            idempotencyKey: `trf-out:${transferId}:${l.id}`,
            inventoryItemId: Number(l.inventory_item_id),
            warehouseId: Number(trf.source_warehouse_id),
            locationId: l.source_location_id ? Number(l.source_location_id) : null,
            batchId: l.batch_id ? Number(l.batch_id) : null,
            transactionReason: 'transfer_out',
            quantity: Number(l.requested_qty),
            referenceType: 'stock_transfer',
            referenceId: transferId,
            notes: `Dispatched transfer ${String(trf.transfer_number)}`,
            actorUserId: meta.actor.user.id,
          });

          // Track in-transit quantity on destination warehouse
          await conn.execute(
            `INSERT INTO stock_balances (inventory_item_id, warehouse_id, quantity_on_hand, quantity_in_transit)
             VALUES (?, ?, 0, ?)
             ON DUPLICATE KEY UPDATE quantity_in_transit = quantity_in_transit + VALUES(quantity_in_transit)`,
            [Number(l.inventory_item_id), Number(trf.destination_warehouse_id), Number(l.requested_qty)],
          );

          await conn.execute(
            `UPDATE stock_transfer_items
             SET dispatched_qty = ?, unit_cost_snapshot = ?, out_movement_id = ?
             WHERE id = ?`,
            [Number(l.requested_qty), postedOut.unitCostApplied, postedOut.movementId, Number(l.id)],
          );
        }

        await conn.execute(
          `UPDATE stock_transfers
           SET status = 'in_transit', approved_by = ?, approved_at = NOW(), dispatched_by = ?, dispatched_at = NOW()
           WHERE id = ?`,
          [meta.actor.user.id, meta.actor.user.id, transferId],
        );

        await inventoryRepository.writeAuditLogTx(conn, {
          actorUserId: meta.actor.user.id,
          actionType: 'stock_transfer_dispatched',
          entityType: 'stock_transfers',
          entityId: transferId,
          summary: `Dispatched transfer ${String(trf.transfer_number)}`,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        });

        return { transferId, status: 'in_transit' };
      }),
    );
  }

  async receiveTransfer(
    meta: RequestActorMeta,
    transferId: number,
    input: {
      notes?: string | null;
      lines: Array<{ transferItemId: number; receivedQty: number; destinationLocationId?: number | null }>;
    },
  ) {
    return withDeadlockRetry(() =>
      withTransaction(async (conn) => {
        const [rows] = await conn.execute<RowDataPacket[]>(
          `SELECT * FROM stock_transfers WHERE id = ? FOR UPDATE`,
          [transferId],
        );
        const trf = rows[0];
        if (!trf || trf.status !== 'in_transit') {
          throw new AppError('Transfer must be in_transit before receiving.', 409, 'INVALID_STATE');
        }
        const scope = await getActorWarehouseScope(meta.actor);
        assertWarehouseInScope(scope, Number(trf.destination_warehouse_id));

        const [trfLines] = await conn.execute<RowDataPacket[]>(
          `SELECT * FROM stock_transfer_items WHERE stock_transfer_id = ?`,
          [transferId],
        );
        const lineMap = new Map(trfLines.map((l) => [Number(l.id), l]));

        for (const l of input.lines) {
          const orig = lineMap.get(l.transferItemId);
          if (!orig) throw new AppError('Transfer line not found.', 404, 'TRANSFER_LINE_NOT_FOUND');
          const dispatched = Number(orig.dispatched_qty ?? orig.requested_qty);
          if (l.receivedQty > dispatched) {
            throw new AppError('Received quantity cannot exceed dispatched quantity.', 422, 'OVER_TRANSFER_RECEIPT');
          }

          await conn.execute(
            `UPDATE stock_balances SET quantity_in_transit = GREATEST(0, quantity_in_transit - ?)
             WHERE inventory_item_id = ? AND warehouse_id = ?`,
            [dispatched, Number(orig.inventory_item_id), Number(trf.destination_warehouse_id)],
          );

          let inMoveId: number | null = null;
          if (l.receivedQty > 0) {
            const postedIn = await postStockTransactionTx(conn, {
              idempotencyKey: `trf-in:${transferId}:${orig.id}`,
              inventoryItemId: Number(orig.inventory_item_id),
              warehouseId: Number(trf.destination_warehouse_id),
              locationId: l.destinationLocationId ?? (orig.destination_location_id ? Number(orig.destination_location_id) : null),
              batchId: orig.batch_id ? Number(orig.batch_id) : null,
              transactionReason: 'transfer_in',
              quantity: l.receivedQty,
              unitCostOverride: Number(orig.unit_cost_snapshot ?? 0),
              referenceType: 'stock_transfer',
              referenceId: transferId,
              notes: `Received transfer ${String(trf.transfer_number)}`,
              actorUserId: meta.actor.user.id,
            });
            inMoveId = postedIn.movementId;
          }

          const variance = Number(new Decimal(dispatched).minus(l.receivedQty).toFixed(4));
          await conn.execute(
            `UPDATE stock_transfer_items
             SET received_qty = ?, variance_qty = ?, destination_location_id = COALESCE(?, destination_location_id), in_movement_id = ?
             WHERE id = ?`,
            [l.receivedQty, variance, l.destinationLocationId ?? null, inMoveId, Number(orig.id)],
          );
        }

        await conn.execute(
          `UPDATE stock_transfers SET status = 'received', received_by = ?, received_at = NOW(), notes = COALESCE(?, notes) WHERE id = ?`,
          [meta.actor.user.id, input.notes ?? null, transferId],
        );

        await inventoryRepository.writeAuditLogTx(conn, {
          actorUserId: meta.actor.user.id,
          actionType: 'stock_transfer_received',
          entityType: 'stock_transfers',
          entityId: transferId,
          summary: `Received transfer ${String(trf.transfer_number)}`,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        });

        return { transferId, status: 'received' };
      }),
    );
  }

  async listAdjustments(actor: AuthContextData) {
    const canViewCosts = canActorViewInventoryCosts(actor);
    const scope = await getActorWarehouseScope(actor);
    const whCond = scope ? `AND sa.warehouse_id IN (${scope.map(() => '?').join(',')})` : '';
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT sa.*, ii.sku, ii.name_en, mu.unit_code, w.code AS warehouse_code,
              u1.full_name AS created_by_name, u2.full_name AS approved_by_name
       FROM stock_adjustments sa
       JOIN inventory_items ii ON ii.id = sa.inventory_item_id
       JOIN measurement_units mu ON mu.id = ii.unit_id
       JOIN warehouses w ON w.id = sa.warehouse_id
       LEFT JOIN users u1 ON u1.id = sa.created_by
       LEFT JOIN users u2 ON u2.id = sa.approved_by
       WHERE 1=1 ${whCond}
       ORDER BY sa.created_at DESC LIMIT 60`,
      scope ?? [],
    );

    return {
      canViewCosts,
      items: rows.map((r) => ({
        id: Number(r.id),
        adjustmentNumber: String(r.adjustment_number),
        inventoryItemId: Number(r.inventory_item_id),
        sku: String(r.sku),
        itemNameEn: String(r.name_en),
        unitCode: String(r.unit_code),
        warehouseCode: String(r.warehouse_code),
        adjustmentType: String(r.adjustment_type),
        quantityAdjusted: Number(r.quantity_adjusted),
        status: String(r.status),
        reason: String(r.reason),
        totalCostImpact: canViewCosts && r.total_cost_impact !== null ? Number(r.total_cost_impact) : null,
        createdByName: r.created_by_name ? String(r.created_by_name) : null,
        approvedByName: r.approved_by_name ? String(r.approved_by_name) : null,
        createdAt: new Date(r.created_at).toISOString(),
      })),
    };
  }

  async createAdjustment(meta: RequestActorMeta, input: {
    inventoryItemId: number;
    warehouseId: number;
    locationId?: number | null;
    batchId?: number | null;
    adjustmentType: 'positive' | 'negative' | 'damage' | 'expiry_writeoff' | 'conversion_fix';
    quantityAdjusted: number;
    reason: string;
  }) {
    const scope = await getActorWarehouseScope(meta.actor);
    assertWarehouseInScope(scope, input.warehouseId);

    const adjId = await withTransaction(async (conn) => {
      const num = await allocateNextDocumentNumber(conn, 'stock_adjustment');
      const [res] = await conn.execute<ResultSetHeader>(
        `INSERT INTO stock_adjustments (
           adjustment_number, inventory_item_id, warehouse_id, adjustment_type, location_id, batch_id,
           quantity_adjusted, reason, status, created_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending_approval', ?)`,
        [
          num,
          input.inventoryItemId,
          input.warehouseId,
          input.adjustmentType,
          input.locationId ?? null,
          input.batchId ?? null,
          input.quantityAdjusted,
          input.reason,
          meta.actor.user.id,
        ],
      );
      await inventoryRepository.writeAuditLogTx(conn, {
        actorUserId: meta.actor.user.id,
        actionType: 'stock_adjustment_requested',
        entityType: 'stock_adjustments',
        entityId: Number(res.insertId),
        summary: `Requested ${input.adjustmentType} stock adjustment ${num}`,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
      return Number(res.insertId);
    });
    return { adjustmentId: adjId, status: 'pending_approval' };
  }

  async approveAdjustment(meta: RequestActorMeta, adjustmentId: number) {
    return withDeadlockRetry(() =>
      withTransaction(async (conn) => {
        const [rows] = await conn.execute<RowDataPacket[]>(
          `SELECT * FROM stock_adjustments WHERE id = ? FOR UPDATE`,
          [adjustmentId],
        );
        const adj = rows[0];
        if (!adj || adj.status !== 'pending_approval') {
          throw new AppError('Pending adjustment not found.', 404, 'ADJUSTMENT_NOT_FOUND');
        }
        if (
          Number(adj.created_by) === meta.actor.user.id &&
          !meta.actor.roles.includes('super_admin')
        ) {
          throw new AppError(
            'Dual-control policy prevents approving a stock adjustment you submitted.',
            403,
            'SELF_APPROVAL_BLOCKED',
          );
        }

        const reasonMap: Record<string, Parameters<typeof postStockTransactionTx>[1]['transactionReason']> = {
          positive: 'adjustment_positive',
          negative: 'adjustment_negative',
          damage: 'quarantine_disposal',
          expiry_writeoff: 'quarantine_disposal',
          conversion_fix: 'adjustment_negative',
        };

        const posted = await postStockTransactionTx(conn, {
          idempotencyKey: `stock-adj:${adjustmentId}`,
          inventoryItemId: Number(adj.inventory_item_id),
          warehouseId: Number(adj.warehouse_id),
          locationId: adj.location_id ? Number(adj.location_id) : null,
          batchId: adj.batch_id ? Number(adj.batch_id) : null,
          transactionReason: reasonMap[String(adj.adjustment_type)] ?? 'adjustment_out',
          quantity: Number(adj.quantity_adjusted),
          referenceType: 'stock_adjustment',
          referenceId: adjustmentId,
          notes: `Adjustment ${String(adj.adjustment_number)}: ${String(adj.reason)}`,
          actorUserId: meta.actor.user.id,
        });

        await conn.execute(
          `UPDATE stock_adjustments
           SET status = 'posted', approved_by = ?, approved_at = NOW(),
               unit_cost_snapshot = ?, total_cost_impact = ?, stock_movement_id = ?
           WHERE id = ?`,
          [
            meta.actor.user.id,
            posted.unitCostApplied,
            posted.totalCost,
            posted.movementId,
            adjustmentId,
          ],
        );

        let adjGlStatus: string = 'ignored';
        const adjCostVal = roundMoney(Math.abs(Number(posted.totalCost ?? 0)));
        if (adjCostVal > 0) {
          const isPositive = String(adj.adjustment_type) === 'positive';
          const evt = await postAccountingEventTx(conn, {
            eventKey: 'inventory_adjustment_posted',
            idempotencyKey: `stock-adj:${adjustmentId}`,
            sourceModule: 'inventory_management',
            sourceType: 'stock_adjustment',
            sourceId: adjustmentId,
            eventDate: toIsoDate(new Date()),
            amount: adjCostVal,
            voucherType: 'journal',
            referenceNumber: String(adj.adjustment_number),
            description: `Stock Adjustment ${String(adj.adjustment_number)} (${String(adj.adjustment_type)})`,
            payload: { adjustmentId, adjustmentType: String(adj.adjustment_type), amount: adjCostVal },
            actorUserId: meta.actor.user.id,
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
            linesBuilder: (mapping) =>
              isPositive
                ? [
                    {
                      accountId: Number(mapping.credit_account_id),
                      debitAmount: adjCostVal,
                      creditAmount: 0,
                      memo: `Positive stock adjustment — ${String(adj.adjustment_number)}`,
                    },
                    {
                      accountId: Number(mapping.debit_account_id),
                      debitAmount: 0,
                      creditAmount: adjCostVal,
                      memo: `Inventory adjustment gain — ${String(adj.adjustment_number)}`,
                    },
                  ]
                : [
                    {
                      accountId: Number(mapping.debit_account_id),
                      debitAmount: adjCostVal,
                      creditAmount: 0,
                      memo: `Inventory shrinkage / write-off — ${String(adj.adjustment_number)}`,
                    },
                    {
                      accountId: Number(mapping.credit_account_id),
                      debitAmount: 0,
                      creditAmount: adjCostVal,
                      memo: `Inventory reduction — ${String(adj.adjustment_number)}`,
                    },
                  ],
          });
          adjGlStatus = evt.status;
        }

        await inventoryRepository.writeAuditLogTx(conn, {
          actorUserId: meta.actor.user.id,
          actionType: 'stock_adjustment_posted',
          entityType: 'stock_adjustments',
          entityId: adjustmentId,
          summary: `Approved and posted adjustment ${String(adj.adjustment_number)} (GL: ${adjGlStatus})`,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        });

        return {
          adjustmentId,
          status: 'posted',
          movementId: posted.movementId,
          accountingStatus: adjGlStatus,
        };
      }),
    );
  }

  async rejectAdjustment(meta: RequestActorMeta, adjustmentId: number, reason: string) {
    await executeStatement(
      `UPDATE stock_adjustments
       SET status = 'rejected', rejected_by = ?, rejection_reason = ?
       WHERE id = ? AND status = 'pending_approval'`,
      [meta.actor.user.id, reason, adjustmentId],
    );
    return { adjustmentId, status: 'rejected' };
  }

  async listStockCounts(actor: AuthContextData) {
    const canViewCosts = canActorViewInventoryCosts(actor);
    const scope = await getActorWarehouseScope(actor);
    const whCond = scope ? `AND sc.warehouse_id IN (${scope.map(() => '?').join(',')})` : '';
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT sc.*, w.code AS warehouse_code, w.name AS warehouse_name, u.full_name AS counted_by_name
       FROM stock_counts sc
       JOIN warehouses w ON w.id = sc.warehouse_id
       LEFT JOIN users u ON u.id = sc.counted_by
       WHERE 1=1 ${whCond}
       ORDER BY sc.created_at DESC LIMIT 40`,
      scope ?? [],
    );

    const ids = rows.map((r) => Number(r.id));
    const linesMap = new Map<number, RowDataPacket[]>();
    if (ids.length > 0) {
      const lineRows = await queryRows<RowDataPacket[]>(
        `SELECT sci.*, ii.sku, ii.name_en, mu.unit_code
         FROM stock_count_items sci
         JOIN inventory_items ii ON ii.id = sci.inventory_item_id
         JOIN measurement_units mu ON mu.id = ii.unit_id
         WHERE sci.stock_count_id IN (${ids.map(() => '?').join(',')})`,
        ids,
      );
      for (const l of lineRows) {
        const arr = linesMap.get(Number(l.stock_count_id)) ?? [];
        arr.push(l);
        linesMap.set(Number(l.stock_count_id), arr);
      }
    }

    return {
      canViewCosts,
      items: rows.map((r) => {
        const hideSystem = Boolean(r.blind_count) && (r.status === 'planned' || r.status === 'in_progress');
        return {
          id: Number(r.id),
          countNumber: String(r.count_number),
          warehouseId: Number(r.warehouse_id),
          warehouseCode: String(r.warehouse_code),
          warehouseName: String(r.warehouse_name),
          countType: String(r.count_type),
          status: String(r.status),
          blindCount: Boolean(r.blind_count),
          countedByName: r.counted_by_name ? String(r.counted_by_name) : null,
          createdAt: new Date(r.created_at).toISOString(),
          lines: (linesMap.get(Number(r.id)) ?? []).map((l) => ({
            id: Number(l.id),
            inventoryItemId: Number(l.inventory_item_id),
            sku: String(l.sku),
            itemNameEn: String(l.name_en),
            unitCode: String(l.unit_code),
            systemQuantity: hideSystem ? null : Number(l.system_quantity),
            countedQuantity: l.counted_quantity !== null ? Number(l.counted_quantity) : null,
            varianceQuantity: hideSystem ? null : Number(l.variance_quantity),
            varianceValue: !hideSystem && canViewCosts ? Number(l.variance_value) : null,
          })),
        };
      }),
    };
  }

  async createStockCount(meta: RequestActorMeta, input: {
    warehouseId: number;
    countType: 'full' | 'cycle' | 'category' | 'spot';
    blindCount: boolean;
    notes?: string | null;
    itemIds?: number[];
  }) {
    const scope = await getActorWarehouseScope(meta.actor);
    assertWarehouseInScope(scope, input.warehouseId);

    const countId = await withTransaction(async (conn) => {
      const countNumber = await allocateNextDocumentNumber(conn, 'stock_count');
      const [hdr] = await conn.execute<ResultSetHeader>(
        `INSERT INTO stock_counts (count_number, warehouse_id, count_type, status, blind_count, notes, counted_by)
         VALUES (?, ?, ?, 'in_progress', ?, ?, ?)`,
        [countNumber, input.warehouseId, input.countType, input.blindCount ? 1 : 0, input.notes ?? null, meta.actor.user.id],
      );
      const id = Number(hdr.insertId);

      const itemCond =
        input.itemIds && input.itemIds.length > 0
          ? `AND ii.id IN (${input.itemIds.map(() => '?').join(',')})`
          : '';
      const [items] = await conn.query<RowDataPacket[]>(
        `SELECT ii.id, ii.average_unit_cost, COALESCE(sb.quantity_on_hand, 0) AS sys_qty
         FROM inventory_items ii
         LEFT JOIN stock_balances sb ON sb.inventory_item_id = ii.id AND sb.warehouse_id = ?
         WHERE ii.deleted_at IS NULL AND ii.archived_at IS NULL
           AND ii.item_classification NOT IN ('non_stock_service', 'outsourced_service')
           ${itemCond}
         LIMIT 250`,
        [input.warehouseId, ...(input.itemIds ?? [])],
      );
      if (items.length === 0) {
        throw new AppError('No eligible inventory items found for stock count.', 422, 'NO_ITEMS_FOR_COUNT');
      }
      for (const it of items) {
        await conn.execute(
          `INSERT INTO stock_count_items (stock_count_id, inventory_item_id, system_quantity, unit_cost_snapshot)
           VALUES (?, ?, ?, ?)`,
          [id, Number(it.id), Number(it.sys_qty), Number(it.average_unit_cost ?? 0)],
        );
      }

      await inventoryRepository.writeAuditLogTx(conn, {
        actorUserId: meta.actor.user.id,
        actionType: 'stock_count_started',
        entityType: 'stock_counts',
        entityId: id,
        summary: `Started ${input.countType} stock count ${countNumber} (${items.length} items)`,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      return id;
    });

    return { stockCountId: countId, status: 'in_progress' };
  }

  async submitStockCount(
    meta: RequestActorMeta,
    stockCountId: number,
    input: { items: Array<{ countItemId: number; countedQuantity: number; notes?: string | null }> },
  ) {
    return withTransaction(async (conn) => {
      const [rows] = await conn.execute<RowDataPacket[]>(
        `SELECT * FROM stock_counts WHERE id = ? FOR UPDATE`,
        [stockCountId],
      );
      if (!rows[0]) throw new AppError('Stock count not found.', 404, 'STOCK_COUNT_NOT_FOUND');

      for (const item of input.items) {
        const [ciRows] = await conn.execute<RowDataPacket[]>(
          `SELECT system_quantity, unit_cost_snapshot FROM stock_count_items WHERE id = ? AND stock_count_id = ?`,
          [item.countItemId, stockCountId],
        );
        const ci = ciRows[0];
        if (!ci) continue;
        const variance = new Decimal(item.countedQuantity).minus(Number(ci.system_quantity));
        const val = variance.mul(Number(ci.unit_cost_snapshot ?? 0));
        await conn.execute(
          `UPDATE stock_count_items
           SET counted_quantity = ?, variance_quantity = ?, variance_value = ?, notes = COALESCE(?, notes)
           WHERE id = ?`,
          [item.countedQuantity, Number(variance.toFixed(4)), Number(val.toFixed(2)), item.notes ?? null, item.countItemId],
        );
      }

      await conn.execute(
        `UPDATE stock_counts SET status = 'pending_approval', counted_by = ? WHERE id = ?`,
        [meta.actor.user.id, stockCountId],
      );

      return { stockCountId, status: 'pending_approval' };
    });
  }

  async approveAndPostStockCount(meta: RequestActorMeta, stockCountId: number) {
    return withDeadlockRetry(() =>
      withTransaction(async (conn) => {
        const [rows] = await conn.execute<RowDataPacket[]>(
          `SELECT * FROM stock_counts WHERE id = ? FOR UPDATE`,
          [stockCountId],
        );
        const cnt = rows[0];
        if (!cnt || cnt.status !== 'pending_approval') {
          throw new AppError('Stock count must be pending approval before posting.', 409, 'INVALID_STATE');
        }

        const [lines] = await conn.execute<RowDataPacket[]>(
          `SELECT * FROM stock_count_items WHERE stock_count_id = ?`,
          [stockCountId],
        );

        const varianceRows = lines.map((l) =>
          computeStockCountVariance({
            systemQty: Number(l.system_quantity),
            countedQty: Number(l.counted_quantity ?? l.system_quantity),
            unitCost: Number(l.unit_cost_snapshot ?? 0),
          }),
        );
        const summary = {
          varianceItemsCount: varianceRows.filter((v) => v.direction !== 'matched').length,
          netVarianceValue: Number(
            varianceRows.reduce((acc, v) => acc.plus(v.varianceValue), new Decimal(0)).toFixed(2),
          ),
        };

        for (const l of lines) {
          const variance = Number(l.variance_quantity ?? 0);
          if (Math.abs(variance) < 0.0001) continue;
          const reason = variance > 0 ? 'stock_count_gain' : 'stock_count_loss';
          const posted = await postStockTransactionTx(conn, {
            idempotencyKey: `stock-cnt:${stockCountId}:${l.id}`,
            inventoryItemId: Number(l.inventory_item_id),
            warehouseId: Number(cnt.warehouse_id),
            locationId: l.location_id ? Number(l.location_id) : null,
            batchId: l.batch_id ? Number(l.batch_id) : null,
            transactionReason: reason,
            quantity: Math.abs(variance),
            referenceType: 'stock_count',
            referenceId: stockCountId,
            notes: `Physical count variance (${String(cnt.count_number)})`,
            actorUserId: meta.actor.user.id,
          });
          const adjNum = await allocateNextDocumentNumber(conn, 'stock_adjustment');
          const [adjRes] = await conn.execute<ResultSetHeader>(
            `INSERT INTO stock_adjustments (
               adjustment_number, inventory_item_id, warehouse_id, adjustment_type,
               quantity_adjusted, reason, status, unit_cost_snapshot, total_cost_impact,
               stock_movement_id, approved_by, approved_at, created_by
             ) VALUES (?, ?, ?, 'stock_count_variance', ?, ?, 'posted', ?, ?, ?, ?, NOW(), ?)`,
            [
              adjNum,
              Number(l.inventory_item_id),
              Number(cnt.warehouse_id),
              Math.abs(variance),
              `Variance from ${String(cnt.count_number)}`,
              posted.unitCostApplied,
              posted.totalCost,
              posted.movementId,
              meta.actor.user.id,
              Number(cnt.counted_by ?? meta.actor.user.id),
            ],
          );
          await conn.execute(
            `UPDATE stock_count_items SET stock_adjustment_id = ? WHERE id = ?`,
            [Number(adjRes.insertId), Number(l.id)],
          );
        }

        await conn.execute(
          `UPDATE stock_counts SET status = 'posted', approved_by = ?, approved_at = NOW(), posted_at = NOW() WHERE id = ?`,
          [meta.actor.user.id, stockCountId],
        );

        await inventoryRepository.writeAuditLogTx(conn, {
          actorUserId: meta.actor.user.id,
          actionType: 'stock_count_posted',
          entityType: 'stock_counts',
          entityId: stockCountId,
          summary: `Posted physical count ${String(cnt.count_number)} (${summary.varianceItemsCount} variances)`,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        });

        return { stockCountId, status: 'posted', summary };
      }),
    );
  }

  async listQuarantineRecords(actor: AuthContextData) {
    const scope = await getActorWarehouseScope(actor);
    const whCond = scope ? `AND qr.warehouse_id IN (${scope.map(() => '?').join(',')})` : '';
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT qr.*, ii.sku, ii.name_en, mu.unit_code, w.code AS warehouse_code, ib.batch_number
       FROM quarantine_records qr
       JOIN inventory_items ii ON ii.id = qr.inventory_item_id
       JOIN measurement_units mu ON mu.id = ii.unit_id
       JOIN warehouses w ON w.id = qr.warehouse_id
       LEFT JOIN inventory_batches ib ON ib.id = qr.batch_id
       WHERE 1=1 ${whCond}
       ORDER BY qr.created_at DESC LIMIT 60`,
      scope ?? [],
    );
    return {
      items: rows.map((r) => ({
        id: Number(r.id),
        quarantineNumber: String(r.quarantine_number),
        inventoryItemId: Number(r.inventory_item_id),
        sku: String(r.sku),
        itemNameEn: String(r.name_en),
        unitCode: String(r.unit_code),
        warehouseId: Number(r.warehouse_id),
        warehouseCode: String(r.warehouse_code),
        batchNumber: r.batch_number ? String(r.batch_number) : null,
        sourceType: String(r.source_type),
        quantity: Number(r.quantity),
        remainingQuarantinedQty: Number(r.remaining_quarantined_qty),
        reason: String(r.reason),
        status: String(r.status),
        dispositionNotes: r.disposition_notes ? String(r.disposition_notes) : null,
        createdAt: new Date(r.created_at).toISOString(),
      })),
    };
  }

  async resolveQuarantine(
    meta: RequestActorMeta,
    quarantineId: number,
    input: {
      action: 'release_to_usable' | 'dispose_wastage' | 'prepare_supplier_return';
      quantity: number;
      dispositionNotes: string;
    },
  ) {
    return withTransaction(async (conn) => {
      const [rows] = await conn.execute<RowDataPacket[]>(
        `SELECT qr.*, ii.average_unit_cost FROM quarantine_records qr
         JOIN inventory_items ii ON ii.id = qr.inventory_item_id
         WHERE qr.id = ? FOR UPDATE`,
        [quarantineId],
      );
      const q = rows[0];
      if (!q) throw new AppError('Quarantine record not found.', 404, 'QUARANTINE_NOT_FOUND');
      const rem = Number(q.remaining_quarantined_qty);
      if (input.quantity > rem) {
        throw new AppError(`Cannot resolve ${input.quantity}; only ${rem} remaining.`, 422, 'QTY_EXCEEDS_QUARANTINE');
      }

      const nextRem = Number(new Decimal(rem).minus(input.quantity).toFixed(4));
      await conn.execute(
        `UPDATE stock_balances SET quantity_quarantined = GREATEST(0, quantity_quarantined - ?)
         WHERE inventory_item_id = ? AND warehouse_id = ?`,
        [input.quantity, Number(q.inventory_item_id), Number(q.warehouse_id)],
      );

      if (input.action === 'release_to_usable') {
        await postStockTransactionTx(conn, {
          idempotencyKey: `quar-release:${quarantineId}:${Date.now()}`,
          inventoryItemId: Number(q.inventory_item_id),
          warehouseId: Number(q.warehouse_id),
          locationId: q.location_id ? Number(q.location_id) : null,
          batchId: q.batch_id ? Number(q.batch_id) : null,
          transactionReason: 'quarantine_release',
          quantity: input.quantity,
          unitCostOverride: Number(q.average_unit_cost ?? 0),
          referenceType: 'quarantine_record',
          referenceId: quarantineId,
          notes: `Released from quarantine ${String(q.quarantine_number)}: ${input.dispositionNotes}`,
          actorUserId: meta.actor.user.id,
        });
      }

      const finalStatus =
        nextRem > 0
          ? 'partially_resolved'
          : input.action === 'release_to_usable'
            ? 'released'
            : input.action === 'dispose_wastage'
              ? 'disposed'
              : 'returned_to_supplier';

      await conn.execute(
        `UPDATE quarantine_records
         SET remaining_quarantined_qty = ?, status = ?, disposition_notes = ?, resolved_by = ?, resolved_at = NOW()
         WHERE id = ?`,
        [nextRem, finalStatus, input.dispositionNotes, meta.actor.user.id, quarantineId],
      );

      await inventoryRepository.writeAuditLogTx(conn, {
        actorUserId: meta.actor.user.id,
        actionType: 'quarantine_resolved',
        entityType: 'quarantine_records',
        entityId: quarantineId,
        summary: `Resolved ${String(q.quarantine_number)} (${input.action}, qty ${input.quantity})`,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      return { quarantineId, status: finalStatus, remainingQuarantinedQty: nextRem };
    });
  }

  async uploadDocument(
    meta: RequestActorMeta,
    params: {
      entityType: 'inventory_item' | 'supplier' | 'purchase_order' | 'goods_receipt' | 'supplier_invoice' | 'purchase_return' | 'stock_adjustment' | 'quarantine';
      entityId: number;
      documentType: string;
      notes?: string;
      file: Express.Multer.File;
    },
  ) {
    const saved = await savePrivateInventoryDocument({
      entityType: params.entityType,
      entityId: params.entityId,
      buffer: params.file.buffer,
      declaredMime: params.file.mimetype,
      originalFilename: params.file.originalname,
    });

    const res = await executeStatement(
      `INSERT INTO inventory_documents (
         document_uuid, entity_type, entity_id, document_type, original_filename,
         stored_filename, relative_path, mime_type, file_size_bytes, sha256_hash, notes, uploaded_by
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        saved.documentUuid,
        params.entityType,
        params.entityId,
        params.documentType.slice(0, 80),
        saved.originalFilename,
        saved.storedFilename,
        saved.relativePath,
        saved.mimeType,
        saved.fileSizeBytes,
        saved.sha256Hash,
        params.notes ?? null,
        meta.actor.user.id,
      ],
    );

    return {
      id: Number(res.insertId),
      documentUuid: saved.documentUuid,
      originalFilename: saved.originalFilename,
      mimeType: saved.mimeType,
      fileSizeBytes: saved.fileSizeBytes,
    };
  }

  async downloadDocument(documentUuid: string) {
    const [row] = await queryRows<RowDataPacket[]>(
      `SELECT * FROM inventory_documents WHERE document_uuid = ? AND is_archived = 0 LIMIT 1`,
      [documentUuid],
    );
    if (!row) throw new AppError('Document not found.', 404, 'DOCUMENT_NOT_FOUND');
    const buffer = await readPrivateInventoryDocument(String(row.relative_path));
    return {
      buffer,
      mimeType: String(row.mime_type),
      originalFilename: String(row.original_filename),
    };
  }

  async exportItems(actor: AuthContextData, format: 'csv' | 'xlsx') {
    const canViewCosts = canActorViewInventoryCosts(actor);
    const data = await inventoryRepository.listItems(actor, {
      stockStatus: 'all',
      includeArchived: false,
      page: 1,
      limit: 100,
    });

    const headers = [
      'item_code',
      'sku',
      'barcode',
      'name_en',
      'name_bn',
      'classification',
      'category',
      'unit',
      'gsm',
      'dimensions',
      'on_hand',
      'reserved',
      'available',
      'reorder_level',
      ...(canViewCosts ? ['average_unit_cost', 'total_valuation'] : []),
    ];

    const rows = data.items.map((it) => [
      it.itemCode ?? '',
      it.sku,
      it.barcode ?? '',
      it.nameEn,
      it.nameBn,
      it.itemClassification,
      it.categoryNameEn,
      it.unitCode,
      it.gsm ?? '',
      it.dimensionsText ?? '',
      it.stock.onHand,
      it.stock.reserved,
      it.stock.available,
      it.reorderLevel,
      ...(canViewCosts ? [it.averageUnitCost ?? 0, it.totalValuation ?? 0] : []),
    ]);

    if (format === 'xlsx') {
      return {
        buffer: buildSingleSheetXlsx({ sheetName: 'Inventory Items', headers, rows }),
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        filename: 'colorlab-inventory-items.xlsx',
      };
    }

    return {
      buffer: buildUtf8BomCsv(headers, rows),
      mimeType: 'text/csv; charset=utf-8',
      filename: 'colorlab-inventory-items.csv',
    };
  }

  async downloadImportTemplate(format: 'csv' | 'xlsx') {
    const headers = [
      'sku',
      'name_en',
      'name_bn',
      'category_code',
      'unit_code',
      'item_classification',
      'gsm',
      'dimensions_text',
      'reorder_level',
      'safety_stock',
      'track_batches',
    ];
    if (format === 'xlsx') {
      return {
        buffer: buildSingleSheetXlsx({ sheetName: 'Inventory Import Template', headers, rows: [] }),
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        filename: 'colorlab-inventory-import-template.xlsx',
      };
    }
    return {
      buffer: buildUtf8BomCsv(headers, []),
      mimeType: 'text/csv; charset=utf-8',
      filename: 'colorlab-inventory-import-template.csv',
    };
  }

  async importItems(meta: RequestActorMeta, file: Express.Multer.File) {
    const ext = file.originalname.toLowerCase();
    const parsed = ext.endsWith('.xlsx')
      ? parseXlsxRows(file.buffer, env.INVENTORY_IMPORT_MAX_ROWS)
      : parseCsvRows(file.buffer, env.INVENTORY_IMPORT_MAX_ROWS);

    if (parsed.rows.length === 0) {
      throw new AppError('Import file contains no data rows.', 422, 'EMPTY_IMPORT_FILE');
    }

    const cats = await queryRows<RowDataPacket[]>(`SELECT id, code FROM inventory_categories`);
    const units = await queryRows<RowDataPacket[]>(`SELECT id, unit_code FROM measurement_units`);
    const catMap = new Map(cats.map((c) => [String(c.code).toLowerCase(), Number(c.id)]));
    const unitMap = new Map(units.map((u) => [String(u.unit_code).toLowerCase(), Number(u.id)]));

    const errors: Array<{ row: number; error: string }> = [];
    let createdCount = 0;

    for (let i = 0; i < parsed.rows.length; i++) {
      const r = parsed.rows[i];
      const sku = (r.sku || '').trim();
      const nameEn = (r.name_en || '').trim();
      const nameBn = (r.name_bn || nameEn).trim();
      const catId = catMap.get((r.category_code || '').toLowerCase());
      const unitId = unitMap.get((r.unit_code || '').toLowerCase());

      if (!sku || !nameEn || !catId || !unitId) {
        errors.push({
          row: i + 2,
          error: 'Missing or invalid sku, name_en, category_code, or unit_code.',
        });
        continue;
      }

      try {
        await this.createItem(meta, {
          sku,
          nameEn,
          nameBn,
          inventoryCategoryId: catId,
          unitId,
          itemClassification: r.item_classification || 'raw_material',
          gsm: r.gsm ? Number(r.gsm) : null,
          dimensionsText: r.dimensions_text || null,
          reorderLevel: r.reorder_level ? Number(r.reorder_level) : 0,
          safetyStock: r.safety_stock ? Number(r.safety_stock) : 0,
          trackBatches: r.track_batches === '1' || r.track_batches?.toLowerCase() === 'true',
        });
        createdCount++;
      } catch (err) {
        errors.push({
          row: i + 2,
          error: err instanceof Error ? err.message : 'Insert failed (possibly duplicate SKU).',
        });
      }
    }

    return {
      totalRows: parsed.rows.length,
      createdCount,
      failedCount: errors.length,
      errors,
    };
  }

  async getReports(actor: AuthContextData) {
    const canViewCosts = canActorViewInventoryCosts(actor);
    const overview = await inventoryRepository.getOverview(actor);
    const scope = await getActorWarehouseScope(actor);
    const whCond = scope ? `AND sb.warehouse_id IN (${scope.map(() => '?').join(',')})` : '';
    const args: SqlParam[] = scope ?? [];

    const [byWarehouse, byCategory, expiringBatches, slowDeadRows, consumptionRows] =
      await Promise.all([
        queryRows<RowDataPacket[]>(
          `SELECT w.id, w.code, w.name, w.warehouse_type,
                  COUNT(DISTINCT CASE WHEN sb.quantity_on_hand > 0 THEN sb.inventory_item_id END) AS stocked_skus,
                  COALESCE(SUM(sb.quantity_on_hand), 0) AS on_hand,
                  COALESCE(SUM(sb.quantity_reserved), 0) AS reserved,
                  COALESCE(SUM(sb.valuation_amount), 0) AS valuation_amount
           FROM warehouses w
           LEFT JOIN stock_balances sb ON sb.warehouse_id = w.id ${whCond}
           WHERE w.is_archived = 0
           GROUP BY w.id, w.code, w.name, w.warehouse_type
           ORDER BY w.is_default DESC, w.name ASC`,
          args,
        ),
        queryRows<RowDataPacket[]>(
          `SELECT ic.id, ic.code, ic.name_en, ic.name_bn,
                  COUNT(DISTINCT ii.id) AS item_count,
                  COALESCE(SUM(sb.quantity_on_hand), 0) AS total_qty,
                  COALESCE(SUM(sb.valuation_amount), 0) AS total_valuation
           FROM inventory_categories ic
           LEFT JOIN inventory_items ii ON ii.inventory_category_id = ic.id AND ii.deleted_at IS NULL AND ii.archived_at IS NULL
           LEFT JOIN stock_balances sb ON sb.inventory_item_id = ii.id ${whCond}
           GROUP BY ic.id, ic.code, ic.name_en, ic.name_bn
           ORDER BY ic.sort_order ASC, ic.name_en ASC`,
          args,
        ),
        queryRows<RowDataPacket[]>(
          `SELECT ib.id, ib.batch_number, ib.expiry_date, ib.remaining_qty, ib.quality_status,
                  ii.sku, ii.name_en, mu.unit_code, w.code AS warehouse_code,
                  DATEDIFF(ib.expiry_date, CURDATE()) AS days_to_expiry
           FROM inventory_batches ib
           JOIN inventory_items ii ON ii.id = ib.inventory_item_id
           JOIN measurement_units mu ON mu.id = ii.unit_id
           JOIN warehouses w ON w.id = ib.warehouse_id
           WHERE ib.remaining_qty > 0 AND ib.expiry_date IS NOT NULL
           ORDER BY ib.expiry_date ASC LIMIT 40`,
        ),
        queryRows<RowDataPacket[]>(
          `SELECT ii.id, ii.sku, ii.name_en, w.code AS warehouse_code, sb.quantity_on_hand,
                  sb.valuation_amount, sb.last_movement_at,
                  DATEDIFF(NOW(), COALESCE(sb.last_movement_at, sb.updated_at)) AS idle_days
           FROM stock_balances sb
           JOIN inventory_items ii ON ii.id = sb.inventory_item_id
           JOIN warehouses w ON w.id = sb.warehouse_id
           WHERE sb.quantity_on_hand > 0
             AND DATEDIFF(NOW(), COALESCE(sb.last_movement_at, sb.updated_at)) >= 60
           ORDER BY idle_days DESC LIMIT 30`,
        ),
        queryRows<RowDataPacket[]>(
          `SELECT pmr.inventory_item_id, ii.sku, ii.name_en, pmr.measurement_unit_code,
                  COALESCE(SUM(pmr.issued_quantity), 0) AS total_issued,
                  COALESCE(SUM(pmr.wasted_quantity), 0) AS total_wasted
           FROM production_material_requirements pmr
           LEFT JOIN inventory_items ii ON ii.id = pmr.inventory_item_id
           WHERE pmr.issued_quantity > 0 OR pmr.wasted_quantity > 0
           GROUP BY pmr.inventory_item_id, ii.sku, ii.name_en, pmr.measurement_unit_code
           ORDER BY total_issued DESC LIMIT 30`,
        ),
      ]);

    return {
      canViewCosts,
      valuationMethod: overview.policy.valuationMethod,
      valuationConfigured: overview.policy.valuationMethod !== 'unconfigured',
      kpis: overview.kpis,
      warehouseSummary: byWarehouse.map((w) => ({
        warehouseId: Number(w.id),
        code: String(w.code),
        name: String(w.name),
        warehouseType: String(w.warehouse_type),
        stockedSkus: Number(w.stocked_skus ?? 0),
        onHand: Number(w.on_hand ?? 0),
        reserved: Number(w.reserved ?? 0),
        valuationAmount:
          canViewCosts && overview.policy.valuationMethod !== 'unconfigured'
            ? Number(w.valuation_amount ?? 0)
            : null,
      })),
      categoryValuation: byCategory.map((c) => ({
        categoryId: Number(c.id),
        code: String(c.code),
        nameEn: String(c.name_en),
        nameBn: String(c.name_bn),
        itemCount: Number(c.item_count ?? 0),
        totalQty: Number(c.total_qty ?? 0),
        totalValuation:
          canViewCosts && overview.policy.valuationMethod !== 'unconfigured'
            ? Number(c.total_valuation ?? 0)
            : null,
      })),
      expiringBatches: expiringBatches.map((b) => ({
        batchId: Number(b.id),
        batchNumber: String(b.batch_number),
        sku: String(b.sku),
        itemNameEn: String(b.name_en),
        warehouseCode: String(b.warehouse_code),
        remainingQty: Number(b.remaining_qty),
        unitCode: String(b.unit_code),
        expiryDate: String(b.expiry_date).slice(0, 10),
        daysToExpiry: Number(b.days_to_expiry),
      })),
      deadAndSlowStock: slowDeadRows.map((d) => ({
        inventoryItemId: Number(d.id),
        sku: String(d.sku),
        itemNameEn: String(d.name_en),
        warehouseCode: String(d.warehouse_code),
        onHand: Number(d.quantity_on_hand),
        idleDays: Number(d.idle_days ?? 0),
        valuationAmount: canViewCosts ? Number(d.valuation_amount ?? 0) : null,
      })),
      consumptionVsWastage: consumptionRows.map((r) => ({
        inventoryItemId: r.inventory_item_id ? Number(r.inventory_item_id) : null,
        sku: r.sku ? String(r.sku) : null,
        itemNameEn: r.item_name_en ? String(r.item_name_en) : 'Unlinked material',
        unitCode: String(r.measurement_unit_code),
        totalIssued: Number(r.total_issued ?? 0),
        totalWasted: Number(r.total_wasted ?? 0),
      })),
    };
  }

  async getPrintableStockSummaryHtml(actor: AuthContextData) {
    const reports = await this.getReports(actor);
    const items = await inventoryRepository.listItems(actor, {
      stockStatus: 'all',
      includeArchived: false,
      page: 1,
      limit: 100,
    });
    const rowsHtml = items.items
      .map(
        (it) => `<tr>
          <td>${escapeHtml(it.itemCode ?? it.sku)}</td>
          <td><strong>${escapeHtml(it.nameEn)}</strong><br><small>${escapeHtml(it.nameBn)}</small></td>
          <td>${escapeHtml(it.categoryNameEn)}</td>
          <td>${it.stock.onHand} ${escapeHtml(it.unitCode)}</td>
          <td>${it.stock.reserved}</td>
          <td>${it.stock.available}</td>
          <td>${it.reorderStatus}</td>
        </tr>`,
      )
      .join('');

    return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>ColorLab Printers - Inventory Stock Summary</title>
<style>
  body{font-family:Arial,sans-serif;color:#142B4A;margin:24px}
  h1{margin:0;font-size:20px} .meta{color:#475569;font-size:12px;margin:4px 0 16px}
  table{width:100%;border-collapse:collapse;font-size:12px}
  th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left}
  th{background:#142B4A;color:#fff}
  @media print{.no-print{display:none}}
</style></head>
<body>
  <div class="no-print" style="margin-bottom:12px"><button onclick="window.print()">Print Report</button></div>
  <h1>ColorLab Printers (কালারল্যাব প্রিন্টার্স) — Stock Summary</h1>
  <div class="meta">Laksam Bypass, Cumilla, Bangladesh • Phone: 01575820538 • Valuation Method: ${escapeHtml(
    reports.valuationMethod,
  )} • Active Items: ${reports.kpis.activeItems}</div>
  <table>
    <thead><tr><th>Code</th><th>Item (EN / বাংলা)</th><th>Category</th><th>On Hand</th><th>Reserved</th><th>Available</th><th>Status</th></tr></thead>
    <tbody>${rowsHtml || '<tr><td colspan="7">No active inventory items recorded yet.</td></tr>'}</tbody>
  </table>
</body></html>`;
  }
}

export const inventoryService = new InventoryService();
