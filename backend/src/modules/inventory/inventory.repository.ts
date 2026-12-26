import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { executeWithConnection, queryRows, type SqlParam } from '../../config/database.js';
import { redactSensitiveData } from '../../utils/password.js';
import type { AuthContextData } from '../auth/auth.types.js';
import { computeReorderStatus, computeStockAvailability } from './inventory.balances.js';

export function hasInvPermission(actor: AuthContextData, key: string): boolean {
  return actor.roles.includes('super_admin') || actor.permissions.includes(key);
}

export function canActorViewInventoryCosts(actor: AuthContextData): boolean {
  return (
    actor.roles.includes('super_admin') ||
    actor.permissions.includes('inventory.view_costs') ||
    actor.permissions.includes('reports.view_financial')
  );
}

export async function getActorWarehouseScope(actor: AuthContextData): Promise<number[] | null> {
  if (actor.roles.includes('super_admin') || actor.permissions.includes('inventory.manage_warehouses')) {
    return null; // Unrestricted across all active warehouses
  }
  const rows = await queryRows<RowDataPacket[]>(
    `SELECT warehouse_id FROM warehouse_staff_assignments WHERE user_id = ? AND can_view = 1`,
    [actor.user.id],
  );
  if (rows.length === 0) return null; // No per-warehouse restriction assigned -> role permissions apply
  return rows.map((r) => Number(r.warehouse_id));
}

export class InventoryRepository {
  async writeAuditLogTx(
    conn: PoolConnection,
    params: {
      actorUserId: number | null;
      moduleKey?: string;
      actionType: string;
      entityType: string;
      entityId: number | string;
      summary: string;
      oldValues?: unknown;
      newValues?: unknown;
      ipAddress: string;
      userAgent: string;
    },
  ): Promise<void> {
    await executeWithConnection(
      conn,
      `INSERT INTO system_audit_logs (
         actor_user_id, module_key, action_type, entity_type, entity_id,
         summary, old_values_json, new_values_json, ip_address, user_agent
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        params.actorUserId,
        params.moduleKey ?? 'inventory_management',
        params.actionType,
        params.entityType,
        String(params.entityId),
        params.summary.slice(0, 500),
        params.oldValues ? JSON.stringify(redactSensitiveData(params.oldValues)) : null,
        params.newValues ? JSON.stringify(redactSensitiveData(params.newValues)) : null,
        params.ipAddress,
        params.userAgent.slice(0, 500),
      ],
    );
  }

  async notifyWarehouseManagersTx(
    conn: PoolConnection,
    params: {
      eventKey: string;
      titleEn: string;
      titleBn: string;
      bodyEn: string;
      bodyBn: string;
      referenceType: string;
      referenceId: number;
    },
  ): Promise<void> {
    const [users] = await conn.query<RowDataPacket[]>(
      `SELECT DISTINCT u.id
       FROM users u
       JOIN role_user ru ON ru.user_id = u.id
       JOIN roles r ON r.id = ru.role_id
       WHERE u.status = 'active' AND u.deleted_at IS NULL
         AND r.role_key IN ('super_admin', 'admin', 'inventory_manager')
       LIMIT 10`,
    );
    for (const u of users) {
      await conn
        .execute(
          `INSERT INTO notifications (
             recipient_user_id, event_key, title_en, title_bn, body_en, body_bn, reference_type, reference_id
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            Number(u.id),
            params.eventKey,
            params.titleEn,
            params.titleBn,
            params.bodyEn,
            params.bodyBn,
            params.referenceType,
            params.referenceId,
          ],
        )
        .catch(() => undefined);
    }
  }

  async getOverview(actor: AuthContextData) {
    const canViewCosts = canActorViewInventoryCosts(actor);
    const scope = await getActorWarehouseScope(actor);
    const whCond = scope ? `AND sb.warehouse_id IN (${scope.map(() => '?').join(',')})` : '';
    const whArgs: SqlParam[] = scope ?? [];

    const [
      policyRows,
      [itemCounts],
      [balSummary],
      [openAlerts],
      [pendingDocs],
      lowStockRows,
      recentMovements,
    ] = await Promise.all([
      queryRows<RowDataPacket[]>(
        `SELECT setting_key, setting_value FROM settings
         WHERE setting_key IN ('inventory_valuation_method', 'allow_negative_stock', 'grn_over_receipt_tolerance_percent')`,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT
           COUNT(*) AS total_items,
           SUM(CASE WHEN is_active = 1 AND archived_at IS NULL THEN 1 ELSE 0 END) AS active_items,
           SUM(CASE WHEN item_classification = 'raw_material' AND archived_at IS NULL THEN 1 ELSE 0 END) AS raw_materials
         FROM inventory_items WHERE deleted_at IS NULL`,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT
           COALESCE(SUM(sb.quantity_on_hand), 0) AS total_on_hand,
           COALESCE(SUM(sb.quantity_reserved), 0) AS total_reserved,
           COALESCE(SUM(sb.quantity_quarantined), 0) AS total_quarantined,
           COALESCE(SUM(sb.quantity_in_transit), 0) AS total_in_transit,
           COALESCE(SUM(sb.valuation_amount), 0) AS total_valuation
         FROM stock_balances sb
         WHERE 1=1 ${whCond}`,
        whArgs,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT
           (SELECT COUNT(*) FROM quarantine_records WHERE status IN ('quarantined','partially_resolved')) AS open_quarantines,
           (SELECT COUNT(*) FROM inventory_batches WHERE quality_status = 'released' AND remaining_qty > 0 AND expiry_date IS NOT NULL AND expiry_date <= DATE_ADD(CURDATE(), INTERVAL 30 DAY)) AS expiring_batches,
           (SELECT COUNT(*) FROM production_material_requests WHERE status IN ('requested','pending_phase_11_inventory')) AS pending_prod_requests`,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT
           (SELECT COUNT(*) FROM opening_stocks WHERE status IN ('draft','pending_approval')) AS pending_opening_stocks,
           (SELECT COUNT(*) FROM stock_adjustments WHERE status = 'pending_approval') AS pending_adjustments,
           (SELECT COUNT(*) FROM stock_transfers WHERE status IN ('pending_approval','approved','in_transit')) AS active_transfers,
           (SELECT COUNT(*) FROM stock_counts WHERE status IN ('planned','in_progress','pending_approval')) AS open_counts`,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT ii.id, ii.item_code, ii.sku, ii.name_en, ii.name_bn, ii.reorder_level, ii.min_stock_level, ii.safety_stock,
                mu.unit_code,
                COALESCE(SUM(sb.quantity_on_hand), 0) AS total_on_hand,
                COALESCE(SUM(sb.quantity_reserved), 0) AS total_reserved,
                COALESCE(SUM(sb.quantity_damaged), 0) AS total_damaged
         FROM inventory_items ii
         JOIN measurement_units mu ON mu.id = ii.unit_id
         LEFT JOIN stock_balances sb ON sb.inventory_item_id = ii.id ${whCond}
         WHERE ii.deleted_at IS NULL AND ii.archived_at IS NULL AND ii.is_active = 1
           AND ii.item_classification NOT IN ('non_stock_service', 'outsourced_service')
         GROUP BY ii.id, ii.item_code, ii.sku, ii.name_en, ii.name_bn, ii.reorder_level, ii.min_stock_level, ii.safety_stock, mu.unit_code
         HAVING (COALESCE(SUM(sb.quantity_on_hand), 0) - COALESCE(SUM(sb.quantity_reserved), 0) - COALESCE(SUM(sb.quantity_damaged), 0)) <= GREATEST(ii.reorder_level, ii.min_stock_level)
            AND GREATEST(ii.reorder_level, ii.min_stock_level) > 0
         ORDER BY (COALESCE(SUM(sb.quantity_on_hand), 0) - COALESCE(SUM(sb.quantity_reserved), 0)) ASC
         LIMIT 15`,
        whArgs,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT sm.id, sm.movement_number, sm.movement_type_key, sm.transaction_reason, sm.direction,
                sm.quantity_delta, sm.unit_cost, sm.total_cost, sm.balance_after, sm.created_at,
                ii.sku, ii.name_en, ii.name_bn, w.code AS warehouse_code, w.name AS warehouse_name,
                mu.unit_code
         FROM stock_movements sm
         JOIN inventory_items ii ON ii.id = sm.inventory_item_id
         JOIN measurement_units mu ON mu.id = ii.unit_id
         JOIN warehouses w ON w.id = sm.warehouse_id
         WHERE 1=1 ${scope ? `AND sm.warehouse_id IN (${scope.map(() => '?').join(',')})` : ''}
         ORDER BY sm.created_at DESC, sm.id DESC
         LIMIT 15`,
        whArgs,
      ),
    ]);

    const pMap = new Map(policyRows.map((r) => [String(r.setting_key), String(r.setting_value ?? '')]));
    const valMethod = pMap.get('inventory_valuation_method');
    const valuationPolicy = valMethod === 'weighted_average' || valMethod === 'fifo' ? valMethod : 'unconfigured';

    return {
      policy: {
        valuationMethod: valuationPolicy,
        allowNegativeStock: pMap.get('allow_negative_stock') === '1',
        grnOverReceiptTolerancePercent: Number(pMap.get('grn_over_receipt_tolerance_percent') ?? 0) || 0,
      },
      canViewCosts,
      kpis: {
        totalItems: Number(itemCounts?.total_items ?? 0),
        activeItems: Number(itemCounts?.active_items ?? 0),
        rawMaterialsCount: Number(itemCounts?.raw_materials ?? 0),
        totalOnHandQty: Number(balSummary?.total_on_hand ?? 0),
        totalReservedQty: Number(balSummary?.total_reserved ?? 0),
        totalQuarantinedQty: Number(balSummary?.total_quarantined ?? 0),
        totalInTransitQty: Number(balSummary?.total_in_transit ?? 0),
        totalStockValuationBdt:
          canViewCosts && valuationPolicy !== 'unconfigured'
            ? Number(balSummary?.total_valuation ?? 0)
            : null,
        lowStockCount: lowStockRows.length,
        openQuarantines: Number(openAlerts?.open_quarantines ?? 0),
        expiringBatchesCount: Number(openAlerts?.expiring_batches ?? 0),
        pendingProductionMaterialRequests: Number(openAlerts?.pending_prod_requests ?? 0),
        pendingOpeningStocks: Number(pendingDocs?.pending_opening_stocks ?? 0),
        pendingAdjustments: Number(pendingDocs?.pending_adjustments ?? 0),
        activeTransfers: Number(pendingDocs?.active_transfers ?? 0),
        openStockCounts: Number(pendingDocs?.open_counts ?? 0),
      },
      lowStockItems: lowStockRows.map((r) => {
        const usable = Math.max(
          0,
          Number(r.total_on_hand ?? 0) - Number(r.total_reserved ?? 0) - Number(r.total_damaged ?? 0),
        );
        const alert = computeReorderStatus({
          usableAvailable: usable,
          reorderLevel: Number(r.reorder_level ?? 0),
          minStockLevel: Number(r.min_stock_level ?? 0),
          safetyStock: Number(r.safety_stock ?? 0),
        });
        return {
          id: Number(r.id),
          itemCode: r.item_code ? String(r.item_code) : null,
          sku: String(r.sku),
          nameEn: String(r.name_en),
          nameBn: String(r.name_bn),
          unitCode: String(r.unit_code),
          usableAvailable: usable,
          reorderLevel: Number(r.reorder_level ?? 0),
          status: alert.status,
          shortageToReorder: alert.shortageToReorder,
        };
      }),
      recentMovements: recentMovements.map((m) => ({
        id: Number(m.id),
        movementNumber: String(m.movement_number),
        movementTypeKey: String(m.movement_type_key),
        transactionReason: String(m.transaction_reason),
        direction: String(m.direction),
        quantityDelta: Number(m.quantity_delta),
        balanceAfter: Number(m.balance_after),
        unitCost: canViewCosts ? Number(m.unit_cost ?? 0) : null,
        totalCost: canViewCosts ? Number(m.total_cost ?? 0) : null,
        sku: String(m.sku),
        itemNameEn: String(m.name_en),
        itemNameBn: String(m.name_bn),
        unitCode: String(m.unit_code),
        warehouseCode: String(m.warehouse_code),
        warehouseName: String(m.warehouse_name),
        createdAt: new Date(m.created_at).toISOString(),
      })),
    };
  }

  async listItems(actor: AuthContextData, params: {
    q?: string;
    categoryId?: number;
    classification?: string;
    warehouseId?: number;
    stockStatus: 'all' | 'low_stock' | 'out_of_stock' | 'healthy';
    includeArchived: boolean;
    page: number;
    limit: number;
  }) {
    const canViewCosts = canActorViewInventoryCosts(actor);
    const scope = await getActorWarehouseScope(actor);

    const conds: string[] = ['ii.deleted_at IS NULL'];
    const args: SqlParam[] = [];
    if (!params.includeArchived) {
      conds.push('ii.archived_at IS NULL');
    }
    if (params.q) {
      const like = `%${params.q}%`;
      conds.push('(ii.sku LIKE ? OR ii.item_code LIKE ? OR ii.name_en LIKE ? OR ii.name_bn LIKE ? OR ii.barcode LIKE ?)');
      args.push(like, like, like, like, like);
    }
    if (params.categoryId) {
      conds.push('ii.inventory_category_id = ?');
      args.push(params.categoryId);
    }
    if (params.classification) {
      conds.push('ii.item_classification = ?');
      args.push(params.classification);
    }

    const whFilterParts: string[] = [];
    const whArgs: SqlParam[] = [];
    if (params.warehouseId) {
      whFilterParts.push('sb.warehouse_id = ?');
      whArgs.push(params.warehouseId);
    }
    if (scope) {
      whFilterParts.push(`sb.warehouse_id IN (${scope.map(() => '?').join(',')})`);
      whArgs.push(...scope);
    }
    const whJoinCond = whFilterParts.length > 0 ? `AND ${whFilterParts.join(' AND ')}` : '';

    let havingSql = '1=1';
    if (params.stockStatus === 'out_of_stock') {
      havingSql = 'COALESCE(SUM(sb.quantity_on_hand - sb.quantity_reserved - sb.quantity_damaged), 0) <= 0';
    } else if (params.stockStatus === 'low_stock') {
      havingSql =
        'COALESCE(SUM(sb.quantity_on_hand - sb.quantity_reserved - sb.quantity_damaged), 0) > 0 AND COALESCE(SUM(sb.quantity_on_hand - sb.quantity_reserved - sb.quantity_damaged), 0) <= GREATEST(ii.reorder_level, ii.min_stock_level)';
    } else if (params.stockStatus === 'healthy') {
      havingSql =
        'COALESCE(SUM(sb.quantity_on_hand - sb.quantity_reserved - sb.quantity_damaged), 0) > GREATEST(ii.reorder_level, ii.min_stock_level)';
    }

    const offset = (params.page - 1) * params.limit;
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT ii.*, ic.name_en AS category_name_en, ic.name_bn AS category_name_bn,
              mu.unit_code, mu.symbol AS unit_symbol,
              COALESCE(SUM(sb.quantity_on_hand), 0) AS total_on_hand,
              COALESCE(SUM(sb.quantity_reserved), 0) AS total_reserved,
              COALESCE(SUM(sb.quantity_quarantined), 0) AS total_quarantined,
              COALESCE(SUM(sb.quantity_damaged), 0) AS total_damaged,
              COALESCE(SUM(sb.quantity_in_transit), 0) AS total_in_transit,
              COALESCE(SUM(sb.valuation_amount), 0) AS total_valuation
       FROM inventory_items ii
       JOIN inventory_categories ic ON ic.id = ii.inventory_category_id
       JOIN measurement_units mu ON mu.id = ii.unit_id
       LEFT JOIN stock_balances sb ON sb.inventory_item_id = ii.id ${whJoinCond}
       WHERE ${conds.join(' AND ')}
       GROUP BY ii.id
       HAVING ${havingSql}
       ORDER BY ii.updated_at DESC, ii.id DESC
       LIMIT ? OFFSET ?`,
      [...whArgs, ...args, params.limit, offset],
    );

    const [countRow] = await queryRows<RowDataPacket[]>(
      `SELECT COUNT(*) AS total FROM (
         SELECT ii.id
         FROM inventory_items ii
         LEFT JOIN stock_balances sb ON sb.inventory_item_id = ii.id ${whJoinCond}
         WHERE ${conds.join(' AND ')}
         GROUP BY ii.id
         HAVING ${havingSql}
       ) t`,
      [...whArgs, ...args],
    );

    return {
      canViewCosts,
      items: rows.map((r) => {
        const avail = computeStockAvailability({
          inventoryItemId: Number(r.id),
          warehouseId: 0,
          onHand: Number(r.total_on_hand ?? 0),
          reserved: Number(r.total_reserved ?? 0),
          quarantined: Number(r.total_quarantined ?? 0),
          damaged: Number(r.total_damaged ?? 0),
          inTransit: Number(r.total_in_transit ?? 0),
        });
        const reorder = computeReorderStatus({
          usableAvailable: avail.available,
          reorderLevel: Number(r.reorder_level ?? 0),
          minStockLevel: Number(r.min_stock_level ?? 0),
          safetyStock: Number(r.safety_stock ?? 0),
        });
        return {
          id: Number(r.id),
          itemCode: r.item_code ? String(r.item_code) : null,
          sku: String(r.sku),
          barcode: r.barcode ? String(r.barcode) : null,
          itemClassification: String(r.item_classification),
          materialSubtype: r.material_subtype ? String(r.material_subtype) : null,
          categoryId: Number(r.inventory_category_id),
          categoryNameEn: String(r.category_name_en),
          categoryNameBn: String(r.category_name_bn),
          unitId: Number(r.unit_id),
          unitCode: String(r.unit_code),
          unitSymbol: String(r.unit_symbol),
          nameEn: String(r.name_en),
          nameBn: String(r.name_bn),
          brand: r.brand ? String(r.brand) : null,
          gsm: r.gsm ? Number(r.gsm) : null,
          dimensionsText: r.dimensions_text ? String(r.dimensions_text) : null,
          sheetSizeLabel: r.sheet_size_label ? String(r.sheet_size_label) : null,
          trackBatches: Boolean(r.track_batches),
          trackExpiry: Boolean(r.track_expiry),
          requiresQc: Boolean(r.requires_qc),
          reorderLevel: Number(r.reorder_level ?? 0),
          minStockLevel: Number(r.min_stock_level ?? 0),
          safetyStock: Number(r.safety_stock ?? 0),
          averageUnitCost: canViewCosts ? Number(r.average_unit_cost ?? 0) : null,
          lastPurchaseCost: canViewCosts && r.last_purchase_cost !== null ? Number(r.last_purchase_cost) : null,
          totalValuation: canViewCosts ? Number(r.total_valuation ?? 0) : null,
          stock: avail,
          reorderStatus: reorder.status,
          isActive: Boolean(r.is_active),
          archivedAt: r.archived_at ? new Date(r.archived_at).toISOString() : null,
        };
      }),
      total: Number(countRow?.total ?? 0),
      page: params.page,
      limit: params.limit,
    };
  }

  async getItemDetail(actor: AuthContextData, itemId: number) {
    const canViewCosts = canActorViewInventoryCosts(actor);
    const scope = await getActorWarehouseScope(actor);

    const [itemRows, balances, locationBalances, batches, reservations, movements, suppliers, docs, conversions, barcodes, productionUsage, auditLogs] =
      await Promise.all([
        queryRows<RowDataPacket[]>(
          `SELECT ii.*, ic.name_en AS category_name_en, ic.name_bn AS category_name_bn,
                  mu.unit_code, mu.name_en AS unit_name_en, mu.symbol AS unit_symbol,
                  pu.unit_code AS purchase_unit_code, iu.unit_code AS issue_unit_code,
                  w.name AS preferred_warehouse_name, s.name AS preferred_supplier_name,
                  pt.name_en AS paper_type_name, pm.name AS compatible_machine_name
           FROM inventory_items ii
           JOIN inventory_categories ic ON ic.id = ii.inventory_category_id
           JOIN measurement_units mu ON mu.id = ii.unit_id
           LEFT JOIN measurement_units pu ON pu.id = ii.purchase_unit_id
           LEFT JOIN measurement_units iu ON iu.id = ii.issue_unit_id
           LEFT JOIN warehouses w ON w.id = ii.preferred_warehouse_id
           LEFT JOIN suppliers s ON s.id = ii.preferred_supplier_id
           LEFT JOIN paper_types pt ON pt.id = ii.paper_type_id
           LEFT JOIN printing_machines pm ON pm.id = ii.compatible_machine_id
           WHERE ii.id = ? AND ii.deleted_at IS NULL`,
          [itemId],
        ),
        queryRows<RowDataPacket[]>(
          `SELECT sb.*, w.code AS warehouse_code, w.name AS warehouse_name, w.warehouse_type
           FROM stock_balances sb
           JOIN warehouses w ON w.id = sb.warehouse_id
           WHERE sb.inventory_item_id = ? ${scope ? `AND sb.warehouse_id IN (${scope.map(() => '?').join(',')})` : ''}
           ORDER BY w.is_default DESC, w.name ASC`,
          scope ? [itemId, ...scope] : [itemId],
        ),
        queryRows<RowDataPacket[]>(
          `SELECT ilb.*, w.code AS warehouse_code, wl.location_code, wl.zone_name, wl.rack_code, wl.bin_code
           FROM inventory_location_balances ilb
           JOIN warehouses w ON w.id = ilb.warehouse_id
           JOIN warehouse_locations wl ON wl.id = ilb.location_id
           WHERE ilb.inventory_item_id = ? ${scope ? `AND ilb.warehouse_id IN (${scope.map(() => '?').join(',')})` : ''}
           ORDER BY w.code ASC, wl.location_code ASC`,
          scope ? [itemId, ...scope] : [itemId],
        ),
        queryRows<RowDataPacket[]>(
          `SELECT ib.*, w.code AS warehouse_code, wl.location_code, s.name AS supplier_name
           FROM inventory_batches ib
           JOIN warehouses w ON w.id = ib.warehouse_id
           LEFT JOIN warehouse_locations wl ON wl.id = ib.location_id
           LEFT JOIN suppliers s ON s.id = ib.supplier_id
           WHERE ib.inventory_item_id = ? ${scope ? `AND ib.warehouse_id IN (${scope.map(() => '?').join(',')})` : ''}
           ORDER BY ib.created_at DESC LIMIT 50`,
          scope ? [itemId, ...scope] : [itemId],
        ),
        queryRows<RowDataPacket[]>(
          `SELECT sr.*, w.code AS warehouse_code, jc.job_card_number, pj.job_number
           FROM stock_reservations sr
           JOIN warehouses w ON w.id = sr.warehouse_id
           LEFT JOIN job_cards jc ON jc.id = sr.job_card_id
           LEFT JOIN production_jobs pj ON pj.id = jc.production_job_id
           WHERE sr.inventory_item_id = ? AND sr.status = 'active'
           ORDER BY sr.created_at DESC LIMIT 30`,
          [itemId],
        ),
        queryRows<RowDataPacket[]>(
          `SELECT sm.*, w.code AS warehouse_code, wl.location_code, u.full_name AS created_by_name
           FROM stock_movements sm
           JOIN warehouses w ON w.id = sm.warehouse_id
           LEFT JOIN warehouse_locations wl ON wl.id = sm.location_id
           LEFT JOIN users u ON u.id = sm.created_by
           WHERE sm.inventory_item_id = ? ${scope ? `AND sm.warehouse_id IN (${scope.map(() => '?').join(',')})` : ''}
           ORDER BY sm.created_at DESC, sm.id DESC LIMIT 60`,
          scope ? [itemId, ...scope] : [itemId],
        ),
        queryRows<RowDataPacket[]>(
          `SELECT si.*, s.supplier_code, s.name AS supplier_name, s.phone AS supplier_phone,
                  mu.unit_code AS purchase_unit_code
           FROM supplier_items si
           JOIN suppliers s ON s.id = si.supplier_id
           LEFT JOIN measurement_units mu ON mu.id = si.purchase_unit_id
           WHERE si.inventory_item_id = ? AND s.deleted_at IS NULL
           ORDER BY si.is_preferred DESC, si.last_unit_price ASC`,
          [itemId],
        ),
        queryRows<RowDataPacket[]>(
          `SELECT id, document_uuid, document_type, original_filename, mime_type, file_size_bytes, notes, created_at
           FROM inventory_documents
           WHERE entity_type = 'inventory_item' AND entity_id = ? AND is_archived = 0
           ORDER BY created_at DESC`,
          [itemId],
        ),
        queryRows<RowDataPacket[]>(
          `SELECT iuc.*, fu.unit_code AS from_unit_code, tu.unit_code AS to_unit_code
           FROM inventory_unit_conversions iuc
           JOIN measurement_units fu ON fu.id = iuc.from_unit_id
           JOIN measurement_units tu ON tu.id = iuc.to_unit_id
           WHERE (iuc.inventory_item_id = ? OR iuc.inventory_item_id IS NULL) AND iuc.is_active = 1
           ORDER BY (iuc.inventory_item_id IS NOT NULL) DESC, iuc.id DESC`,
          [itemId],
        ),
        queryRows<RowDataPacket[]>(
          `SELECT * FROM inventory_item_barcodes WHERE inventory_item_id = ? ORDER BY is_primary DESC, id ASC`,
          [itemId],
        ),
        queryRows<RowDataPacket[]>(
          `SELECT mii.id, mi.issue_number, mi.issued_at, jc.job_card_number, pj.job_number,
                  mii.issued_qty, mii.base_issued_qty, mii.unit_cost_snapshot, mii.total_cost_snapshot,
                  w.code AS warehouse_code
           FROM material_issue_items mii
           JOIN material_issues mi ON mi.id = mii.material_issue_id
           JOIN job_cards jc ON jc.id = mi.job_card_id
           JOIN production_jobs pj ON pj.id = mi.production_job_id
           JOIN warehouses w ON w.id = mi.warehouse_id
           WHERE mii.inventory_item_id = ?
           ORDER BY mi.issued_at DESC LIMIT 30`,
          [itemId],
        ),
        queryRows<RowDataPacket[]>(
          `SELECT sal.id, sal.action_type, sal.summary, sal.created_at, u.full_name AS actor_name
           FROM system_audit_logs sal
           LEFT JOIN users u ON u.id = sal.actor_user_id
           WHERE sal.entity_type = 'inventory_items' AND sal.entity_id = ?
           ORDER BY sal.created_at DESC LIMIT 30`,
          [String(itemId)],
        ),
      ]);

    const item = itemRows[0];
    if (!item) return null;

    return {
      canViewCosts,
      item: {
        id: Number(item.id),
        itemCode: item.item_code ? String(item.item_code) : null,
        sku: String(item.sku),
        barcode: item.barcode ? String(item.barcode) : null,
        qrToken: item.qr_token ? String(item.qr_token) : null,
        itemClassification: String(item.item_classification),
        materialSubtype: item.material_subtype ? String(item.material_subtype) : null,
        inventoryCategoryId: Number(item.inventory_category_id),
        categoryNameEn: String(item.category_name_en),
        categoryNameBn: String(item.category_name_bn),
        unitId: Number(item.unit_id),
        unitCode: String(item.unit_code),
        unitSymbol: String(item.unit_symbol),
        purchaseUnitId: item.purchase_unit_id ? Number(item.purchase_unit_id) : null,
        purchaseUnitCode: item.purchase_unit_code ? String(item.purchase_unit_code) : null,
        issueUnitId: item.issue_unit_id ? Number(item.issue_unit_id) : null,
        issueUnitCode: item.issue_unit_code ? String(item.issue_unit_code) : null,
        nameEn: String(item.name_en),
        nameBn: String(item.name_bn),
        descriptionEn: item.description_en ? String(item.description_en) : null,
        descriptionBn: item.description_bn ? String(item.description_bn) : null,
        brand: item.brand ? String(item.brand) : null,
        manufacturer: item.manufacturer ? String(item.manufacturer) : null,
        preferredWarehouseId: item.preferred_warehouse_id ? Number(item.preferred_warehouse_id) : null,
        preferredWarehouseName: item.preferred_warehouse_name ? String(item.preferred_warehouse_name) : null,
        preferredSupplierId: item.preferred_supplier_id ? Number(item.preferred_supplier_id) : null,
        preferredSupplierName: item.preferred_supplier_name ? String(item.preferred_supplier_name) : null,
        leadTimeDays: item.lead_time_days !== null ? Number(item.lead_time_days) : null,
        reorderLevel: Number(item.reorder_level ?? 0),
        minStockLevel: Number(item.min_stock_level ?? 0),
        maxStockLevel: item.max_stock_level !== null ? Number(item.max_stock_level) : null,
        reorderQuantity: Number(item.reorder_quantity ?? 0),
        safetyStock: Number(item.safety_stock ?? 0),
        trackBatches: Boolean(item.track_batches),
        trackExpiry: Boolean(item.track_expiry),
        requiresQc: Boolean(item.requires_qc),
        valuationMethod: String(item.valuation_method),
        averageUnitCost: canViewCosts ? Number(item.average_unit_cost ?? 0) : null,
        lastPurchaseCost: canViewCosts && item.last_purchase_cost !== null ? Number(item.last_purchase_cost) : null,
        paperTypeId: item.paper_type_id ? Number(item.paper_type_id) : null,
        paperTypeName: item.paper_type_name ? String(item.paper_type_name) : null,
        gsm: item.gsm ? Number(item.gsm) : null,
        sheetWidth: item.sheet_width ? Number(item.sheet_width) : null,
        sheetHeight: item.sheet_height ? Number(item.sheet_height) : null,
        dimensionUnit: item.dimension_unit ? String(item.dimension_unit) : null,
        dimensionsText: item.dimensions_text ? String(item.dimensions_text) : null,
        sheetSizeLabel: item.sheet_size_label ? String(item.sheet_size_label) : null,
        finishType: item.finish_type ? String(item.finish_type) : null,
        paperColor: item.paper_color ? String(item.paper_color) : null,
        grainDirection: String(item.grain_direction),
        sheetsPerReam: item.sheets_per_ream ? Number(item.sheets_per_ream) : null,
        sheetsPerPack: item.sheets_per_pack ? Number(item.sheets_per_pack) : null,
        rollWidth: item.roll_width ? Number(item.roll_width) : null,
        rollLength: item.roll_length ? Number(item.roll_length) : null,
        compatibleTechnology: item.compatible_technology ? String(item.compatible_technology) : null,
        compatibleMachineId: item.compatible_machine_id ? Number(item.compatible_machine_id) : null,
        compatibleMachineName: item.compatible_machine_name ? String(item.compatible_machine_name) : null,
        densityGPerMl: item.density_g_per_ml ? Number(item.density_g_per_ml) : null,
        packageSizeText: item.package_size_text ? String(item.package_size_text) : null,
        internalNotes: item.internal_notes ? String(item.internal_notes) : null,
        isActive: Boolean(item.is_active),
        archivedAt: item.archived_at ? new Date(item.archived_at).toISOString() : null,
        createdAt: new Date(item.created_at).toISOString(),
        updatedAt: new Date(item.updated_at).toISOString(),
      },
      warehouseBalances: balances.map((b) => ({
        warehouseId: Number(b.warehouse_id),
        warehouseCode: String(b.warehouse_code),
        warehouseName: String(b.warehouse_name),
        warehouseType: String(b.warehouse_type),
        ...computeStockAvailability({
          inventoryItemId: itemId,
          warehouseId: Number(b.warehouse_id),
          onHand: Number(b.quantity_on_hand ?? 0),
          reserved: Number(b.quantity_reserved ?? 0),
          quarantined: Number(b.quantity_quarantined ?? 0),
          damaged: Number(b.quantity_damaged ?? 0),
          inTransit: Number(b.quantity_in_transit ?? 0),
        }),
        valuationAmount: canViewCosts ? Number(b.valuation_amount ?? 0) : null,
        lastCostSnapshot: canViewCosts && b.last_cost_snapshot !== null ? Number(b.last_cost_snapshot) : null,
      })),
      locationBalances: locationBalances.map((l) => ({
        warehouseCode: String(l.warehouse_code),
        locationId: Number(l.location_id),
        locationCode: String(l.location_code),
        zoneName: l.zone_name ? String(l.zone_name) : null,
        rackCode: l.rack_code ? String(l.rack_code) : null,
        binCode: l.bin_code ? String(l.bin_code) : null,
        onHand: Number(l.quantity_on_hand ?? 0),
        reserved: Number(l.quantity_reserved ?? 0),
      })),
      batches: batches.map((b) => ({
        id: Number(b.id),
        batchNumber: String(b.batch_number),
        warehouseId: Number(b.warehouse_id),
        warehouseCode: String(b.warehouse_code),
        locationCode: b.location_code ? String(b.location_code) : null,
        supplierName: b.supplier_name ? String(b.supplier_name) : null,
        expiryDate: b.expiry_date ? String(b.expiry_date).slice(0, 10) : null,
        receivedQty: Number(b.received_qty ?? 0),
        remainingQty: Number(b.remaining_qty ?? 0),
        reservedQty: Number(b.reserved_qty ?? 0),
        quarantinedQty: Number(b.quarantined_qty ?? 0),
        unitCost: canViewCosts ? Number(b.unit_cost ?? 0) : null,
        qualityStatus: String(b.quality_status),
      })),
      reservations: reservations.map((r) => ({
        id: Number(r.id),
        warehouseId: Number(r.warehouse_id),
        warehouseCode: String(r.warehouse_code),
        jobCardNumber: r.job_card_number ? String(r.job_card_number) : null,
        jobNumber: r.job_number ? String(r.job_number) : null,
        quantityReserved: Number(r.quantity_reserved ?? 0),
        consumedQty: Number(r.consumed_qty ?? 0),
        releasedQty: Number(r.released_qty ?? 0),
        status: String(r.status),
        expiresAt: r.expires_at ? new Date(r.expires_at).toISOString() : null,
      })),
      movements: movements.map((m) => ({
        id: Number(m.id),
        movementNumber: String(m.movement_number),
        movementTypeKey: String(m.movement_type_key),
        transactionReason: String(m.transaction_reason),
        direction: String(m.direction),
        quantityDelta: Number(m.quantity_delta),
        balanceAfter: Number(m.balance_after),
        unitCost: canViewCosts ? Number(m.unit_cost ?? 0) : null,
        totalCost: canViewCosts ? Number(m.total_cost ?? 0) : null,
        warehouseCode: String(m.warehouse_code),
        locationCode: m.location_code ? String(m.location_code) : null,
        referenceType: String(m.reference_type),
        referenceId: m.reference_id ? Number(m.reference_id) : null,
        createdByName: m.created_by_name ? String(m.created_by_name) : null,
        notes: m.notes ? String(m.notes) : null,
        createdAt: new Date(m.created_at).toISOString(),
      })),
      suppliers: suppliers.map((s) => ({
        supplierId: Number(s.supplier_id),
        supplierCode: String(s.supplier_code),
        supplierName: String(s.supplier_name),
        supplierSku: s.supplier_sku ? String(s.supplier_sku) : null,
        purchaseUnitCode: s.purchase_unit_code ? String(s.purchase_unit_code) : null,
        lastUnitPrice: canViewCosts && s.last_unit_price !== null ? Number(s.last_unit_price) : null,
        minOrderQty: s.min_order_qty !== null ? Number(s.min_order_qty) : null,
        leadTimeDays: s.lead_time_days !== null ? Number(s.lead_time_days) : null,
        isPreferred: Boolean(s.is_preferred),
      })),
      documents: docs.map((d) => ({
        id: Number(d.id),
        documentUuid: String(d.document_uuid),
        documentType: String(d.document_type),
        originalFilename: String(d.original_filename),
        mimeType: String(d.mime_type),
        fileSizeBytes: Number(d.file_size_bytes),
        createdAt: new Date(d.created_at).toISOString(),
      })),
      conversions: conversions.map((c) => ({
        id: Number(c.id),
        itemSpecific: Boolean(c.inventory_item_id),
        fromUnitCode: String(c.from_unit_code),
        toUnitCode: String(c.to_unit_code),
        conversionFactor: Number(c.conversion_factor),
        isBidirectional: Boolean(c.is_bidirectional),
      })),
      barcodes: barcodes.map((b) => ({
        id: Number(b.id),
        barcodeValue: String(b.barcode_value),
        barcodeFormat: String(b.barcode_format),
        label: b.label ? String(b.label) : null,
        isPrimary: Boolean(b.is_primary),
      })),
      productionUsage: productionUsage.map((p) => ({
        issueNumber: String(p.issue_number),
        jobNumber: String(p.job_number),
        jobCardNumber: String(p.job_card_number),
        warehouseCode: String(p.warehouse_code),
        issuedQty: Number(p.base_issued_qty ?? p.issued_qty),
        totalCost: canViewCosts ? Number(p.total_cost_snapshot ?? 0) : null,
        issuedAt: new Date(p.issued_at).toISOString(),
      })),
      auditLogs: auditLogs.map((a) => ({
        id: Number(a.id),
        actionType: String(a.action_type),
        summary: String(a.summary),
        actorName: a.actor_name ? String(a.actor_name) : null,
        createdAt: new Date(a.created_at).toISOString(),
      })),
    };
  }

  async listCategoriesAndUnits() {
    const [categories, units, conversions, paperTypes, machines] = await Promise.all([
      queryRows<RowDataPacket[]>(
        `SELECT * FROM inventory_categories ORDER BY sort_order ASC, name_en ASC`,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT * FROM measurement_units WHERE is_active = 1 ORDER BY dimension_category ASC, unit_code ASC`,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT iuc.*, fu.unit_code AS from_unit_code, tu.unit_code AS to_unit_code, ii.sku
         FROM inventory_unit_conversions iuc
         JOIN measurement_units fu ON fu.id = iuc.from_unit_id
         JOIN measurement_units tu ON tu.id = iuc.to_unit_id
         LEFT JOIN inventory_items ii ON ii.id = iuc.inventory_item_id
         WHERE iuc.is_active = 1
         ORDER BY iuc.id DESC`,
      ),
      queryRows<RowDataPacket[]>(`SELECT id, code, name_en, name_bn FROM paper_types WHERE is_active = 1 ORDER BY name_en ASC`),
      queryRows<RowDataPacket[]>(`SELECT id, machine_code, name FROM printing_machines WHERE is_active = 1 ORDER BY name ASC`),
    ]);

    return {
      categories: categories.map((c) => ({
        id: Number(c.id),
        parentId: c.parent_id ? Number(c.parent_id) : null,
        code: String(c.code),
        nameEn: String(c.name_en),
        nameBn: String(c.name_bn),
        descriptionEn: c.description_en ? String(c.description_en) : null,
        descriptionBn: c.description_bn ? String(c.description_bn) : null,
        sortOrder: Number(c.sort_order ?? 0),
        isActive: Boolean(c.is_active),
      })),
      units: units.map((u) => ({
        id: Number(u.id),
        unitCode: String(u.unit_code),
        nameEn: String(u.name_en),
        nameBn: String(u.name_bn),
        symbol: String(u.symbol),
        dimensionCategory: String(u.dimension_category || 'count'),
        baseReferenceUnitCode: u.base_reference_unit_code ? String(u.base_reference_unit_code) : null,
        baseMultiplier: Number(u.base_multiplier ?? 1),
        isSystem: Boolean(u.is_system),
      })),
      conversions: conversions.map((c) => ({
        id: Number(c.id),
        inventoryItemId: c.inventory_item_id ? Number(c.inventory_item_id) : null,
        itemSku: c.sku ? String(c.sku) : null,
        fromUnitId: Number(c.from_unit_id),
        fromUnitCode: String(c.from_unit_code),
        toUnitId: Number(c.to_unit_id),
        toUnitCode: String(c.to_unit_code),
        conversionFactor: Number(c.conversion_factor),
        isBidirectional: Boolean(c.is_bidirectional),
        notes: c.notes ? String(c.notes) : null,
      })),
      paperTypes: paperTypes.map((p) => ({
        id: Number(p.id),
        code: String(p.code),
        nameEn: String(p.name_en),
        nameBn: String(p.name_bn),
      })),
      machines: machines.map((m) => ({
        id: Number(m.id),
        machineCode: String(m.machine_code),
        name: String(m.name),
      })),
    };
  }

  async listMovements(actor: AuthContextData, params: {
    inventoryItemId?: number;
    warehouseId?: number;
    movementTypeKey?: string;
    fromDate?: string;
    toDate?: string;
    page: number;
    limit: number;
  }) {
    const canViewCosts = canActorViewInventoryCosts(actor);
    const scope = await getActorWarehouseScope(actor);

    const conds: string[] = ['1=1'];
    const args: SqlParam[] = [];
    if (scope) {
      conds.push(`sm.warehouse_id IN (${scope.map(() => '?').join(',')})`);
      args.push(...scope);
    }
    if (params.inventoryItemId) {
      conds.push('sm.inventory_item_id = ?');
      args.push(params.inventoryItemId);
    }
    if (params.warehouseId) {
      conds.push('sm.warehouse_id = ?');
      args.push(params.warehouseId);
    }
    if (params.movementTypeKey) {
      conds.push('sm.movement_type_key = ?');
      args.push(params.movementTypeKey);
    }
    if (params.fromDate) {
      conds.push('DATE(DATE_ADD(sm.created_at, INTERVAL 6 HOUR)) >= ?');
      args.push(params.fromDate);
    }
    if (params.toDate) {
      conds.push('DATE(DATE_ADD(sm.created_at, INTERVAL 6 HOUR)) <= ?');
      args.push(params.toDate);
    }

    const offset = (params.page - 1) * params.limit;
    const [rows, [cnt]] = await Promise.all([
      queryRows<RowDataPacket[]>(
        `SELECT sm.*, ii.sku, ii.item_code, ii.name_en, ii.name_bn, mu.unit_code,
                w.code AS warehouse_code, w.name AS warehouse_name,
                wl.location_code, ib.batch_number, u.full_name AS actor_name
         FROM stock_movements sm
         JOIN inventory_items ii ON ii.id = sm.inventory_item_id
         JOIN measurement_units mu ON mu.id = ii.unit_id
         JOIN warehouses w ON w.id = sm.warehouse_id
         LEFT JOIN warehouse_locations wl ON wl.id = sm.location_id
         LEFT JOIN inventory_batches ib ON ib.id = sm.batch_id
         LEFT JOIN users u ON u.id = sm.created_by
         WHERE ${conds.join(' AND ')}
         ORDER BY sm.created_at DESC, sm.id DESC
         LIMIT ? OFFSET ?`,
        [...args, params.limit, offset],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT COUNT(*) AS total FROM stock_movements sm WHERE ${conds.join(' AND ')}`,
        args,
      ),
    ]);

    return {
      canViewCosts,
      items: rows.map((r) => ({
        id: Number(r.id),
        movementNumber: String(r.movement_number),
        inventoryItemId: Number(r.inventory_item_id),
        itemCode: r.item_code ? String(r.item_code) : null,
        sku: String(r.sku),
        itemNameEn: String(r.name_en),
        itemNameBn: String(r.name_bn),
        unitCode: String(r.unit_code),
        warehouseId: Number(r.warehouse_id),
        warehouseCode: String(r.warehouse_code),
        warehouseName: String(r.warehouse_name),
        locationCode: r.location_code ? String(r.location_code) : null,
        batchNumber: r.batch_number ? String(r.batch_number) : null,
        movementTypeKey: String(r.movement_type_key),
        transactionReason: String(r.transaction_reason),
        direction: String(r.direction),
        quantityDelta: Number(r.quantity_delta),
        balanceAfter: Number(r.balance_after),
        unitCost: canViewCosts ? Number(r.unit_cost ?? 0) : null,
        totalCost: canViewCosts ? Number(r.total_cost ?? 0) : null,
        referenceType: String(r.reference_type),
        referenceId: r.reference_id ? Number(r.reference_id) : null,
        actorName: r.actor_name ? String(r.actor_name) : null,
        notes: r.notes ? String(r.notes) : null,
        createdAt: new Date(r.created_at).toISOString(),
      })),
      total: Number(cnt?.total ?? 0),
      page: params.page,
      limit: params.limit,
    };
  }

  async loadItemUnitConversionsTx(conn: PoolConnection, inventoryItemId: number) {
    const [rows] = await conn.execute<RowDataPacket[]>(
      `SELECT iuc.id, iuc.inventory_item_id, iuc.from_unit_id, iuc.to_unit_id,
              fu.unit_code AS from_unit_code, tu.unit_code AS to_unit_code,
              iuc.conversion_factor, iuc.is_bidirectional
       FROM inventory_unit_conversions iuc
       JOIN measurement_units fu ON fu.id = iuc.from_unit_id
       JOIN measurement_units tu ON tu.id = iuc.to_unit_id
       WHERE (iuc.inventory_item_id = ? OR iuc.inventory_item_id IS NULL) AND iuc.is_active = 1
       ORDER BY (iuc.inventory_item_id IS NOT NULL) DESC, iuc.id DESC`,
      [inventoryItemId],
    );
    return rows.map((r) => ({
      id: Number(r.id),
      inventoryItemId: r.inventory_item_id ? Number(r.inventory_item_id) : null,
      fromUnitId: Number(r.from_unit_id),
      toUnitId: Number(r.to_unit_id),
      fromUnitCode: String(r.from_unit_code),
      toUnitCode: String(r.to_unit_code),
      conversionFactor: Number(r.conversion_factor),
      isBidirectional: Boolean(r.is_bidirectional),
    }));
  }
}

export const inventoryRepository = new InventoryRepository();
