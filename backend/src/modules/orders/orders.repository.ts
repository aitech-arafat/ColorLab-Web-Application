import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { Decimal } from 'decimal.js';
import { executeStatement, queryRows, type SqlParam } from '../../config/database.js';
import { allocateNextDocumentNumber, generateTrackingCode } from '../../utils/documentNumbering.js';
import type {
  CreateOrderTxInput,
  OrderAdjustmentView,
  OrderCancellationView,
  OrderDetailView,
  OrderItemOptionView,
  OrderItemView,
  OrderNoteView,
  OrderStatusHistoryView,
  OrderSummaryView,
} from './orders.types.js';
import type { OrderStatusKey } from './orders.workflow.js';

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

export class OrdersRepository {
  async findCustomerByUserId(userId: number, conn?: PoolConnection) {
    const sql = `SELECT c.*, u.full_name, u.email AS user_email, u.phone AS user_phone
                 FROM customers c
                 LEFT JOIN users u ON u.id = c.user_id
                 WHERE c.user_id = ? LIMIT 1`;
    const rows = conn
      ? (await conn.execute<RowDataPacket[]>(sql, [userId]))[0]
      : await queryRows<RowDataPacket[]>(sql, [userId]);
    return rows[0] ?? null;
  }

  async findCustomerById(customerId: number, conn?: PoolConnection) {
    const sql = `SELECT * FROM customers WHERE id = ? LIMIT 1`;
    const rows = conn
      ? (await conn.execute<RowDataPacket[]>(sql, [customerId]))[0]
      : await queryRows<RowDataPacket[]>(sql, [customerId]);
    return rows[0] ?? null;
  }

  async ensureCustomerRecord(
    params: {
      userId?: number | null;
      displayName: string;
      phone: string;
      email?: string | null;
      companyName?: string | null;
    },
    conn: PoolConnection,
  ): Promise<number> {
    if (params.userId) {
      const [existingByUser] = await conn.execute<RowDataPacket[]>(
        `SELECT id FROM customers WHERE user_id = ? LIMIT 1`,
        [params.userId],
      );
      if (existingByUser[0]) return Number(existingByUser[0].id);
    }

    const code = await allocateNextDocumentNumber(conn, 'customer');
    const [res] = await conn.execute<ResultSetHeader>(
      `INSERT INTO customers (
        user_id, customer_code, customer_type, display_name, company_name, email, phone, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'active')`,
      [
        params.userId ?? null,
        code,
        params.companyName ? 'business' : 'individual',
        params.displayName,
        params.companyName ?? null,
        params.email ?? null,
        params.phone,
      ],
    );
    return Number(res.insertId);
  }

  async createOrderTx(
    conn: PoolConnection,
    input: CreateOrderTxInput,
  ): Promise<{ orderId: number; orderNumber: string; trackingId: string }> {
    const orderNumber = await allocateNextDocumentNumber(conn, 'order');
    const trackingId = generateTrackingCode();
    const deliveryStatusContract = input.deliveryMethodId ? 'pending' : 'pending';
    const artworkStatusContract = input.requiresArtwork ? 'pending_upload' : 'not_required';

    const [orderRes] = await conn.execute<ResultSetHeader>(
      `INSERT INTO orders (
        order_number, tracking_id, idempotency_key, customer_id, sales_executive_id,
        source_quote_id, coupon_id, coupon_code_snapshot,
        delivery_method_id, delivery_zone_id, payment_method_id,
        order_source, order_channel, is_guest_order, is_guest_order_confirmed,
        status_key, payment_status, currency_code,
        subtotal_amount, discount_amount, delivery_charge, tax_amount, adjustment_amount,
        total_amount, paid_amount, due_amount, required_advance_amount,
        advance_policy_snapshot_json, tax_rate_snapshot_json,
        customer_name_snapshot, customer_phone_snapshot, customer_email_snapshot,
        billing_address_snapshot_json, shipping_address_snapshot_json,
        customer_notes, requires_artwork, artwork_status_contract,
        production_status_contract, delivery_status_contract,
        expected_delivery_date, terms_accepted_at, confirmed_at, created_by
      ) VALUES (
        ?, ?, ?, ?, ?,
        ?, ?, ?,
        ?, ?, ?,
        ?, ?, ?, ?,
        ?, 'unpaid', 'BDT',
        ?, ?, ?, ?, ?,
        ?, 0.00, ?, ?,
        ?, ?,
        ?, ?, ?,
        ?, ?,
        ?, ?, ?,
        'not_started', ?,
        ?, ?, ?, ?
      )`,
      [
        orderNumber,
        trackingId,
        input.idempotencyKey ?? null,
        input.customerId,
        input.salesExecutiveId ?? null,
        input.sourceQuoteId ?? null,
        input.couponId ?? null,
        input.couponCodeSnapshot ?? null,
        input.deliveryMethodId,
        input.deliveryZoneId,
        input.paymentMethodId,
        input.orderSource,
        input.orderChannel,
        input.isGuestOrder ? 1 : 0,
        input.isGuestOrder ? 1 : 0,
        input.statusKey,
        input.subtotalAmount,
        input.discountAmount,
        input.deliveryCharge,
        input.taxAmount,
        input.adjustmentAmount ?? 0,
        input.totalAmount,
        input.totalAmount,
        input.requiredAdvanceAmount,
        input.advancePolicySnapshot ? JSON.stringify(input.advancePolicySnapshot) : null,
        input.taxRateSnapshot ? JSON.stringify(input.taxRateSnapshot) : null,
        input.customerNameSnapshot,
        input.customerPhoneSnapshot,
        input.customerEmailSnapshot,
        JSON.stringify(input.billingAddressSnapshot),
        JSON.stringify(input.shippingAddressSnapshot),
        input.customerNotes,
        input.requiresArtwork ? 1 : 0,
        artworkStatusContract,
        deliveryStatusContract,
        input.expectedDeliveryDate ?? null,
        input.termsAcceptedAt ?? null,
        input.statusKey === 'confirmed' ? new Date() : null,
        input.createdByUserId ?? null,
      ],
    );

    const orderId = Number(orderRes.insertId);

    for (const item of input.items) {
      const [itemRes] = await conn.execute<ResultSetHeader>(
        `INSERT INTO order_items (
          order_id, product_id, product_variant_id, sku_snapshot,
          pricing_method, pricing_rule_version,
          product_name_en_snapshot, product_name_bn_snapshot,
          quantity, width_inch, height_inch, spec_hash,
          unit_price, subtotal_amount, discount_amount, tax_amount, line_total,
          pricing_snapshot_json, spec_snapshot_json,
          artwork_requirements_json, internal_cost_snapshot_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          orderId,
          item.productId,
          item.productVariantId,
          item.skuSnapshot,
          item.pricingMethod,
          item.pricingRuleVersion,
          item.productNameEn,
          item.productNameBn,
          item.quantity,
          item.widthInch,
          item.heightInch,
          item.specHash,
          item.unitPrice,
          item.subtotalAmount,
          item.discountAmount,
          item.taxAmount,
          item.lineTotal,
          JSON.stringify(item.pricingSnapshot ?? []),
          JSON.stringify(item.specSnapshot ?? {}),
          item.artworkRequirements ? JSON.stringify(item.artworkRequirements) : null,
          item.internalCostSnapshot ? JSON.stringify(item.internalCostSnapshot) : null,
        ],
      );

      const orderItemId = Number(itemRes.insertId);
      for (const opt of item.options) {
        await conn.execute(
          `INSERT INTO order_item_options (
            order_item_id, option_code, option_name_en, option_name_bn,
            value_code, value_label_en, value_label_bn, price_impact
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            orderItemId,
            opt.optionCode,
            opt.optionNameEn,
            opt.optionNameBn,
            opt.valueCode,
            opt.valueLabelEn,
            opt.valueLabelBn,
            opt.priceImpact ?? 0,
          ],
        );
      }
    }

    await conn.execute(
      `INSERT INTO order_status_history (
        order_id, from_status_key, to_status_key, changed_by, notes, is_customer_visible
      ) VALUES (?, NULL, ?, ?, ?, 1)`,
      [
        orderId,
        input.statusKey,
        input.createdByUserId ?? input.customerUserId ?? null,
        input.initialHistoryNote ?? 'Order submitted and recorded.',
      ],
    );

    if (input.couponId) {
      await conn.execute(
        `INSERT INTO coupon_redemptions (
          coupon_id, order_id, customer_id, user_id, discount_applied, status
        ) VALUES (?, ?, ?, ?, ?, 'redeemed')`,
        [
          input.couponId,
          orderId,
          input.customerId,
          input.customerUserId ?? null,
          input.couponDiscountApplied ?? 0,
        ],
      );
      await conn.execute(
        `UPDATE coupons SET usage_count = usage_count + 1 WHERE id = ?`,
        [input.couponId],
      );
    }

    if (input.customerUserId) {
      await conn.execute(
        `INSERT INTO notifications (
          recipient_user_id, event_key, title_en, title_bn, body_en, body_bn, reference_type, reference_id
        ) VALUES (?, 'order_created', ?, ?, ?, ?, 'order', ?)`,
        [
          input.customerUserId,
          `Order ${orderNumber} Received`,
          `অর্ডার ${orderNumber} গ্রহণ করা হয়েছে`,
          `Your printing order ${orderNumber} (Total: ৳${input.totalAmount.toFixed(2)}) has been received. Tracking ID: ${trackingId}.`,
          `আপনার প্রিন্টিং অর্ডার ${orderNumber} (মোট: ৳${input.totalAmount.toFixed(2)}) গ্রহণ করা হয়েছে। ট্র্যাকিং আইডি: ${trackingId}।`,
          orderId,
        ],
      ).catch(() => undefined);
    }

    if (input.customerEmailSnapshot) {
      await conn.execute(
        `INSERT INTO notification_queue (
          recipient_user_id, channel, destination, subject, message_body, status
        ) VALUES (?, 'email', ?, ?, ?, 'pending')`,
        [
          input.customerUserId ?? null,
          input.customerEmailSnapshot,
          `ColorLab Printers Order Confirmation — ${orderNumber}`,
          `Thank you ${input.customerNameSnapshot}. Order ${orderNumber} (Tracking: ${trackingId}) for BDT ${input.totalAmount.toFixed(2)} is now ${input.statusKey}.`,
        ],
      ).catch(() => undefined);
    }

    return {
      orderId,
      orderNumber,
      trackingId,
    };
  }

  async listOrders(params: {
    customerId?: number;
    status?: string;
    channel?: string;
    source?: string;
    paymentStatus?: string;
    q?: string;
    dateFrom?: string;
    dateTo?: string;
    page: number;
    limit: number;
  }): Promise<{ items: OrderSummaryView[]; total: number }> {
    const where: string[] = ['1=1'];
    const args: SqlParam[] = [];

    if (params.customerId !== undefined) {
      where.push('o.customer_id = ?');
      args.push(params.customerId);
    }
    if (params.status && params.status !== 'all') {
      where.push('o.status_key = ?');
      args.push(params.status);
    }
    if (params.channel && params.channel !== 'all') {
      where.push('o.order_channel = ?');
      args.push(params.channel);
    }
    if (params.source && params.source !== 'all') {
      where.push('o.order_source = ?');
      args.push(params.source);
    }
    if (params.paymentStatus && params.paymentStatus !== 'all') {
      where.push('o.payment_status = ?');
      args.push(params.paymentStatus);
    }
    if (params.dateFrom) {
      where.push('DATE(o.created_at) >= ?');
      args.push(params.dateFrom);
    }
    if (params.dateTo) {
      where.push('DATE(o.created_at) <= ?');
      args.push(params.dateTo);
    }
    if (params.q && params.q.trim().length > 0) {
      const like = `%${params.q.trim()}%`;
      where.push(
        '(o.order_number LIKE ? OR o.tracking_id LIKE ? OR o.customer_name_snapshot LIKE ? OR o.customer_phone_snapshot LIKE ?)',
      );
      args.push(like, like, like, like);
    }

    const whereSql = where.join(' AND ');
    const countRows = await queryRows<RowDataPacket[]>(
      `SELECT COUNT(*) AS cnt FROM orders o WHERE ${whereSql}`,
      args,
    );
    const total = Number(countRows[0]?.cnt ?? 0);

    const offset = (params.page - 1) * params.limit;
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT o.*, os.name_en AS status_name_en, os.name_bn AS status_name_bn,
              u.full_name AS sales_executive_name,
              dm.name_en AS delivery_method_name_en, dm.name_bn AS delivery_method_name_bn,
              pm.name_en AS payment_method_name_en, pm.name_bn AS payment_method_name_bn,
              (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.id) AS item_count
       FROM orders o
       LEFT JOIN order_statuses os ON os.status_key = o.status_key
       LEFT JOIN users u ON u.id = o.sales_executive_id
       LEFT JOIN delivery_methods dm ON dm.id = o.delivery_method_id
       LEFT JOIN payment_methods pm ON pm.id = o.payment_method_id
       WHERE ${whereSql}
       ORDER BY o.created_at DESC, o.id DESC
       LIMIT ? OFFSET ?`,
      [...args, params.limit, offset],
    );

    return {
      total,
      items: rows.map((row) => this.mapOrderSummaryRow(row)),
    };
  }

  async getAdminStatusSummary(): Promise<{
    totalOrders: number;
    statusCounts: Record<string, number>;
    pendingCancellations: number;
    unpaidTotalBdt: number;
  }> {
    const [statusRows, cancelRows, financialRows] = await Promise.all([
      queryRows<RowDataPacket[]>(
        `SELECT status_key, COUNT(*) AS cnt FROM orders GROUP BY status_key`,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT COUNT(*) AS cnt FROM order_cancellations WHERE status = 'pending'`,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT COUNT(*) AS total_orders, COALESCE(SUM(due_amount), 0) AS unpaid_due
         FROM orders
         WHERE status_key NOT IN ('cancelled', 'rejected', 'refunded')`,
      ),
    ]);

    const statusCounts: Record<string, number> = {};
    let totalOrders = 0;
    for (const row of statusRows) {
      const cnt = Number(row.cnt ?? 0);
      statusCounts[String(row.status_key)] = cnt;
      totalOrders += cnt;
    }

    return {
      totalOrders,
      statusCounts,
      pendingCancellations: Number(cancelRows[0]?.cnt ?? 0),
      unpaidTotalBdt: Number(financialRows[0]?.unpaid_due ?? 0),
    };
  }

  async getOrderDetail(params: {
    idOrNumber: string | number;
    customerId?: number;
    includeInternalData: boolean;
    includeCostBreakdown: boolean;
  }): Promise<OrderDetailView | null> {
    const key = String(params.idOrNumber).trim();
    const isNumeric = /^\d+$/.test(key);
    const where: string[] = [isNumeric ? 'o.id = ?' : 'o.order_number = ?'];
    const args: SqlParam[] = [isNumeric ? Number(key) : key];

    if (params.customerId !== undefined) {
      where.push('o.customer_id = ?');
      args.push(params.customerId);
    }

    const orderRows = await queryRows<RowDataPacket[]>(
      `SELECT o.*, os.name_en AS status_name_en, os.name_bn AS status_name_bn,
              u.full_name AS sales_executive_name,
              dm.name_en AS delivery_method_name_en, dm.name_bn AS delivery_method_name_bn,
              pm.name_en AS payment_method_name_en, pm.name_bn AS payment_method_name_bn,
              (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.id) AS item_count
       FROM orders o
       LEFT JOIN order_statuses os ON os.status_key = o.status_key
       LEFT JOIN users u ON u.id = o.sales_executive_id
       LEFT JOIN delivery_methods dm ON dm.id = o.delivery_method_id
       LEFT JOIN payment_methods pm ON pm.id = o.payment_method_id
       WHERE ${where.join(' AND ')}
       LIMIT 1`,
      args,
    );

    const row = orderRows[0];
    if (!row) return null;
    const orderId = Number(row.id);

    const [itemRows, optRows, histRows, noteRows, adjRows, cancelRows, artworkRows] = await Promise.all([
      queryRows<RowDataPacket[]>(
        `SELECT oi.*, p.slug AS product_slug
         FROM order_items oi
         LEFT JOIN products p ON p.id = oi.product_id
         WHERE oi.order_id = ?
         ORDER BY oi.id ASC`,
        [orderId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT oio.*
         FROM order_item_options oio
         INNER JOIN order_items oi ON oi.id = oio.order_item_id
         WHERE oi.order_id = ?
         ORDER BY oio.id ASC`,
        [orderId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT osh.*, u.full_name AS changed_by_name
         FROM order_status_history osh
         LEFT JOIN users u ON u.id = osh.changed_by
         WHERE osh.order_id = ? ${params.includeInternalData ? '' : 'AND osh.is_customer_visible = 1'}
         ORDER BY osh.created_at ASC, osh.id ASC`,
        [orderId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT onotes.*, u.full_name AS author_name
         FROM order_notes onotes
         LEFT JOIN users u ON u.id = onotes.author_user_id
         WHERE onotes.order_id = ? ${params.includeInternalData ? '' : "AND onotes.note_type = 'customer_visible'"}
         ORDER BY onotes.created_at DESC, onotes.id DESC`,
        [orderId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT oa.*, u.full_name AS created_by_name
         FROM order_adjustments oa
         LEFT JOIN users u ON u.id = oa.created_by
         WHERE oa.order_id = ?
         ORDER BY oa.created_at DESC`,
        [orderId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT oc.*, ureq.full_name AS requested_by_name, urev.full_name AS reviewed_by_name
         FROM order_cancellations oc
         LEFT JOIN users ureq ON ureq.id = oc.requested_by
         LEFT JOIN users urev ON urev.id = oc.reviewed_by
         WHERE oc.order_id = ?
         ORDER BY oc.cancelled_at DESC`,
        [orderId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT id, order_item_id, request_number, workflow_type, current_stage_key,
                is_production_ready, prepress_status, revision_count
         FROM design_requests
         WHERE order_id = ?`,
        [orderId],
      ).catch(() => [] as RowDataPacket[]),
    ]);

    const artworkByItemId = new Map<number, OrderItemView['artwork']>();
    for (const ar of artworkRows) {
      if (ar.order_item_id) {
        artworkByItemId.set(Number(ar.order_item_id), {
          designRequestId: Number(ar.id),
          requestNumber: String(ar.request_number || `REQ-${ar.id}`),
          workflowType: String(ar.workflow_type || 'customer_upload'),
          stageKey: String(ar.current_stage_key || 'customer_upload'),
          isProductionReady: Boolean(ar.is_production_ready),
          prepressStatus: String(ar.prepress_status || 'pending'),
          revisionCount: Number(ar.revision_count ?? 0),
        });
      }
    }

    const optionsByItemId = new Map<number, OrderItemOptionView[]>();
    for (const o of optRows) {
      const oiId = Number(o.order_item_id);
      const list = optionsByItemId.get(oiId) ?? [];
      list.push({
        id: Number(o.id),
        optionCode: String(o.option_code),
        optionNameEn: String(o.option_name_en),
        optionNameBn: String(o.option_name_bn),
        valueCode: String(o.value_code),
        valueLabelEn: String(o.value_label_en),
        valueLabelBn: String(o.value_label_bn),
        priceImpact: Number(o.price_impact ?? 0),
      });
      optionsByItemId.set(oiId, list);
    }

    const items: OrderItemView[] = itemRows.map((it) => ({
      id: Number(it.id),
      productId: it.product_id ? Number(it.product_id) : null,
      productSlug: it.product_slug ? String(it.product_slug) : null,
      productVariantId: it.product_variant_id ? Number(it.product_variant_id) : null,
      skuSnapshot: it.sku_snapshot ? String(it.sku_snapshot) : null,
      productNameEn: String(it.product_name_en_snapshot),
      productNameBn: String(it.product_name_bn_snapshot),
      pricingMethod: String(it.pricing_method ?? 'hybrid'),
      pricingRuleVersion: it.pricing_rule_version ? Number(it.pricing_rule_version) : null,
      quantity: Number(it.quantity),
      widthInch: it.width_inch !== null ? Number(it.width_inch) : null,
      heightInch: it.height_inch !== null ? Number(it.height_inch) : null,
      specHash: String(it.spec_hash ?? ''),
      unitPrice: Number(it.unit_price),
      subtotalAmount: Number(it.subtotal_amount ?? it.line_total),
      discountAmount: Number(it.discount_amount ?? 0),
      taxAmount: Number(it.tax_amount ?? 0),
      lineTotal: Number(it.line_total),
      specSnapshot: parseJsonSafe<Record<string, unknown>>(it.spec_snapshot_json, {}),
      pricingSnapshot: parseJsonSafe<unknown>(it.pricing_snapshot_json, []),
      artworkRequirements: parseJsonSafe<Record<string, unknown> | null>(
        it.artwork_requirements_json,
        null,
      ),
      ...(params.includeCostBreakdown
        ? {
            internalCostSnapshot: parseJsonSafe<Record<string, unknown> | null>(
              it.internal_cost_snapshot_json,
              null,
            ),
          }
        : {}),
      artwork: artworkByItemId.get(Number(it.id)) ?? null,
      options: optionsByItemId.get(Number(it.id)) ?? [],
    }));

    const statusHistory: OrderStatusHistoryView[] = histRows.map((h) => ({
      id: Number(h.id),
      fromStatusKey: h.from_status_key ? String(h.from_status_key) : null,
      toStatusKey: String(h.to_status_key),
      changedBy: h.changed_by ? Number(h.changed_by) : null,
      changedByName: h.changed_by_name ? String(h.changed_by_name) : null,
      notes: h.notes ? String(h.notes) : null,
      isCustomerVisible: Boolean(h.is_customer_visible),
      createdAt: new Date(h.created_at).toISOString(),
    }));

    const notes: OrderNoteView[] = noteRows.map((n) => ({
      id: Number(n.id),
      authorUserId: n.author_user_id ? Number(n.author_user_id) : null,
      authorName: n.author_name ? String(n.author_name) : null,
      noteType: n.note_type as 'internal' | 'customer_visible',
      noteText: String(n.note_text),
      createdAt: new Date(n.created_at).toISOString(),
    }));

    const adjustments: OrderAdjustmentView[] = adjRows.map((a) => ({
      id: Number(a.id),
      adjustmentType: a.adjustment_type as 'surcharge' | 'discount' | 'correction',
      amount: Number(a.amount),
      reason: String(a.reason),
      createdBy: a.created_by ? Number(a.created_by) : null,
      createdByName: a.created_by_name ? String(a.created_by_name) : null,
      createdAt: new Date(a.created_at).toISOString(),
    }));

    const cancellations: OrderCancellationView[] = cancelRows.map((c) => ({
      id: Number(c.id),
      requestedBy: c.requested_by ? Number(c.requested_by) : null,
      requestedByName: c.requested_by_name ? String(c.requested_by_name) : null,
      requestedByRole: (c.requested_by_role as 'customer' | 'staff') || 'staff',
      reason: String(c.reason),
      refundRequired: Boolean(c.refund_required),
      status: (c.status as 'pending' | 'approved' | 'rejected') || 'approved',
      reviewedBy: c.reviewed_by ? Number(c.reviewed_by) : null,
      reviewedByName: c.reviewed_by_name ? String(c.reviewed_by_name) : null,
      reviewedAt: c.reviewed_at ? new Date(c.reviewed_at).toISOString() : null,
      decisionNote: c.decision_note ? String(c.decision_note) : null,
      cancelledAt: new Date(c.cancelled_at).toISOString(),
    }));

    return {
      ...this.mapOrderSummaryRow(row),
      billingAddressSnapshot: parseJsonSafe(row.billing_address_snapshot_json, {
        recipientName: row.customer_name_snapshot,
        recipientPhone: row.customer_phone_snapshot,
        addressLine1: '',
        district: '',
      }),
      shippingAddressSnapshot: parseJsonSafe(row.shipping_address_snapshot_json, {
        recipientName: row.customer_name_snapshot,
        recipientPhone: row.customer_phone_snapshot,
        addressLine1: '',
        district: '',
      }),
      advancePolicySnapshot: parseJsonSafe(row.advance_policy_snapshot_json, null),
      taxRateSnapshot: parseJsonSafe(row.tax_rate_snapshot_json, null),
      customerNotes: row.customer_notes ? String(row.customer_notes) : null,
      confirmedAt: row.confirmed_at ? new Date(row.confirmed_at).toISOString() : null,
      completedAt: row.completed_at ? new Date(row.completed_at).toISOString() : null,
      termsAcceptedAt: row.terms_accepted_at
        ? new Date(row.terms_accepted_at).toISOString()
        : null,
      items,
      statusHistory,
      notes,
      adjustments,
      cancellations,
    };
  }

  async lockOrderById(conn: PoolConnection, orderId: number) {
    const [rows] = await conn.execute<RowDataPacket[]>(
      `SELECT o.*, c.user_id AS customer_user_id
       FROM orders o
       LEFT JOIN customers c ON c.id = o.customer_id
       WHERE o.id = ? FOR UPDATE`,
      [orderId],
    );
    return rows[0] ?? null;
  }

  async applyStatusUpdateTx(
    conn: PoolConnection,
    params: {
      orderId: number;
      fromStatus: string;
      toStatus: OrderStatusKey;
      changedBy: number;
      notes: string | null;
      isCustomerVisible: boolean;
      customerUserId: number | null;
      orderNumber: string;
    },
  ) {
    const setConfirmed = params.toStatus === 'confirmed' ? ', confirmed_at = COALESCE(confirmed_at, NOW())' : '';
    const setCompleted = params.toStatus === 'completed' ? ', completed_at = COALESCE(completed_at, NOW())' : '';

    await conn.execute(
      `UPDATE orders SET status_key = ? ${setConfirmed} ${setCompleted} WHERE id = ?`,
      [params.toStatus, params.orderId],
    );

    await conn.execute(
      `INSERT INTO order_status_history (
        order_id, from_status_key, to_status_key, changed_by, notes, is_customer_visible
      ) VALUES (?, ?, ?, ?, ?, ?)`,
      [
        params.orderId,
        params.fromStatus,
        params.toStatus,
        params.changedBy,
        params.notes,
        params.isCustomerVisible ? 1 : 0,
      ],
    );

    if (params.toStatus === 'cancelled' || params.toStatus === 'rejected') {
      await this.releaseCouponRedemptionTx(conn, params.orderId);
    }

    if (params.isCustomerVisible && params.customerUserId) {
      await conn.execute(
        `INSERT INTO notifications (
          recipient_user_id, event_key, title_en, title_bn, body_en, body_bn, reference_type, reference_id
        ) VALUES (?, 'order_status_updated', ?, ?, ?, ?, 'order', ?)`,
        [
          params.customerUserId,
          `Order ${params.orderNumber} Status Updated`,
          `অর্ডার ${params.orderNumber} এর অবস্থা হালনাগাদ হয়েছে`,
          `Your order ${params.orderNumber} moved from ${params.fromStatus} to ${params.toStatus}.`,
          `আপনার অর্ডার ${params.orderNumber} "${params.fromStatus}" থেকে "${params.toStatus}" অবস্থায় উন্নীত হয়েছে।`,
          params.orderId,
        ],
      ).catch(() => undefined);
    }
  }

  async releaseCouponRedemptionTx(conn: PoolConnection, orderId: number) {
    const [redemptions] = await conn.execute<RowDataPacket[]>(
      `SELECT id, coupon_id FROM coupon_redemptions WHERE order_id = ? AND status IN ('reserved', 'redeemed') FOR UPDATE`,
      [orderId],
    );
    for (const r of redemptions) {
      await conn.execute(
        `UPDATE coupon_redemptions SET status = 'released', released_at = NOW() WHERE id = ?`,
        [r.id],
      );
      await conn.execute(
        `UPDATE coupons SET usage_count = GREATEST(0, usage_count - 1) WHERE id = ?`,
        [r.coupon_id],
      );
    }
  }

  async addNote(params: {
    orderId: number;
    authorUserId: number;
    noteType: 'internal' | 'customer_visible';
    noteText: string;
  }) {
    await executeStatement(
      `INSERT INTO order_notes (order_id, author_user_id, note_type, note_text) VALUES (?, ?, ?, ?)`,
      [params.orderId, params.authorUserId, params.noteType, params.noteText],
    );
  }

  async addAdjustmentTx(
    conn: PoolConnection,
    params: {
      orderId: number;
      adjustmentType: 'surcharge' | 'discount' | 'correction';
      amount: number;
      reason: string;
      createdBy: number;
      currentAdjustmentAmount: number;
      currentSubtotal: number;
      currentDiscount: number;
      currentDelivery: number;
      currentTax: number;
      currentPaid: number;
    },
  ) {
    const signedDelta =
      params.adjustmentType === 'discount'
        ? new Decimal(params.amount).abs().negated()
        : new Decimal(params.amount);

    const nextAdjustment = new Decimal(params.currentAdjustmentAmount)
      .plus(signedDelta)
      .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

    const nextTotal = Decimal.max(
      0,
      new Decimal(params.currentSubtotal)
        .minus(params.currentDiscount)
        .plus(params.currentDelivery)
        .plus(params.currentTax)
        .plus(nextAdjustment),
    ).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

    const nextDue = Decimal.max(0, nextTotal.minus(params.currentPaid)).toDecimalPlaces(
      2,
      Decimal.ROUND_HALF_UP,
    );

    await conn.execute(
      `INSERT INTO order_adjustments (order_id, adjustment_type, amount, reason, created_by)
       VALUES (?, ?, ?, ?, ?)`,
      [params.orderId, params.adjustmentType, Number(signedDelta.toFixed(2)), params.reason, params.createdBy],
    );

    await conn.execute(
      `UPDATE orders SET adjustment_amount = ?, total_amount = ?, due_amount = ? WHERE id = ?`,
      [Number(nextAdjustment.toFixed(2)), Number(nextTotal.toFixed(2)), Number(nextDue.toFixed(2)), params.orderId],
    );
  }

  async assignStaff(orderId: number, salesExecutiveId: number | null) {
    await executeStatement(`UPDATE orders SET sales_executive_id = ? WHERE id = ?`, [
      salesExecutiveId,
      orderId,
    ]);
  }

  private mapOrderSummaryRow(row: RowDataPacket): OrderSummaryView {
    return {
      id: Number(row.id),
      orderNumber: String(row.order_number),
      trackingId: String(row.tracking_id),
      customerId: row.customer_id ? Number(row.customer_id) : null,
      salesExecutiveId: row.sales_executive_id ? Number(row.sales_executive_id) : null,
      salesExecutiveName: row.sales_executive_name ? String(row.sales_executive_name) : null,
      sourceQuoteId: row.source_quote_id ? Number(row.source_quote_id) : null,
      couponId: row.coupon_id ? Number(row.coupon_id) : null,
      couponCodeSnapshot: row.coupon_code_snapshot ? String(row.coupon_code_snapshot) : null,
      orderSource: row.order_source,
      orderChannel: row.order_channel ?? 'website',
      isGuestOrder: Boolean(row.is_guest_order),
      statusKey: row.status_key as OrderStatusKey,
      statusNameEn: row.status_name_en ? String(row.status_name_en) : String(row.status_key),
      statusNameBn: row.status_name_bn ? String(row.status_name_bn) : String(row.status_key),
      paymentStatus: row.payment_status,
      currencyCode: String(row.currency_code ?? 'BDT'),
      subtotalAmount: Number(row.subtotal_amount ?? 0),
      discountAmount: Number(row.discount_amount ?? 0),
      deliveryCharge: Number(row.delivery_charge ?? 0),
      taxAmount: Number(row.tax_amount ?? 0),
      adjustmentAmount: Number(row.adjustment_amount ?? 0),
      totalAmount: Number(row.total_amount ?? 0),
      paidAmount: Number(row.paid_amount ?? 0),
      dueAmount: Number(row.due_amount ?? 0),
      requiredAdvanceAmount: Number(row.required_advance_amount ?? 0),
      customerNameSnapshot: String(row.customer_name_snapshot),
      customerPhoneSnapshot: String(row.customer_phone_snapshot),
      customerEmailSnapshot: row.customer_email_snapshot
        ? String(row.customer_email_snapshot)
        : null,
      requiresArtwork: Boolean(row.requires_artwork),
      artworkStatusContract: String(row.artwork_status_contract ?? 'not_required'),
      productionStatusContract: String(row.production_status_contract ?? 'not_started'),
      deliveryStatusContract: String(row.delivery_status_contract ?? 'pending'),
      deliveryMethodId: row.delivery_method_id ? Number(row.delivery_method_id) : null,
      deliveryMethodNameEn: row.delivery_method_name_en ? String(row.delivery_method_name_en) : null,
      deliveryMethodNameBn: row.delivery_method_name_bn ? String(row.delivery_method_name_bn) : null,
      paymentMethodId: row.payment_method_id ? Number(row.payment_method_id) : null,
      paymentMethodNameEn: row.payment_method_name_en ? String(row.payment_method_name_en) : null,
      paymentMethodNameBn: row.payment_method_name_bn ? String(row.payment_method_name_bn) : null,
      expectedDeliveryDate: row.expected_delivery_date
        ? String(row.expected_delivery_date).slice(0, 10)
        : null,
      itemCount: Number(row.item_count ?? 0),
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),
    };
  }
}

export const ordersRepository = new OrdersRepository();
