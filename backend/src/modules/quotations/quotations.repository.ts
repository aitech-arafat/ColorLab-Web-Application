import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { queryRows, type SqlParam } from '../../config/database.js';
import { allocateNextDocumentNumber } from '../../utils/documentNumbering.js';
import type {
  QuotationAttachmentView,
  QuotationDetailView,
  QuotationItemView,
  QuotationSummaryView,
  QuotationVersionView,
} from './quotations.types.js';
import { isQuotationExpired, type QuotationStatus } from './quotations.workflow.js';

function parseJsonSafe<T>(raw: unknown, fallback: T): T {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }
  return raw as T;
}

export class QuotationsRepository {
  async listQuotations(params: {
    customerId?: number;
    status?: string;
    q?: string;
    page: number;
    limit: number;
  }): Promise<{ items: QuotationSummaryView[]; total: number }> {
    const where: string[] = ['1=1'];
    const args: SqlParam[] = [];

    if (params.customerId !== undefined) {
      where.push('q.customer_id = ?');
      args.push(params.customerId);
    }
    if (params.status && params.status !== 'all') {
      where.push('q.status = ?');
      args.push(params.status);
    }
    if (params.q && params.q.trim().length > 0) {
      const like = `%${params.q.trim()}%`;
      where.push(
        '(q.quote_number LIKE ? OR q.contact_name LIKE ? OR q.contact_phone LIKE ? OR q.company_name LIKE ?)',
      );
      args.push(like, like, like, like);
    }

    const whereSql = where.join(' AND ');
    const countRows = await queryRows<RowDataPacket[]>(
      `SELECT COUNT(*) AS cnt FROM custom_quotes q WHERE ${whereSql}`,
      args,
    );
    const total = Number(countRows[0]?.cnt ?? 0);

    const offset = (params.page - 1) * params.limit;
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT q.*, u.full_name AS assigned_to_name, o.order_number AS converted_order_number,
              (SELECT COUNT(*) FROM custom_quote_items qi WHERE qi.quote_id = q.id) AS item_count,
              (SELECT COUNT(*) FROM custom_quote_attachments qa WHERE qa.quote_id = q.id) AS attachment_count
       FROM custom_quotes q
       LEFT JOIN users u ON u.id = q.assigned_to
       LEFT JOIN orders o ON o.id = q.converted_order_id
       WHERE ${whereSql}
       ORDER BY q.created_at DESC, q.id DESC
       LIMIT ? OFFSET ?`,
      [...args, params.limit, offset],
    );

    return {
      total,
      items: rows.map((r) => this.mapSummaryRow(r)),
    };
  }

  async getDetail(params: {
    idOrNumber: string | number;
    customerId?: number;
    includeInternalCosts: boolean;
  }): Promise<QuotationDetailView | null> {
    const key = String(params.idOrNumber).trim();
    const isNumeric = /^\d+$/.test(key);
    const where: string[] = [isNumeric ? 'q.id = ?' : 'q.quote_number = ?'];
    const args: SqlParam[] = [isNumeric ? Number(key) : key];

    if (params.customerId !== undefined) {
      where.push('q.customer_id = ?');
      args.push(params.customerId);
    }

    const qRows = await queryRows<RowDataPacket[]>(
      `SELECT q.*, u.full_name AS assigned_to_name, o.order_number AS converted_order_number,
              (SELECT COUNT(*) FROM custom_quote_items qi WHERE qi.quote_id = q.id) AS item_count,
              (SELECT COUNT(*) FROM custom_quote_attachments qa WHERE qa.quote_id = q.id) AS attachment_count
       FROM custom_quotes q
       LEFT JOIN users u ON u.id = q.assigned_to
       LEFT JOIN orders o ON o.id = q.converted_order_id
       WHERE ${where.join(' AND ')}
       LIMIT 1`,
      args,
    );

    const row = qRows[0];
    if (!row) return null;
    const quoteId = Number(row.id);

    const [itemRows, versionRows, attRows] = await Promise.all([
      queryRows<RowDataPacket[]>(
        `SELECT * FROM custom_quote_items WHERE quote_id = ? ORDER BY id ASC`,
        [quoteId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT qv.*, u.full_name AS created_by_name
         FROM custom_quote_versions qv
         LEFT JOIN users u ON u.id = qv.created_by
         WHERE qv.quote_id = ?
         ORDER BY qv.version_number DESC`,
        [quoteId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT * FROM custom_quote_attachments WHERE quote_id = ? ORDER BY created_at DESC`,
        [quoteId],
      ),
    ]);

    const items: QuotationItemView[] = itemRows.map((it) => ({
      id: Number(it.id),
      productId: it.product_id ? Number(it.product_id) : null,
      skuSnapshot: it.sku_snapshot ? String(it.sku_snapshot) : null,
      productVariantId: it.product_variant_id ? Number(it.product_variant_id) : null,
      itemTitle: String(it.item_title),
      quantity: Number(it.quantity),
      widthInch: it.width_inch !== null ? Number(it.width_inch) : null,
      heightInch: it.height_inch !== null ? Number(it.height_inch) : null,
      pricingMethod: String(it.pricing_method ?? 'manual_quote'),
      specSnapshot: parseJsonSafe<Record<string, unknown>>(it.spec_snapshot_json, {}),
      pricingSnapshot: parseJsonSafe<unknown>(it.pricing_snapshot_json, []),
      ...(params.includeInternalCosts
        ? {
            internalCostSnapshot: parseJsonSafe<Record<string, unknown> | null>(
              it.internal_cost_snapshot_json,
              null,
            ),
          }
        : {}),
      unitPrice: Number(it.unit_price ?? 0),
      discountAmount: Number(it.discount_amount ?? 0),
      taxAmount: Number(it.tax_amount ?? 0),
      lineTotal: Number(it.line_total ?? 0),
      isManualOverride: Boolean(it.is_manual_override),
      notes: it.notes ? String(it.notes) : null,
    }));

    const versions: QuotationVersionView[] = versionRows.map((v) => ({
      id: Number(v.id),
      versionNumber: Number(v.version_number),
      statusAtVersion: v.status_at_version as QuotationStatus,
      subtotalAmount: Number(v.subtotal_amount ?? 0),
      discountAmount: Number(v.discount_amount ?? 0),
      deliveryCharge: Number(v.delivery_charge ?? 0),
      taxAmount: Number(v.tax_amount ?? 0),
      totalAmount: Number(v.total_amount ?? 0),
      requiredAdvanceAmount: Number(v.required_advance_amount ?? 0),
      validUntil: v.valid_until ? String(v.valid_until).slice(0, 10) : null,
      termsText: v.terms_text ? String(v.terms_text) : null,
      changeSummary: v.change_summary ? String(v.change_summary) : null,
      createdBy: v.created_by ? Number(v.created_by) : null,
      createdByName: v.created_by_name ? String(v.created_by_name) : null,
      createdAt: new Date(v.created_at).toISOString(),
      itemsSnapshot: parseJsonSafe<QuotationItemView[]>(v.items_snapshot_json, []),
    }));

    const attachments: QuotationAttachmentView[] = attRows.map((a) => ({
      id: Number(a.id),
      quoteId: Number(a.quote_id),
      originalFilename: String(a.original_filename),
      mimeType: String(a.mime_type),
      fileSizeBytes: Number(a.file_size_bytes),
      sha256Hash: String(a.sha256_hash),
      uploadedBy: a.uploaded_by ? Number(a.uploaded_by) : null,
      createdAt: new Date(a.created_at).toISOString(),
    }));

    return {
      ...this.mapSummaryRow(row),
      deliveryMethodId: row.delivery_method_id ? Number(row.delivery_method_id) : null,
      deliveryZoneId: row.delivery_zone_id ? Number(row.delivery_zone_id) : null,
      paymentTerms: row.payment_terms ? String(row.payment_terms) : null,
      termsText: row.terms_text ? String(row.terms_text) : null,
      notes: row.notes ? String(row.notes) : null,
      revisionNotes: row.revision_notes ? String(row.revision_notes) : null,
      customerDecisionNote: row.customer_decision_note ? String(row.customer_decision_note) : null,
      acceptedAt: row.accepted_at ? new Date(row.accepted_at).toISOString() : null,
      acceptedVersion: row.accepted_version ? Number(row.accepted_version) : null,
      items,
      versions,
      attachments,
    };
  }

  async createQuoteTx(
    conn: PoolConnection,
    input: {
      customerId: number | null;
      contactName: string;
      contactPhone: string;
      contactEmail: string | null;
      companyName: string | null;
      categoryId: number | null;
      productId: number | null;
      status: QuotationStatus;
      validUntil: string | null;
      subtotalAmount: number;
      discountAmount: number;
      deliveryCharge: number;
      taxAmount: number;
      totalAmount: number;
      requiredAdvanceAmount: number;
      paymentTerms: string | null;
      termsText: string | null;
      notes: string | null;
      assignedTo: number | null;
      createdBy: number | null;
      items: {
        productId: number | null;
        skuSnapshot: string | null;
        itemTitle: string;
        quantity: number;
        widthInch: number | null;
        heightInch: number | null;
        pricingMethod: string;
        specSnapshot: Record<string, unknown>;
        pricingSnapshot: unknown;
        internalCostSnapshot: Record<string, unknown> | null;
        unitPrice: number;
        discountAmount: number;
        taxAmount: number;
        lineTotal: number;
        isManualOverride: boolean;
        notes: string | null;
      }[];
      changeSummary: string;
    },
  ): Promise<{ quoteId: number; quoteNumber: string }> {
    const quoteNumber = await allocateNextDocumentNumber(conn, 'quote');

    const [res] = await conn.execute<ResultSetHeader>(
      `INSERT INTO custom_quotes (
        quote_number, customer_id, contact_name, contact_phone, contact_email,
        company_name, category_id, product_id, status, active_version_number,
        valid_until, subtotal_amount, discount_amount, delivery_charge, tax_amount,
        total_amount, required_advance_amount, payment_terms, terms_text,
        notes, assigned_to, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        quoteNumber,
        input.customerId,
        input.contactName,
        input.contactPhone,
        input.contactEmail,
        input.companyName,
        input.categoryId,
        input.productId,
        input.status,
        input.validUntil,
        input.subtotalAmount,
        input.discountAmount,
        input.deliveryCharge,
        input.taxAmount,
        input.totalAmount,
        input.requiredAdvanceAmount,
        input.paymentTerms,
        input.termsText,
        input.notes,
        input.assignedTo,
        input.createdBy,
      ],
    );
    const quoteId = Number(res.insertId);

    for (const item of input.items) {
      await conn.execute(
        `INSERT INTO custom_quote_items (
          quote_id, product_id, sku_snapshot, item_title, quantity,
          width_inch, height_inch, pricing_method, spec_snapshot_json,
          pricing_snapshot_json, internal_cost_snapshot_json,
          unit_price, discount_amount, tax_amount, line_total, is_manual_override, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          quoteId,
          item.productId,
          item.skuSnapshot,
          item.itemTitle,
          item.quantity,
          item.widthInch,
          item.heightInch,
          item.pricingMethod,
          JSON.stringify(item.specSnapshot),
          JSON.stringify(item.pricingSnapshot),
          item.internalCostSnapshot ? JSON.stringify(item.internalCostSnapshot) : null,
          item.unitPrice,
          item.discountAmount,
          item.taxAmount,
          item.lineTotal,
          item.isManualOverride ? 1 : 0,
          item.notes,
        ],
      );
    }

    await conn.execute(
      `INSERT INTO custom_quote_versions (
        quote_id, version_number, status_at_version, quote_snapshot_json, items_snapshot_json,
        subtotal_amount, discount_amount, delivery_charge, tax_amount, total_amount,
        required_advance_amount, valid_until, terms_text, change_summary, created_by
      ) VALUES (?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        quoteId,
        input.status,
        JSON.stringify({
          quoteNumber,
          contactName: input.contactName,
          contactPhone: input.contactPhone,
          companyName: input.companyName,
          paymentTerms: input.paymentTerms,
        }),
        JSON.stringify(input.items),
        input.subtotalAmount,
        input.discountAmount,
        input.deliveryCharge,
        input.taxAmount,
        input.totalAmount,
        input.requiredAdvanceAmount,
        input.validUntil,
        input.termsText,
        input.changeSummary,
        input.createdBy,
      ],
    );

    return {
      quoteId,
      quoteNumber,
    };
  }

  async findAttachmentById(attachmentId: number) {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT qa.*, q.customer_id, q.quote_number
       FROM custom_quote_attachments qa
       INNER JOIN custom_quotes q ON q.id = qa.quote_id
       WHERE qa.id = ? LIMIT 1`,
      [attachmentId],
    );
    return rows[0] ?? null;
  }

  async lockQuoteById(conn: PoolConnection, quoteId: number) {
    const [rows] = await conn.execute<RowDataPacket[]>(
      `SELECT q.*, c.user_id AS customer_user_id
       FROM custom_quotes q
       LEFT JOIN customers c ON c.id = q.customer_id
       WHERE q.id = ? FOR UPDATE`,
      [quoteId],
    );
    return rows[0] ?? null;
  }

  private mapSummaryRow(r: RowDataPacket): QuotationSummaryView {
    const validUntil = r.valid_until ? String(r.valid_until).slice(0, 10) : null;
    const status = r.status as QuotationStatus;
    const expired =
      status === 'expired' ||
      (['quoted', 'accepted'].includes(status) && isQuotationExpired(validUntil));

    return {
      id: Number(r.id),
      quoteNumber: String(r.quote_number),
      customerId: r.customer_id ? Number(r.customer_id) : null,
      contactName: String(r.contact_name),
      contactPhone: String(r.contact_phone),
      contactEmail: r.contact_email ? String(r.contact_email) : null,
      companyName: r.company_name ? String(r.company_name) : null,
      categoryId: r.category_id ? Number(r.category_id) : null,
      productId: r.product_id ? Number(r.product_id) : null,
      status,
      activeVersionNumber: Number(r.active_version_number ?? 1),
      validUntil,
      isExpired: expired,
      subtotalAmount: Number(r.subtotal_amount ?? 0),
      discountAmount: Number(r.discount_amount ?? 0),
      deliveryCharge: Number(r.delivery_charge ?? 0),
      taxAmount: Number(r.tax_amount ?? 0),
      totalAmount: Number(r.total_amount ?? 0),
      requiredAdvanceAmount: Number(r.required_advance_amount ?? 0),
      convertedOrderId: r.converted_order_id ? Number(r.converted_order_id) : null,
      convertedOrderNumber: r.converted_order_number ? String(r.converted_order_number) : null,
      assignedTo: r.assigned_to ? Number(r.assigned_to) : null,
      assignedToName: r.assigned_to_name ? String(r.assigned_to_name) : null,
      itemCount: Number(r.item_count ?? 0),
      attachmentCount: Number(r.attachment_count ?? 0),
      createdAt: new Date(r.created_at).toISOString(),
      updatedAt: new Date(r.updated_at).toISOString(),
    };
  }
}

export const quotationsRepository = new QuotationsRepository();
