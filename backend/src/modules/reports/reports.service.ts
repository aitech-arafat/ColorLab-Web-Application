import type { RowDataPacket } from 'mysql2/promise';
import { executeStatement, queryRows } from '../../config/database.js';
import { AppError } from '../../errors/AppError.js';
import type { AuthContextData } from '../auth/auth.types.js';
import { resolveDhakaDateRange } from '../dashboard/dashboard.dateRange.js';
import type { DashboardDatePreset } from '../dashboard/dashboard.types.js';
import {
  buildCsvDocument,
  buildPrintableReportHtml,
  buildXlsxBuffer,
  canAccessReport,
  getReportDefinition,
  REPORT_REGISTRY,
  type ReportExportFormat,
} from './reports.pure.js';

function formatDhakaNow(): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(new Date());
}

function userPerms(actor: AuthContextData): string[] {
  return actor.permissions ?? [];
}

export class ReportsService {
  listRegistry(actor: AuthContextData) {
    const perms = userPerms(actor);
    return REPORT_REGISTRY.filter((r) => canAccessReport(r, perms));
  }

  async runReport(
    actor: AuthContextData,
    reportKey: string,
    query: { preset?: DashboardDatePreset; from?: string; to?: string },
  ): Promise<{
    report: ReturnType<typeof getReportDefinition>;
    range: { startDateDhaka: string; endDateDhaka: string; timezone: string };
    columns: string[];
    rows: Array<Record<string, unknown>>;
    summary: Record<string, number | string>;
    emptyMessage: string | null;
  }> {
    const def = getReportDefinition(reportKey);
    if (!def) throw new AppError('Report definition not found.', 404, 'REPORT_NOT_FOUND');
    if (!canAccessReport(def, userPerms(actor))) {
      throw new AppError('You do not have permission to view this report.', 403, 'FORBIDDEN');
    }

    const range = resolveDhakaDateRange({
      preset: query.preset ?? 'last_30_days',
      from: query.from,
      to: query.to,
    });
    const startUtc = range.startUtcSql;
    const endUtc = range.endUtcSql;

    let columns: string[] = [];
    let rows: Array<Record<string, unknown>> = [];
    let summary: Record<string, number | string> = {};

    switch (reportKey) {
      case 'executive_overview': {
        const [ord, cust, jobs, inv, pay, ship] = await Promise.all([
          queryRows<RowDataPacket[]>(
            `SELECT COUNT(*) AS cnt, COALESCE(SUM(total_amount),0) AS val FROM orders WHERE created_at BETWEEN ? AND ?`,
            [startUtc, endUtc],
          ),
          queryRows<RowDataPacket[]>(
            `SELECT COUNT(*) AS cnt FROM customers WHERE created_at BETWEEN ? AND ?`,
            [startUtc, endUtc],
          ),
          queryRows<RowDataPacket[]>(
            `SELECT COUNT(*) AS cnt FROM job_cards WHERE created_at BETWEEN ? AND ?`,
            [startUtc, endUtc],
          ),
          queryRows<RowDataPacket[]>(
            `SELECT COUNT(*) AS total_items FROM inventory_items WHERE is_active = 1`,
          ),
          queryRows<RowDataPacket[]>(
            `SELECT COUNT(*) AS cnt, COALESCE(SUM(amount),0) AS val FROM payments WHERE status = 'verified' AND created_at BETWEEN ? AND ?`,
            [startUtc, endUtc],
          ),
          queryRows<RowDataPacket[]>(
            `SELECT COUNT(*) AS cnt FROM shipments WHERE created_at BETWEEN ? AND ?`,
            [startUtc, endUtc],
          ),
        ]);
        columns = ['module', 'metric', 'value'];
        rows = [
          { module: 'Orders', metric: 'Orders Placed', value: Number(ord[0]?.cnt ?? 0) },
          { module: 'Orders', metric: 'Order Value (BDT)', value: Number(ord[0]?.val ?? 0) },
          { module: 'Customers', metric: 'New Customers', value: Number(cust[0]?.cnt ?? 0) },
          { module: 'Production', metric: 'Job Cards Created', value: Number(jobs[0]?.cnt ?? 0) },
          { module: 'Inventory', metric: 'Active SKUs', value: Number(inv[0]?.total_items ?? 0) },
          { module: 'Payments', metric: 'Verified Payments', value: Number(pay[0]?.cnt ?? 0) },
          { module: 'Payments', metric: 'Verified Amount (BDT)', value: Number(pay[0]?.val ?? 0) },
          { module: 'Delivery', metric: 'Shipments Created', value: Number(ship[0]?.cnt ?? 0) },
        ];
        summary = {
          ordersCount: Number(ord[0]?.cnt ?? 0),
          ordersValueBdt: Number(ord[0]?.val ?? 0),
          verifiedPaymentsBdt: Number(pay[0]?.val ?? 0),
          shipmentsCount: Number(ship[0]?.cnt ?? 0),
        };
        break;
      }

      case 'sales_orders': {
        const res = await queryRows<RowDataPacket[]>(
          `SELECT status_key, payment_status, COUNT(*) AS order_count, COALESCE(SUM(total_amount),0) AS total_bdt
           FROM orders WHERE created_at BETWEEN ? AND ?
           GROUP BY status_key, payment_status
           ORDER BY order_count DESC`,
          [startUtc, endUtc],
        );
        columns = ['status_key', 'payment_status', 'order_count', 'total_bdt'];
        rows = res.map((r) => ({
          status_key: String(r.status_key),
          payment_status: String(r.payment_status),
          order_count: Number(r.order_count ?? 0),
          total_bdt: Number(r.total_bdt ?? 0),
        }));
        summary = {
          totalOrders: rows.reduce((acc, r) => acc + Number(r.order_count), 0),
          totalValueBdt: Number(rows.reduce((acc, r) => acc + Number(r.total_bdt), 0).toFixed(2)),
        };
        break;
      }

      case 'sales_quotations': {
        const res = await queryRows<RowDataPacket[]>(
          `SELECT status, COUNT(*) AS quote_count, COALESCE(SUM(total_amount),0) AS total_bdt
           FROM custom_quotes WHERE created_at BETWEEN ? AND ?
           GROUP BY status ORDER BY quote_count DESC`,
          [startUtc, endUtc],
        );
        columns = ['status', 'quote_count', 'total_bdt'];
        rows = res.map((r) => ({
          status: String(r.status),
          quote_count: Number(r.quote_count ?? 0),
          total_bdt: Number(r.total_bdt ?? 0),
        }));
        summary = { totalQuotes: rows.reduce((a, r) => a + Number(r.quote_count), 0) };
        break;
      }

      case 'customers_overview': {
        const res = await queryRows<RowDataPacket[]>(
          `SELECT COALESCE(cg.name_en, 'Unassigned') AS group_name, COUNT(c.id) AS customer_count
           FROM customers c
           LEFT JOIN customer_groups cg ON cg.id = c.customer_group_id
           WHERE c.created_at BETWEEN ? AND ?
           GROUP BY cg.name_en ORDER BY customer_count DESC`,
          [startUtc, endUtc],
        );
        columns = ['group_name', 'customer_count'];
        rows = res.map((r) => ({
          group_name: String(r.group_name),
          customer_count: Number(r.customer_count ?? 0),
        }));
        summary = { newCustomers: rows.reduce((a, r) => a + Number(r.customer_count), 0) };
        break;
      }

      case 'catalog_products': {
        const res = await queryRows<RowDataPacket[]>(
          `SELECT COALESCE(oi.product_name_en_snapshot, 'Custom Item') AS product_name,
                  COUNT(DISTINCT oi.order_id) AS order_count,
                  COALESCE(SUM(oi.quantity),0) AS units_ordered,
                  COALESCE(SUM(oi.line_total),0) AS total_bdt
           FROM order_items oi
           WHERE oi.created_at BETWEEN ? AND ?
           GROUP BY product_name ORDER BY order_count DESC LIMIT 100`,
          [startUtc, endUtc],
        );
        columns = ['product_name', 'order_count', 'units_ordered', 'total_bdt'];
        rows = res.map((r) => ({
          product_name: String(r.product_name),
          order_count: Number(r.order_count ?? 0),
          units_ordered: Number(r.units_ordered ?? 0),
          total_bdt: Number(r.total_bdt ?? 0),
        }));
        break;
      }

      case 'artwork_queue': {
        const res = await queryRows<RowDataPacket[]>(
          `SELECT current_stage_key, COUNT(*) AS request_count
           FROM design_requests WHERE created_at BETWEEN ? AND ?
           GROUP BY current_stage_key ORDER BY request_count DESC`,
          [startUtc, endUtc],
        );
        columns = ['current_stage_key', 'request_count'];
        rows = res.map((r) => ({
          current_stage_key: String(r.current_stage_key),
          request_count: Number(r.request_count ?? 0),
        }));
        break;
      }

      case 'production_jobs': {
        const res = await queryRows<RowDataPacket[]>(
          `SELECT current_stage_key,
                  CASE WHEN completed_at IS NOT NULL THEN 'completed' WHEN started_at IS NOT NULL THEN 'in_progress' ELSE 'queued' END AS state,
                  COUNT(*) AS job_count,
                  COALESCE(SUM(quantity_target),0) AS quantity_target,
                  COALESCE(SUM(quantity_completed),0) AS quantity_completed
           FROM job_cards WHERE created_at BETWEEN ? AND ?
           GROUP BY current_stage_key, state ORDER BY job_count DESC`,
          [startUtc, endUtc],
        );
        columns = ['current_stage_key', 'state', 'job_count', 'quantity_target', 'quantity_completed'];
        rows = res.map((r) => ({
          current_stage_key: String(r.current_stage_key),
          state: String(r.state),
          job_count: Number(r.job_count ?? 0),
          quantity_target: Number(r.quantity_target ?? 0),
          quantity_completed: Number(r.quantity_completed ?? 0),
        }));
        break;
      }

      case 'inventory_stock': {
        const res = await queryRows<RowDataPacket[]>(
          `SELECT i.sku, i.name_en, COALESCE(w.name, 'Default') AS warehouse_name,
                  COALESCE(sb.quantity_on_hand,0) AS quantity_on_hand,
                  COALESCE(sb.quantity_reserved,0) AS quantity_reserved,
                  COALESCE(i.reorder_level,0) AS reorder_level
           FROM inventory_items i
           LEFT JOIN stock_balances sb ON sb.inventory_item_id = i.id
           LEFT JOIN warehouses w ON w.id = sb.warehouse_id
           WHERE i.is_active = 1
           ORDER BY i.sku ASC LIMIT 200`,
        );
        columns = [
          'sku',
          'name_en',
          'warehouse_name',
          'quantity_on_hand',
          'quantity_reserved',
          'reorder_level',
        ];
        rows = res.map((r) => ({
          sku: String(r.sku),
          name_en: String(r.name_en),
          warehouse_name: String(r.warehouse_name),
          quantity_on_hand: Number(r.quantity_on_hand ?? 0),
          quantity_reserved: Number(r.quantity_reserved ?? 0),
          reorder_level: Number(r.reorder_level ?? 0),
        }));
        break;
      }

      case 'purchases_orders': {
        const res = await queryRows<RowDataPacket[]>(
          `SELECT status, COUNT(*) AS po_count, COALESCE(SUM(total_amount),0) AS total_bdt
           FROM purchase_orders WHERE order_date BETWEEN ? AND ?
           GROUP BY status ORDER BY po_count DESC`,
          [range.startDateDhaka, range.endDateDhaka],
        );
        columns = ['status', 'po_count', 'total_bdt'];
        rows = res.map((r) => ({
          status: String(r.status),
          po_count: Number(r.po_count ?? 0),
          total_bdt: Number(r.total_bdt ?? 0),
        }));
        break;
      }

      case 'payments_collections': {
        const res = await queryRows<RowDataPacket[]>(
          `SELECT status, COUNT(*) AS payment_count, COALESCE(SUM(amount),0) AS total_bdt
           FROM payments WHERE created_at BETWEEN ? AND ?
           GROUP BY status ORDER BY payment_count DESC`,
          [startUtc, endUtc],
        );
        columns = ['status', 'payment_count', 'total_bdt'];
        rows = res.map((r) => ({
          status: String(r.status),
          payment_count: Number(r.payment_count ?? 0),
          total_bdt: Number(r.total_bdt ?? 0),
        }));
        break;
      }

      case 'accounting_ledger_summary': {
        const res = await queryRows<RowDataPacket[]>(
          `SELECT a.account_code, a.name_en,
                  COALESCE(SUM(CASE WHEN je.id IS NOT NULL THEN jl.debit_amount ELSE 0 END),0) AS total_debit,
                  COALESCE(SUM(CASE WHEN je.id IS NOT NULL THEN jl.credit_amount ELSE 0 END),0) AS total_credit
           FROM accounts a
           LEFT JOIN journal_entry_lines jl ON jl.account_id = a.id
           LEFT JOIN journal_entries je ON je.id = jl.journal_entry_id AND je.status = 'posted' AND je.entry_date BETWEEN ? AND ?
           GROUP BY a.id, a.account_code, a.name_en
           ORDER BY a.account_code ASC`,
          [range.startDateDhaka, range.endDateDhaka],
        );
        columns = ['account_code', 'name_en', 'total_debit', 'total_credit'];
        rows = res.map((r) => ({
          account_code: String(r.account_code),
          name_en: String(r.name_en),
          total_debit: Number(r.total_debit ?? 0),
          total_credit: Number(r.total_credit ?? 0),
        }));
        break;
      }

      case 'delivery_shipments': {
        const res = await queryRows<RowDataPacket[]>(
          `SELECT s.status_key,
                  COUNT(DISTINCT s.id) AS shipment_count,
                  COALESCE(SUM(s.delivery_charge),0) AS delivery_charge_bdt,
                  COALESCE(SUM(cc.collected_amount),0) AS cod_collected_bdt
           FROM shipments s
           LEFT JOIN cod_collections cc ON cc.shipment_id = s.id AND cc.verification_status IN ('verified','remitted','reconciled')
           WHERE s.created_at BETWEEN ? AND ?
           GROUP BY s.status_key ORDER BY shipment_count DESC`,
          [startUtc, endUtc],
        );
        columns = ['status_key', 'shipment_count', 'delivery_charge_bdt', 'cod_collected_bdt'];
        rows = res.map((r) => ({
          status_key: String(r.status_key),
          shipment_count: Number(r.shipment_count ?? 0),
          delivery_charge_bdt: Number(r.delivery_charge_bdt ?? 0),
          cod_collected_bdt: Number(r.cod_collected_bdt ?? 0),
        }));
        break;
      }
    }

    return {
      report: def,
      range: {
        startDateDhaka: range.startDateDhaka,
        endDateDhaka: range.endDateDhaka,
        timezone: 'Asia/Dhaka',
      },
      columns,
      rows,
      summary,
      emptyMessage:
        rows.length === 0 ? 'No live MySQL records found for the selected period.' : null,
    };
  }

  async exportReport(
    actor: AuthContextData,
    reportKey: string,
    format: ReportExportFormat,
    query: { preset?: DashboardDatePreset; from?: string; to?: string; language?: 'en' | 'bn' },
  ): Promise<{ filename: string; contentType: string; body: string | Buffer }> {
    const result = await this.runReport(actor, reportKey, query);
    const def = result.report!;
    const stamp = `${result.range.startDateDhaka}_to_${result.range.endDateDhaka}`;
    const safeKey = reportKey.replace(/[^a-z0-9_]/gi, '_');

    let filename = `${safeKey}_${stamp}.csv`;
    let contentType = 'text/csv; charset=utf-8';
    let body: string | Buffer;

    if (format === 'csv') {
      body = buildCsvDocument(result.columns, result.rows);
    } else if (format === 'xlsx') {
      filename = `${safeKey}_${stamp}.xlsx`;
      contentType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
      body = buildXlsxBuffer({
        sheetName: def.titleEn,
        columns: result.columns,
        rows: result.rows,
      });
    } else {
      filename = `${safeKey}_${stamp}.html`;
      contentType = 'text/html; charset=utf-8';
      body = buildPrintableReportHtml({
        title: query.language === 'bn' ? def.titleBn : def.titleEn,
        subtitle: `${result.range.startDateDhaka} → ${result.range.endDateDhaka}`,
        generatedAtDhaka: formatDhakaNow(),
        columns: result.columns,
        rows: result.rows,
        language: query.language ?? 'en',
      });
    }

    const byteSize = typeof body === 'string' ? Buffer.byteLength(body, 'utf8') : body.length;

    await executeStatement(
      `INSERT INTO report_exports
         (report_key, report_category, export_format, filters_json, timezone, generated_by, row_count, status, file_size_bytes)
       VALUES (?, ?, ?, ?, 'Asia/Dhaka', ?, ?, 'completed', ?)`,
      [
        reportKey,
        def.category,
        format,
        JSON.stringify(query),
        actor.user.id,
        result.rows.length,
        byteSize,
      ],
    ).catch(() => undefined);

    return { filename, contentType, body };
  }

  async listSavedReports(actor: AuthContextData) {
    const perms = userPerms(actor);
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT sr.*, u.full_name AS owner_name
       FROM saved_reports sr
       LEFT JOIN users u ON u.id = sr.created_by
       WHERE sr.created_by = ? OR sr.is_shared = 1
       ORDER BY sr.updated_at DESC LIMIT 100`,
      [actor.user.id],
    );
    return rows
      .filter((r) => {
        const def = getReportDefinition(String(r.report_key));
        return def ? canAccessReport(def, perms) : false;
      })
      .map((r) => ({
        id: Number(r.id),
        reportKey: String(r.report_key),
        titleEn: String(r.title_en),
        titleBn: String(r.title_bn),
        description: r.description ? String(r.description) : null,
        filters: typeof r.filters_json === 'string' ? JSON.parse(r.filters_json) : (r.filters_json ?? {}),
        defaultFormat: String(r.default_format) as ReportExportFormat,
        isShared: Boolean(r.is_shared),
        ownerName: r.owner_name ? String(r.owner_name) : null,
        isOwner: Number(r.created_by) === actor.user.id,
        createdAt: r.created_at,
      }));
  }

  async createSavedReport(
    actor: AuthContextData,
    input: {
      reportKey: string;
      titleEn: string;
      titleBn: string;
      description?: string;
      filters?: Record<string, unknown>;
      defaultFormat: ReportExportFormat;
      isShared: boolean;
    },
  ) {
    const def = getReportDefinition(input.reportKey);
    if (!def) throw new AppError('Invalid report key.', 400, 'INVALID_REPORT_KEY');
    if (!canAccessReport(def, userPerms(actor))) {
      throw new AppError('Permission denied for this report.', 403, 'FORBIDDEN');
    }
    const res = await executeStatement(
      `INSERT INTO saved_reports
         (report_key, title_en, title_bn, description, filters_json, default_format, required_permission, is_shared, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.reportKey,
        input.titleEn,
        input.titleBn,
        input.description ?? null,
        JSON.stringify(input.filters ?? {}),
        input.defaultFormat,
        def.requiredPermissions[0] ?? null,
        input.isShared ? 1 : 0,
        actor.user.id,
      ],
    );
    return { id: res.insertId };
  }

  async deleteSavedReport(actor: AuthContextData, id: number) {
    const res = await executeStatement(
      `DELETE FROM saved_reports WHERE id = ? AND (created_by = ? OR ? = 1)`,
      [id, actor.user.id, actor.roles.includes('super_admin') ? 1 : 0],
    );
    if (res.affectedRows === 0) {
      throw new AppError('Saved report not found or not authorized.', 404, 'NOT_FOUND');
    }
    return { deleted: true };
  }

  async listExportHistory(limit = 50) {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT re.*, u.full_name AS generated_by_name
       FROM report_exports re
       LEFT JOIN users u ON u.id = re.generated_by
       ORDER BY re.created_at DESC
       LIMIT ?`,
      [Math.min(Math.max(limit, 1), 200)],
    );
    return rows.map((r) => ({
      id: Number(r.id),
      reportKey: String(r.report_key),
      reportCategory: r.report_category ? String(r.report_category) : null,
      exportFormat: String(r.export_format),
      timezone: String(r.timezone ?? 'Asia/Dhaka'),
      rowCount: Number(r.row_count ?? 0),
      status: String(r.status ?? 'completed'),
      fileSizeBytes: r.file_size_bytes !== null && r.file_size_bytes !== undefined ? Number(r.file_size_bytes) : null,
      generatedByName: r.generated_by_name ? String(r.generated_by_name) : null,
      createdAt: r.created_at,
    }));
  }
}

export const reportsService = new ReportsService();
