import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import {
  executeStatement,
  queryRows,
  withTransaction,
  type SqlParam,
} from '../../config/database.js';
import { AppError } from '../../errors/AppError.js';
import type { AuthContextData } from '../auth/auth.types.js';
import {
  canActorViewInventoryCosts,
  getActorWarehouseScope,
  inventoryRepository,
} from '../inventory/inventory.repository.js';
import type { RequestActorMeta } from '../inventory/inventory.service.js';

export class WarehousesService {
  async listWarehouses(actor: AuthContextData, includeArchived = false) {
    const canViewCosts = canActorViewInventoryCosts(actor);
    const scope = await getActorWarehouseScope(actor);
    const conds: string[] = [];
    const args: SqlParam[] = [];
    if (!includeArchived) conds.push('w.is_archived = 0');
    if (scope) {
      conds.push(`w.id IN (${scope.map(() => '?').join(',')})`);
      args.push(...scope);
    }
    const whereSql = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';

    const [rows, policyRows] = await Promise.all([
      queryRows<RowDataPacket[]>(
        `SELECT w.*, u.full_name AS responsible_name,
                (SELECT COUNT(*) FROM warehouse_locations wl WHERE wl.warehouse_id = w.id AND wl.is_active = 1) AS location_count,
                (SELECT COUNT(*) FROM stock_balances sb WHERE sb.warehouse_id = w.id AND sb.quantity_on_hand > 0) AS stocked_skus,
                (SELECT COALESCE(SUM(sb.quantity_on_hand), 0) FROM stock_balances sb WHERE sb.warehouse_id = w.id) AS total_on_hand,
                (SELECT COALESCE(SUM(sb.quantity_reserved), 0) FROM stock_balances sb WHERE sb.warehouse_id = w.id) AS total_reserved,
                (SELECT COALESCE(SUM(sb.valuation_amount), 0) FROM stock_balances sb WHERE sb.warehouse_id = w.id) AS total_valuation
         FROM warehouses w
         LEFT JOIN users u ON u.id = w.responsible_user_id
         ${whereSql}
         ORDER BY w.is_default DESC, w.name ASC`,
        args,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT setting_value FROM settings WHERE setting_key = 'inventory_valuation_method' LIMIT 1`,
      ),
    ]);

    const valMethod = String(policyRows[0]?.setting_value ?? 'unconfigured');
    const valConfigured = valMethod === 'weighted_average' || valMethod === 'fifo';

    return {
      canViewCosts,
      valuationConfigured: valConfigured,
      items: rows.map((w) => ({
        id: Number(w.id),
        code: String(w.code),
        name: String(w.name),
        warehouseType: String(w.warehouse_type),
        responsibleUserId: w.responsible_user_id ? Number(w.responsible_user_id) : null,
        responsibleName: w.responsible_name ? String(w.responsible_name) : null,
        location: w.location ? String(w.location) : null,
        phone: w.phone ? String(w.phone) : null,
        email: w.email ? String(w.email) : null,
        address: w.address ? String(w.address) : null,
        storageInstructions: w.storage_instructions ? String(w.storage_instructions) : null,
        notes: w.notes ? String(w.notes) : null,
        isDefault: Boolean(w.is_default),
        isActive: Boolean(w.is_active),
        isArchived: Boolean(w.is_archived),
        locationCount: Number(w.location_count ?? 0),
        stockedSkus: Number(w.stocked_skus ?? 0),
        totalOnHand: Number(w.total_on_hand ?? 0),
        totalReserved: Number(w.total_reserved ?? 0),
        totalValuation: canViewCosts && valConfigured ? Number(w.total_valuation ?? 0) : null,
      })),
    };
  }

  async getWarehouseDetail(actor: AuthContextData, warehouseId: number) {
    const canViewCosts = canActorViewInventoryCosts(actor);
    const scope = await getActorWarehouseScope(actor);
    if (scope && !scope.includes(warehouseId)) {
      throw new AppError('Warehouse access denied.', 403, 'WAREHOUSE_SCOPE_DENIED');
    }

    const [whRows, locations, stockRows, assignments] = await Promise.all([
      queryRows<RowDataPacket[]>(
        `SELECT w.*, u.full_name AS responsible_name
         FROM warehouses w
         LEFT JOIN users u ON u.id = w.responsible_user_id
         WHERE w.id = ?`,
        [warehouseId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT * FROM warehouse_locations WHERE warehouse_id = ? ORDER BY location_code ASC`,
        [warehouseId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT sb.*, ii.item_code, ii.sku, ii.name_en, ii.name_bn, mu.unit_code
         FROM stock_balances sb
         JOIN inventory_items ii ON ii.id = sb.inventory_item_id
         JOIN measurement_units mu ON mu.id = ii.unit_id
         WHERE sb.warehouse_id = ? AND (sb.quantity_on_hand > 0 OR sb.quantity_reserved > 0 OR sb.quantity_quarantined > 0 OR sb.quantity_in_transit > 0)
         ORDER BY ii.name_en ASC`,
        [warehouseId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT wsa.*, u.full_name, u.email
         FROM warehouse_staff_assignments wsa
         JOIN users u ON u.id = wsa.user_id
         WHERE wsa.warehouse_id = ?
         ORDER BY u.full_name ASC`,
        [warehouseId],
      ),
    ]);

    const w = whRows[0];
    if (!w) throw new AppError('Warehouse not found.', 404, 'WAREHOUSE_NOT_FOUND');

    return {
      canViewCosts,
      warehouse: {
        id: Number(w.id),
        code: String(w.code),
        name: String(w.name),
        warehouseType: String(w.warehouse_type),
        responsibleUserId: w.responsible_user_id ? Number(w.responsible_user_id) : null,
        responsibleName: w.responsible_name ? String(w.responsible_name) : null,
        location: w.location ? String(w.location) : null,
        phone: w.phone ? String(w.phone) : null,
        email: w.email ? String(w.email) : null,
        address: w.address ? String(w.address) : null,
        storageInstructions: w.storage_instructions ? String(w.storage_instructions) : null,
        notes: w.notes ? String(w.notes) : null,
        isDefault: Boolean(w.is_default),
        isActive: Boolean(w.is_active),
        isArchived: Boolean(w.is_archived),
      },
      locations: locations.map((l) => ({
        id: Number(l.id),
        locationCode: String(l.location_code),
        zoneName: l.zone_name ? String(l.zone_name) : null,
        rackCode: l.rack_code ? String(l.rack_code) : null,
        shelfCode: l.shelf_code ? String(l.shelf_code) : null,
        binCode: l.bin_code ? String(l.bin_code) : null,
        storageRestriction: l.storage_restriction ? String(l.storage_restriction) : null,
        notes: l.notes ? String(l.notes) : null,
        isActive: Boolean(l.is_active),
      })),
      stockItems: stockRows.map((s) => ({
        inventoryItemId: Number(s.inventory_item_id),
        itemCode: s.item_code ? String(s.item_code) : null,
        sku: String(s.sku),
        nameEn: String(s.name_en),
        nameBn: String(s.name_bn),
        unitCode: String(s.unit_code),
        onHand: Number(s.quantity_on_hand ?? 0),
        reserved: Number(s.quantity_reserved ?? 0),
        quarantined: Number(s.quantity_quarantined ?? 0),
        damaged: Number(s.quantity_damaged ?? 0),
        inTransit: Number(s.quantity_in_transit ?? 0),
        valuationAmount: canViewCosts ? Number(s.valuation_amount ?? 0) : null,
      })),
      staffAssignments: assignments.map((a) => ({
        id: Number(a.id),
        userId: Number(a.user_id),
        fullName: String(a.full_name),
        email: String(a.email),
        canView: Boolean(a.can_view),
        canTransact: Boolean(a.can_transact),
        canApprove: Boolean(a.can_approve),
      })),
    };
  }

  async createWarehouse(meta: RequestActorMeta, input: Record<string, unknown>) {
    const whId = await withTransaction(async (conn) => {
      if (input.isDefault) {
        await conn.execute(`UPDATE warehouses SET is_default = 0 WHERE is_default = 1`);
      }
      const [res] = await conn.execute<ResultSetHeader>(
        `INSERT INTO warehouses (
           code, name, warehouse_type, responsible_user_id, location, phone, email, address,
           storage_instructions, notes, is_default, is_active
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          String(input.code).trim().toUpperCase(),
          String(input.name).trim(),
          String(input.warehouseType ?? 'main_store'),
          input.responsibleUserId ? Number(input.responsibleUserId) : null,
          input.location ? String(input.location) : null,
          input.phone ? String(input.phone) : null,
          input.email ? String(input.email) : null,
          input.address ? String(input.address) : null,
          input.storageInstructions ? String(input.storageInstructions) : null,
          input.notes ? String(input.notes) : null,
          input.isDefault ? 1 : 0,
          input.isActive === false ? 0 : 1,
        ],
      );
      const id = Number(res.insertId);
      await inventoryRepository.writeAuditLogTx(conn, {
        actorUserId: meta.actor.user.id,
        moduleKey: 'inventory_management',
        actionType: 'warehouse_created',
        entityType: 'warehouses',
        entityId: id,
        summary: `Created warehouse ${String(input.code).toUpperCase()} (${String(input.name)})`,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
      return id;
    });
    return this.getWarehouseDetail(meta.actor, whId);
  }

  async updateWarehouse(meta: RequestActorMeta, warehouseId: number, input: Record<string, unknown>) {
    await withTransaction(async (conn) => {
      if (input.isDefault === true) {
        await conn.execute(`UPDATE warehouses SET is_default = 0 WHERE is_default = 1`);
      }
      const colMap: Array<[string, string, 'str' | 'num' | 'bool']> = [
        ['code', 'code', 'str'],
        ['name', 'name', 'str'],
        ['warehouseType', 'warehouse_type', 'str'],
        ['responsibleUserId', 'responsible_user_id', 'num'],
        ['location', 'location', 'str'],
        ['phone', 'phone', 'str'],
        ['email', 'email', 'str'],
        ['address', 'address', 'str'],
        ['storageInstructions', 'storage_instructions', 'str'],
        ['notes', 'notes', 'str'],
        ['isDefault', 'is_default', 'bool'],
        ['isActive', 'is_active', 'bool'],
      ];
      const sets: string[] = [];
      const args: SqlParam[] = [];
      for (const [k, c, t] of colMap) {
        if (!(k in input)) continue;
        sets.push(`${c} = ?`);
        const v = input[k];
        if (v === null || v === undefined) args.push(null);
        else if (t === 'bool') args.push(v ? 1 : 0);
        else if (t === 'num') args.push(Number(v));
        else args.push(k === 'code' ? String(v).trim().toUpperCase() : String(v));
      }
      if (sets.length > 0) {
        await conn.execute(`UPDATE warehouses SET ${sets.join(', ')} WHERE id = ?`, [...args, warehouseId]);
      }
      await inventoryRepository.writeAuditLogTx(conn, {
        actorUserId: meta.actor.user.id,
        actionType: 'warehouse_updated',
        entityType: 'warehouses',
        entityId: warehouseId,
        summary: `Updated warehouse #${warehouseId}`,
        newValues: input,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
    });
    return this.getWarehouseDetail(meta.actor, warehouseId);
  }

  async createLocation(meta: RequestActorMeta, input: {
    warehouseId: number;
    locationCode: string;
    zoneName?: string | null;
    rackCode?: string | null;
    shelfCode?: string | null;
    binCode?: string | null;
    storageRestriction?: string | null;
    notes?: string | null;
    isActive: boolean;
  }) {
    const res = await executeStatement(
      `INSERT INTO warehouse_locations (
         warehouse_id, location_code, zone_name, rack_code, shelf_code, bin_code,
         storage_restriction, notes, is_active
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.warehouseId,
        input.locationCode.trim().toUpperCase(),
        input.zoneName ?? null,
        input.rackCode ?? null,
        input.shelfCode ?? null,
        input.binCode ?? null,
        input.storageRestriction ?? null,
        input.notes ?? null,
        input.isActive ? 1 : 0,
      ],
    );
    await executeStatement(
      `INSERT INTO system_audit_logs (actor_user_id, module_key, action_type, entity_type, entity_id, summary, ip_address, user_agent)
       VALUES (?, 'inventory_management', 'warehouse_location_created', 'warehouse_locations', ?, ?, ?, ?)`,
      [
        meta.actor.user.id,
        String(res.insertId),
        `Created location ${input.locationCode.toUpperCase()} in warehouse #${input.warehouseId}`,
        meta.ipAddress,
        meta.userAgent,
      ],
    ).catch(() => undefined);
    return this.getWarehouseDetail(meta.actor, input.warehouseId);
  }

  async listStaffAssignments() {
    const [assignments, staffUsers] = await Promise.all([
      queryRows<RowDataPacket[]>(
        `SELECT wsa.*, u.full_name, u.email, w.code AS warehouse_code, w.name AS warehouse_name
         FROM warehouse_staff_assignments wsa
         JOIN users u ON u.id = wsa.user_id
         JOIN warehouses w ON w.id = wsa.warehouse_id
         ORDER BY w.name ASC, u.full_name ASC`,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT DISTINCT u.id, u.full_name, u.email
         FROM users u
         JOIN role_user ru ON ru.user_id = u.id
         JOIN roles r ON r.id = ru.role_id
         WHERE u.deleted_at IS NULL AND u.status = 'active' AND r.role_key <> 'customer'
         ORDER BY u.full_name ASC`,
      ),
    ]);
    return {
      assignments: assignments.map((a) => ({
        id: Number(a.id),
        userId: Number(a.user_id),
        fullName: String(a.full_name),
        email: String(a.email),
        warehouseId: Number(a.warehouse_id),
        warehouseCode: String(a.warehouse_code),
        warehouseName: String(a.warehouse_name),
        canView: Boolean(a.can_view),
        canTransact: Boolean(a.can_transact),
        canApprove: Boolean(a.can_approve),
      })),
      staffUsers: staffUsers.map((u) => ({
        id: Number(u.id),
        fullName: String(u.full_name),
        email: String(u.email),
      })),
    };
  }

  async upsertStaffAssignment(
    meta: RequestActorMeta,
    input: {
      userId: number;
      warehouseId: number;
      canView: boolean;
      canTransact: boolean;
      canApprove: boolean;
    },
  ) {
    await executeStatement(
      `INSERT INTO warehouse_staff_assignments (user_id, warehouse_id, can_view, can_transact, can_approve, assigned_by)
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         can_view = VALUES(can_view),
         can_transact = VALUES(can_transact),
         can_approve = VALUES(can_approve),
         assigned_by = VALUES(assigned_by)`,
      [
        input.userId,
        input.warehouseId,
        input.canView ? 1 : 0,
        input.canTransact ? 1 : 0,
        input.canApprove ? 1 : 0,
        meta.actor.user.id,
      ],
    );
    return this.listStaffAssignments();
  }

  async removeStaffAssignment(id: number) {
    await executeStatement(`DELETE FROM warehouse_staff_assignments WHERE id = ?`, [id]);
    return this.listStaffAssignments();
  }
}

export const warehousesService = new WarehousesService();
