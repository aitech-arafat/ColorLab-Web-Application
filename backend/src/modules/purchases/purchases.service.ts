import { Decimal } from 'decimal.js';
import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import {
  executeStatement,
  queryRows,
  withDeadlockRetry,
  withTransaction,
  type SqlParam,
} from '../../config/database.js';
import { AppError } from '../../errors/AppError.js';
import { allocateNextDocumentNumber } from '../../utils/documentNumbering.js';
import type { AuthContextData } from '../auth/auth.types.js';
import {
  getInventoryPolicyFlagsTx,
  postStockTransactionTx,
} from '../inventory/inventory.ledger.js';
import {
  getActorWarehouseScope,
  inventoryRepository,
} from '../inventory/inventory.repository.js';
import type { RequestActorMeta } from '../inventory/inventory.service.js';
import type { UnitDimensionCategory } from '../inventory/inventory.types.js';
import { convertQuantity } from '../inventory/inventory.units.js';
import { allocateLandedCost } from '../inventory/inventory.valuation.js';
import { evaluateThreeWayMatch } from './purchases.matching.js';
import { validatePurchaseReturnLine } from './purchases.returns.js';
import type { PurchaseOrderStatus } from './purchases.types.js';
import {
  canIssueOrReceivePo,
  compareSupplierQuotationsNormalized,
  derivePoReceivingState,
  evaluateGrnReceiptAgainstPo,
  validatePoApprovalAuthority,
} from './purchases.workflow.js';
import { postAccountingEventTx, toIsoDate } from '../accounting/accounting.posting.js';
import { roundMoney } from '../accounting/accounting.pure.js';
import { accountingService } from '../accounting/accounting.service.js';

export function canActorViewPurchaseCosts(actor: AuthContextData): boolean {
  return (
    actor.roles.includes('super_admin') ||
    actor.permissions.includes('purchases.view_costs') ||
    actor.permissions.includes('inventory.view_costs') ||
    actor.permissions.includes('reports.view_financial')
  );
}

function escapeHtml(text: unknown): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export class PurchasesService {
  async getOverview(actor: AuthContextData) {
    const canViewCosts = canActorViewPurchaseCosts(actor);
    const scope = await getActorWarehouseScope(actor);
    const whCond = scope ? `AND po.warehouse_id IN (${scope.map(() => '?').join(',')})` : '';
    const args: SqlParam[] = scope ?? [];

    const [[kpiRow], recentPos, pendingInvoices] = await Promise.all([
      queryRows<RowDataPacket[]>(
        `SELECT
           (SELECT COUNT(*) FROM purchase_requisitions WHERE status IN ('submitted', 'approved')) AS open_requisitions,
           (SELECT COUNT(*) FROM purchase_orders po WHERE po.approval_status = 'pending_approval' AND po.status <> 'cancelled' ${whCond}) AS pending_approval_pos,
           (SELECT COUNT(*) FROM purchase_orders po WHERE po.status IN ('ordered', 'partially_received') ${whCond}) AS open_pos,
           (SELECT COUNT(*) FROM purchase_orders po WHERE po.is_outsourced_service = 1 AND po.status IN ('draft','ordered','partially_received') ${whCond}) AS outsourced_open_pos,
           (SELECT COUNT(*) FROM goods_receipts gr JOIN purchase_orders po ON po.id = gr.purchase_order_id WHERE gr.status IN ('draft','inspected') ${whCond}) AS pending_grns,
           (SELECT COUNT(*) FROM supplier_invoices WHERE matching_status IN ('pending','quantity_mismatch','price_mismatch')) AS discrepancy_invoices,
           (SELECT COALESCE(SUM(po.total_amount), 0) FROM purchase_orders po WHERE po.status <> 'cancelled' AND YEAR(po.order_date) = YEAR(CURDATE()) AND MONTH(po.order_date) = MONTH(CURDATE()) ${whCond}) AS month_spend`,
        [...args, ...args, ...args, ...args, ...args],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT po.*, s.name AS supplier_name, s.supplier_code, w.code AS warehouse_code
         FROM purchase_orders po
         JOIN suppliers s ON s.id = po.supplier_id
         JOIN warehouses w ON w.id = po.warehouse_id
         WHERE 1=1 ${whCond}
         ORDER BY po.created_at DESC LIMIT 12`,
        args,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT si.*, s.name AS supplier_name, po.po_number
         FROM supplier_invoices si
         JOIN suppliers s ON s.id = si.supplier_id
         JOIN purchase_orders po ON po.id = si.purchase_order_id
         WHERE si.matching_status IN ('pending','quantity_mismatch','price_mismatch')
            OR si.approval_status = 'pending_approval'
         ORDER BY si.created_at DESC LIMIT 10`,
      ),
    ]);

    return {
      canViewCosts,
      kpis: {
        openRequisitions: Number(kpiRow?.open_requisitions ?? 0),
        pendingApprovalPos: Number(kpiRow?.pending_approval_pos ?? 0),
        openPos: Number(kpiRow?.open_pos ?? 0),
        outsourcedOpenPos: Number(kpiRow?.outsourced_open_pos ?? 0),
        pendingGrns: Number(kpiRow?.pending_grns ?? 0),
        discrepancyInvoices: Number(kpiRow?.discrepancy_invoices ?? 0),
        monthSpendBdt: canViewCosts ? Number(kpiRow?.month_spend ?? 0) : null,
      },
      recentPos: recentPos.map((po) => ({
        id: Number(po.id),
        poNumber: String(po.po_number),
        supplierId: Number(po.supplier_id),
        supplierName: String(po.supplier_name),
        warehouseCode: String(po.warehouse_code),
        orderDate: String(po.order_date).slice(0, 10),
        expectedDate: po.expected_date ? String(po.expected_date).slice(0, 10) : null,
        status: String(po.status),
        approvalStatus: String(po.approval_status),
        receivingStatus: String(po.receiving_status),
        isOutsourcedService: Boolean(po.is_outsourced_service),
        totalAmount: canViewCosts ? Number(po.total_amount ?? 0) : null,
      })),
      attentionInvoices: pendingInvoices.map((i) => ({
        id: Number(i.id),
        invoiceNumber: String(i.invoice_number),
        poNumber: String(i.po_number),
        supplierName: String(i.supplier_name),
        matchingStatus: String(i.matching_status),
        approvalStatus: String(i.approval_status),
        totalAmount: canViewCosts ? Number(i.total_amount ?? 0) : null,
      })),
    };
  }

  async listRequisitions(actor: AuthContextData) {
    const canViewCosts = canActorViewPurchaseCosts(actor);
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT pr.*, w.code AS warehouse_code, w.name AS warehouse_name,
              pj.job_number, u1.full_name AS requested_by_name, u2.full_name AS approved_by_name
       FROM purchase_requisitions pr
       JOIN warehouses w ON w.id = pr.warehouse_id
       LEFT JOIN production_jobs pj ON pj.id = pr.production_job_id
       LEFT JOIN users u1 ON u1.id = pr.requested_by
       LEFT JOIN users u2 ON u2.id = pr.approved_by
       ORDER BY pr.created_at DESC LIMIT 50`,
    );

    const ids = rows.map((r) => Number(r.id));
    const linesMap = new Map<number, RowDataPacket[]>();
    if (ids.length > 0) {
      const lRows = await queryRows<RowDataPacket[]>(
        `SELECT pri.*, ii.sku, ii.name_en, mu.unit_code, s.name AS preferred_supplier_name
         FROM purchase_requisition_items pri
         JOIN inventory_items ii ON ii.id = pri.inventory_item_id
         JOIN measurement_units mu ON mu.id = pri.unit_id
         LEFT JOIN suppliers s ON s.id = pri.preferred_supplier_id
         WHERE pri.purchase_requisition_id IN (${ids.map(() => '?').join(',')})`,
        ids,
      );
      for (const l of lRows) {
        const arr = linesMap.get(Number(l.purchase_requisition_id)) ?? [];
        arr.push(l);
        linesMap.set(Number(l.purchase_requisition_id), arr);
      }
    }

    return {
      canViewCosts,
      items: rows.map((r) => ({
        id: Number(r.id),
        requisitionNumber: String(r.requisition_number),
        warehouseId: Number(r.warehouse_id),
        warehouseCode: String(r.warehouse_code),
        warehouseName: String(r.warehouse_name),
        productionJobId: r.production_job_id ? Number(r.production_job_id) : null,
        jobNumber: r.job_number ? String(r.job_number) : null,
        priority: String(r.priority),
        neededByDate: r.needed_by_date ? String(r.needed_by_date).slice(0, 10) : null,
        status: String(r.status),
        requestedByName: r.requested_by_name ? String(r.requested_by_name) : null,
        approvedByName: r.approved_by_name ? String(r.approved_by_name) : null,
        notes: r.notes ? String(r.notes) : null,
        createdAt: new Date(r.created_at).toISOString(),
        lines: (linesMap.get(Number(r.id)) ?? []).map((l) => ({
          id: Number(l.id),
          inventoryItemId: Number(l.inventory_item_id),
          sku: String(l.sku),
          itemNameEn: String(l.name_en),
          preferredSupplierId: l.preferred_supplier_id ? Number(l.preferred_supplier_id) : null,
          preferredSupplierName: l.preferred_supplier_name ? String(l.preferred_supplier_name) : null,
          requestedQty: Number(l.requested_qty),
          unitId: Number(l.unit_id),
          unitCode: String(l.unit_code),
          estimatedUnitPrice:
            canViewCosts && l.estimated_unit_price !== null ? Number(l.estimated_unit_price) : null,
        })),
      })),
    };
  }

  async createRequisition(meta: RequestActorMeta, input: Record<string, unknown>) {
    const reqId = await withTransaction(async (conn) => {
      const reqNum = await allocateNextDocumentNumber(conn, 'purchase_requisition');
      const status = input.submitImmediately ? 'submitted' : 'draft';
      const [hdr] = await conn.execute<ResultSetHeader>(
        `INSERT INTO purchase_requisitions (
           requisition_number, warehouse_id, production_job_id, priority, needed_by_date, status, notes, requested_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          reqNum,
          Number(input.warehouseId),
          input.productionJobId ? Number(input.productionJobId) : null,
          String(input.priority ?? 'normal'),
          input.neededByDate ? String(input.neededByDate) : null,
          status,
          input.notes ? String(input.notes) : null,
          meta.actor.user.id,
        ],
      );
      const id = Number(hdr.insertId);
      const items = input.items as Array<Record<string, unknown>>;
      for (const l of items) {
        await conn.execute(
          `INSERT INTO purchase_requisition_items (
             purchase_requisition_id, inventory_item_id, preferred_supplier_id, requested_qty, unit_id, estimated_unit_price, notes
           ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            id,
            Number(l.inventoryItemId),
            l.preferredSupplierId ? Number(l.preferredSupplierId) : null,
            Number(l.requestedQty),
            Number(l.unitId),
            l.estimatedUnitPrice !== undefined && l.estimatedUnitPrice !== null ? Number(l.estimatedUnitPrice) : null,
            l.notes ? String(l.notes) : null,
          ],
        );
      }

      await inventoryRepository.writeAuditLogTx(conn, {
        actorUserId: meta.actor.user.id,
        moduleKey: 'purchase_management',
        actionType: 'purchase_requisition_created',
        entityType: 'purchase_requisitions',
        entityId: id,
        summary: `Created requisition ${reqNum}`,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      return id;
    });
    return { requisitionId: reqId };
  }

  async generateLowStockRequisition(meta: RequestActorMeta, warehouseId: number) {
    const lowItems = await queryRows<RowDataPacket[]>(
      `SELECT ii.id, ii.unit_id, ii.purchase_unit_id, ii.preferred_supplier_id, ii.reorder_level, ii.reorder_quantity,
              ii.last_purchase_cost, ii.average_unit_cost,
              COALESCE(SUM(GREATEST(0, sb.quantity_on_hand - sb.quantity_reserved - sb.quantity_damaged)), 0) AS usable_qty
       FROM inventory_items ii
       LEFT JOIN stock_balances sb ON sb.inventory_item_id = ii.id AND sb.warehouse_id = ?
       WHERE ii.deleted_at IS NULL AND ii.archived_at IS NULL AND ii.is_active = 1
         AND ii.item_classification NOT IN ('non_stock_service', 'outsourced_service')
       GROUP BY ii.id
       HAVING usable_qty <= GREATEST(ii.reorder_level, ii.min_stock_level)
          AND GREATEST(ii.reorder_level, ii.min_stock_level) > 0
       LIMIT 30`,
      [warehouseId],
    );

    if (lowItems.length === 0) {
      throw new AppError(
        'No active low-stock items require replenishment in this warehouse.',
        422,
        'NO_LOW_STOCK_ITEMS',
      );
    }

    return this.createRequisition(meta, {
      warehouseId,
      priority: 'high',
      submitImmediately: true,
      notes: 'Auto-generated from low-stock reorder threshold replenishment scan',
      items: lowItems.map((it) => ({
        inventoryItemId: Number(it.id),
        preferredSupplierId: it.preferred_supplier_id ? Number(it.preferred_supplier_id) : null,
        requestedQty:
          Number(it.reorder_quantity ?? 0) > 0
            ? Number(it.reorder_quantity)
            : Math.max(1, Number(it.reorder_level ?? 1)),
        unitId: Number(it.unit_id),
        estimatedUnitPrice:
          it.last_purchase_cost !== null
            ? Number(it.last_purchase_cost)
            : Number(it.average_unit_cost ?? 0),
      })),
    });
  }

  async approveRequisition(meta: RequestActorMeta, reqId: number) {
    await executeStatement(
      `UPDATE purchase_requisitions
       SET status = 'approved', approved_by = ?, approved_at = NOW()
       WHERE id = ? AND status IN ('draft', 'submitted')`,
      [meta.actor.user.id, reqId],
    );
    await executeStatement(
      `UPDATE purchase_requisition_items SET approved_qty = COALESCE(approved_qty, requested_qty)
       WHERE purchase_requisition_id = ?`,
      [reqId],
    );
    return { requisitionId: reqId, status: 'approved' };
  }

  async rejectRequisition(reqId: number) {
    await executeStatement(
      `UPDATE purchase_requisitions SET status = 'rejected' WHERE id = ? AND status IN ('draft','submitted')`,
      [reqId],
    );
    return { requisitionId: reqId, status: 'rejected' };
  }

  async listQuotations(actor: AuthContextData) {
    const canViewCosts = canActorViewPurchaseCosts(actor);
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT sq.*, s.name AS supplier_name, s.supplier_code, pr.requisition_number
       FROM supplier_quotations sq
       JOIN suppliers s ON s.id = sq.supplier_id
       LEFT JOIN purchase_requisitions pr ON pr.id = sq.purchase_requisition_id
       ORDER BY sq.created_at DESC LIMIT 40`,
    );

    const ids = rows.map((r) => Number(r.id));
    const linesMap = new Map<number, RowDataPacket[]>();
    if (ids.length > 0) {
      const lRows = await queryRows<RowDataPacket[]>(
        `SELECT sqi.*, ii.sku, ii.name_en, mu.unit_code
         FROM supplier_quotation_items sqi
         JOIN inventory_items ii ON ii.id = sqi.inventory_item_id
         JOIN measurement_units mu ON mu.id = sqi.unit_id
         WHERE sqi.supplier_quotation_id IN (${ids.map(() => '?').join(',')})`,
        ids,
      );
      for (const l of lRows) {
        const arr = linesMap.get(Number(l.supplier_quotation_id)) ?? [];
        arr.push(l);
        linesMap.set(Number(l.supplier_quotation_id), arr);
      }
    }

    return {
      canViewCosts,
      items: rows.map((r) => ({
        id: Number(r.id),
        quotationNumber: String(r.quotation_number),
        supplierId: Number(r.supplier_id),
        supplierCode: String(r.supplier_code),
        supplierName: String(r.supplier_name),
        requisitionNumber: r.requisition_number ? String(r.requisition_number) : null,
        supplierQuoteRef: r.supplier_quote_ref ? String(r.supplier_quote_ref) : null,
        quoteDate: String(r.quote_date).slice(0, 10),
        validUntil: r.valid_until ? String(r.valid_until).slice(0, 10) : null,
        leadTimeDays: r.lead_time_days !== null ? Number(r.lead_time_days) : null,
        status: String(r.status),
        totalAmount: canViewCosts ? Number(r.total_amount ?? 0) : null,
        lines: (linesMap.get(Number(r.id)) ?? []).map((l) => ({
          id: Number(l.id),
          inventoryItemId: Number(l.inventory_item_id),
          sku: String(l.sku),
          itemNameEn: String(l.name_en),
          unitId: Number(l.unit_id),
          unitCode: String(l.unit_code),
          quantity: Number(l.quantity),
          unitPrice: canViewCosts ? Number(l.unit_price) : null,
          taxRatePercent: Number(l.tax_rate_percent ?? 0),
          lineTotal: canViewCosts ? Number(l.line_total) : null,
        })),
      })),
    };
  }

  async createQuotation(meta: RequestActorMeta, input: Record<string, unknown>) {
    const quotId = await withTransaction(async (conn) => {
      const num = await allocateNextDocumentNumber(conn, 'supplier_quotation');
      const items = input.items as Array<Record<string, unknown>>;
      let subtotal = new Decimal(0);
      let taxSum = new Decimal(0);

      for (const l of items) {
        const base = new Decimal(Number(l.quantity)).mul(Number(l.unitPrice));
        const tx = base.mul(Number(l.taxRatePercent ?? 0)).div(100);
        subtotal = subtotal.plus(base);
        taxSum = taxSum.plus(tx);
      }
      const disc = new Decimal(Number(input.discountAmount ?? 0));
      const fr = new Decimal(Number(input.freightAmount ?? 0));
      const total = subtotal.minus(disc).plus(taxSum).plus(fr);

      const [hdr] = await conn.execute<ResultSetHeader>(
        `INSERT INTO supplier_quotations (
           quotation_number, supplier_id, purchase_requisition_id, supplier_quote_ref, quote_date, valid_until,
           currency_code, subtotal_amount, discount_amount, tax_amount, freight_amount, total_amount,
           lead_time_days, payment_terms, status, notes, created_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'received', ?, ?)`,
        [
          num,
          Number(input.supplierId),
          input.purchaseRequisitionId ? Number(input.purchaseRequisitionId) : null,
          input.supplierQuoteRef ? String(input.supplierQuoteRef) : null,
          String(input.quoteDate),
          input.validUntil ? String(input.validUntil) : null,
          String(input.currencyCode ?? 'BDT'),
          Number(subtotal.toFixed(2)),
          Number(disc.toFixed(2)),
          Number(taxSum.toFixed(2)),
          Number(fr.toFixed(2)),
          Number(total.toFixed(2)),
          input.leadTimeDays !== undefined && input.leadTimeDays !== null ? Number(input.leadTimeDays) : null,
          input.paymentTerms ? String(input.paymentTerms) : null,
          input.notes ? String(input.notes) : null,
          meta.actor.user.id,
        ],
      );
      const id = Number(hdr.insertId);
      for (const l of items) {
        const base = new Decimal(Number(l.quantity)).mul(Number(l.unitPrice));
        const tx = base.mul(Number(l.taxRatePercent ?? 0)).div(100);
        await conn.execute(
          `INSERT INTO supplier_quotation_items (
             supplier_quotation_id, inventory_item_id, unit_id, quantity, unit_price, tax_rate_percent, line_total, lead_time_days, notes
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            id,
            Number(l.inventoryItemId),
            Number(l.unitId),
            Number(l.quantity),
            Number(l.unitPrice),
            Number(l.taxRatePercent ?? 0),
            Number(base.plus(tx).toFixed(2)),
            l.leadTimeDays !== undefined && l.leadTimeDays !== null ? Number(l.leadTimeDays) : null,
            l.notes ? String(l.notes) : null,
          ],
        );
        await conn.execute(
          `INSERT INTO supplier_price_history (supplier_id, inventory_item_id, source_type, source_id, unit_price, recorded_by)
           VALUES (?, ?, 'quotation', ?, ?, ?)`,
          [Number(input.supplierId), Number(l.inventoryItemId), id, Number(l.unitPrice), meta.actor.user.id],
        );
      }

      return id;
    });
    return { quotationId: quotId };
  }

  async compareQuotationsForItem(actor: AuthContextData, inventoryItemId: number) {
    const canViewCosts = canActorViewPurchaseCosts(actor);
    if (!canViewCosts) {
      return { canViewCosts: false, candidates: [] };
    }
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT sq.id AS quotation_id, sq.quotation_number, sq.supplier_id, s.name AS supplier_name,
              sq.freight_amount, sq.subtotal_amount, sq.lead_time_days,
              sqi.unit_price, sqi.tax_rate_percent, sqi.quantity,
              mu.base_multiplier
       FROM supplier_quotation_items sqi
       JOIN supplier_quotations sq ON sq.id = sqi.supplier_quotation_id
       JOIN suppliers s ON s.id = sq.supplier_id
       JOIN measurement_units mu ON mu.id = sqi.unit_id
       WHERE sqi.inventory_item_id = ? AND sq.status IN ('received','evaluated','selected')
       ORDER BY sq.quote_date DESC LIMIT 20`,
      [inventoryItemId],
    );

    const compared = compareSupplierQuotationsNormalized(
      rows.map((r) => ({
        quotationId: Number(r.quotation_id),
        supplierId: Number(r.supplier_id),
        supplierName: String(r.supplier_name),
        unitPrice: Number(r.unit_price),
        conversionToBaseFactor: Number(r.base_multiplier ?? 1),
        taxPercent: Number(r.tax_rate_percent ?? 0),
        freightAllocatedPerUnit:
          Number(r.quantity) > 0 && Number(r.subtotal_amount) > 0
            ? Number(new Decimal(r.freight_amount ?? 0).div(r.quantity).toFixed(4))
            : 0,
        leadTimeDays: Number(r.lead_time_days ?? 0),
      })),
    );
    return { canViewCosts: true, candidates: compared };
  }

  async listPurchaseOrders(actor: AuthContextData, outsourcedOnly = false) {
    const canViewCosts = canActorViewPurchaseCosts(actor);
    const scope = await getActorWarehouseScope(actor);
    const conds: string[] = ['1=1'];
    const args: SqlParam[] = [];
    if (scope) {
      conds.push(`po.warehouse_id IN (${scope.map(() => '?').join(',')})`);
      args.push(...scope);
    }
    if (outsourcedOnly) conds.push('po.is_outsourced_service = 1');

    const rows = await queryRows<RowDataPacket[]>(
      `SELECT po.*, s.name AS supplier_name, s.supplier_code, w.code AS warehouse_code, w.name AS warehouse_name,
              pj.job_number, u1.full_name AS created_by_name, u2.full_name AS approved_by_name
       FROM purchase_orders po
       JOIN suppliers s ON s.id = po.supplier_id
       JOIN warehouses w ON w.id = po.warehouse_id
       LEFT JOIN production_jobs pj ON pj.id = po.production_job_id
       LEFT JOIN users u1 ON u1.id = po.created_by
       LEFT JOIN users u2 ON u2.id = po.approved_by
       WHERE ${conds.join(' AND ')}
       ORDER BY po.created_at DESC LIMIT 60`,
      args,
    );

    return {
      canViewCosts,
      items: rows.map((r) => ({
        id: Number(r.id),
        poNumber: String(r.po_number),
        supplierId: Number(r.supplier_id),
        supplierCode: String(r.supplier_code),
        supplierName: String(r.supplier_name),
        warehouseId: Number(r.warehouse_id),
        warehouseCode: String(r.warehouse_code),
        warehouseName: String(r.warehouse_name),
        jobNumber: r.job_number ? String(r.job_number) : null,
        isOutsourcedService: Boolean(r.is_outsourced_service),
        orderDate: String(r.order_date).slice(0, 10),
        expectedDate: r.expected_date ? String(r.expected_date).slice(0, 10) : null,
        status: String(r.status),
        approvalStatus: String(r.approval_status),
        receivingStatus: String(r.receiving_status),
        invoiceMatchingStatus: String(r.invoice_matching_status),
        totalAmount: canViewCosts ? Number(r.total_amount ?? 0) : null,
        createdByName: r.created_by_name ? String(r.created_by_name) : null,
        approvedByName: r.approved_by_name ? String(r.approved_by_name) : null,
        createdAt: new Date(r.created_at).toISOString(),
      })),
    };
  }

  async getPurchaseOrderDetail(actor: AuthContextData, poId: number) {
    const canViewCosts = canActorViewPurchaseCosts(actor);
    const [poRows, items, grns, invoices, history] = await Promise.all([
      queryRows<RowDataPacket[]>(
        `SELECT po.*, s.name AS supplier_name, s.supplier_code, s.phone AS supplier_phone, s.email AS supplier_email,
                w.code AS warehouse_code, w.name AS warehouse_name, pj.job_number,
                u1.full_name AS created_by_name, u2.full_name AS approved_by_name
         FROM purchase_orders po
         JOIN suppliers s ON s.id = po.supplier_id
         JOIN warehouses w ON w.id = po.warehouse_id
         LEFT JOIN production_jobs pj ON pj.id = po.production_job_id
         LEFT JOIN users u1 ON u1.id = po.created_by
         LEFT JOIN users u2 ON u2.id = po.approved_by
         WHERE po.id = ?`,
        [poId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT poi.*, ii.sku, ii.item_code, ii.name_en, mu.unit_code AS purchase_unit_code, bu.unit_code AS base_unit_code
         FROM purchase_order_items poi
         LEFT JOIN inventory_items ii ON ii.id = poi.inventory_item_id
         LEFT JOIN measurement_units mu ON mu.id = COALESCE(poi.purchase_unit_id, ii.unit_id)
         LEFT JOIN measurement_units bu ON bu.id = ii.unit_id
         WHERE poi.purchase_order_id = ?`,
        [poId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT * FROM goods_receipts WHERE purchase_order_id = ? ORDER BY received_at DESC`,
        [poId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT * FROM supplier_invoices WHERE purchase_order_id = ? ORDER BY created_at DESC`,
        [poId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT psh.*, u.full_name AS actor_name
         FROM purchase_status_history psh
         LEFT JOIN users u ON u.id = psh.changed_by
         WHERE psh.purchase_order_id = ? ORDER BY psh.created_at DESC`,
        [poId],
      ),
    ]);

    const po = poRows[0];
    if (!po) throw new AppError('Purchase order not found.', 404, 'PO_NOT_FOUND');

    return {
      canViewCosts,
      po: {
        id: Number(po.id),
        poNumber: String(po.po_number),
        supplierId: Number(po.supplier_id),
        supplierCode: String(po.supplier_code),
        supplierName: String(po.supplier_name),
        supplierPhone: String(po.supplier_phone),
        supplierEmail: po.supplier_email ? String(po.supplier_email) : null,
        warehouseId: Number(po.warehouse_id),
        warehouseCode: String(po.warehouse_code),
        warehouseName: String(po.warehouse_name),
        productionJobId: po.production_job_id ? Number(po.production_job_id) : null,
        jobNumber: po.job_number ? String(po.job_number) : null,
        isOutsourcedService: Boolean(po.is_outsourced_service),
        orderDate: String(po.order_date).slice(0, 10),
        expectedDate: po.expected_date ? String(po.expected_date).slice(0, 10) : null,
        status: String(po.status),
        approvalStatus: String(po.approval_status),
        receivingStatus: String(po.receiving_status),
        invoiceMatchingStatus: String(po.invoice_matching_status),
        paymentTerms: po.payment_terms ? String(po.payment_terms) : null,
        deliveryTerms: po.delivery_terms ? String(po.delivery_terms) : null,
        notes: po.notes ? String(po.notes) : null,
        subtotalAmount: canViewCosts ? Number(po.subtotal_amount ?? 0) : null,
        discountAmount: canViewCosts ? Number(po.discount_amount ?? 0) : null,
        taxAmount: canViewCosts ? Number(po.tax_amount ?? 0) : null,
        freightAmount: canViewCosts ? Number(po.freight_amount ?? 0) : null,
        otherExpenses: canViewCosts ? Number(po.other_expenses ?? 0) : null,
        totalAmount: canViewCosts ? Number(po.total_amount ?? 0) : null,
        createdByName: po.created_by_name ? String(po.created_by_name) : null,
        approvedByName: po.approved_by_name ? String(po.approved_by_name) : null,
      },
      items: items.map((l) => ({
        id: Number(l.id),
        itemType: String(l.item_type),
        inventoryItemId: l.inventory_item_id ? Number(l.inventory_item_id) : null,
        sku: l.sku ? String(l.sku) : null,
        description: String(l.description_snapshot || l.name_en || 'Service item'),
        purchaseUnitCode: l.purchase_unit_code ? String(l.purchase_unit_code) : null,
        baseUnitCode: l.base_unit_code ? String(l.base_unit_code) : null,
        orderedQuantity: Number(l.ordered_quantity),
        baseOrderedQuantity: Number(l.base_ordered_quantity),
        receivedQuantity: Number(l.received_quantity),
        baseReceivedQuantity: Number(l.base_received_quantity),
        acceptedQuantity: Number(l.accepted_quantity),
        rejectedQuantity: Number(l.rejected_quantity),
        unitPrice: canViewCosts ? Number(l.unit_price) : null,
        taxRatePercent: Number(l.tax_rate_percent ?? 0),
        taxAmount: canViewCosts ? Number(l.tax_amount ?? 0) : null,
        lineTotal: canViewCosts ? Number(l.line_total) : null,
      })),
      goodsReceipts: grns.map((g) => ({
        id: Number(g.id),
        receiptNumber: String(g.receipt_number),
        status: String(g.status),
        inspectionStatus: String(g.inspection_status),
        receivedAt: new Date(g.received_at).toISOString(),
      })),
      invoices: invoices.map((i) => ({
        id: Number(i.id),
        invoiceNumber: String(i.invoice_number),
        matchingStatus: String(i.matching_status),
        approvalStatus: String(i.approval_status),
        totalAmount: canViewCosts ? Number(i.total_amount) : null,
      })),
      history: history.map((h) => ({
        id: Number(h.id),
        fromStatus: h.from_status ? String(h.from_status) : null,
        toStatus: String(h.to_status),
        actorName: h.actor_name ? String(h.actor_name) : null,
        notes: h.notes ? String(h.notes) : null,
        createdAt: new Date(h.created_at).toISOString(),
      })),
    };
  }

  async createPurchaseOrder(meta: RequestActorMeta, input: Record<string, unknown>) {
    const scope = await getActorWarehouseScope(meta.actor);
    const warehouseId = Number(input.warehouseId);
    if (scope && !scope.includes(warehouseId)) {
      throw new AppError('Warehouse access denied.', 403, 'WAREHOUSE_SCOPE_DENIED');
    }

    const poId = await withTransaction(async (conn) => {
      const poNumber = await allocateNextDocumentNumber(conn, 'purchase_order');
      const items = input.items as Array<Record<string, unknown>>;

      let subtotal = new Decimal(0);
      let taxSum = new Decimal(0);
      const preparedLines: Array<{
        itemType: string;
        inventoryItemId: number | null;
        descriptionSnapshot: string;
        purchaseUnitId: number | null;
        conversionFactor: number;
        orderedQuantity: number;
        baseOrderedQuantity: number;
        unitPrice: number;
        discountAmount: number;
        taxRatePercent: number;
        taxAmount: number;
        lineTotal: number;
        productionJobId: number | null;
        productionTaskId: number | null;
      }> = [];

      for (const line of items) {
        const invId = line.inventoryItemId ? Number(line.inventoryItemId) : null;
        let desc = line.descriptionSnapshot ? String(line.descriptionSnapshot) : '';
        let purUnitId = line.purchaseUnitId ? Number(line.purchaseUnitId) : null;
        let convFactor = 1;
        let baseQty = Number(line.orderedQuantity);

        if (invId) {
          const [itRows] = await conn.execute<RowDataPacket[]>(
            `SELECT ii.id, ii.name_en, ii.unit_id, ii.sheets_per_ream, ii.density_g_per_ml,
                    ii.roll_width, ii.roll_length, mu.unit_code AS base_code, mu.dimension_category AS base_dim,
                    mu.base_reference_unit_code AS base_ref, mu.base_multiplier AS base_mult
             FROM inventory_items ii
             JOIN measurement_units mu ON mu.id = ii.unit_id
             WHERE ii.id = ? AND ii.deleted_at IS NULL`,
            [invId],
          );
          const it = itRows[0];
          if (!it) throw new AppError(`Inventory item #${invId} not found.`, 404, 'ITEM_NOT_FOUND');
          if (!desc) desc = String(it.name_en);
          if (!purUnitId) purUnitId = Number(it.unit_id);

          if (purUnitId !== Number(it.unit_id)) {
            const [uRows] = await conn.execute<RowDataPacket[]>(
              `SELECT id, unit_code, dimension_category, base_reference_unit_code, base_multiplier
               FROM measurement_units WHERE id = ?`,
              [purUnitId],
            );
            const u = uRows[0];
            if (u) {
              const itemSpecificConversions = await inventoryRepository.loadItemUnitConversionsTx(conn, invId);
              const conv = convertQuantity(Number(line.orderedQuantity), {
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
                  id: Number(it.unit_id),
                  unitCode: String(it.base_code),
                  nameEn: '',
                  nameBn: '',
                  symbol: '',
                  dimensionCategory: String(it.base_dim) as UnitDimensionCategory,
                  baseReferenceUnitCode: it.base_ref ? String(it.base_ref) : null,
                  baseMultiplier: Number(it.base_mult ?? 1),
                },
                itemSpecificConversions,
                sheetsPerReam: it.sheets_per_ream ? Number(it.sheets_per_ream) : null,
                densityGPerMl: it.density_g_per_ml ? Number(it.density_g_per_ml) : null,
                rollWidthMeters: it.roll_width ? Number(it.roll_width) : null,
                rollLengthMeters: it.roll_length ? Number(it.roll_length) : null,
              });
              baseQty = conv.convertedQuantity;
              convFactor = conv.factor;
            }
          }
        }

        const gross = new Decimal(Number(line.orderedQuantity)).mul(Number(line.unitPrice));
        const disc = new Decimal(Number(line.discountAmount ?? 0));
        const taxable = Decimal.max(0, gross.minus(disc));
        const txAmt = taxable.mul(Number(line.taxRatePercent ?? 0)).div(100);
        const lineTot = taxable.plus(txAmt);

        subtotal = subtotal.plus(gross);
        taxSum = taxSum.plus(txAmt);

        preparedLines.push({
          itemType: String(line.itemType ?? 'inventory_item'),
          inventoryItemId: invId,
          descriptionSnapshot: desc || 'Outsourced service',
          purchaseUnitId: purUnitId,
          conversionFactor: convFactor,
          orderedQuantity: Number(line.orderedQuantity),
          baseOrderedQuantity: baseQty,
          unitPrice: Number(line.unitPrice),
          discountAmount: Number(disc.toFixed(2)),
          taxRatePercent: Number(line.taxRatePercent ?? 0),
          taxAmount: Number(txAmt.toFixed(2)),
          lineTotal: Number(lineTot.toFixed(2)),
          productionJobId: line.productionJobId ? Number(line.productionJobId) : null,
          productionTaskId: line.productionTaskId ? Number(line.productionTaskId) : null,
        });
      }

      const hdrDisc = new Decimal(Number(input.discountAmount ?? 0));
      const freight = new Decimal(Number(input.freightAmount ?? 0));
      const other = new Decimal(Number(input.otherExpenses ?? 0));
      const totalAmount = Decimal.max(0, subtotal.minus(hdrDisc).plus(taxSum).plus(freight).plus(other));
      const approvalStatus = input.submitForApproval ? 'pending_approval' : 'pending_approval';

      const [hdrRes] = await conn.execute<ResultSetHeader>(
        `INSERT INTO purchase_orders (
           po_number, supplier_id, warehouse_id, requisition_id, supplier_quotation_id,
           production_job_id, production_task_id, is_outsourced_service,
           status, approval_status, order_date, expected_date,
           subtotal_amount, discount_amount, tax_amount, freight_amount, other_expenses, total_amount,
           payment_terms, delivery_terms, notes, created_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          poNumber,
          Number(input.supplierId),
          warehouseId,
          input.requisitionId ? Number(input.requisitionId) : null,
          input.supplierQuotationId ? Number(input.supplierQuotationId) : null,
          input.productionJobId ? Number(input.productionJobId) : null,
          input.productionTaskId ? Number(input.productionTaskId) : null,
          input.isOutsourcedService ? 1 : 0,
          approvalStatus,
          String(input.orderDate),
          input.expectedDate ? String(input.expectedDate) : null,
          Number(subtotal.toFixed(2)),
          Number(hdrDisc.toFixed(2)),
          Number(taxSum.toFixed(2)),
          Number(freight.toFixed(2)),
          Number(other.toFixed(2)),
          Number(totalAmount.toFixed(2)),
          input.paymentTerms ? String(input.paymentTerms) : null,
          input.deliveryTerms ? String(input.deliveryTerms) : null,
          input.notes ? String(input.notes) : null,
          meta.actor.user.id,
        ],
      );
      const id = Number(hdrRes.insertId);

      for (const pl of preparedLines) {
        await conn.execute(
          `INSERT INTO purchase_order_items (
             purchase_order_id, item_type, inventory_item_id, description_snapshot, purchase_unit_id,
             conversion_factor, ordered_quantity, base_ordered_quantity, unit_price, discount_amount,
             tax_rate_percent, tax_amount, line_total, production_job_id, production_task_id
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            id,
            pl.itemType,
            pl.inventoryItemId,
            pl.descriptionSnapshot,
            pl.purchaseUnitId,
            pl.conversionFactor,
            pl.orderedQuantity,
            pl.baseOrderedQuantity,
            pl.unitPrice,
            pl.discountAmount,
            pl.taxRatePercent,
            pl.taxAmount,
            pl.lineTotal,
            pl.productionJobId,
            pl.productionTaskId,
          ],
        );
      }

      if (input.requisitionId) {
        await conn.execute(
          `UPDATE purchase_requisitions SET status = 'converted_to_po' WHERE id = ?`,
          [Number(input.requisitionId)],
        );
      }
      if (input.supplierQuotationId) {
        await conn.execute(
          `UPDATE supplier_quotations SET status = 'selected' WHERE id = ?`,
          [Number(input.supplierQuotationId)],
        );
      }

      await conn.execute(
        `INSERT INTO purchase_status_history (purchase_order_id, from_status, to_status, changed_by, notes)
         VALUES (?, NULL, 'draft', ?, 'Purchase order created')`,
        [id, meta.actor.user.id],
      );

      await inventoryRepository.writeAuditLogTx(conn, {
        actorUserId: meta.actor.user.id,
        moduleKey: 'purchase_management',
        actionType: 'purchase_order_created',
        entityType: 'purchase_orders',
        entityId: id,
        summary: `Created Purchase Order ${poNumber}`,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      return id;
    });

    return this.getPurchaseOrderDetail(meta.actor, poId);
  }

  async approvePurchaseOrder(meta: RequestActorMeta, poId: number) {
    await withTransaction(async (conn) => {
      const [rows] = await conn.execute<RowDataPacket[]>(
        `SELECT * FROM purchase_orders WHERE id = ? FOR UPDATE`,
        [poId],
      );
      const po = rows[0];
      if (!po) throw new AppError('Purchase order not found.', 404, 'PO_NOT_FOUND');

      const authCheck = validatePoApprovalAuthority({
        createdBy: po.created_by ? Number(po.created_by) : null,
        approverUserId: meta.actor.user.id,
        allowSelfApproval: meta.actor.roles.includes('super_admin'),
      });
      if (!authCheck.ok) {
        throw new AppError(authCheck.errorMessage!, 403, 'SELF_APPROVAL_BLOCKED');
      }

      const fromStatus = String(po.status);
      await conn.execute(
        `UPDATE purchase_orders
         SET approval_status = 'approved', status = IF(status = 'draft', 'ordered', status),
             approved_by = ?, approved_at = NOW()
         WHERE id = ?`,
        [meta.actor.user.id, poId],
      );

      await conn.execute(
        `INSERT INTO purchase_status_history (purchase_order_id, from_status, to_status, changed_by, notes)
         VALUES (?, ?, 'ordered', ?, 'Approved & issued to supplier')`,
        [poId, fromStatus, meta.actor.user.id],
      );

      await inventoryRepository.writeAuditLogTx(conn, {
        actorUserId: meta.actor.user.id,
        moduleKey: 'purchase_management',
        actionType: 'purchase_order_approved',
        entityType: 'purchase_orders',
        entityId: poId,
        summary: `Approved PO ${String(po.po_number)}`,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
    });

    return this.getPurchaseOrderDetail(meta.actor, poId);
  }

  async cancelPurchaseOrder(meta: RequestActorMeta, poId: number, reason: string) {
    await withTransaction(async (conn) => {
      const [rows] = await conn.execute<RowDataPacket[]>(
        `SELECT * FROM purchase_orders WHERE id = ? FOR UPDATE`,
        [poId],
      );
      const po = rows[0];
      if (!po) throw new AppError('Purchase order not found.', 404, 'PO_NOT_FOUND');
      if (po.receiving_status !== 'not_received') {
        throw new AppError('Cannot cancel a PO that already has goods receipts.', 409, 'PO_ALREADY_RECEIVED');
      }
      await conn.execute(
        `UPDATE purchase_orders SET status = 'cancelled', rejection_reason = ? WHERE id = ?`,
        [reason, poId],
      );
      await conn.execute(
        `INSERT INTO purchase_status_history (purchase_order_id, from_status, to_status, changed_by, notes)
         VALUES (?, ?, 'cancelled', ?, ?)`,
        [poId, String(po.status), meta.actor.user.id, reason],
      );
    });
    return this.getPurchaseOrderDetail(meta.actor, poId);
  }

  async getPrintablePoHtml(actor: AuthContextData, poId: number) {
    const detail = await this.getPurchaseOrderDetail(actor, poId);
    const p = detail.po;
    const rowsHtml = detail.items
      .map(
        (l, idx) => `<tr>
          <td>${idx + 1}</td>
          <td>${escapeHtml(l.sku ?? '-')}</td>
          <td>${escapeHtml(l.description)}</td>
          <td>${l.orderedQuantity} ${escapeHtml(l.purchaseUnitCode ?? '')}</td>
          <td>${detail.canViewCosts ? `৳${Number(l.unitPrice ?? 0).toFixed(2)}` : 'Restricted'}</td>
          <td>${detail.canViewCosts ? `৳${Number(l.lineTotal ?? 0).toFixed(2)}` : 'Restricted'}</td>
        </tr>`,
      )
      .join('');

    return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(p.poNumber)} - ColorLab Printers</title>
<style>
  body{font-family:Arial,sans-serif;color:#142B4A;margin:28px;font-size:13px}
  .hdr{display:flex;justify-content:space-between;border-bottom:3px solid #142B4A;padding-bottom:12px;margin-bottom:16px}
  .brand h1{margin:0;font-size:20px} .meta{color:#475569;font-size:12px}
  .box{background:#f8fafc;border:1px solid #cbd5e1;padding:10px;border-radius:6px;margin-bottom:14px}
  table{width:100%;border-collapse:collapse;margin-top:10px}
  th,td{border:1px solid #cbd5e1;padding:7px 9px;text-align:left}
  th{background:#142B4A;color:#fff}
  @media print{.no-print{display:none}}
</style></head><body>
  <div class="no-print" style="margin-bottom:12px"><button onclick="window.print()">Print Purchase Order</button></div>
  <div class="hdr">
    <div class="brand"><h1>ColorLab Printers (কালারল্যাব প্রিন্টার্স)</h1><div class="meta">Laksam Bypass, Cumilla, Bangladesh • Phone: 01575820538</div></div>
    <div style="text-align:right"><strong>PURCHASE ORDER / ক্রয় আদেশ</strong><div>${escapeHtml(p.poNumber)}</div><div class="meta">Date: ${escapeHtml(p.orderDate)} • Expected: ${escapeHtml(p.expectedDate ?? 'TBD')}</div></div>
  </div>
  <div class="box">
    <strong>Supplier:</strong> ${escapeHtml(p.supplierName)} (${escapeHtml(p.supplierCode)}) • Tel: ${escapeHtml(p.supplierPhone)}<br>
    <strong>Deliver To Warehouse:</strong> ${escapeHtml(p.warehouseName)} (${escapeHtml(p.warehouseCode)}) • <strong>Status:</strong> ${escapeHtml(p.status.toUpperCase())} / ${escapeHtml(p.approvalStatus)}
  </div>
  <table>
    <thead><tr><th>#</th><th>SKU</th><th>Description</th><th>Qty</th><th>Unit Price</th><th>Line Total</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  ${
    detail.canViewCosts
      ? `<div style="text-align:right;margin-top:14px;font-size:14px">
          Subtotal: ৳${Number(p.subtotalAmount ?? 0).toFixed(2)} | Tax: ৳${Number(p.taxAmount ?? 0).toFixed(2)} | Freight: ৳${Number(p.freightAmount ?? 0).toFixed(2)}<br>
          <strong>Grand Total: ৳${Number(p.totalAmount ?? 0).toFixed(2)}</strong>
        </div>`
      : '<p><em>Monetary totals redacted for non-cost role.</em></p>'
  }
</body></html>`;
  }

  async listGoodsReceipts(actor: AuthContextData) {
    const canViewCosts = canActorViewPurchaseCosts(actor);
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT gr.*, po.po_number, s.name AS supplier_name, w.code AS warehouse_code, w.name AS warehouse_name,
              u.full_name AS received_by_name,
              (SELECT COUNT(*) FROM goods_receipt_items gri WHERE gri.goods_receipt_id = gr.id) AS line_count,
              (SELECT COALESCE(SUM(lcr.amount), 0) FROM landed_cost_records lcr WHERE lcr.goods_receipt_id = gr.id) AS landed_cost_total
       FROM goods_receipts gr
       JOIN purchase_orders po ON po.id = gr.purchase_order_id
       JOIN suppliers s ON s.id = po.supplier_id
       JOIN warehouses w ON w.id = gr.warehouse_id
       LEFT JOIN users u ON u.id = gr.received_by
       ORDER BY gr.received_at DESC LIMIT 50`,
    );

    return {
      canViewCosts,
      items: rows.map((r) => ({
        id: Number(r.id),
        receiptNumber: String(r.receipt_number),
        purchaseOrderId: Number(r.purchase_order_id),
        poNumber: String(r.po_number),
        supplierName: String(r.supplier_name),
        warehouseCode: String(r.warehouse_code),
        warehouseName: String(r.warehouse_name),
        status: String(r.status),
        inspectionStatus: String(r.inspection_status),
        lineCount: Number(r.line_count ?? 0),
        landedCostTotal: canViewCosts ? Number(r.landed_cost_total ?? 0) : null,
        receivedByName: r.received_by_name ? String(r.received_by_name) : null,
        receivedAt: new Date(r.received_at).toISOString(),
      })),
    };
  }

  async createAndPostGoodsReceipt(meta: RequestActorMeta, input: Record<string, unknown>) {
    const hasOverReceiptOverride =
      meta.actor.roles.includes('super_admin') ||
      meta.actor.permissions.includes('purchases.approve_over_receipt');

    return withDeadlockRetry(() =>
      withTransaction(async (conn) => {
        const poId = Number(input.purchaseOrderId);
        const warehouseId = Number(input.warehouseId);
        const [poRows] = await conn.execute<RowDataPacket[]>(
          `SELECT * FROM purchase_orders WHERE id = ? FOR UPDATE`,
          [poId],
        );
        const po = poRows[0];
        if (!po) throw new AppError('Purchase order not found.', 404, 'PO_NOT_FOUND');

        const canReceive = canIssueOrReceivePo({
          status: String(po.status) as PurchaseOrderStatus,
          approvalStatus: String(po.approval_status) as 'not_required' | 'pending_approval' | 'approved' | 'rejected',
        });
        if (!canReceive.ok) {
          throw new AppError(canReceive.reason!, 409, 'PO_NOT_RECEIVABLE');
        }

        const policy = await getInventoryPolicyFlagsTx(conn);
        const [poItems] = await conn.execute<RowDataPacket[]>(
          `SELECT poi.*, ii.unit_id AS base_unit_id, ii.requires_qc
           FROM purchase_order_items poi
           LEFT JOIN inventory_items ii ON ii.id = poi.inventory_item_id
           WHERE poi.purchase_order_id = ? FOR UPDATE`,
          [poId],
        );
        const poItemMap = new Map(poItems.map((l) => [Number(l.id), l]));

        const grnNum = await allocateNextDocumentNumber(conn, 'goods_receipt');
        const lines = input.lines as Array<Record<string, unknown>>;

        // Calculate landed cost add-ons first if supplied
        const landedCosts = (input.landedCosts as Array<Record<string, unknown>> | undefined) ?? [];
        const totalLanded = landedCosts.reduce((s, c) => s + Number(c.amount ?? 0), 0);

        const allocInput = lines.map((l, idx) => {
          const poi = poItemMap.get(Number(l.purchaseOrderItemId));
          if (!poi) throw new AppError('Invalid PO line item in GRN.', 404, 'PO_ITEM_NOT_FOUND');
          const conv = Number(poi.conversion_factor ?? 1) || 1;
          const baseUnitCost = Number(new Decimal(poi.unit_price).div(conv).toFixed(4));
          return {
            lineId: idx,
            quantity: Number(l.acceptedQty) * conv,
            baseUnitCost,
          };
        });

        const allocatedLanded =
          totalLanded > 0 && allocInput.some((a) => a.quantity > 0)
            ? allocateLandedCost({
                lines: allocInput.map((a) => ({
                  ...a,
                  quantity: a.quantity > 0 ? a.quantity : 1,
                })),
                totalLandedCost: totalLanded,
                method:
                  (landedCosts[0]?.allocationMethod as 'by_value' | 'by_quantity' | undefined) ??
                  'by_value',
              })
            : [];

        const anyQuarantine = lines.some((l) => Number(l.quarantinedQty ?? 0) > 0);
        const allFailed = lines.every((l) => Number(l.acceptedQty ?? 0) === 0);

        const [grnRes] = await conn.execute<ResultSetHeader>(
          `INSERT INTO goods_receipts (
             receipt_number, purchase_order_id, warehouse_id, supplier_delivery_ref,
             status, inspection_status, over_receipt_approved_by, over_receipt_reason,
             received_by, posted_by, posted_at, notes
           ) VALUES (?, ?, ?, ?, 'posted', ?, ?, ?, ?, ?, NOW(), ?)`,
          [
            grnNum,
            poId,
            warehouseId,
            input.supplierDeliveryRef ? String(input.supplierDeliveryRef) : null,
            allFailed ? 'failed' : anyQuarantine ? 'partial' : 'passed',
            hasOverReceiptOverride && input.overReceiptReason ? meta.actor.user.id : null,
            input.overReceiptReason ? String(input.overReceiptReason) : null,
            meta.actor.user.id,
            meta.actor.user.id,
            input.notes ? String(input.notes) : null,
          ],
        );
        const grnId = Number(grnRes.insertId);

        for (const lc of landedCosts) {
          await conn.execute(
            `INSERT INTO landed_cost_records (
               goods_receipt_id, purchase_order_id, cost_type, allocation_method, amount, notes, allocated_at, created_by
             ) VALUES (?, ?, ?, ?, ?, ?, NOW(), ?)`,
            [
              grnId,
              poId,
              String(lc.costType ?? 'freight'),
              String(lc.allocationMethod ?? 'by_value'),
              Number(lc.amount),
              lc.notes ? String(lc.notes) : null,
              meta.actor.user.id,
            ],
          );
        }

        let totalAcceptedLandedCost = new Decimal(0);

        for (const [idx, l] of lines.entries()) {
          const poi = poItemMap.get(Number(l.purchaseOrderItemId))!;
          const recQty = Number(l.receivedQty);
          const accQty = Number(l.acceptedQty);
          const rejQty = Number(l.rejectedQty ?? 0);
          const quarQty = Number(l.quarantinedQty ?? 0);

          if (Math.abs(accQty + rejQty + quarQty - recQty) > 0.001) {
            throw new AppError(
              'Accepted + Rejected + Quarantined quantities must equal Received quantity.',
              422,
              'GRN_QC_QTY_MISMATCH',
            );
          }

          const tolCheck = evaluateGrnReceiptAgainstPo({
            orderedQty: Number(poi.ordered_quantity),
            alreadyReceivedQty: Number(poi.received_quantity),
            attemptReceiveQty: recQty,
            tolerancePercent: policy.grnOverReceiptTolerancePercent,
            hasOverReceiptOverride,
          });
          if (!tolCheck.ok) {
            throw new AppError(tolCheck.errorMessage!, 409, 'GRN_OVER_RECEIPT_BLOCKED');
          }

          const conv = Number(poi.conversion_factor ?? 1) || 1;
          const baseUnitCost = Number(new Decimal(poi.unit_price).div(conv).toFixed(4));
          const landedUnitCost = allocatedLanded[idx]?.adjustedUnitCost ?? baseUnitCost;

          const [griRes] = await conn.execute<ResultSetHeader>(
            `INSERT INTO goods_receipt_items (
               goods_receipt_id, purchase_order_item_id, inventory_item_id, location_id,
               batch_number, expiry_date, unit_id, conversion_factor,
               quantity_received, accepted_qty, rejected_qty, quarantined_qty,
               unit_cost, landed_unit_cost, inspection_notes
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              grnId,
              Number(poi.id),
              poi.inventory_item_id ? Number(poi.inventory_item_id) : null,
              l.locationId ? Number(l.locationId) : null,
              l.batchNumber ? String(l.batchNumber) : null,
              l.expiryDate ? String(l.expiryDate) : null,
              poi.purchase_unit_id ? Number(poi.purchase_unit_id) : null,
              conv,
              recQty,
              accQty,
              rejQty,
              quarQty,
              baseUnitCost,
              landedUnitCost,
              l.inspectionNotes ? String(l.inspectionNotes) : null,
            ],
          );
          const griId = Number(griRes.insertId);

          if (poi.inventory_item_id) {
            const invItemId = Number(poi.inventory_item_id);
            await conn.execute(
              `INSERT INTO incoming_quality_inspections (
                 goods_receipt_id, goods_receipt_item_id, inventory_item_id, inspector_id,
                 inspected_qty, accepted_qty, rejected_qty, quarantined_qty,
                 gsm_verified, dimension_verified, moisture_visual_ok, result, notes
               ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                grnId,
                griId,
                invItemId,
                meta.actor.user.id,
                recQty,
                accQty,
                rejQty,
                quarQty,
                l.gsmVerified === undefined || l.gsmVerified === null ? null : l.gsmVerified ? 1 : 0,
                l.dimensionVerified === undefined || l.dimensionVerified === null ? null : l.dimensionVerified ? 1 : 0,
                l.moistureVisualOk === undefined || l.moistureVisualOk === null ? null : l.moistureVisualOk ? 1 : 0,
                accQty === 0 ? 'failed' : quarQty > 0 || rejQty > 0 ? 'conditional' : 'passed',
                l.inspectionNotes ? String(l.inspectionNotes) : null,
              ],
            );

            // Post usable accepted stock to stock ledger
            if (accQty > 0) {
              const baseAccQty = Number(new Decimal(accQty).mul(conv).toFixed(4));
              const posted = await postStockTransactionTx(conn, {
                idempotencyKey: `grn:${grnId}:line:${griId}`,
                inventoryItemId: invItemId,
                warehouseId,
                locationId: l.locationId ? Number(l.locationId) : null,
                transactionReason: 'purchase_grn',
                quantity: baseAccQty,
                originalQuantity: accQty,
                originalUnitId: poi.purchase_unit_id ? Number(poi.purchase_unit_id) : null,
                conversionFactor: conv,
                unitCostOverride: landedUnitCost,
                referenceType: 'goods_receipt',
                referenceId: grnId,
                sourceBatchNumber: l.batchNumber ? String(l.batchNumber) : `${grnNum}-${idx + 1}`,
                supplierId: Number(po.supplier_id),
                goodsReceiptId: grnId,
                expiryDate: l.expiryDate ? String(l.expiryDate) : null,
                notes: `GRN ${grnNum} for PO ${String(po.po_number)}`,
                actorUserId: meta.actor.user.id,
              });
              await conn.execute(
                `UPDATE goods_receipt_items SET stock_movement_id = ?, batch_id = ? WHERE id = ?`,
                [posted.movementId, posted.batchId, griId],
              );

              totalAcceptedLandedCost = totalAcceptedLandedCost.plus(
                new Decimal(baseAccQty).mul(landedUnitCost),
              );

              // Record supplier price history
              await conn.execute(
                `INSERT INTO supplier_price_history (supplier_id, inventory_item_id, source_type, source_id, unit_price, recorded_by)
                 VALUES (?, ?, 'goods_receipt', ?, ?, ?)`,
                [Number(po.supplier_id), invItemId, grnId, landedUnitCost, meta.actor.user.id],
              );
              await conn.execute(
                `INSERT INTO supplier_items (supplier_id, inventory_item_id, last_unit_price)
                 VALUES (?, ?, ?)
                 ON DUPLICATE KEY UPDATE last_unit_price = VALUES(last_unit_price)`,
                [Number(po.supplier_id), invItemId, Number(poi.unit_price)],
              );
            }

            // Record quarantined stock separately (never enter usable stock!)
            if (quarQty > 0) {
              const baseQuarQty = Number(new Decimal(quarQty).mul(conv).toFixed(4));
              await conn.execute(
                `INSERT INTO stock_balances (inventory_item_id, warehouse_id, quantity_on_hand, quantity_quarantined)
                 VALUES (?, ?, 0, ?)
                 ON DUPLICATE KEY UPDATE quantity_quarantined = quantity_quarantined + VALUES(quantity_quarantined)`,
                [invItemId, warehouseId, baseQuarQty],
              );
              const qNum = await allocateNextDocumentNumber(conn, 'quarantine');
              await conn.execute(
                `INSERT INTO quarantine_records (
                   quarantine_number, inventory_item_id, warehouse_id, location_id, goods_receipt_id,
                   source_type, source_id, quantity, remaining_quarantined_qty, reason, created_by
                 ) VALUES (?, ?, ?, ?, ?, 'goods_receipt', ?, ?, ?, ?, ?)`,
                [
                  qNum,
                  invItemId,
                  warehouseId,
                  l.locationId ? Number(l.locationId) : null,
                  grnId,
                  griId,
                  baseQuarQty,
                  baseQuarQty,
                  l.inspectionNotes ? String(l.inspectionNotes) : `Incoming QC hold on ${grnNum}`,
                  meta.actor.user.id,
                ],
              );
            }
          }

          await conn.execute(
            `UPDATE purchase_order_items
             SET received_quantity = received_quantity + ?,
                 base_received_quantity = base_received_quantity + ?,
                 accepted_quantity = accepted_quantity + ?,
                 rejected_quantity = rejected_quantity + ?
             WHERE id = ?`,
            [recQty, recQty * conv, accQty, rejQty, Number(poi.id)],
          );
        }

        // Re-evaluate overall PO receiving state
        const [updatedPoLines] = await conn.execute<RowDataPacket[]>(
          `SELECT ordered_quantity, received_quantity FROM purchase_order_items WHERE purchase_order_id = ?`,
          [poId],
        );
        const derived = derivePoReceivingState(
          updatedPoLines.map((ul) => ({
            orderedQty: Number(ul.ordered_quantity),
            receivedQty: Number(ul.received_quantity),
          })),
        );

        await conn.execute(
          `UPDATE purchase_orders SET status = ?, receiving_status = ? WHERE id = ?`,
          [derived.poStatus, derived.receivingStatus, poId],
        );
        await conn.execute(
          `INSERT INTO purchase_status_history (purchase_order_id, from_status, to_status, changed_by, notes)
           VALUES (?, ?, ?, ?, ?)`,
          [poId, String(po.status), derived.poStatus, meta.actor.user.id, `Posted GRN ${grnNum}`],
        );

        let grnAccountingStatus: string = 'ignored';
        const grnTotalVal = roundMoney(totalAcceptedLandedCost);
        if (grnTotalVal > 0) {
          const evt = await postAccountingEventTx(conn, {
            eventKey: 'goods_receipt_posted',
            idempotencyKey: `grn:${grnId}`,
            sourceModule: 'purchase_management',
            sourceType: 'goods_receipt',
            sourceId: grnId,
            eventDate: toIsoDate(new Date()),
            amount: grnTotalVal,
            voucherType: 'purchase',
            referenceNumber: grnNum,
            description: `Goods Receipt ${grnNum} for PO ${String(po.po_number)}`,
            payload: { goodsReceiptId: grnId, poId, supplierId: Number(po.supplier_id), amount: grnTotalVal },
            actorUserId: meta.actor.user.id,
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
            linesBuilder: (mapping) => [
              {
                accountId: Number(mapping.debit_account_id),
                debitAmount: grnTotalVal,
                creditAmount: 0,
                memo: `Inventory received via ${grnNum}`,
              },
              {
                accountId: Number(mapping.credit_account_id),
                debitAmount: 0,
                creditAmount: grnTotalVal,
                memo: `GRNI accrual — ${grnNum}`,
              },
            ],
          });
          grnAccountingStatus = evt.status;
        }

        await inventoryRepository.writeAuditLogTx(conn, {
          actorUserId: meta.actor.user.id,
          moduleKey: 'purchase_management',
          actionType: 'goods_receipt_posted',
          entityType: 'goods_receipts',
          entityId: grnId,
          summary: `Posted GRN ${grnNum} against PO ${String(po.po_number)} (GL: ${grnAccountingStatus})`,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        });

        return {
          goodsReceiptId: grnId,
          receiptNumber: grnNum,
          poStatus: derived.poStatus,
          receivingStatus: derived.receivingStatus,
          accountingStatus: grnAccountingStatus,
        };
      }),
    );
  }

  async listSupplierInvoices(actor: AuthContextData) {
    const canViewCosts = canActorViewPurchaseCosts(actor);
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT si.*, s.name AS supplier_name, s.supplier_code, po.po_number, gr.receipt_number
       FROM supplier_invoices si
       JOIN suppliers s ON s.id = si.supplier_id
       JOIN purchase_orders po ON po.id = si.purchase_order_id
       LEFT JOIN goods_receipts gr ON gr.id = si.goods_receipt_id
       ORDER BY si.created_at DESC LIMIT 50`,
    );
    return {
      canViewCosts,
      items: rows.map((r) => ({
        id: Number(r.id),
        invoiceNumber: String(r.invoice_number),
        supplierId: Number(r.supplier_id),
        supplierCode: String(r.supplier_code),
        supplierName: String(r.supplier_name),
        poNumber: String(r.po_number),
        receiptNumber: r.receipt_number ? String(r.receipt_number) : null,
        invoiceDate: String(r.invoice_date).slice(0, 10),
        dueDate: r.due_date ? String(r.due_date).slice(0, 10) : null,
        matchingStatus: String(r.matching_status),
        matchingNotes: r.matching_notes ? String(r.matching_notes) : null,
        approvalStatus: String(r.approval_status),
        accountingPostingStatus: String(r.accounting_posting_status),
        totalAmount: canViewCosts ? Number(r.total_amount ?? 0) : null,
      })),
    };
  }

  async createSupplierInvoice(meta: RequestActorMeta, input: Record<string, unknown>) {
    return withTransaction(async (conn) => {
      const poId = Number(input.purchaseOrderId);
      const [poRows] = await conn.execute<RowDataPacket[]>(
        `SELECT * FROM purchase_orders WHERE id = ? FOR UPDATE`,
        [poId],
      );
      const po = poRows[0];
      if (!po) throw new AppError('Purchase order not found.', 404, 'PO_NOT_FOUND');

      const [poItems] = await conn.execute<RowDataPacket[]>(
        `SELECT poi.*,
                COALESCE((SELECT SUM(sii.billed_quantity) FROM supplier_invoice_items sii WHERE sii.purchase_order_item_id = poi.id), 0) AS already_billed
         FROM purchase_order_items poi
         WHERE poi.purchase_order_id = ?`,
        [poId],
      );
      const poiMap = new Map(poItems.map((p) => [Number(p.id), p]));

      const items = input.items as Array<Record<string, unknown>>;
      const matchInput = items.map((l) => {
        const poi = l.purchaseOrderItemId ? poiMap.get(Number(l.purchaseOrderItemId)) : null;
        return {
          purchaseOrderItemId: l.purchaseOrderItemId ? Number(l.purchaseOrderItemId) : null,
          description: String(l.description),
          poOrderedQty: poi ? Number(poi.ordered_quantity) : 0,
          grnAcceptedQty: poi ? Number(poi.accepted_quantity) : 0,
          alreadyInvoicedQty: poi ? Number(poi.already_billed) : 0,
          poUnitPrice: poi ? Number(poi.unit_price) : Number(l.unitPrice),
          invoiceBilledQty: Number(l.billedQuantity),
          invoiceUnitPrice: Number(l.unitPrice),
          priceTolerancePercent: 0,
        };
      });

      const matchResult = evaluateThreeWayMatch({
        lines: matchInput,
        allowManualOverride: Boolean(input.allowManualOverride),
      });

      let subtotal = new Decimal(0);
      let taxSum = new Decimal(0);
      for (const l of items) {
        subtotal = subtotal.plus(new Decimal(Number(l.billedQuantity)).mul(Number(l.unitPrice)));
        taxSum = taxSum.plus(Number(l.taxAmount ?? 0));
      }
      const disc = new Decimal(Number(input.discountAmount ?? 0));
      const freight = new Decimal(Number(input.freightAmount ?? 0));
      const total = Decimal.max(0, subtotal.minus(disc).plus(taxSum).plus(freight));

      const approvalStatus = matchResult.hasBlockingMismatch ? 'pending_approval' : 'pending_approval';

      const [invRes] = await conn.execute<ResultSetHeader>(
        `INSERT INTO supplier_invoices (
           invoice_number, purchase_order_id, goods_receipt_id, supplier_id,
           invoice_date, due_date, subtotal_amount, discount_amount, tax_amount, freight_amount, total_amount,
           status, matching_status, matching_notes, approval_status, accounting_posting_status, notes, created_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'unpaid', ?, ?, ?, 'pending_phase_12', ?, ?)`,
        [
          String(input.invoiceNumber).trim(),
          poId,
          input.goodsReceiptId ? Number(input.goodsReceiptId) : null,
          Number(po.supplier_id),
          String(input.invoiceDate),
          input.dueDate ? String(input.dueDate) : null,
          Number(subtotal.toFixed(2)),
          Number(disc.toFixed(2)),
          Number(taxSum.toFixed(2)),
          Number(freight.toFixed(2)),
          Number(total.toFixed(2)),
          matchResult.overallStatus,
          matchResult.summaryNotes.join(' | ').slice(0, 500) || null,
          approvalStatus,
          input.notes ? String(input.notes) : null,
          meta.actor.user.id,
        ],
      );
      const invId = Number(invRes.insertId);

      for (const [idx, l] of items.entries()) {
        const lineRes = matchResult.lines[idx];
        const poi = l.purchaseOrderItemId ? poiMap.get(Number(l.purchaseOrderItemId)) : null;
        const lineTot = new Decimal(Number(l.billedQuantity)).mul(Number(l.unitPrice)).plus(Number(l.taxAmount ?? 0));
        await conn.execute(
          `INSERT INTO supplier_invoice_items (
             supplier_invoice_id, purchase_order_item_id, goods_receipt_item_id, inventory_item_id,
             description, billed_quantity, unit_price, tax_amount, line_total,
             matched_quantity, po_unit_price_snapshot, discrepancy_flag
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            invId,
            l.purchaseOrderItemId ? Number(l.purchaseOrderItemId) : null,
            l.goodsReceiptItemId ? Number(l.goodsReceiptItemId) : null,
            l.inventoryItemId ? Number(l.inventoryItemId) : null,
            String(l.description),
            Number(l.billedQuantity),
            Number(l.unitPrice),
            Number(l.taxAmount ?? 0),
            Number(lineTot.toFixed(2)),
            poi ? Number(poi.accepted_quantity) : 0,
            poi ? Number(poi.unit_price) : null,
            lineRes?.discrepancyFlag ?? 'none',
          ],
        );
      }

      const poMatchStatus =
        matchResult.overallStatus === 'matched' || matchResult.overallStatus === 'manual_override'
          ? 'matched'
          : 'discrepancy';
      await conn.execute(
        `UPDATE purchase_orders SET invoice_matching_status = ? WHERE id = ?`,
        [poMatchStatus, poId],
      );

      await inventoryRepository.writeAuditLogTx(conn, {
        actorUserId: meta.actor.user.id,
        moduleKey: 'purchase_management',
        actionType: 'supplier_invoice_recorded',
        entityType: 'supplier_invoices',
        entityId: invId,
        summary: `Recorded supplier invoice ${String(input.invoiceNumber)} (3-way match: ${matchResult.overallStatus})`,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      return {
        supplierInvoiceId: invId,
        matching: matchResult,
        accountingPostingStatus: 'pending_phase_12',
      };
    });
  }

  async approveSupplierInvoice(meta: RequestActorMeta, invoiceId: number, allowOverride = false) {
    return withTransaction(async (conn) => {
      const [rows] = await conn.execute<RowDataPacket[]>(
        `SELECT * FROM supplier_invoices WHERE id = ? FOR UPDATE`,
        [invoiceId],
      );
      const inv = rows[0];
      if (!inv) throw new AppError('Supplier invoice not found.', 404, 'INVOICE_NOT_FOUND');
      if (
        (inv.matching_status === 'quantity_mismatch' || inv.matching_status === 'price_mismatch') &&
        !allowOverride
      ) {
        throw new AppError(
          'Invoice has a 3-way matching discrepancy. Explicit override confirmation is required.',
          409,
          'INVOICE_MATCH_DISCREPANCY',
        );
      }
      await conn.execute(
        `UPDATE supplier_invoices
         SET approval_status = 'approved',
             matching_status = IF(matching_status IN ('quantity_mismatch','price_mismatch'), 'manual_override', matching_status),
             approved_by = ?, approved_at = NOW()
         WHERE id = ?`,
        [meta.actor.user.id, invoiceId],
      );
      const glPost = await accountingService.postApprovedSupplierInvoiceToGlTx(conn, {
        supplierInvoiceId: invoiceId,
        meta,
      });
      return {
        supplierInvoiceId: invoiceId,
        approvalStatus: 'approved',
        accountingPostingStatus: glPost.status,
        journalEntryId: glPost.journalEntryId,
      };
    });
  }

  async listReturnsAndAdjustments(actor: AuthContextData) {
    const canViewCosts = canActorViewPurchaseCosts(actor);
    const [returns, adjustments] = await Promise.all([
      queryRows<RowDataPacket[]>(
        `SELECT pr.*, po.po_number, s.name AS supplier_name, w.code AS warehouse_code
         FROM purchase_returns pr
         JOIN purchase_orders po ON po.id = pr.purchase_order_id
         JOIN suppliers s ON s.id = pr.supplier_id
         LEFT JOIN warehouses w ON w.id = pr.warehouse_id
         ORDER BY pr.created_at DESC LIMIT 40`,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT pa.*, po.po_number, s.name AS supplier_name
         FROM purchase_adjustments pa
         JOIN purchase_orders po ON po.id = pa.purchase_order_id
         JOIN suppliers s ON s.id = po.supplier_id
         ORDER BY pa.created_at DESC LIMIT 40`,
      ),
    ]);

    return {
      canViewCosts,
      returns: returns.map((r) => ({
        id: Number(r.id),
        returnNumber: String(r.return_number),
        poNumber: String(r.po_number),
        supplierName: String(r.supplier_name),
        warehouseCode: r.warehouse_code ? String(r.warehouse_code) : null,
        status: String(r.status),
        reason: String(r.reason),
        totalReturnAmount: canViewCosts ? Number(r.total_return_amount ?? 0) : null,
        createdAt: new Date(r.created_at).toISOString(),
      })),
      adjustments: adjustments.map((a) => ({
        id: Number(a.id),
        poNumber: String(a.po_number),
        supplierName: String(a.supplier_name),
        adjustmentType: String(a.adjustment_type),
        status: String(a.status),
        reason: String(a.reason),
        adjustmentAmount: canViewCosts ? Number(a.adjustment_amount ?? 0) : null,
        createdAt: new Date(a.created_at).toISOString(),
      })),
    };
  }

  async createAndDispatchPurchaseReturn(meta: RequestActorMeta, input: Record<string, unknown>) {
    return withDeadlockRetry(() =>
      withTransaction(async (conn) => {
        const poId = Number(input.purchaseOrderId);
        const warehouseId = Number(input.warehouseId);
        const [poRows] = await conn.execute<RowDataPacket[]>(
          `SELECT * FROM purchase_orders WHERE id = ?`,
          [poId],
        );
        const po = poRows[0];
        if (!po) throw new AppError('Purchase order not found.', 404, 'PO_NOT_FOUND');

        const retNum = await allocateNextDocumentNumber(conn, 'purchase_return');
        const items = input.items as Array<Record<string, unknown>>;

        let totalAmount = new Decimal(0);
        const [retRes] = await conn.execute<ResultSetHeader>(
          `INSERT INTO purchase_returns (
             return_number, purchase_order_id, goods_receipt_id, warehouse_id, supplier_id,
             total_return_amount, reason, status, approved_by, approved_at, dispatched_at, created_by
           ) VALUES (?, ?, ?, ?, ?, 0, ?, 'credited_pending_phase12', ?, NOW(), NOW(), ?)`,
          [
            retNum,
            poId,
            input.goodsReceiptId ? Number(input.goodsReceiptId) : null,
            warehouseId,
            Number(po.supplier_id),
            String(input.reason),
            meta.actor.user.id,
            meta.actor.user.id,
          ],
        );
        const retId = Number(retRes.insertId);

        for (const [idx, l] of items.entries()) {
          const invId = Number(l.inventoryItemId);
          const qtyRet = Number(l.quantityReturned);
          const disposition = String(l.disposition ?? 'return_from_usable') as
            | 'return_from_usable'
            | 'return_from_quarantine';

          let recQty = 999999;
          let prevRet = 0;
          let unitCost = 0;
          if (l.goodsReceiptItemId) {
            const [gri] = await conn.execute<RowDataPacket[]>(
              `SELECT quantity_received, landed_unit_cost, unit_cost FROM goods_receipt_items WHERE id = ?`,
              [Number(l.goodsReceiptItemId)],
            );
            recQty = Number(gri[0]?.quantity_received ?? 0);
            unitCost = Number(gri[0]?.landed_unit_cost ?? gri[0]?.unit_cost ?? 0);
            const [pr] = await conn.execute<RowDataPacket[]>(
              `SELECT COALESCE(SUM(quantity_returned), 0) AS qty FROM purchase_return_items WHERE goods_receipt_item_id = ?`,
              [Number(l.goodsReceiptItemId)],
            );
            prevRet = Number(pr[0]?.qty ?? 0);
          } else {
            const [it] = await conn.execute<RowDataPacket[]>(
              `SELECT last_purchase_cost, average_unit_cost FROM inventory_items WHERE id = ?`,
              [invId],
            );
            unitCost = Number(it[0]?.last_purchase_cost ?? it[0]?.average_unit_cost ?? 0);
          }

          const [bal] = await conn.execute<RowDataPacket[]>(
            `SELECT quantity_on_hand, quantity_reserved, quantity_damaged, quantity_quarantined
             FROM stock_balances WHERE inventory_item_id = ? AND warehouse_id = ? FOR UPDATE`,
            [invId, warehouseId],
          );
          const stockAvail =
            disposition === 'return_from_quarantine'
              ? Number(bal[0]?.quantity_quarantined ?? 0)
              : Math.max(
                  0,
                  Number(bal[0]?.quantity_on_hand ?? 0) -
                    Number(bal[0]?.quantity_reserved ?? 0) -
                    Number(bal[0]?.quantity_damaged ?? 0),
                );

          const check = validatePurchaseReturnLine({
            receivedQty: recQty,
            alreadyReturnedQty: prevRet,
            attemptReturnQty: qtyRet,
            warehouseStockAvailable: stockAvail,
            disposition,
            originalReceiptUnitCost: unitCost,
          });
          if (!check.ok) {
            throw new AppError(check.errorMessage!, 409, 'PURCHASE_RETURN_BLOCKED');
          }

          let moveId: number | null = null;
          if (disposition === 'return_from_usable') {
            const posted = await postStockTransactionTx(conn, {
              idempotencyKey: `pur-ret:${retId}:line:${idx}`,
              inventoryItemId: invId,
              warehouseId,
              locationId: l.locationId ? Number(l.locationId) : null,
              batchId: l.batchId ? Number(l.batchId) : null,
              transactionReason: 'purchase_return_out',
              quantity: qtyRet,
              referenceType: 'purchase_return',
              referenceId: retId,
              notes: `Supplier return ${retNum}: ${String(input.reason)}`,
              actorUserId: meta.actor.user.id,
            });
            moveId = posted.movementId;
          } else {
            await conn.execute(
              `UPDATE stock_balances SET quantity_quarantined = GREATEST(0, quantity_quarantined - ?)
               WHERE inventory_item_id = ? AND warehouse_id = ?`,
              [qtyRet, invId, warehouseId],
            );
          }

          totalAmount = totalAmount.plus(check.lineTotal);
          await conn.execute(
            `INSERT INTO purchase_return_items (
               purchase_return_id, goods_receipt_item_id, inventory_item_id, batch_id, location_id,
               quantity_returned, unit_cost, line_total, disposition, stock_movement_id
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              retId,
              l.goodsReceiptItemId ? Number(l.goodsReceiptItemId) : null,
              invId,
              l.batchId ? Number(l.batchId) : null,
              l.locationId ? Number(l.locationId) : null,
              qtyRet,
              unitCost,
              check.lineTotal,
              disposition,
              moveId,
            ],
          );
        }

        const returnTotalVal = roundMoney(totalAmount);
        await conn.execute(
          `UPDATE purchase_returns SET total_return_amount = ? WHERE id = ?`,
          [returnTotalVal, retId],
        );

        let returnStatus: string = 'credited_pending_phase12';
        let debitNoteNumber: string | null = null;
        if (returnTotalVal > 0) {
          const dnNumber = await allocateNextDocumentNumber(conn, 'debit_note');
          const [dnRes] = await conn.execute<ResultSetHeader>(
            `INSERT INTO debit_notes (
               debit_note_number, supplier_id, purchase_return_id, debit_date,
               subtotal_amount, tax_amount, total_amount, reason, status, approved_by, approved_at, created_by
             ) VALUES (?, ?, ?, CURDATE(), ?, 0, ?, ?, 'issued', ?, NOW(), ?)`,
            [
              dnNumber,
              Number(po.supplier_id),
              retId,
              returnTotalVal,
              returnTotalVal,
              `Auto-generated from Purchase Return ${retNum}: ${String(input.reason)}`,
              meta.actor.user.id,
              meta.actor.user.id,
            ],
          );
          const dnId = Number(dnRes.insertId);
          debitNoteNumber = dnNumber;

          const evt = await postAccountingEventTx(conn, {
            eventKey: 'purchase_return_debit_note',
            idempotencyKey: `purchase-return:${retId}`,
            sourceModule: 'purchase_management',
            sourceType: 'purchase_return',
            sourceId: retId,
            eventDate: toIsoDate(new Date()),
            amount: returnTotalVal,
            voucherType: 'journal',
            referenceNumber: dnNumber,
            description: `Debit Note ${dnNumber} for Purchase Return ${retNum}`,
            payload: { purchaseReturnId: retId, debitNoteId: dnId, supplierId: Number(po.supplier_id), amount: returnTotalVal },
            actorUserId: meta.actor.user.id,
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
            linesBuilder: (mapping) => [
              {
                accountId: Number(mapping.debit_account_id),
                debitAmount: returnTotalVal,
                creditAmount: 0,
                memo: `AP reduction — ${dnNumber}`,
                partyType: 'supplier',
                partyId: Number(po.supplier_id),
              },
              {
                accountId: Number(mapping.credit_account_id),
                debitAmount: 0,
                creditAmount: returnTotalVal,
                memo: `Inventory returned to supplier — ${retNum}`,
              },
            ],
          });
          if (evt.status === 'posted') {
            returnStatus = 'credited';
            await conn.execute(
              `UPDATE debit_notes SET journal_entry_id = ?, status = 'applied' WHERE id = ?`,
              [evt.journalEntryId, dnId],
            );
            await conn.execute(
              `UPDATE purchase_returns SET status = 'credited', debit_note_id = ? WHERE id = ?`,
              [dnId, retId],
            );
          } else {
            await conn.execute(
              `UPDATE purchase_returns SET debit_note_id = ? WHERE id = ?`,
              [dnId, retId],
            );
          }
        }

        await inventoryRepository.writeAuditLogTx(conn, {
          actorUserId: meta.actor.user.id,
          moduleKey: 'purchase_management',
          actionType: 'purchase_return_dispatched',
          entityType: 'purchase_returns',
          entityId: retId,
          summary: `Dispatched supplier return ${retNum} (status: ${returnStatus}${debitNoteNumber ? `, DN: ${debitNoteNumber}` : ''})`,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        });

        return {
          purchaseReturnId: retId,
          returnNumber: retNum,
          debitNoteNumber,
          status: returnStatus,
          totalReturnAmount: canActorViewPurchaseCosts(meta.actor) ? returnTotalVal : null,
        };
      }),
    );
  }

  async createPurchaseAdjustment(meta: RequestActorMeta, input: Record<string, unknown>) {
    const res = await executeStatement(
      `INSERT INTO purchase_adjustments (
         purchase_order_id, supplier_invoice_id, adjustment_type, adjustment_amount, reason, status, created_by
       ) VALUES (?, ?, ?, ?, ?, 'pending', ?)`,
      [
        Number(input.purchaseOrderId),
        input.supplierInvoiceId ? Number(input.supplierInvoiceId) : null,
        String(input.adjustmentType ?? 'price_correction'),
        Number(input.adjustmentAmount),
        String(input.reason),
        meta.actor.user.id,
      ],
    );
    return { adjustmentId: Number(res.insertId), status: 'pending' };
  }

  async getPurchaseReports(actor: AuthContextData) {
    const canViewCosts = canActorViewPurchaseCosts(actor);
    const [spendBySupplier, grnSummary] = await Promise.all([
      queryRows<RowDataPacket[]>(
        `SELECT s.id, s.supplier_code, s.name,
                COUNT(DISTINCT po.id) AS po_count,
                COALESCE(SUM(po.total_amount), 0) AS total_spend
         FROM suppliers s
         LEFT JOIN purchase_orders po ON po.supplier_id = s.id AND po.status <> 'cancelled'
         WHERE s.deleted_at IS NULL
         GROUP BY s.id, s.supplier_code, s.name
         HAVING po_count > 0
         ORDER BY total_spend DESC LIMIT 20`,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT po.po_number, po.status, po.receiving_status, po.invoice_matching_status,
                s.name AS supplier_name,
                COALESCE(SUM(poi.ordered_quantity), 0) AS ordered_qty,
                COALESCE(SUM(poi.received_quantity), 0) AS received_qty,
                COALESCE(SUM(poi.accepted_quantity), 0) AS accepted_qty,
                COALESCE(SUM(poi.rejected_quantity), 0) AS rejected_qty
         FROM purchase_orders po
         JOIN suppliers s ON s.id = po.supplier_id
         LEFT JOIN purchase_order_items poi ON poi.purchase_order_id = po.id
         GROUP BY po.id
         ORDER BY po.created_at DESC LIMIT 30`,
      ),
    ]);

    return {
      canViewCosts,
      spendBySupplier: spendBySupplier.map((s) => ({
        supplierId: Number(s.id),
        supplierCode: String(s.supplier_code),
        supplierName: String(s.name),
        poCount: Number(s.po_count),
        totalSpend: canViewCosts ? Number(s.total_spend ?? 0) : null,
      })),
      poReceivingSummary: grnSummary.map((r) => ({
        poNumber: String(r.po_number),
        supplierName: String(r.supplier_name),
        status: String(r.status),
        receivingStatus: String(r.receiving_status),
        invoiceMatchingStatus: String(r.invoice_matching_status),
        orderedQty: Number(r.ordered_qty),
        receivedQty: Number(r.received_qty),
        acceptedQty: Number(r.accepted_qty),
        rejectedQty: Number(r.rejected_qty),
      })),
    };
  }
}

export const purchasesService = new PurchasesService();
