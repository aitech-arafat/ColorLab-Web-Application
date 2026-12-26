import type { RowDataPacket } from 'mysql2/promise';
import { executeStatement, queryRows, type SqlParam } from '../../config/database.js';
import { redactSensitiveData } from '../../utils/password.js';
import type { AuthContextData } from '../auth/auth.types.js';
import { computeComparisonPercent, getDhakaCalendarParts, formatUtcSqlDatetime } from './dashboard.dateRange.js';
import type {
  ActionCenterItem,
  DashboardOverviewResponse,
  GlobalSearchGroup,
  ResolvedDhakaDateRange,
} from './dashboard.types.js';

function hasPerm(actor: AuthContextData, key: string): boolean {
  return actor.roles.includes('super_admin') || actor.permissions.includes(key);
}

function hasAnyPerm(actor: AuthContextData, ...keys: string[]): boolean {
  if (actor.roles.includes('super_admin')) return true;
  return keys.some((k) => actor.permissions.includes(k));
}

function parseJsonSafe(raw: unknown): unknown {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw);
    } catch {
      return '[UNPARSEABLE_REDACTED]';
    }
  }
  return raw;
}

export class DashboardRepository {
  async getOverview(actor: AuthContextData, range: ResolvedDhakaDateRange): Promise<DashboardOverviewResponse> {
    const canViewAllCustomers = hasPerm(actor, 'customers.view_all');
    const canViewCustomers = canViewAllCustomers || hasAnyPerm(actor, 'customers.view', 'customers.create', 'customers.update');

    const canViewAllOrders = hasPerm(actor, 'orders.view_all');
    const canViewOrders = canViewAllOrders || hasPerm(actor, 'orders.view_own');

    const canViewAllQuotes = hasPerm(actor, 'quotations.view_all');
    const canViewQuotes = canViewAllQuotes || hasPerm(actor, 'quotations.create');

    const canViewAllArtwork = hasPerm(actor, 'artwork.view_all');
    const canViewAssignedArtwork = hasPerm(actor, 'artwork.view_assigned');
    const canViewArtwork =
      canViewAllArtwork ||
      canViewAssignedArtwork ||
      hasAnyPerm(actor, 'artwork.prepress_review', 'artwork.design_requests_manage', 'artwork.manage_production');

    const canViewFinancial = hasAnyPerm(
      actor,
      'reports.view_financial',
      'accounting.view',
      'payments.view_all',
      'customers.view_financial',
    );

    const canViewAllCrm = canViewAllCustomers;
    const canViewCrm =
      canViewCustomers ||
      hasAnyPerm(
        actor,
        'customers.manage_inquiries',
        'customers.manage_follow_ups',
        'customers.manage_service_issues',
      );

    // Dhaka "today" UTC window
    const nowDhaka = getDhakaCalendarParts(new Date());
    const todayStartUtc = formatUtcSqlDatetime(
      new Date(Date.UTC(nowDhaka.year, nowDhaka.month - 1, nowDhaka.day, 0, 0, 0) - 6 * 3600 * 1000),
    );
    const todayEndUtc = formatUtcSqlDatetime(
      new Date(Date.UTC(nowDhaka.year, nowDhaka.month - 1, nowDhaka.day + 1, 0, 0, 0) - 6 * 3600 * 1000 - 1000),
    );

    // 1. Customers
    let customersSummary: DashboardOverviewResponse['customers'] = {
      accessible: canViewCustomers,
      totalCustomers: 0,
      activeCustomers: 0,
      newCustomersInRange: 0,
      newCustomersPrevRange: null,
      newCustomersChangePercent: null,
      metricScope: canViewAllCustomers ? 'all' : 'assigned_only',
    };

    if (canViewCustomers) {
      const custScopeSql = canViewAllCustomers ? '1=1' : 'c.assigned_sales_executive_id = ?';
      const custScopeParams: SqlParam[] = canViewAllCustomers ? [] : [actor.user.id];

      const [custRow] = await queryRows<RowDataPacket[]>(
        `SELECT
          COUNT(*) AS total_customers,
          SUM(CASE WHEN c.status = 'active' THEN 1 ELSE 0 END) AS active_customers,
          SUM(CASE WHEN c.created_at BETWEEN ? AND ? THEN 1 ELSE 0 END) AS new_in_range,
          SUM(CASE WHEN c.created_at BETWEEN ? AND ? THEN 1 ELSE 0 END) AS new_prev_range
         FROM customers c
         WHERE c.deleted_at IS NULL AND c.status <> 'archived' AND ${custScopeSql}`,
        [
          range.startUtcSql,
          range.endUtcSql,
          range.prevStartUtcSql ?? '1970-01-01 00:00:00',
          range.prevEndUtcSql ?? '1970-01-01 00:00:00',
          ...custScopeParams,
        ],
      );

      const newInRange = Number(custRow?.new_in_range ?? 0);
      const prevInRange = range.prevStartUtcSql ? Number(custRow?.new_prev_range ?? 0) : null;
      customersSummary = {
        accessible: true,
        totalCustomers: Number(custRow?.total_customers ?? 0),
        activeCustomers: Number(custRow?.active_customers ?? 0),
        newCustomersInRange: newInRange,
        newCustomersPrevRange: prevInRange,
        newCustomersChangePercent: computeComparisonPercent(newInRange, prevInRange),
        metricScope: canViewAllCustomers ? 'all' : 'assigned_only',
      };
    }

    // 2. Orders + Verified Payment Separation
    let ordersSummary: DashboardOverviewResponse['orders'] = {
      accessible: canViewOrders,
      totalOrdersInRange: 0,
      totalOrdersPrevRange: null,
      ordersChangePercent: null,
      ordersTodayDhaka: 0,
      awaitingConfirmationCurrent: 0,
      awaitingPaymentCurrent: 0,
      activeOrdersCurrent: 0,
      completedOrdersInRange: 0,
      cancelledOrdersInRange: 0,
      financialVisible: canViewFinancial,
      orderValueInRange: null,
      confirmedSalesOrderValueInRange: null,
      verifiedPaymentsInRange: null,
      outstandingOrderAmountCurrent: null,
      recognizedAccountingRevenue: null,
      accountingStatusNoteEn:
        'Full double-entry recognized accounting revenue and receivable ledgers activate in Phase 12.',
      accountingStatusNoteBn:
        'পূর্ণ ডাবল-এন্ট্রি অ্যাকাউন্টিং আয় ও রিসিভেবল লেজার Phase 12-এ সক্রিয় হবে।',
    };

    if (canViewOrders) {
      const orderScopeSql = canViewAllOrders
        ? canViewAllCustomers || !hasPerm(actor, 'customers.view')
          ? '1=1'
          : '(o.sales_executive_id = ? OR c.assigned_sales_executive_id = ? OR o.created_by = ?)'
        : 'o.sales_executive_id = ?';
      const orderScopeParams: SqlParam[] =
        orderScopeSql === '1=1'
          ? []
          : orderScopeSql.includes('c.assigned_sales_executive_id')
            ? [actor.user.id, actor.user.id, actor.user.id]
            : [actor.user.id];

      const [ordRow] = await queryRows<RowDataPacket[]>(
        `SELECT
          SUM(CASE WHEN o.created_at BETWEEN ? AND ? THEN 1 ELSE 0 END) AS orders_in_range,
          SUM(CASE WHEN o.created_at BETWEEN ? AND ? THEN 1 ELSE 0 END) AS orders_prev_range,
          SUM(CASE WHEN o.created_at BETWEEN ? AND ? THEN 1 ELSE 0 END) AS orders_today,
          SUM(CASE WHEN o.status_key = 'pending' THEN 1 ELSE 0 END) AS awaiting_confirmation,
          SUM(CASE WHEN o.status_key = 'payment_pending' OR (o.payment_status IN ('unpaid', 'partial') AND o.status_key NOT IN ('cancelled','rejected','refunded')) THEN 1 ELSE 0 END) AS awaiting_payment,
          SUM(CASE WHEN o.status_key NOT IN ('completed','cancelled','rejected','refunded') THEN 1 ELSE 0 END) AS active_orders,
          SUM(CASE WHEN o.status_key = 'completed' AND o.created_at BETWEEN ? AND ? THEN 1 ELSE 0 END) AS completed_in_range,
          SUM(CASE WHEN o.status_key IN ('cancelled','rejected') AND o.created_at BETWEEN ? AND ? THEN 1 ELSE 0 END) AS cancelled_in_range,
          COALESCE(SUM(CASE WHEN o.created_at BETWEEN ? AND ? AND o.status_key NOT IN ('cancelled','rejected') THEN o.total_amount ELSE 0 END), 0) AS order_value_in_range,
          COALESCE(SUM(CASE WHEN o.created_at BETWEEN ? AND ? AND o.status_key NOT IN ('pending','cancelled','rejected','refunded') THEN o.total_amount ELSE 0 END), 0) AS confirmed_sales_in_range,
          COALESCE(SUM(CASE WHEN o.status_key NOT IN ('cancelled','rejected','refunded') THEN o.due_amount ELSE 0 END), 0) AS outstanding_current
         FROM orders o
         LEFT JOIN customers c ON c.id = o.customer_id
         WHERE ${orderScopeSql}`,
        [
          range.startUtcSql,
          range.endUtcSql,
          range.prevStartUtcSql ?? '1970-01-01 00:00:00',
          range.prevEndUtcSql ?? '1970-01-01 00:00:00',
          todayStartUtc,
          todayEndUtc,
          range.startUtcSql,
          range.endUtcSql,
          range.startUtcSql,
          range.endUtcSql,
          range.startUtcSql,
          range.endUtcSql,
          range.startUtcSql,
          range.endUtcSql,
          ...orderScopeParams,
        ],
      );

      let verifiedPaymentsInRange: number | null = null;
      if (canViewFinancial) {
        const [payRow] = await queryRows<RowDataPacket[]>(
          `SELECT COALESCE(SUM(p.amount), 0) AS verified_total
           FROM payments p
           LEFT JOIN orders o ON o.id = p.order_id
           LEFT JOIN customers c ON c.id = COALESCE(p.customer_id, o.customer_id)
           WHERE p.status = 'verified'
             AND COALESCE(p.verified_at, p.paid_at, p.created_at) BETWEEN ? AND ?
             AND ${orderScopeSql === '1=1' ? '1=1' : orderScopeSql}`,
          [range.startUtcSql, range.endUtcSql, ...orderScopeParams],
        );
        verifiedPaymentsInRange = Number(payRow?.verified_total ?? 0);
      }

      const ordersInRange = Number(ordRow?.orders_in_range ?? 0);
      const ordersPrevRange = range.prevStartUtcSql ? Number(ordRow?.orders_prev_range ?? 0) : null;

      ordersSummary = {
        ...ordersSummary,
        totalOrdersInRange: ordersInRange,
        totalOrdersPrevRange: ordersPrevRange,
        ordersChangePercent: computeComparisonPercent(ordersInRange, ordersPrevRange),
        ordersTodayDhaka: Number(ordRow?.orders_today ?? 0),
        awaitingConfirmationCurrent: Number(ordRow?.awaiting_confirmation ?? 0),
        awaitingPaymentCurrent: Number(ordRow?.awaiting_payment ?? 0),
        activeOrdersCurrent: Number(ordRow?.active_orders ?? 0),
        completedOrdersInRange: Number(ordRow?.completed_in_range ?? 0),
        cancelledOrdersInRange: Number(ordRow?.cancelled_in_range ?? 0),
        orderValueInRange: canViewFinancial ? Number(ordRow?.order_value_in_range ?? 0) : null,
        confirmedSalesOrderValueInRange: canViewFinancial
          ? Number(ordRow?.confirmed_sales_in_range ?? 0)
          : null,
        verifiedPaymentsInRange,
        outstandingOrderAmountCurrent: canViewFinancial
          ? Number(ordRow?.outstanding_current ?? 0)
          : null,
      };
    }

    // 3. Quotations
    let quotationsSummary: DashboardOverviewResponse['quotations'] = {
      accessible: canViewQuotes,
      openQuotationsCurrent: 0,
      awaitingCustomerResponseCurrent: 0,
      acceptedQuotationsInRange: 0,
      totalQuotationsInRange: 0,
      conversionRatePercent: null,
    };

    if (canViewQuotes) {
      const qScopeSql = canViewAllQuotes ? '1=1' : 'q.assigned_to = ?';
      const qParams: SqlParam[] = canViewAllQuotes ? [] : [actor.user.id];
      const [qRow] = await queryRows<RowDataPacket[]>(
        `SELECT
          SUM(CASE WHEN q.status IN ('requested','in_review','quoted') THEN 1 ELSE 0 END) AS open_quotes,
          SUM(CASE WHEN q.status = 'quoted' THEN 1 ELSE 0 END) AS awaiting_customer,
          SUM(CASE WHEN q.status IN ('accepted','converted') AND q.created_at BETWEEN ? AND ? THEN 1 ELSE 0 END) AS accepted_in_range,
          SUM(CASE WHEN q.status = 'converted' AND q.created_at BETWEEN ? AND ? THEN 1 ELSE 0 END) AS converted_in_range,
          SUM(CASE WHEN q.created_at BETWEEN ? AND ? THEN 1 ELSE 0 END) AS total_in_range
         FROM custom_quotes q
         WHERE ${qScopeSql}`,
        [
          range.startUtcSql,
          range.endUtcSql,
          range.startUtcSql,
          range.endUtcSql,
          range.startUtcSql,
          range.endUtcSql,
          ...qParams,
        ],
      );
      const totalQ = Number(qRow?.total_in_range ?? 0);
      const acceptedOrConverted = Number(qRow?.accepted_in_range ?? 0);
      quotationsSummary = {
        accessible: true,
        openQuotationsCurrent: Number(qRow?.open_quotes ?? 0),
        awaitingCustomerResponseCurrent: Number(qRow?.awaiting_customer ?? 0),
        acceptedQuotationsInRange: acceptedOrConverted,
        totalQuotationsInRange: totalQ,
        conversionRatePercent: totalQ > 0 ? Number(((acceptedOrConverted / totalQ) * 100).toFixed(1)) : null,
      };
    }

    // 4. Artwork
    let artworkSummary: DashboardOverviewResponse['artwork'] = {
      accessible: canViewArtwork,
      metricScope: canViewAllArtwork ? 'all' : 'assigned_only',
      awaitingSubmissionCurrent: 0,
      awaitingReviewCurrent: 0,
      awaitingCustomerApprovalCurrent: 0,
      requiringRevisionCurrent: 0,
      productionReadyCurrent: 0,
    };

    if (canViewArtwork) {
      const artScopeSql = canViewAllArtwork ? '1=1' : 'dr.assigned_designer_id = ?';
      const artParams: SqlParam[] = canViewAllArtwork ? [] : [actor.user.id];
      const [artRow] = await queryRows<RowDataPacket[]>(
        `SELECT
          SUM(CASE WHEN dr.current_stage_key = 'customer_upload' THEN 1 ELSE 0 END) AS awaiting_submission,
          SUM(CASE WHEN dr.current_stage_key = 'designer_review' THEN 1 ELSE 0 END) AS awaiting_review,
          SUM(CASE WHEN dr.current_stage_key = 'customer_preview' THEN 1 ELSE 0 END) AS awaiting_approval,
          SUM(CASE WHEN dr.current_stage_key = 'design_revision' THEN 1 ELSE 0 END) AS requiring_revision,
          SUM(CASE WHEN dr.is_production_ready = 1 OR dr.current_stage_key = 'production_approval' THEN 1 ELSE 0 END) AS production_ready
         FROM design_requests dr
         WHERE ${artScopeSql}`,
        artParams,
      );
      artworkSummary = {
        accessible: true,
        metricScope: canViewAllArtwork ? 'all' : 'assigned_only',
        awaitingSubmissionCurrent: Number(artRow?.awaiting_submission ?? 0),
        awaitingReviewCurrent: Number(artRow?.awaiting_review ?? 0),
        awaitingCustomerApprovalCurrent: Number(artRow?.awaiting_approval ?? 0),
        requiringRevisionCurrent: Number(artRow?.requiring_revision ?? 0),
        productionReadyCurrent: Number(artRow?.production_ready ?? 0),
      };
    }

    // 5. CRM (Inquiries, Follow-ups, Service Issues)
    let crmSummary: DashboardOverviewResponse['crm'] = {
      accessible: canViewCrm,
      metricScope: canViewAllCrm ? 'all' : 'assigned_only',
      openInquiriesCurrent: 0,
      pendingFollowUpsCurrent: 0,
      overdueFollowUpsCurrent: 0,
      openServiceIssuesCurrent: 0,
    };

    if (canViewCrm) {
      const inqScopeSql = canViewAllCrm ? '1=1' : '(ci.assigned_sales_executive_id = ? OR ci.assigned_sales_executive_id IS NULL)';
      const fuScopeSql = canViewAllCrm ? '1=1' : 'cf.assigned_staff_id = ?';
      const issScopeSql = canViewAllCrm ? '1=1' : '(cs.assigned_staff_id = ? OR c.assigned_sales_executive_id = ?)';

      const [inqRow] = await queryRows<RowDataPacket[]>(
        `SELECT COUNT(*) AS cnt FROM customer_inquiries ci
         WHERE ci.status IN ('new', 'contacted', 'qualified', 'quoted') AND ${inqScopeSql}`,
        canViewAllCrm ? [] : [actor.user.id],
      );
      const [fuRow] = await queryRows<RowDataPacket[]>(
        `SELECT
          COUNT(*) AS pending_cnt,
          SUM(CASE WHEN cf.due_at < UTC_TIMESTAMP() THEN 1 ELSE 0 END) AS overdue_cnt
         FROM customer_follow_ups cf
         WHERE cf.status = 'pending' AND ${fuScopeSql}`,
        canViewAllCrm ? [] : [actor.user.id],
      );
      const [issRow] = await queryRows<RowDataPacket[]>(
        `SELECT COUNT(*) AS cnt
         FROM customer_service_issues cs
         LEFT JOIN customers c ON c.id = cs.customer_id
         WHERE cs.status IN ('open', 'in_progress', 'awaiting_customer') AND ${issScopeSql}`,
        canViewAllCrm ? [] : [actor.user.id, actor.user.id],
      );

      crmSummary = {
        accessible: true,
        metricScope: canViewAllCrm ? 'all' : 'assigned_only',
        openInquiriesCurrent: Number(inqRow?.cnt ?? 0),
        pendingFollowUpsCurrent: Number(fuRow?.pending_cnt ?? 0),
        overdueFollowUpsCurrent: Number(fuRow?.overdue_cnt ?? 0),
        openServiceIssuesCurrent: Number(issRow?.cnt ?? 0),
      };
    }

    // 6. Production Management (Phase 10 Live)
    const canViewAllProd = hasPerm(actor, 'production.view_all');
    const canViewProd =
      canViewAllProd ||
      hasAnyPerm(
        actor,
        'production.view',
        'production.execute_tasks',
        'production.manage_job_cards',
        'production.manage_schedules',
        'production.inspect_qc',
        'production.complete',
      );

    let productionSummary: DashboardOverviewResponse['production'] = {
      accessible: canViewProd,
      metricScope: canViewAllProd ? 'all' : 'assigned_only',
      activeJobsCurrent: 0,
      queuedOrReleasedCurrent: 0,
      inProgressCurrent: 0,
      onHoldCurrent: 0,
      awaitingQcCurrent: 0,
      completedInRange: 0,
      handoverReadyCurrent: 0,
    };

    if (canViewProd) {
      const prodJoin = canViewAllProd ? '' : 'LEFT JOIN job_cards jc_p ON jc_p.production_job_id = pj.id';
      const prodScope = canViewAllProd
        ? '1=1'
        : '(pj.assigned_manager_id = ? OR jc_p.assigned_to = ? OR jc_p.assigned_qc_staff_id = ? OR jc_p.assigned_packaging_staff_id = ?)';
      const prodScopeArgs: SqlParam[] = canViewAllProd
        ? []
        : [actor.user.id, actor.user.id, actor.user.id, actor.user.id];

      const [prodRow] = await queryRows<RowDataPacket[]>(
        `SELECT
          COUNT(DISTINCT CASE WHEN pj.status NOT IN ('completed', 'cancelled') THEN pj.id END) AS active_jobs,
          COUNT(DISTINCT CASE WHEN pj.status IN ('draft_plan', 'queued', 'released') THEN pj.id END) AS queued_released,
          COUNT(DISTINCT CASE WHEN pj.status = 'in_progress' THEN pj.id END) AS in_progress,
          COUNT(DISTINCT CASE WHEN pj.status = 'on_hold' THEN pj.id END) AS on_hold,
          COUNT(DISTINCT CASE WHEN pj.status = 'awaiting_qc' THEN pj.id END) AS awaiting_qc,
          COUNT(DISTINCT CASE WHEN pj.status = 'completed' AND pj.completed_at BETWEEN ? AND ? THEN pj.id END) AS completed_in_range,
          COUNT(DISTINCT CASE WHEN pj.handover_ready = 1 THEN pj.id END) AS handover_ready
         FROM production_jobs pj
         ${prodJoin}
         WHERE ${prodScope}`,
        [range.startUtcSql, range.endUtcSql, ...prodScopeArgs],
      );

      productionSummary = {
        accessible: true,
        metricScope: canViewAllProd ? 'all' : 'assigned_only',
        activeJobsCurrent: Number(prodRow?.active_jobs ?? 0),
        queuedOrReleasedCurrent: Number(prodRow?.queued_released ?? 0),
        inProgressCurrent: Number(prodRow?.in_progress ?? 0),
        onHoldCurrent: Number(prodRow?.on_hold ?? 0),
        awaitingQcCurrent: Number(prodRow?.awaiting_qc ?? 0),
        completedInRange: Number(prodRow?.completed_in_range ?? 0),
        handoverReadyCurrent: Number(prodRow?.handover_ready ?? 0),
      };
    }

    // 7. Inventory Management (Phase 11 Live)
    const canViewInventory = hasAnyPerm(
      actor,
      'inventory.view',
      'inventory.manage',
      'inventory.adjust',
      'inventory.transfer',
      'inventory.view_movements',
    );
    const canViewInventoryCosts = hasAnyPerm(actor, 'inventory.view_costs', 'reports.view_financial');
    let inventorySummary: DashboardOverviewResponse['inventory'] = {
      accessible: canViewInventory,
      costsVisible: canViewInventoryCosts,
      valuationMethod: 'unconfigured',
      activeItems: 0,
      lowStockCount: 0,
      expiringBatchesCount: 0,
      openQuarantines: 0,
      pendingMaterialRequests: 0,
      totalValuationBdt: null,
    };

    if (canViewInventory) {
      const [valRow, invRow, lowRows] = await Promise.all([
        queryRows<RowDataPacket[]>(
          `SELECT setting_value FROM settings WHERE setting_key = 'inventory_valuation_method' LIMIT 1`,
        ),
        queryRows<RowDataPacket[]>(
          `SELECT
             (SELECT COUNT(*) FROM inventory_items WHERE deleted_at IS NULL AND archived_at IS NULL AND is_active = 1) AS active_items,
             (SELECT COALESCE(SUM(valuation_amount), 0) FROM stock_balances) AS total_valuation,
             (SELECT COUNT(*) FROM quarantine_records WHERE status IN ('quarantined','partially_resolved')) AS open_quarantines,
             (SELECT COUNT(*) FROM inventory_batches WHERE quality_status = 'released' AND remaining_qty > 0 AND expiry_date IS NOT NULL AND expiry_date <= DATE_ADD(CURDATE(), INTERVAL 30 DAY)) AS expiring_batches,
             (SELECT COUNT(*) FROM production_material_requests WHERE status IN ('requested','pending_phase_11_inventory')) AS pending_mat_reqs`,
        ),
        queryRows<RowDataPacket[]>(
          `SELECT ii.id
           FROM inventory_items ii
           LEFT JOIN stock_balances sb ON sb.inventory_item_id = ii.id
           WHERE ii.deleted_at IS NULL AND ii.archived_at IS NULL AND ii.is_active = 1
             AND ii.item_classification NOT IN ('non_stock_service', 'outsourced_service')
           GROUP BY ii.id, ii.reorder_level, ii.min_stock_level
           HAVING (COALESCE(SUM(sb.quantity_on_hand), 0) - COALESCE(SUM(sb.quantity_reserved), 0) - COALESCE(SUM(sb.quantity_damaged), 0)) <= GREATEST(ii.reorder_level, ii.min_stock_level)
              AND GREATEST(ii.reorder_level, ii.min_stock_level) > 0`,
        ),
      ]);
      const valMethod = String(valRow[0]?.setting_value ?? 'unconfigured');
      const normalizedVal =
        valMethod === 'weighted_average' || valMethod === 'fifo' ? valMethod : 'unconfigured';
      inventorySummary = {
        accessible: true,
        costsVisible: canViewInventoryCosts,
        valuationMethod: normalizedVal,
        activeItems: Number(invRow[0]?.active_items ?? 0),
        lowStockCount: lowRows.length,
        expiringBatchesCount: Number(invRow[0]?.expiring_batches ?? 0),
        openQuarantines: Number(invRow[0]?.open_quarantines ?? 0),
        pendingMaterialRequests: Number(invRow[0]?.pending_mat_reqs ?? 0),
        totalValuationBdt:
          canViewInventoryCosts && normalizedVal !== 'unconfigured'
            ? Number(invRow[0]?.total_valuation ?? 0)
            : null,
      };
    }

    // 8. Suppliers & Purchase Management (Phase 11 Live)
    const canViewPurchases = hasAnyPerm(
      actor,
      'purchases.view',
      'purchases.create',
      'purchases.approve',
      'purchases.receive',
      'suppliers.view',
    );
    const canViewPurchaseCosts = hasAnyPerm(
      actor,
      'purchases.view_costs',
      'inventory.view_costs',
      'reports.view_financial',
    );
    let purchasesSummary: DashboardOverviewResponse['purchases'] = {
      accessible: canViewPurchases,
      costsVisible: canViewPurchaseCosts,
      suppliersCount: 0,
      openRequisitions: 0,
      pendingApprovalPos: 0,
      openPos: 0,
      pendingGrns: 0,
      discrepancyInvoices: 0,
      monthSpendBdt: null,
    };

    if (canViewPurchases) {
      const [purRow] = await queryRows<RowDataPacket[]>(
        `SELECT
           (SELECT COUNT(*) FROM suppliers WHERE deleted_at IS NULL AND archived_at IS NULL AND status = 'active') AS active_suppliers,
           (SELECT COUNT(*) FROM purchase_requisitions WHERE status IN ('submitted','approved')) AS open_reqs,
           (SELECT COUNT(*) FROM purchase_orders WHERE approval_status = 'pending_approval' AND status <> 'cancelled') AS pending_pos,
           (SELECT COUNT(*) FROM purchase_orders WHERE status IN ('ordered','partially_received')) AS open_pos,
           (SELECT COUNT(*) FROM goods_receipts WHERE status IN ('draft','inspected')) AS pending_grns,
           (SELECT COUNT(*) FROM supplier_invoices WHERE matching_status IN ('pending','quantity_mismatch','price_mismatch')) AS discrepancy_invoices,
           (SELECT COALESCE(SUM(total_amount), 0) FROM purchase_orders WHERE status <> 'cancelled' AND order_date BETWEEN ? AND ?) AS range_spend`,
        [range.startDateDhaka, range.endDateDhaka],
      );
      purchasesSummary = {
        accessible: true,
        costsVisible: canViewPurchaseCosts,
        suppliersCount: Number(purRow?.active_suppliers ?? 0),
        openRequisitions: Number(purRow?.open_reqs ?? 0),
        pendingApprovalPos: Number(purRow?.pending_pos ?? 0),
        openPos: Number(purRow?.open_pos ?? 0),
        pendingGrns: Number(purRow?.pending_grns ?? 0),
        discrepancyInvoices: Number(purRow?.discrepancy_invoices ?? 0),
        monthSpendBdt: canViewPurchaseCosts ? Number(purRow?.range_spend ?? 0) : null,
      };
    }

    const primaryRole = actor.roles[0] || 'staff';

    return {
      range,
      roleProfile: {
        primaryRole,
        roles: actor.roles,
        canViewAllCustomers,
        canViewAllOrders,
        canViewQuotations: canViewQuotes,
        canViewAllArtwork,
        canViewAssignedArtwork,
        canViewFinancialSummary: canViewFinancial,
        canViewAudit: hasPerm(actor, 'audit.view'),
      },
      customers: customersSummary,
      orders: ordersSummary,
      quotations: quotationsSummary,
      artwork: artworkSummary,
      crm: crmSummary,
      production: productionSummary,
      inventory: inventorySummary,
      purchases: purchasesSummary,
      futureModules: {
        productionManagement: {
          status: 'active_phase_10',
          labelEn: 'Job cards, 10-stage workflow, calendar scheduling & QC inspections are live.',
          labelBn: 'প্রোডাকশন জব কার্ড, ১০ ধাপের ফ্লো, শিডিউল ও কোয়ালিটি কন্ট্রোল এখন সক্রিয়।',
        },
        inventoryManagement: {
          status: 'active_phase_11',
          labelEn: 'Stock balances, warehouses, suppliers, POs, GRNs & 3-way matching are live.',
          labelBn: 'ইনভেন্টরি, গুদাম, সাপ্লায়ার, ক্রয় আদেশ (PO), GRN ও ৩-ওয়ে ম্যাচিং এখন সক্রিয়।',
        },
        accountingAndPayments: {
          status: 'reserved_phase_12',
          labelEn: 'Double-Entry Ledgers, Invoices & Full Payment Verification activate in Phase 12.',
          labelBn: 'ডাবল-এন্ট্রি লেজার, ইনভয়েস ও পেমেন্ট যাচাই Phase 12-এ সক্রিয় হবে।',
        },
        deliveryManagement: {
          status: 'reserved_phase_13',
          labelEn: 'Dispatch Shipments & Courier Tracking activate in Phase 13.',
          labelBn: 'ডেলিভারি শিপমেন্ট ও কুরিয়ার ট্র্যাকিং Phase 13-এ সক্রিয় হবে।',
        },
      },
    };
  }

  async getOrderActivitySeries(actor: AuthContextData, range: ResolvedDhakaDateRange) {
    const canViewAllOrders = hasPerm(actor, 'orders.view_all');
    if (!canViewAllOrders && !hasPerm(actor, 'orders.view_own')) {
      return {
        accessible: false,
        financialVisible: false,
        timeline: [],
        statusDistribution: [],
        popularProducts: [],
        categoryPerformance: [],
      };
    }

    const canViewFinancial = hasAnyPerm(
      actor,
      'reports.view_financial',
      'accounting.view',
      'payments.view_all',
      'customers.view_financial',
    );
    const scopeSql = canViewAllOrders ? '1=1' : 'o.sales_executive_id = ?';
    const scopeParams: SqlParam[] = canViewAllOrders ? [] : [actor.user.id];

    const groupByMonth = range.daySpan > 62;
    const dateExpr = groupByMonth
      ? `DATE_FORMAT(DATE_ADD(o.created_at, INTERVAL 6 HOUR), '%Y-%m')`
      : `DATE_FORMAT(DATE_ADD(o.created_at, INTERVAL 6 HOUR), '%Y-%m-%d')`;

    const timelineRows = await queryRows<RowDataPacket[]>(
      `SELECT
        ${dateExpr} AS period_label,
        COUNT(*) AS order_count,
        COALESCE(SUM(CASE WHEN o.status_key NOT IN ('cancelled','rejected') THEN o.total_amount ELSE 0 END), 0) AS order_value
       FROM orders o
       WHERE o.created_at BETWEEN ? AND ? AND ${scopeSql}
       GROUP BY period_label
       ORDER BY period_label ASC
       LIMIT 90`,
      [range.startUtcSql, range.endUtcSql, ...scopeParams],
    );

    const statusRows = await queryRows<RowDataPacket[]>(
      `SELECT
        o.status_key,
        COALESCE(os.name_en, o.status_key) AS name_en,
        COALESCE(os.name_bn, o.status_key) AS name_bn,
        COUNT(*) AS order_count
       FROM orders o
       LEFT JOIN order_statuses os ON os.status_key = o.status_key
       WHERE o.created_at BETWEEN ? AND ? AND ${scopeSql}
       GROUP BY o.status_key, os.name_en, os.name_bn, os.sort_order
       ORDER BY order_count DESC, os.sort_order ASC`,
      [range.startUtcSql, range.endUtcSql, ...scopeParams],
    );

    const productRows = await queryRows<RowDataPacket[]>(
      `SELECT
        oi.product_id,
        oi.product_name_en_snapshot AS name_en,
        oi.product_name_bn_snapshot AS name_bn,
        COUNT(DISTINCT oi.order_id) AS order_count,
        COALESCE(SUM(oi.quantity), 0) AS total_units,
        COALESCE(SUM(oi.line_total), 0) AS order_value
       FROM order_items oi
       INNER JOIN orders o ON o.id = oi.order_id
       WHERE o.created_at BETWEEN ? AND ?
         AND o.status_key NOT IN ('cancelled','rejected')
         AND ${scopeSql}
       GROUP BY oi.product_id, oi.product_name_en_snapshot, oi.product_name_bn_snapshot
       ORDER BY order_count DESC, total_units DESC
       LIMIT 8`,
      [range.startUtcSql, range.endUtcSql, ...scopeParams],
    );

    const categoryRows = await queryRows<RowDataPacket[]>(
      `SELECT
        c.id AS category_id,
        COALESCE(c.name_en, 'Uncategorized') AS name_en,
        COALESCE(c.name_bn, 'শ্রেণীবিহীন') AS name_bn,
        COUNT(DISTINCT oi.order_id) AS order_count,
        COALESCE(SUM(oi.line_total), 0) AS order_value
       FROM order_items oi
       INNER JOIN orders o ON o.id = oi.order_id
       LEFT JOIN products p ON p.id = oi.product_id
       LEFT JOIN categories c ON c.id = p.category_id
       WHERE o.created_at BETWEEN ? AND ?
         AND o.status_key NOT IN ('cancelled','rejected')
         AND ${scopeSql}
       GROUP BY c.id, c.name_en, c.name_bn
       ORDER BY order_count DESC
       LIMIT 8`,
      [range.startUtcSql, range.endUtcSql, ...scopeParams],
    );

    return {
      accessible: true,
      financialVisible: canViewFinancial,
      timeline: timelineRows.map((r) => ({
        period: String(r.period_label),
        orderCount: Number(r.order_count ?? 0),
        orderValue: canViewFinancial ? Number(r.order_value ?? 0) : null,
      })),
      statusDistribution: statusRows.map((r) => ({
        statusKey: String(r.status_key),
        nameEn: String(r.name_en),
        nameBn: String(r.name_bn),
        count: Number(r.order_count ?? 0),
      })),
      popularProducts: productRows.map((r) => ({
        productId: r.product_id ? Number(r.product_id) : null,
        nameEn: String(r.name_en),
        nameBn: String(r.name_bn),
        orderCount: Number(r.order_count ?? 0),
        totalUnits: Number(r.total_units ?? 0),
        orderValue: canViewFinancial ? Number(r.order_value ?? 0) : null,
      })),
      categoryPerformance: categoryRows.map((r) => ({
        categoryId: r.category_id ? Number(r.category_id) : null,
        nameEn: String(r.name_en),
        nameBn: String(r.name_bn),
        orderCount: Number(r.order_count ?? 0),
        orderValue: canViewFinancial ? Number(r.order_value ?? 0) : null,
      })),
    };
  }

  async getCustomerActivitySeries(actor: AuthContextData, range: ResolvedDhakaDateRange) {
    const canViewAll = hasPerm(actor, 'customers.view_all');
    const canView = canViewAll || hasAnyPerm(actor, 'customers.view', 'customers.create', 'customers.update');
    if (!canView) {
      return {
        accessible: false,
        registrationTrend: [],
        orderFrequency: [],
        groupPerformance: [],
      };
    }

    const canViewFinancial = hasAnyPerm(actor, 'reports.view_financial', 'customers.view_financial');
    const scopeSql = canViewAll ? '1=1' : 'c.assigned_sales_executive_id = ?';
    const scopeParams: SqlParam[] = canViewAll ? [] : [actor.user.id];

    const groupByMonth = range.daySpan > 62;
    const dateExpr = groupByMonth
      ? `DATE_FORMAT(DATE_ADD(c.created_at, INTERVAL 6 HOUR), '%Y-%m')`
      : `DATE_FORMAT(DATE_ADD(c.created_at, INTERVAL 6 HOUR), '%Y-%m-%d')`;

    const regRows = await queryRows<RowDataPacket[]>(
      `SELECT ${dateExpr} AS period_label, COUNT(*) AS new_count
       FROM customers c
       WHERE c.deleted_at IS NULL AND c.status <> 'archived'
         AND c.created_at BETWEEN ? AND ? AND ${scopeSql}
       GROUP BY period_label
       ORDER BY period_label ASC
       LIMIT 90`,
      [range.startUtcSql, range.endUtcSql, ...scopeParams],
    );

    const freqRows = await queryRows<RowDataPacket[]>(
      `SELECT
        SUM(CASE WHEN order_cnt = 0 THEN 1 ELSE 0 END) AS zero_orders,
        SUM(CASE WHEN order_cnt = 1 THEN 1 ELSE 0 END) AS one_order,
        SUM(CASE WHEN order_cnt BETWEEN 2 AND 4 THEN 1 ELSE 0 END) AS two_to_four_orders,
        SUM(CASE WHEN order_cnt >= 5 THEN 1 ELSE 0 END) AS five_plus_orders
       FROM (
         SELECT c.id, COUNT(o.id) AS order_cnt
         FROM customers c
         LEFT JOIN orders o ON o.customer_id = c.id AND o.status_key NOT IN ('cancelled','rejected')
         WHERE c.deleted_at IS NULL AND c.status <> 'archived' AND ${scopeSql}
         GROUP BY c.id
       ) t`,
      scopeParams,
    );

    const groupRows = await queryRows<RowDataPacket[]>(
      `SELECT
        cg.id,
        COALESCE(cg.name_en, 'Unassigned Group') AS name_en,
        COALESCE(cg.name_bn, 'গ্রুপবিহীন') AS name_bn,
        COUNT(DISTINCT c.id) AS customer_count,
        COUNT(DISTINCT o.id) AS order_count,
        COALESCE(SUM(CASE WHEN o.status_key NOT IN ('cancelled','rejected') THEN o.total_amount ELSE 0 END), 0) AS order_value
       FROM customers c
       LEFT JOIN customer_groups cg ON cg.id = c.customer_group_id
       LEFT JOIN orders o ON o.customer_id = c.id AND o.created_at BETWEEN ? AND ?
       WHERE c.deleted_at IS NULL AND c.status <> 'archived' AND ${scopeSql}
       GROUP BY cg.id, cg.name_en, cg.name_bn
       ORDER BY customer_count DESC
       LIMIT 12`,
      [range.startUtcSql, range.endUtcSql, ...scopeParams],
    );

    const f = freqRows[0] ?? {};
    return {
      accessible: true,
      registrationTrend: regRows.map((r) => ({
        period: String(r.period_label),
        count: Number(r.new_count ?? 0),
      })),
      orderFrequency: [
        { bucket: '0_orders', labelEn: '0 Orders (Prospects)', labelBn: '০ অর্ডার', count: Number(f.zero_orders ?? 0) },
        { bucket: '1_order', labelEn: '1 Order (New Buyers)', labelBn: '১ অর্ডার', count: Number(f.one_order ?? 0) },
        { bucket: '2_4_orders', labelEn: '2–4 Orders (Repeat)', labelBn: '২–৪ অর্ডার', count: Number(f.two_to_four_orders ?? 0) },
        { bucket: '5_plus', labelEn: '5+ Orders (Loyal)', labelBn: '৫+ অর্ডার', count: Number(f.five_plus_orders ?? 0) },
      ],
      groupPerformance: groupRows.map((r) => ({
        groupId: r.id ? Number(r.id) : null,
        nameEn: String(r.name_en),
        nameBn: String(r.name_bn),
        customerCount: Number(r.customer_count ?? 0),
        orderCount: Number(r.order_count ?? 0),
        orderValue: canViewFinancial ? Number(r.order_value ?? 0) : null,
      })),
    };
  }

  async getQuotationSummary(actor: AuthContextData, range: ResolvedDhakaDateRange) {
    const canViewAll = hasPerm(actor, 'quotations.view_all');
    if (!canViewAll && !hasPerm(actor, 'quotations.create')) {
      return { accessible: false, statusDistribution: [], conversionTrend: [] };
    }

    const scopeSql = canViewAll ? '1=1' : 'q.assigned_to = ?';
    const scopeParams: SqlParam[] = canViewAll ? [] : [actor.user.id];

    const statusRows = await queryRows<RowDataPacket[]>(
      `SELECT q.status, COUNT(*) AS cnt
       FROM custom_quotes q
       WHERE q.created_at BETWEEN ? AND ? AND ${scopeSql}
       GROUP BY q.status
       ORDER BY cnt DESC`,
      [range.startUtcSql, range.endUtcSql, ...scopeParams],
    );

    const groupByMonth = range.daySpan > 62;
    const dateExpr = groupByMonth
      ? `DATE_FORMAT(DATE_ADD(q.created_at, INTERVAL 6 HOUR), '%Y-%m')`
      : `DATE_FORMAT(DATE_ADD(q.created_at, INTERVAL 6 HOUR), '%Y-%m-%d')`;

    const trendRows = await queryRows<RowDataPacket[]>(
      `SELECT
        ${dateExpr} AS period_label,
        COUNT(*) AS created_count,
        SUM(CASE WHEN q.status IN ('accepted','converted') THEN 1 ELSE 0 END) AS accepted_count,
        SUM(CASE WHEN q.status = 'converted' THEN 1 ELSE 0 END) AS converted_count
       FROM custom_quotes q
       WHERE q.created_at BETWEEN ? AND ? AND ${scopeSql}
       GROUP BY period_label
       ORDER BY period_label ASC
       LIMIT 90`,
      [range.startUtcSql, range.endUtcSql, ...scopeParams],
    );

    return {
      accessible: true,
      statusDistribution: statusRows.map((r) => ({
        status: String(r.status),
        count: Number(r.cnt ?? 0),
      })),
      conversionTrend: trendRows.map((r) => ({
        period: String(r.period_label),
        createdCount: Number(r.created_count ?? 0),
        acceptedCount: Number(r.accepted_count ?? 0),
        convertedCount: Number(r.converted_count ?? 0),
      })),
    };
  }

  async getArtworkSummary(actor: AuthContextData, range: ResolvedDhakaDateRange) {
    const canViewAll = hasPerm(actor, 'artwork.view_all');
    const canViewAssigned = hasPerm(actor, 'artwork.view_assigned');
    if (
      !canViewAll &&
      !canViewAssigned &&
      !hasAnyPerm(actor, 'artwork.prepress_review', 'artwork.design_requests_manage', 'artwork.manage_production')
    ) {
      return { accessible: false, stageDistribution: [], workflowDistribution: [], designerWorkload: [] };
    }

    const scopeSql = canViewAll ? '1=1' : 'dr.assigned_designer_id = ?';
    const scopeParams: SqlParam[] = canViewAll ? [] : [actor.user.id];

    const stageRows = await queryRows<RowDataPacket[]>(
      `SELECT
        dr.current_stage_key AS stage_key,
        COALESCE(ast.name_en, dr.current_stage_key) AS name_en,
        COALESCE(ast.name_bn, dr.current_stage_key) AS name_bn,
        COUNT(*) AS cnt
       FROM design_requests dr
       LEFT JOIN artwork_stages ast ON ast.stage_key = dr.current_stage_key
       WHERE ${scopeSql}
       GROUP BY dr.current_stage_key, ast.name_en, ast.name_bn, ast.sort_order
       ORDER BY ast.sort_order ASC`,
      scopeParams,
    );

    const wfRows = await queryRows<RowDataPacket[]>(
      `SELECT dr.workflow_type, COUNT(*) AS cnt
       FROM design_requests dr
       WHERE dr.created_at BETWEEN ? AND ? AND ${scopeSql}
       GROUP BY dr.workflow_type`,
      [range.startUtcSql, range.endUtcSql, ...scopeParams],
    );

    const workloadRows = await queryRows<RowDataPacket[]>(
      `SELECT
        dr.assigned_designer_id AS designer_id,
        COALESCE(u.full_name, 'Unassigned') AS designer_name,
        COUNT(*) AS active_count,
        SUM(CASE WHEN dr.current_stage_key = 'design_revision' THEN 1 ELSE 0 END) AS revision_count,
        SUM(CASE WHEN dr.current_stage_key = 'designer_review' THEN 1 ELSE 0 END) AS review_count
       FROM design_requests dr
       LEFT JOIN users u ON u.id = dr.assigned_designer_id
       WHERE dr.current_stage_key <> 'production_approval' AND ${scopeSql}
       GROUP BY dr.assigned_designer_id, u.full_name
       ORDER BY active_count DESC
       LIMIT 15`,
      scopeParams,
    );

    return {
      accessible: true,
      stageDistribution: stageRows.map((r) => ({
        stageKey: String(r.stage_key),
        nameEn: String(r.name_en),
        nameBn: String(r.name_bn),
        count: Number(r.cnt ?? 0),
      })),
      workflowDistribution: wfRows.map((r) => ({
        workflowType: String(r.workflow_type),
        count: Number(r.cnt ?? 0),
      })),
      designerWorkload: workloadRows.map((r) => ({
        designerId: r.designer_id ? Number(r.designer_id) : null,
        designerName: String(r.designer_name),
        activeCount: Number(r.active_count ?? 0),
        revisionCount: Number(r.revision_count ?? 0),
        reviewCount: Number(r.review_count ?? 0),
      })),
    };
  }

  async getActionCenter(actor: AuthContextData): Promise<ActionCenterItem[]> {
    const items: ActionCenterItem[] = [];

    // Orders awaiting confirmation or review or payment
    if (hasPerm(actor, 'orders.view_all')) {
      const ordRows = await queryRows<RowDataPacket[]>(
        `SELECT o.id, o.order_number, o.status_key, o.payment_status, o.customer_name_snapshot, o.created_at
         FROM orders o
         WHERE o.status_key IN ('pending', 'payment_pending', 'on_hold')
         ORDER BY o.created_at ASC
         LIMIT 8`,
      );
      for (const r of ordRows) {
        const isHold = r.status_key === 'on_hold';
        const isPay = r.status_key === 'payment_pending';
        items.push({
          id: `order-${r.id}`,
          category: 'order',
          severity: isHold ? 'urgent' : 'warning',
          titleEn: isPay
            ? `Order ${r.order_number} awaiting payment verification`
            : isHold
              ? `Order ${r.order_number} requires attention (On Hold)`
              : `Order ${r.order_number} awaiting confirmation`,
          titleBn: isPay
            ? `অর্ডার ${r.order_number} পেমেন্ট যাচাইয়ের অপেক্ষায়`
            : isHold
              ? `অর্ডার ${r.order_number} স্থগিত (পর্যালোচনা প্রয়োজন)`
              : `অর্ডার ${r.order_number} নিশ্চিতকরণের অপেক্ষায়`,
          subtitleEn: `Customer: ${r.customer_name_snapshot}`,
          subtitleBn: `কাস্টমার: ${r.customer_name_snapshot}`,
          referenceCode: String(r.order_number),
          targetRoute: `/admin/orders?q=${encodeURIComponent(String(r.order_number))}`,
          dueOrCreatedAt: new Date(r.created_at).toISOString(),
        });
      }
    }

    // Quotations requested / expiring soon
    if (hasPerm(actor, 'quotations.view_all')) {
      const qRows = await queryRows<RowDataPacket[]>(
        `SELECT q.id, q.quote_number, q.status, q.contact_name, q.valid_until, q.created_at
         FROM custom_quotes q
         WHERE q.status IN ('requested', 'in_review')
            OR (q.status = 'quoted' AND q.valid_until IS NOT NULL AND q.valid_until <= DATE_ADD(CURDATE(), INTERVAL 3 DAY))
         ORDER BY q.created_at ASC
         LIMIT 6`,
      );
      for (const r of qRows) {
        const expiring = r.status === 'quoted';
        items.push({
          id: `quote-${r.id}`,
          category: 'quotation',
          severity: expiring ? 'urgent' : 'warning',
          titleEn: expiring
            ? `Quotation ${r.quote_number} expires soon`
            : `Quotation ${r.quote_number} requires preparation`,
          titleBn: expiring
            ? `কোটেশন ${r.quote_number}-এর মেয়াদ শীঘ্রই শেষ হচ্ছে`
            : `কোটেশন ${r.quote_number} প্রস্তুত করা প্রয়োজন`,
          subtitleEn: `Contact: ${r.contact_name}`,
          subtitleBn: `যোগাযোগ: ${r.contact_name}`,
          referenceCode: String(r.quote_number),
          targetRoute: `/admin/quotations?q=${encodeURIComponent(String(r.quote_number))}`,
          dueOrCreatedAt: new Date(r.valid_until || r.created_at).toISOString(),
        });
      }
    }

    // Artwork actions (scoped if designer without artwork.view_all)
    const canViewAllArt = hasPerm(actor, 'artwork.view_all');
    const canViewArt =
      canViewAllArt ||
      hasAnyPerm(
        actor,
        'artwork.view_assigned',
        'artwork.prepress_review',
        'artwork.manage_revisions',
        'artwork.assign',
      );
    if (canViewArt) {
      const artScope = canViewAllArt ? '1=1' : 'dr.assigned_designer_id = ?';
      const artParams: SqlParam[] = canViewAllArt ? [] : [actor.user.id];
      const artRows = await queryRows<RowDataPacket[]>(
        `SELECT dr.id, dr.request_number, dr.current_stage_key, dr.workflow_type, dr.assigned_designer_id,
                dr.due_at, dr.created_at, o.order_number
         FROM design_requests dr
         LEFT JOIN orders o ON o.id = dr.order_id
         WHERE dr.current_stage_key <> 'production_approval'
           AND (
             (dr.workflow_type = 'design_service' AND dr.assigned_designer_id IS NULL)
             OR dr.current_stage_key IN ('designer_review', 'design_revision', 'customer_preview')
           )
           AND ${artScope}
         ORDER BY CASE WHEN dr.due_at IS NOT NULL THEN 0 ELSE 1 END, dr.due_at ASC, dr.created_at ASC
         LIMIT 8`,
        artParams,
      );
      for (const r of artRows) {
        const ref = String(r.request_number || `ART-${r.id}`);
        const isUnassigned = r.workflow_type === 'design_service' && !r.assigned_designer_id;
        items.push({
          id: `art-${r.id}`,
          category: 'artwork',
          severity: r.current_stage_key === 'design_revision' || isUnassigned ? 'urgent' : 'info',
          titleEn: isUnassigned
            ? `Unassigned design request ${ref}`
            : r.current_stage_key === 'designer_review'
              ? `Artwork ${ref} awaits prepress review`
              : r.current_stage_key === 'design_revision'
                ? `Revision requested on ${ref}`
                : `Artwork ${ref} awaiting customer approval`,
          titleBn: isUnassigned
            ? `ডিজাইনার বরাদ্দহীন অনুরোধ ${ref}`
            : r.current_stage_key === 'designer_review'
              ? `আর্টওয়ার্ক ${ref} প্রি-প্রেস রিভিউয়ের অপেক্ষায়`
              : r.current_stage_key === 'design_revision'
                ? `আর্টওয়ার্ক ${ref}-এ সংশোধনের অনুরোধ`
                : `আর্টওয়ার্ক ${ref} কাস্টমার অনুমোদনের অপেক্ষায়`,
          subtitleEn: `Order: ${r.order_number || 'Linked'}`,
          subtitleBn: `অর্ডার: ${r.order_number || 'সংযুক্ত'}`,
          referenceCode: ref,
          targetRoute: `/admin/artwork?requestId=${r.id}`,
          dueOrCreatedAt: new Date(r.due_at || r.created_at).toISOString(),
        });
      }
    }

    // Production jobs requiring immediate attention (On Hold / Awaiting QC / Overdue / Rework)
    const canViewAllProdAct = hasPerm(actor, 'production.view_all');
    if (
      canViewAllProdAct ||
      hasAnyPerm(
        actor,
        'production.execute_tasks',
        'production.manage_job_cards',
        'production.inspect_qc',
        'production.complete',
      )
    ) {
      const prodRows = await queryRows<RowDataPacket[]>(
        `SELECT DISTINCT pj.id, pj.job_number, pj.status, pj.due_at, pj.created_at,
                o.order_number, jc.job_card_number, jc.current_stage_key
         FROM production_jobs pj
         JOIN orders o ON o.id = pj.order_id
         LEFT JOIN job_cards jc ON jc.production_job_id = pj.id
         WHERE pj.status NOT IN ('completed', 'cancelled')
           AND (
             pj.status IN ('on_hold', 'awaiting_qc', 'rework_required')
             OR (pj.due_at IS NOT NULL AND pj.due_at < NOW())
           )
           AND ${canViewAllProdAct ? '1=1' : '(pj.assigned_manager_id = ? OR jc.assigned_to = ? OR jc.assigned_qc_staff_id = ? OR jc.assigned_packaging_staff_id = ?)'}
         ORDER BY FIELD(pj.status, 'on_hold', 'rework_required', 'awaiting_qc'), pj.due_at ASC, pj.created_at ASC
         LIMIT 6`,
        canViewAllProdAct ? [] : [actor.user.id, actor.user.id, actor.user.id, actor.user.id],
      );
      for (const r of prodRows) {
        const ref = String(r.job_card_number || r.job_number);
        const st = String(r.status);
        items.push({
          id: `prod-${r.id}`,
          category: 'production',
          severity: st === 'on_hold' || st === 'rework_required' ? 'urgent' : 'warning',
          titleEn:
            st === 'on_hold'
              ? `Production job ${ref} is On Hold`
              : st === 'rework_required'
                ? `Rework required on ${ref}`
                : st === 'awaiting_qc'
                  ? `QC inspection pending for ${ref}`
                  : `Production job ${ref} is past due time`,
          titleBn:
            st === 'on_hold'
              ? `প্রোডাকশন জব ${ref} স্থগিত রয়েছে`
              : st === 'rework_required'
                ? `${ref}-এ রিওয়ার্ক প্রয়োজন`
                : st === 'awaiting_qc'
                  ? `${ref}-এর কিউসি যাচাই বাকি`
                  : `প্রোডাকশন জব ${ref}-এর নির্ধারিত সময় অতিক্রান্ত`,
          subtitleEn: `Order ${r.order_number} · Stage: ${String(r.current_stage_key || 'pre_press').replace(/_/g, ' ')}`,
          subtitleBn: `অর্ডার ${r.order_number} · ধাপ: ${String(r.current_stage_key || 'pre_press').replace(/_/g, ' ')}`,
          referenceCode: ref,
          targetRoute: `/admin/production?jobId=${r.id}`,
          dueOrCreatedAt: new Date(r.due_at || r.created_at).toISOString(),
        });
      }
    }

    // Overdue / Pending CRM Follow-ups
    if (hasAnyPerm(actor, 'customers.manage_follow_ups', 'customers.view_all', 'customers.view')) {
      const canAll = hasPerm(actor, 'customers.view_all');
      const fuRows = await queryRows<RowDataPacket[]>(
        `SELECT cf.id, cf.customer_id, cf.title, cf.due_at, cf.priority, c.display_name, c.customer_code
         FROM customer_follow_ups cf
         INNER JOIN customers c ON c.id = cf.customer_id
         WHERE cf.status = 'pending'
           AND cf.due_at <= DATE_ADD(UTC_TIMESTAMP(), INTERVAL 1 DAY)
           AND ${canAll ? '1=1' : 'cf.assigned_staff_id = ?'}
         ORDER BY cf.due_at ASC
         LIMIT 6`,
        canAll ? [] : [actor.user.id],
      );
      for (const r of fuRows) {
        const overdue = new Date(r.due_at).getTime() < Date.now();
        items.push({
          id: `followup-${r.id}`,
          category: 'follow_up',
          severity: overdue || r.priority === 'urgent' ? 'urgent' : 'warning',
          titleEn: `${overdue ? 'Overdue follow-up: ' : 'Upcoming follow-up: '}${r.title}`,
          titleBn: `${overdue ? 'বকেয়া ফলো-আপ: ' : 'আসন্ন ফলো-আপ: '}${r.title}`,
          subtitleEn: `Customer: ${r.display_name} (${r.customer_code})`,
          subtitleBn: `কাস্টমার: ${r.display_name} (${r.customer_code})`,
          referenceCode: String(r.customer_code),
          targetRoute: `/admin/customers/${r.customer_id}?tab=follow_ups`,
          dueOrCreatedAt: new Date(r.due_at).toISOString(),
        });
      }
    }

    // Open Customer Service Issues
    if (hasAnyPerm(actor, 'customers.manage_service_issues', 'customers.view_all', 'customers.view')) {
      const canAll = hasPerm(actor, 'customers.view_all');
      const issRows = await queryRows<RowDataPacket[]>(
        `SELECT cs.id, cs.issue_number, cs.customer_id, cs.subject, cs.priority, cs.created_at, c.display_name
         FROM customer_service_issues cs
         INNER JOIN customers c ON c.id = cs.customer_id
         WHERE cs.status IN ('open', 'in_progress')
           AND ${canAll ? '1=1' : '(cs.assigned_staff_id = ? OR c.assigned_sales_executive_id = ?)'}
         ORDER BY CASE cs.priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 ELSE 2 END, cs.created_at ASC
         LIMIT 6`,
        canAll ? [] : [actor.user.id, actor.user.id],
      );
      for (const r of issRows) {
        items.push({
          id: `issue-${r.id}`,
          category: 'service_issue',
          severity: r.priority === 'urgent' || r.priority === 'high' ? 'urgent' : 'warning',
          titleEn: `Service issue ${r.issue_number}: ${r.subject}`,
          titleBn: `সার্ভিস অভিযোগ ${r.issue_number}: ${r.subject}`,
          subtitleEn: `Customer: ${r.display_name}`,
          subtitleBn: `কাস্টমার: ${r.display_name}`,
          referenceCode: String(r.issue_number),
          targetRoute: `/admin/customers/${r.customer_id}?tab=notes`,
          dueOrCreatedAt: new Date(r.created_at).toISOString(),
        });
      }
    }

    // Low Stock & Expiring Batches (Phase 11 Inventory)
    if (hasAnyPerm(actor, 'inventory.view', 'inventory.manage', 'inventory.adjust')) {
      const [lowInv, expBatches] = await Promise.all([
        queryRows<RowDataPacket[]>(
          `SELECT ii.id, ii.sku, ii.name_en, ii.reorder_level, mu.unit_code,
                  COALESCE(SUM(GREATEST(0, sb.quantity_on_hand - sb.quantity_reserved - sb.quantity_damaged)), 0) AS usable
           FROM inventory_items ii
           JOIN measurement_units mu ON mu.id = ii.unit_id
           LEFT JOIN stock_balances sb ON sb.inventory_item_id = ii.id
           WHERE ii.deleted_at IS NULL AND ii.archived_at IS NULL AND ii.is_active = 1
             AND ii.item_classification NOT IN ('non_stock_service', 'outsourced_service')
           GROUP BY ii.id, ii.sku, ii.name_en, ii.reorder_level, ii.min_stock_level, mu.unit_code
           HAVING usable <= GREATEST(ii.reorder_level, ii.min_stock_level)
              AND GREATEST(ii.reorder_level, ii.min_stock_level) > 0
           ORDER BY usable ASC LIMIT 4`,
        ),
        queryRows<RowDataPacket[]>(
          `SELECT ib.id, ib.batch_number, ib.expiry_date, ii.sku, ii.name_en
           FROM inventory_batches ib
           JOIN inventory_items ii ON ii.id = ib.inventory_item_id
           WHERE ib.quality_status = 'released' AND ib.remaining_qty > 0
             AND ib.expiry_date IS NOT NULL AND ib.expiry_date <= DATE_ADD(CURDATE(), INTERVAL 30 DAY)
           ORDER BY ib.expiry_date ASC LIMIT 3`,
        ),
      ]);
      for (const r of lowInv) {
        items.push({
          id: `inv-low-${r.id}`,
          category: 'inventory',
          severity: Number(r.usable) <= 0 ? 'urgent' : 'warning',
          titleEn: `${Number(r.usable) <= 0 ? 'Out of stock' : 'Low stock'}: ${r.name_en} (${r.sku})`,
          titleBn: `${Number(r.usable) <= 0 ? 'স্টক শূন্য' : 'স্টক কম'}: ${r.name_en} (${r.sku})`,
          subtitleEn: `Available: ${Number(r.usable)} ${r.unit_code} · Reorder level: ${Number(r.reorder_level)}`,
          subtitleBn: `উপলব্ধ: ${Number(r.usable)} ${r.unit_code} · রিঅর্ডার লেভেল: ${Number(r.reorder_level)}`,
          referenceCode: String(r.sku),
          targetRoute: `/admin/inventory?itemId=${r.id}`,
          dueOrCreatedAt: new Date().toISOString(),
        });
      }
      for (const b of expBatches) {
        items.push({
          id: `inv-exp-${b.id}`,
          category: 'inventory',
          severity: 'warning',
          titleEn: `Batch expiring soon: ${b.batch_number} (${b.sku})`,
          titleBn: `ব্যাচের মেয়াদ শীঘ্রই শেষ হচ্ছে: ${b.batch_number} (${b.sku})`,
          subtitleEn: `${b.name_en} · Expires ${String(b.expiry_date).slice(0, 10)}`,
          subtitleBn: `${b.name_en} · মেয়াদ ${String(b.expiry_date).slice(0, 10)}`,
          referenceCode: String(b.batch_number),
          targetRoute: `/admin/inventory?tab=reports`,
          dueOrCreatedAt: new Date(b.expiry_date).toISOString(),
        });
      }
    }

    // Purchase Orders awaiting approval, Pending GRNs, & Invoice Discrepancies
    if (hasAnyPerm(actor, 'purchases.view', 'purchases.approve', 'purchases.receive')) {
      const canSeePurCosts = hasAnyPerm(
        actor,
        'purchases.view_costs',
        'inventory.view_costs',
        'reports.view_financial',
      );
      const [poRows, invDiscRows] = await Promise.all([
        queryRows<RowDataPacket[]>(
          `SELECT po.id, po.po_number, po.total_amount, po.created_at, s.name AS supplier_name
           FROM purchase_orders po
           JOIN suppliers s ON s.id = po.supplier_id
           WHERE po.approval_status = 'pending_approval' AND po.status <> 'cancelled'
           ORDER BY po.created_at ASC LIMIT 4`,
        ),
        queryRows<RowDataPacket[]>(
          `SELECT si.id, si.invoice_number, si.matching_status, si.created_at, po.po_number, s.name AS supplier_name
           FROM supplier_invoices si
           JOIN purchase_orders po ON po.id = si.purchase_order_id
           JOIN suppliers s ON s.id = si.supplier_id
           WHERE si.matching_status IN ('quantity_mismatch', 'price_mismatch')
           ORDER BY si.created_at ASC LIMIT 4`,
        ),
      ]);
      for (const po of poRows) {
        items.push({
          id: `po-appr-${po.id}`,
          category: 'purchase',
          severity: 'warning',
          titleEn: `PO ${po.po_number} awaits approval`,
          titleBn: `ক্রয় আদেশ ${po.po_number} অনুমোদনের অপেক্ষায়`,
          subtitleEn: `Supplier: ${po.supplier_name}${canSeePurCosts ? ` · ৳${Number(po.total_amount ?? 0).toLocaleString()}` : ''}`,
          subtitleBn: `সাপ্লায়ার: ${po.supplier_name}${canSeePurCosts ? ` · ৳${Number(po.total_amount ?? 0).toLocaleString()}` : ''}`,
          referenceCode: String(po.po_number),
          targetRoute: `/admin/purchases?tab=orders&poId=${po.id}`,
          dueOrCreatedAt: new Date(po.created_at).toISOString(),
        });
      }
      for (const inv of invDiscRows) {
        items.push({
          id: `inv-disc-${inv.id}`,
          category: 'purchase',
          severity: 'urgent',
          titleEn: `3-Way Match Discrepancy: ${inv.invoice_number}`,
          titleBn: `৩-ওয়ে ম্যাচিং অসামঞ্জস্য: ${inv.invoice_number}`,
          subtitleEn: `${inv.supplier_name} · PO ${inv.po_number} (${String(inv.matching_status).replace(/_/g, ' ')})`,
          subtitleBn: `${inv.supplier_name} · PO ${inv.po_number}`,
          referenceCode: String(inv.invoice_number),
          targetRoute: `/admin/purchases?tab=invoices`,
          dueOrCreatedAt: new Date(inv.created_at).toISOString(),
        });
      }
    }

    return items.slice(0, 24);
  }

  async globalSearch(actor: AuthContextData, q: string): Promise<GlobalSearchGroup[]> {
    const like = `%${q.trim()}%`;
    const groups: GlobalSearchGroup[] = [];

    // Customers (strictly scoped)
    const canAllCustomers = hasPerm(actor, 'customers.view_all');
    if (canAllCustomers || hasAnyPerm(actor, 'customers.view', 'customers.create', 'customers.update')) {
      const rows = await queryRows<RowDataPacket[]>(
        `SELECT c.id, c.customer_code, c.display_name, c.company_name, c.phone, c.status
         FROM customers c
         WHERE c.deleted_at IS NULL
           AND ${canAllCustomers ? '1=1' : 'c.assigned_sales_executive_id = ?'}
           AND (c.customer_code LIKE ? OR c.display_name LIKE ? OR c.company_name LIKE ? OR c.phone LIKE ? OR c.email LIKE ?)
         ORDER BY c.updated_at DESC
         LIMIT 6`,
        canAllCustomers
          ? [like, like, like, like, like]
          : [actor.user.id, like, like, like, like, like],
      );
      if (rows.length > 0) {
        groups.push({
          entityType: 'customer',
          labelEn: 'Customers',
          labelBn: 'কাস্টমার',
          items: rows.map((r) => ({
            id: Number(r.id),
            title: `${r.display_name}${r.company_name ? ` — ${r.company_name}` : ''}`,
            subtitle: `${r.customer_code} · ${r.phone}`,
            statusLabel: String(r.status),
            targetRoute: `/admin/customers/${r.id}`,
          })),
        });
      }
    }

    // Orders
    if (hasPerm(actor, 'orders.view_all')) {
      const rows = await queryRows<RowDataPacket[]>(
        `SELECT o.id, o.order_number, o.tracking_id, o.status_key, o.customer_name_snapshot, o.customer_phone_snapshot
         FROM orders o
         WHERE o.order_number LIKE ? OR o.tracking_id LIKE ? OR o.customer_name_snapshot LIKE ? OR o.customer_phone_snapshot LIKE ?
         ORDER BY o.created_at DESC
         LIMIT 6`,
        [like, like, like, like],
      );
      if (rows.length > 0) {
        groups.push({
          entityType: 'order',
          labelEn: 'Orders',
          labelBn: 'অর্ডার',
          items: rows.map((r) => ({
            id: Number(r.id),
            title: `${r.order_number} · ${r.customer_name_snapshot}`,
            subtitle: `${r.tracking_id} · ${r.customer_phone_snapshot}`,
            statusLabel: String(r.status_key),
            targetRoute: `/admin/orders?q=${encodeURIComponent(String(r.order_number))}`,
          })),
        });
      }
    }

    // Quotations
    if (hasPerm(actor, 'quotations.view_all')) {
      const rows = await queryRows<RowDataPacket[]>(
        `SELECT q.id, q.quote_number, q.contact_name, q.company_name, q.status
         FROM custom_quotes q
         WHERE q.quote_number LIKE ? OR q.contact_name LIKE ? OR q.company_name LIKE ? OR q.contact_phone LIKE ?
         ORDER BY q.created_at DESC
         LIMIT 6`,
        [like, like, like, like],
      );
      if (rows.length > 0) {
        groups.push({
          entityType: 'quotation',
          labelEn: 'Custom Quotations',
          labelBn: 'কাস্টম কোটেশন',
          items: rows.map((r) => ({
            id: Number(r.id),
            title: `${r.quote_number} · ${r.contact_name}`,
            subtitle: r.company_name ? String(r.company_name) : 'Custom Quotation',
            statusLabel: String(r.status),
            targetRoute: `/admin/quotations?q=${encodeURIComponent(String(r.quote_number))}`,
          })),
        });
      }
    }

    // Artwork
    const canAllArt = hasPerm(actor, 'artwork.view_all');
    if (canAllArt || hasPerm(actor, 'artwork.view_assigned')) {
      const rows = await queryRows<RowDataPacket[]>(
        `SELECT dr.id, dr.request_number, dr.title, dr.current_stage_key, o.order_number
         FROM design_requests dr
         LEFT JOIN orders o ON o.id = dr.order_id
         WHERE ${canAllArt ? '1=1' : 'dr.assigned_designer_id = ?'}
           AND (dr.request_number LIKE ? OR dr.title LIKE ? OR o.order_number LIKE ?)
         ORDER BY dr.updated_at DESC
         LIMIT 6`,
        canAllArt ? [like, like, like] : [actor.user.id, like, like, like],
      );
      if (rows.length > 0) {
        groups.push({
          entityType: 'artwork',
          labelEn: 'Artwork & Design Requests',
          labelBn: 'আর্টওয়ার্ক ও ডিজাইন',
          items: rows.map((r) => ({
            id: Number(r.id),
            title: `${r.request_number || `ART-${r.id}`}${r.title ? ` — ${r.title}` : ''}`,
            subtitle: r.order_number ? `Order ${r.order_number}` : 'Artwork Request',
            statusLabel: String(r.current_stage_key),
            targetRoute: `/admin/artwork?requestId=${r.id}`,
          })),
        });
      }
    }

    // Production Jobs & Job Cards
    const canAllProdSearch = hasPerm(actor, 'production.view_all');
    if (
      canAllProdSearch ||
      hasAnyPerm(actor, 'production.view', 'production.execute_tasks', 'production.manage_job_cards', 'production.inspect_qc')
    ) {
      const rows = await queryRows<RowDataPacket[]>(
        `SELECT DISTINCT pj.id, pj.job_number, pj.status, jc.job_card_number, jc.current_stage_key, o.order_number
         FROM production_jobs pj
         JOIN orders o ON o.id = pj.order_id
         LEFT JOIN job_cards jc ON jc.production_job_id = pj.id
         WHERE ${canAllProdSearch ? '1=1' : '(pj.assigned_manager_id = ? OR jc.assigned_to = ? OR jc.assigned_qc_staff_id = ?)'}
           AND (pj.job_number LIKE ? OR jc.job_card_number LIKE ? OR o.order_number LIKE ?)
         ORDER BY pj.updated_at DESC
         LIMIT 6`,
        canAllProdSearch
          ? [like, like, like]
          : [actor.user.id, actor.user.id, actor.user.id, like, like, like],
      );
      if (rows.length > 0) {
        groups.push({
          entityType: 'production',
          labelEn: 'Production Jobs & Cards',
          labelBn: 'প্রোডাকশন জব ও কার্ড',
          items: rows.map((r) => ({
            id: Number(r.id),
            title: `${r.job_card_number || r.job_number} (${r.job_number})`,
            subtitle: `Order ${r.order_number} · ${String(r.current_stage_key || 'pre_press').replace(/_/g, ' ')}`,
            statusLabel: String(r.status),
            targetRoute: `/admin/production?jobId=${r.id}`,
          })),
        });
      }
    }

    // Inventory Items (Phase 11)
    if (hasAnyPerm(actor, 'inventory.view', 'inventory.manage')) {
      const rows = await queryRows<RowDataPacket[]>(
        `SELECT ii.id, ii.item_code, ii.sku, ii.name_en, ii.name_bn, ii.is_active, ic.name_en AS category_name
         FROM inventory_items ii
         JOIN inventory_categories ic ON ic.id = ii.inventory_category_id
         WHERE ii.deleted_at IS NULL AND ii.archived_at IS NULL
           AND (ii.sku LIKE ? OR ii.item_code LIKE ? OR ii.name_en LIKE ? OR ii.name_bn LIKE ? OR ii.barcode LIKE ?)
         ORDER BY ii.updated_at DESC LIMIT 6`,
        [like, like, like, like, like],
      );
      if (rows.length > 0) {
        groups.push({
          entityType: 'inventory_item',
          labelEn: 'Inventory Items',
          labelBn: 'ইনভেন্টরি আইটেম',
          items: rows.map((r) => ({
            id: Number(r.id),
            title: `${r.name_en} (${r.sku})`,
            subtitle: `${r.item_code || r.sku} · ${r.category_name}`,
            statusLabel: r.is_active ? 'active' : 'inactive',
            targetRoute: `/admin/inventory?itemId=${r.id}`,
          })),
        });
      }
    }

    // Suppliers (Phase 11)
    if (hasAnyPerm(actor, 'suppliers.view', 'suppliers.manage', 'purchases.view')) {
      const rows = await queryRows<RowDataPacket[]>(
        `SELECT s.id, s.supplier_code, s.name, s.phone, s.status
         FROM suppliers s
         WHERE s.deleted_at IS NULL AND s.archived_at IS NULL
           AND (s.supplier_code LIKE ? OR s.name LIKE ? OR s.phone LIKE ?)
         ORDER BY s.updated_at DESC LIMIT 5`,
        [like, like, like],
      );
      if (rows.length > 0) {
        groups.push({
          entityType: 'supplier',
          labelEn: 'Suppliers & Vendors',
          labelBn: 'সাপ্লায়ার ও ভেন্ডর',
          items: rows.map((r) => ({
            id: Number(r.id),
            title: `${r.name} (${r.supplier_code})`,
            subtitle: String(r.phone || ''),
            statusLabel: String(r.status),
            targetRoute: `/admin/suppliers?supplierId=${r.id}`,
          })),
        });
      }
    }

    // Purchase Orders (Phase 11)
    if (hasAnyPerm(actor, 'purchases.view', 'purchases.create', 'purchases.approve', 'purchases.receive')) {
      const rows = await queryRows<RowDataPacket[]>(
        `SELECT po.id, po.po_number, po.status, po.approval_status, s.name AS supplier_name
         FROM purchase_orders po
         JOIN suppliers s ON s.id = po.supplier_id
         WHERE po.po_number LIKE ? OR s.name LIKE ?
         ORDER BY po.created_at DESC LIMIT 5`,
        [like, like],
      );
      if (rows.length > 0) {
        groups.push({
          entityType: 'purchase_order',
          labelEn: 'Purchase Orders',
          labelBn: 'ক্রয় আদেশ (PO)',
          items: rows.map((r) => ({
            id: Number(r.id),
            title: `${r.po_number} · ${r.supplier_name}`,
            subtitle: `Approval: ${String(r.approval_status).replace(/_/g, ' ')}`,
            statusLabel: String(r.status),
            targetRoute: `/admin/purchases?tab=orders&poId=${r.id}`,
          })),
        });
      }
    }

    // Warehouses (Phase 11)
    if (hasAnyPerm(actor, 'inventory.view', 'inventory.manage_warehouses')) {
      const rows = await queryRows<RowDataPacket[]>(
        `SELECT id, code, name, warehouse_type, is_active
         FROM warehouses
         WHERE is_archived = 0 AND (code LIKE ? OR name LIKE ?)
         ORDER BY is_default DESC, name ASC LIMIT 4`,
        [like, like],
      );
      if (rows.length > 0) {
        groups.push({
          entityType: 'warehouse',
          labelEn: 'Warehouses',
          labelBn: 'গুদামসমূহ',
          items: rows.map((r) => ({
            id: Number(r.id),
            title: `${r.name} (${r.code})`,
            subtitle: String(r.warehouse_type).replace(/_/g, ' '),
            statusLabel: r.is_active ? 'active' : 'inactive',
            targetRoute: `/admin/warehouses?warehouseId=${r.id}`,
          })),
        });
      }
    }

    // Products
    if (hasAnyPerm(actor, 'products.view', 'products.manage', 'products.create')) {
      const rows = await queryRows<RowDataPacket[]>(
        `SELECT p.id, p.sku, p.name_en, p.name_bn, p.status
         FROM products p
         WHERE p.deleted_at IS NULL AND (p.sku LIKE ? OR p.name_en LIKE ? OR p.name_bn LIKE ?)
         ORDER BY p.updated_at DESC
         LIMIT 6`,
        [like, like, like],
      );
      if (rows.length > 0) {
        groups.push({
          entityType: 'product',
          labelEn: 'Printing Products',
          labelBn: 'প্রিন্টিং পণ্য',
          items: rows.map((r) => ({
            id: Number(r.id),
            title: `${r.name_en} (${r.sku})`,
            subtitle: String(r.name_bn),
            statusLabel: String(r.status),
            targetRoute: `/admin/products?q=${encodeURIComponent(String(r.sku))}`,
          })),
        });
      }
    }

    // Categories
    if (hasAnyPerm(actor, 'categories.view', 'products.view', 'products.manage')) {
      const rows = await queryRows<RowDataPacket[]>(
        `SELECT id, slug, name_en, name_bn, is_active
         FROM categories
         WHERE deleted_at IS NULL AND (name_en LIKE ? OR name_bn LIKE ? OR slug LIKE ?)
         ORDER BY sort_order ASC
         LIMIT 5`,
        [like, like, like],
      );
      if (rows.length > 0) {
        groups.push({
          entityType: 'category',
          labelEn: 'Categories',
          labelBn: 'ক্যাটাগরি',
          items: rows.map((r) => ({
            id: Number(r.id),
            title: String(r.name_en),
            subtitle: String(r.name_bn),
            statusLabel: r.is_active ? 'active' : 'inactive',
            targetRoute: `/admin/categories`,
          })),
        });
      }
    }

    // Staff Users (only if users.view)
    if (hasPerm(actor, 'users.view')) {
      const rows = await queryRows<RowDataPacket[]>(
        `SELECT u.id, u.full_name, u.email, u.status, sp.employee_code
         FROM users u
         LEFT JOIN staff_profiles sp ON sp.user_id = u.id
         WHERE u.deleted_at IS NULL
           AND EXISTS (
             SELECT 1 FROM role_user ru INNER JOIN roles r ON r.id = ru.role_id
             WHERE ru.user_id = u.id AND r.role_key <> 'customer'
           )
           AND (u.full_name LIKE ? OR u.email LIKE ? OR sp.employee_code LIKE ?)
         ORDER BY u.full_name ASC
         LIMIT 5`,
        [like, like, like],
      );
      if (rows.length > 0) {
        groups.push({
          entityType: 'staff',
          labelEn: 'Authorized Staff',
          labelBn: 'অনুমোদিত স্টাফ',
          items: rows.map((r) => ({
            id: Number(r.id),
            title: String(r.full_name),
            subtitle: `${r.employee_code ? `${r.employee_code} · ` : ''}${r.email}`,
            statusLabel: String(r.status),
            targetRoute: `/admin/staff`,
          })),
        });
      }
    }

    return groups;
  }

  async listUserNotifications(params: {
    userId: number;
    isRead: 'all' | 'unread' | 'read';
    eventKey?: string;
    fromUtcSql?: string;
    toUtcSql?: string;
    page: number;
    limit: number;
  }) {
    const conditions: string[] = ['n.recipient_user_id = ?'];
    const queryParams: SqlParam[] = [params.userId];

    if (params.isRead === 'unread') {
      conditions.push('n.is_read = 0');
    } else if (params.isRead === 'read') {
      conditions.push('n.is_read = 1');
    }
    if (params.eventKey) {
      conditions.push('n.event_key = ?');
      queryParams.push(params.eventKey);
    }
    if (params.fromUtcSql && params.toUtcSql) {
      conditions.push('n.created_at BETWEEN ? AND ?');
      queryParams.push(params.fromUtcSql, params.toUtcSql);
    }

    const whereClause = conditions.join(' AND ');
    const [cntRow] = await queryRows<RowDataPacket[]>(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN n.is_read = 0 THEN 1 ELSE 0 END) AS unread_total
       FROM notifications n
       WHERE n.recipient_user_id = ?`,
      [params.userId],
    );
    const [filteredCntRow] = await queryRows<RowDataPacket[]>(
      `SELECT COUNT(*) AS total FROM notifications n WHERE ${whereClause}`,
      queryParams,
    );

    const offset = (params.page - 1) * params.limit;
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT n.id, n.event_key, n.title_en, n.title_bn, n.body_en, n.body_bn,
              n.reference_type, n.reference_id, n.is_read, n.read_at, n.created_at
       FROM notifications n
       WHERE ${whereClause}
       ORDER BY n.created_at DESC, n.id DESC
       LIMIT ? OFFSET ?`,
      [...queryParams, params.limit, offset],
    );

    return {
      items: rows.map((r) => ({
        id: Number(r.id),
        eventKey: String(r.event_key),
        titleEn: String(r.title_en),
        titleBn: String(r.title_bn),
        bodyEn: String(r.body_en),
        bodyBn: String(r.body_bn),
        referenceType: r.reference_type ? String(r.reference_type) : null,
        referenceId: r.reference_id ? Number(r.reference_id) : null,
        isRead: Boolean(r.is_read),
        readAt: r.read_at ? new Date(r.read_at).toISOString() : null,
        createdAt: new Date(r.created_at).toISOString(),
      })),
      total: Number(filteredCntRow?.total ?? 0),
      unreadCount: Number(cntRow?.unread_total ?? 0),
      page: params.page,
      limit: params.limit,
    };
  }

  async markNotificationRead(userId: number, notificationId: number): Promise<boolean> {
    const res = await executeStatement(
      `UPDATE notifications
       SET is_read = 1, read_at = COALESCE(read_at, NOW())
       WHERE id = ? AND recipient_user_id = ?`,
      [notificationId, userId],
    );
    return res.affectedRows > 0;
  }

  async markAllNotificationsRead(userId: number): Promise<number> {
    const res = await executeStatement(
      `UPDATE notifications
       SET is_read = 1, read_at = NOW()
       WHERE recipient_user_id = ? AND is_read = 0`,
      [userId],
    );
    return res.affectedRows;
  }

  async listAuditLogs(params: {
    source: 'all' | 'system' | 'activity' | 'security';
    actorUserId?: number;
    moduleKey?: string;
    actionType?: string;
    entityType?: string;
    fromUtcSql?: string;
    toUtcSql?: string;
    q?: string;
    page: number;
    limit: number;
  }) {
    const subqueries: string[] = [];
    const args: SqlParam[] = [];

    const addSystem = params.source === 'all' || params.source === 'system';
    const addActivity = params.source === 'all' || params.source === 'activity';
    const addSecurity = params.source === 'all' || params.source === 'security';

    if (addSystem) {
      const conds: string[] = ['1=1'];
      if (params.actorUserId) {
        conds.push('s.actor_user_id = ?');
        args.push(params.actorUserId);
      }
      if (params.moduleKey) {
        conds.push('s.module_key = ?');
        args.push(params.moduleKey);
      }
      if (params.actionType) {
        conds.push('s.action_type LIKE ?');
        args.push(`%${params.actionType}%`);
      }
      if (params.entityType) {
        conds.push('s.entity_type = ?');
        args.push(params.entityType);
      }
      if (params.fromUtcSql && params.toUtcSql) {
        conds.push('s.created_at BETWEEN ? AND ?');
        args.push(params.fromUtcSql, params.toUtcSql);
      }
      if (params.q) {
        const like = `%${params.q}%`;
        conds.push('(s.summary LIKE ? OR s.action_type LIKE ? OR s.entity_type LIKE ? OR s.entity_id LIKE ?)');
        args.push(like, like, like, like);
      }
      subqueries.push(
        `SELECT
          'system' AS log_source,
          s.id AS source_id,
          s.actor_user_id,
          u.full_name AS actor_name,
          s.module_key,
          s.action_type,
          s.entity_type,
          s.entity_id,
          s.summary,
          s.old_values_json,
          s.new_values_json,
          s.ip_address,
          s.created_at
         FROM system_audit_logs s
         LEFT JOIN users u ON u.id = s.actor_user_id
         WHERE ${conds.join(' AND ')}`,
      );
    }

    if (addActivity) {
      const conds: string[] = ['1=1'];
      if (params.actorUserId) {
        conds.push('a.user_id = ?');
        args.push(params.actorUserId);
      }
      if (params.moduleKey) {
        conds.push('a.module_key = ?');
        args.push(params.moduleKey);
      }
      if (params.actionType) {
        conds.push('a.action LIKE ?');
        args.push(`%${params.actionType}%`);
      }
      if (params.entityType) {
        conds.push(`'activity' = ?`);
        args.push(params.entityType);
      }
      if (params.fromUtcSql && params.toUtcSql) {
        conds.push('a.created_at BETWEEN ? AND ?');
        args.push(params.fromUtcSql, params.toUtcSql);
      }
      if (params.q) {
        const like = `%${params.q}%`;
        conds.push('(a.description LIKE ? OR a.action LIKE ? OR a.module_key LIKE ?)');
        args.push(like, like, like);
      }
      subqueries.push(
        `SELECT
          'activity' AS log_source,
          a.id AS source_id,
          a.user_id AS actor_user_id,
          u.full_name AS actor_name,
          a.module_key,
          a.action AS action_type,
          'activity' AS entity_type,
          NULL AS entity_id,
          a.description AS summary,
          NULL AS old_values_json,
          NULL AS new_values_json,
          a.ip_address,
          a.created_at
         FROM activity_logs a
         LEFT JOIN users u ON u.id = a.user_id
         WHERE ${conds.join(' AND ')}`,
      );
    }

    if (addSecurity) {
      const conds: string[] = ['1=1'];
      if (params.actorUserId) {
        conds.push('se.user_id = ?');
        args.push(params.actorUserId);
      }
      if (params.moduleKey && params.moduleKey !== 'authentication') {
        conds.push('1=0');
      }
      if (params.actionType) {
        conds.push('se.event_type LIKE ?');
        args.push(`%${params.actionType}%`);
      }
      if (params.entityType) {
        conds.push(`'security_event' = ?`);
        args.push(params.entityType);
      }
      if (params.fromUtcSql && params.toUtcSql) {
        conds.push('se.created_at BETWEEN ? AND ?');
        args.push(params.fromUtcSql, params.toUtcSql);
      }
      if (params.q) {
        const like = `%${params.q}%`;
        conds.push('(se.event_type LIKE ? OR se.severity LIKE ?)');
        args.push(like, like);
      }
      subqueries.push(
        `SELECT
          'security' AS log_source,
          se.id AS source_id,
          se.user_id AS actor_user_id,
          u.full_name AS actor_name,
          'authentication' AS module_key,
          se.event_type AS action_type,
          'security_event' AS entity_type,
          CAST(se.user_id AS CHAR) AS entity_id,
          CONCAT('[', UPPER(se.severity), '] ', se.event_type) AS summary,
          NULL AS old_values_json,
          se.metadata_json AS new_values_json,
          se.ip_address,
          se.created_at
         FROM account_security_events se
         LEFT JOIN users u ON u.id = se.user_id
         WHERE ${conds.join(' AND ')}`,
      );
    }

    const unionSql = subqueries.join('\nUNION ALL\n');
    const [cntRow] = await queryRows<RowDataPacket[]>(
      `SELECT COUNT(*) AS total FROM (${unionSql}) AS combined`,
      args,
    );

    const offset = (params.page - 1) * params.limit;
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT * FROM (${unionSql}) AS combined
       ORDER BY created_at DESC, source_id DESC
       LIMIT ? OFFSET ?`,
      [...args, params.limit, offset],
    );

    return {
      items: rows.map((r) => ({
        logSource: String(r.log_source) as 'system' | 'activity' | 'security',
        sourceId: Number(r.source_id),
        actorUserId: r.actor_user_id ? Number(r.actor_user_id) : null,
        actorName: r.actor_name ? String(r.actor_name) : null,
        moduleKey: String(r.module_key),
        actionType: String(r.action_type),
        entityType: String(r.entity_type),
        entityId: r.entity_id ? String(r.entity_id) : null,
        summary: String(r.summary),
        oldValues: redactSensitiveData(parseJsonSafe(r.old_values_json)),
        newValues: redactSensitiveData(parseJsonSafe(r.new_values_json)),
        ipAddress: r.ip_address ? String(r.ip_address) : null,
        createdAt: new Date(r.created_at).toISOString(),
      })),
      total: Number(cntRow?.total ?? 0),
      page: params.page,
      limit: params.limit,
    };
  }

  async getOperationalReports(actor: AuthContextData, range: ResolvedDhakaDateRange) {
    const canFinancial = hasAnyPerm(actor, 'reports.view_financial', 'customers.view_financial');
    const [orderStats, custStats, quoteStats, artStats, crmStats] = await Promise.all([
      this.getOrderActivitySeries(actor, range),
      this.getCustomerActivitySeries(actor, range),
      this.getQuotationSummary(actor, range),
      this.getArtworkSummary(actor, range),
      queryRows<RowDataPacket[]>(
        `SELECT
          SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending_follow_ups,
          SUM(CASE WHEN status = 'completed' AND completed_at BETWEEN ? AND ? THEN 1 ELSE 0 END) AS completed_follow_ups,
          SUM(CASE WHEN status = 'pending' AND due_at < UTC_TIMESTAMP() THEN 1 ELSE 0 END) AS overdue_follow_ups
         FROM customer_follow_ups`,
        [range.startUtcSql, range.endUtcSql],
      ),
    ]);

    return {
      range,
      canFinancial,
      metricDefinitions: [
        {
          key: 'order_value_vs_revenue',
          labelEn: 'Order Value vs. Accounting Revenue',
          definitionEn:
            'Order totals reflect operational order amounts placed in BDT. Verified accounting Profit & Loss, Balance Sheet, Cash Flow, and Stock Valuation reports activate in Phase 12 & Phase 14.',
        },
        {
          key: 'dhaka_timezone',
          labelEn: 'Business Timezone',
          definitionEn: 'All daily and monthly aggregations use Asia/Dhaka (UTC+06:00) calendar boundaries.',
        },
      ],
      customerRegistrations: custStats.registrationTrend,
      customerOrderFrequency: custStats.orderFrequency,
      customerGroupPerformance: custStats.groupPerformance,
      orderStatusSummary: orderStats.statusDistribution,
      productOrderSummary: orderStats.popularProducts,
      quotationStatusSummary: quoteStats.statusDistribution,
      quotationConversionSummary: quoteStats.conversionTrend,
      artworkWorkloadSummary: artStats.designerWorkload,
      followUpSummary: {
        pending: Number(crmStats[0]?.pending_follow_ups ?? 0),
        completedInRange: Number(crmStats[0]?.completed_follow_ups ?? 0),
        overdueCurrent: Number(crmStats[0]?.overdue_follow_ups ?? 0),
      },
      reservedFinancialStatementsNoteEn:
        'Profit & Loss, Balance Sheet, Cash Flow Statement, and Stock Valuation are reserved for Phase 12 and Phase 14.',
    };
  }
}

export const dashboardRepository = new DashboardRepository();
