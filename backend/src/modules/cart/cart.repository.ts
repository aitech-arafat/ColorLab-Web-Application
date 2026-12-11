import crypto from 'node:crypto';
import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import {
  executeStatement,
  executeWithConnection,
  queryRows,
  queryWithConnection,
} from '../../config/database.js';
import { env } from '../../config/env.js';

export interface CartRow extends RowDataPacket {
  id: string | number;
  cart_uuid: string | null;
  customer_id: string | number | null;
  guest_token: string | null;
  coupon_id: string | number | null;
  delivery_method_id: string | number | null;
  delivery_zone_id: string | number | null;
  currency_code: string;
  subtotal_amount: string | number;
  discount_amount: string | number;
  discount_details_json: unknown;
  delivery_estimate_amount: string | number;
  tax_amount: string | number;
  total_amount: string | number;
  expires_at: string | Date | null;
  last_calculated_at: string | Date | null;
}

export interface CartItemRow extends RowDataPacket {
  id: string | number;
  cart_id: string | number;
  product_id: string | number;
  product_variant_id: string | number | null;
  quantity: number;
  width_inch: string | number | null;
  height_inch: string | number | null;
  spec_hash: string;
  pricing_method: string;
  pricing_rule_version: number | null;
  spec_snapshot_json: unknown;
  pricing_snapshot_json: unknown;
  unit_price: string | number;
  discount_amount: string | number;
  tax_amount: string | number;
  line_total: string | number;
  is_manual_quote: number;
  pricing_status: string;
  price_valid_until: string | Date | null;
  currency_code: string;
  is_urgent: number;
  include_design_service: number;
  side_mode: string;
  pricing_snapshot_uuid: string | null;
  notes: string | null;
  product_slug: string;
  product_sku: string;
  category_id: string | number;
  category_name_en: string;
  category_name_bn: string;
  product_name_en: string;
  product_name_bn: string;
  requires_artwork: number;
  primary_image_path: string | null;
}

export interface CustomerProfileRow extends RowDataPacket {
  id: string | number;
  user_id: string | number | null;
  customer_code: string;
  customer_group_id: string | number | null;
  display_name: string;
  company_name: string | null;
  email: string | null;
  phone: string;
  status: 'active' | 'inactive' | 'blocked';
}

export class CartRepository {
  async ensureCustomerForUser(
    userId: number,
    conn?: PoolConnection,
  ): Promise<CustomerProfileRow> {
    const findSql = `SELECT id, user_id, customer_code, customer_group_id, display_name, company_name, email, phone, status
                     FROM customers WHERE user_id = ? AND deleted_at IS NULL LIMIT 1`;
    const rows = conn
      ? await queryWithConnection<CustomerProfileRow[]>(conn, findSql, [userId])
      : await queryRows<CustomerProfileRow[]>(findSql, [userId]);

    if (rows[0]) {
      return rows[0];
    }

    const userRows = conn
      ? await queryWithConnection<RowDataPacket[]>(
          conn,
          `SELECT id, full_name, email, phone FROM users WHERE id = ? LIMIT 1`,
          [userId],
        )
      : await queryRows<RowDataPacket[]>(
          `SELECT id, full_name, email, phone FROM users WHERE id = ? LIMIT 1`,
          [userId],
        );
    const u = userRows[0];
    const customerCode = `CUST-${String(userId).padStart(6, '0')}`;
    const insertSql = `INSERT INTO customers (
      user_id, customer_code, customer_type, display_name, email, phone, status
    ) VALUES (?, ?, 'individual', ?, ?, ?, 'active')`;
    const params = [
      userId,
      customerCode,
      String(u?.full_name ?? 'Customer'),
      u?.email ? String(u.email) : null,
      String(u?.phone ?? '01500000000'),
    ];
    if (conn) {
      await executeWithConnection(conn, insertSql, params);
    } else {
      await executeStatement(insertSql, params);
    }

    const created = conn
      ? await queryWithConnection<CustomerProfileRow[]>(conn, findSql, [userId])
      : await queryRows<CustomerProfileRow[]>(findSql, [userId]);
    return created[0];
  }

  async findCartByCustomerId(customerId: number, conn?: PoolConnection): Promise<CartRow | null> {
    const sql = `SELECT * FROM carts WHERE customer_id = ? ORDER BY id DESC LIMIT 1`;
    const rows = conn
      ? await queryWithConnection<CartRow[]>(conn, sql, [customerId])
      : await queryRows<CartRow[]>(sql, [customerId]);
    return rows[0] ?? null;
  }

  async findCartByGuestTokenHash(tokenHash: string, conn?: PoolConnection): Promise<CartRow | null> {
    const sql = `SELECT * FROM carts WHERE guest_token = ? AND (expires_at IS NULL OR expires_at > UTC_TIMESTAMP()) LIMIT 1`;
    const rows = conn
      ? await queryWithConnection<CartRow[]>(conn, sql, [tokenHash])
      : await queryRows<CartRow[]>(sql, [tokenHash]);
    return rows[0] ?? null;
  }

  async createCart(params: {
    customerId: number | null;
    guestTokenHash: string | null;
  }, conn?: PoolConnection): Promise<CartRow> {
    const cartUuid = crypto.randomUUID();
    const expiresAt = params.guestTokenHash
      ? new Date(Date.now() + env.GUEST_CART_TTL_DAYS * 24 * 60 * 60 * 1000)
      : null;

    const sql = `INSERT INTO carts (cart_uuid, customer_id, guest_token, currency_code, expires_at)
                 VALUES (?, ?, ?, 'BDT', ?)`;
    const args = [cartUuid, params.customerId, params.guestTokenHash, expiresAt];
    const res = conn
      ? await executeWithConnection(conn, sql, args)
      : await executeStatement(sql, args);

    const selectSql = `SELECT * FROM carts WHERE id = ? LIMIT 1`;
    const rows = conn
      ? await queryWithConnection<CartRow[]>(conn, selectSql, [Number(res.insertId)])
      : await queryRows<CartRow[]>(selectSql, [Number(res.insertId)]);
    return rows[0];
  }

  async listCartItems(cartId: number, conn?: PoolConnection): Promise<CartItemRow[]> {
    const sql = `SELECT
        ci.*,
        p.slug AS product_slug,
        p.sku AS product_sku,
        p.category_id,
        p.requires_artwork,
        c.name_en AS category_name_en,
        c.name_bn AS category_name_bn,
        COALESCE(pt_en.name, p.slug) AS product_name_en,
        COALESCE(pt_bn.name, pt_en.name, p.slug) AS product_name_bn,
        (
          SELECT COALESCE(pi.thumbnail_path, pi.image_path)
          FROM product_images pi WHERE pi.product_id = p.id
          ORDER BY pi.is_primary DESC, pi.sort_order ASC, pi.id ASC LIMIT 1
        ) AS primary_image_path
      FROM cart_items ci
      INNER JOIN products p ON p.id = ci.product_id
      INNER JOIN categories c ON c.id = p.category_id
      LEFT JOIN product_translations pt_en ON pt_en.product_id = p.id AND pt_en.language_code = 'en'
      LEFT JOIN product_translations pt_bn ON pt_bn.product_id = p.id AND pt_bn.language_code = 'bn'
      WHERE ci.cart_id = ?
      ORDER BY ci.id ASC`;
    return conn
      ? queryWithConnection<CartItemRow[]>(conn, sql, [cartId])
      : queryRows<CartItemRow[]>(sql, [cartId]);
  }

  async findCartItemByHash(
    cartId: number,
    productId: number,
    specHash: string,
    conn?: PoolConnection,
  ): Promise<CartItemRow | null> {
    const sql = `SELECT ci.*, '' AS product_slug, '' AS product_sku, 0 AS category_id,
                        '' AS category_name_en, '' AS category_name_bn,
                        '' AS product_name_en, '' AS product_name_bn, 0 AS requires_artwork, NULL AS primary_image_path
                 FROM cart_items ci
                 WHERE ci.cart_id = ? AND ci.product_id = ? AND ci.spec_hash = ?
                 LIMIT 1`;
    const rows = conn
      ? await queryWithConnection<CartItemRow[]>(conn, sql, [cartId, productId, specHash])
      : await queryRows<CartItemRow[]>(sql, [cartId, productId, specHash]);
    return rows[0] ?? null;
  }

  async findCartItemById(itemId: number, cartId: number, conn?: PoolConnection): Promise<CartItemRow | null> {
    const sql = `SELECT ci.*, p.slug AS product_slug, p.sku AS product_sku, p.category_id,
                        p.requires_artwork, c.name_en AS category_name_en, c.name_bn AS category_name_bn,
                        COALESCE(pt_en.name, p.slug) AS product_name_en,
                        COALESCE(pt_bn.name, pt_en.name, p.slug) AS product_name_bn,
                        NULL AS primary_image_path
                 FROM cart_items ci
                 INNER JOIN products p ON p.id = ci.product_id
                 INNER JOIN categories c ON c.id = p.category_id
                 LEFT JOIN product_translations pt_en ON pt_en.product_id = p.id AND pt_en.language_code = 'en'
                 LEFT JOIN product_translations pt_bn ON pt_bn.product_id = p.id AND pt_bn.language_code = 'bn'
                 WHERE ci.id = ? AND ci.cart_id = ? LIMIT 1`;
    const rows = conn
      ? await queryWithConnection<CartItemRow[]>(conn, sql, [itemId, cartId])
      : await queryRows<CartItemRow[]>(sql, [itemId, cartId]);
    return rows[0] ?? null;
  }

  async upsertCartItem(
    params: {
      id?: number;
      cartId: number;
      productId: number;
      productVariantId: number | null;
      quantity: number;
      widthInch: number | null;
      heightInch: number | null;
      specHash: string;
      pricingMethod: string;
      pricingRuleVersion: number | null;
      specSnapshotJson: string;
      pricingSnapshotJson: string;
      unitPrice: number;
      discountAmount: number;
      taxAmount: number;
      lineTotal: number;
      isManualQuote: boolean;
      pricingStatus: string;
      priceValidUntil: string | null;
      isUrgent: boolean;
      includeDesignService: boolean;
      sideMode: string;
      pricingSnapshotUuid: string | null;
      notes: string | null;
    },
    conn?: PoolConnection,
  ): Promise<number> {
    if (params.id) {
      const sql = `UPDATE cart_items
                   SET product_variant_id = ?, quantity = ?, width_inch = ?, height_inch = ?,
                       spec_hash = ?, pricing_method = ?, pricing_rule_version = ?,
                       spec_snapshot_json = ?, pricing_snapshot_json = ?,
                       unit_price = ?, discount_amount = ?, tax_amount = ?, line_total = ?,
                       is_manual_quote = ?, pricing_status = ?, price_valid_until = ?,
                       is_urgent = ?, include_design_service = ?, side_mode = ?,
                       pricing_snapshot_uuid = ?, notes = ?
                   WHERE id = ? AND cart_id = ?`;
      const args = [
        params.productVariantId,
        params.quantity,
        params.widthInch,
        params.heightInch,
        params.specHash,
        params.pricingMethod,
        params.pricingRuleVersion,
        params.specSnapshotJson,
        params.pricingSnapshotJson,
        params.unitPrice.toFixed(4),
        params.discountAmount.toFixed(2),
        params.taxAmount.toFixed(2),
        params.lineTotal.toFixed(2),
        params.isManualQuote ? 1 : 0,
        params.pricingStatus,
        params.priceValidUntil ? new Date(params.priceValidUntil) : null,
        params.isUrgent ? 1 : 0,
        params.includeDesignService ? 1 : 0,
        params.sideMode,
        params.pricingSnapshotUuid,
        params.notes,
        params.id,
        params.cartId,
      ];
      if (conn) await executeWithConnection(conn, sql, args);
      else await executeStatement(sql, args);
      return params.id;
    }

    const sql = `INSERT INTO cart_items (
      cart_id, product_id, product_variant_id, quantity, width_inch, height_inch,
      spec_hash, pricing_method, pricing_rule_version, spec_snapshot_json, pricing_snapshot_json,
      unit_price, discount_amount, tax_amount, line_total, is_manual_quote, pricing_status,
      price_valid_until, currency_code, is_urgent, include_design_service, side_mode,
      pricing_snapshot_uuid, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'BDT', ?, ?, ?, ?, ?)`;
    const args = [
      params.cartId,
      params.productId,
      params.productVariantId,
      params.quantity,
      params.widthInch,
      params.heightInch,
      params.specHash,
      params.pricingMethod,
      params.pricingRuleVersion,
      params.specSnapshotJson,
      params.pricingSnapshotJson,
      params.unitPrice.toFixed(4),
      params.discountAmount.toFixed(2),
      params.taxAmount.toFixed(2),
      params.lineTotal.toFixed(2),
      params.isManualQuote ? 1 : 0,
      params.pricingStatus,
      params.priceValidUntil ? new Date(params.priceValidUntil) : null,
      params.isUrgent ? 1 : 0,
      params.includeDesignService ? 1 : 0,
      params.sideMode,
      params.pricingSnapshotUuid,
      params.notes,
    ];
    const res = conn
      ? await executeWithConnection(conn, sql, args)
      : await executeStatement(sql, args);
    return Number(res.insertId);
  }

  async deleteCartItem(itemId: number, cartId: number, conn?: PoolConnection): Promise<boolean> {
    const sql = `DELETE FROM cart_items WHERE id = ? AND cart_id = ?`;
    const res = conn
      ? await executeWithConnection(conn, sql, [itemId, cartId])
      : await executeStatement(sql, [itemId, cartId]);
    return res.affectedRows > 0;
  }

  async clearCartItems(cartId: number, conn?: PoolConnection): Promise<void> {
    const sql = `DELETE FROM cart_items WHERE cart_id = ?`;
    if (conn) await executeWithConnection(conn, sql, [cartId]);
    else await executeStatement(sql, [cartId]);
  }

  async updateCartSummary(
    cartId: number,
    summary: {
      couponId: number | null;
      subtotalAmount: number;
      discountAmount: number;
      discountDetailsJson: string | null;
      deliveryEstimateAmount: number;
      taxAmount: number;
      totalAmount: number;
    },
    conn?: PoolConnection,
  ): Promise<void> {
    const sql = `UPDATE carts
                 SET coupon_id = ?, subtotal_amount = ?, discount_amount = ?,
                     discount_details_json = ?, delivery_estimate_amount = ?,
                     tax_amount = ?, total_amount = ?, last_calculated_at = UTC_TIMESTAMP()
                 WHERE id = ?`;
    const args = [
      summary.couponId,
      summary.subtotalAmount.toFixed(2),
      summary.discountAmount.toFixed(2),
      summary.discountDetailsJson,
      summary.deliveryEstimateAmount.toFixed(2),
      summary.taxAmount.toFixed(2),
      summary.totalAmount.toFixed(2),
      cartId,
    ];
    if (conn) await executeWithConnection(conn, sql, args);
    else await executeStatement(sql, args);
  }

  async setCartCouponId(cartId: number, couponId: number | null, conn?: PoolConnection): Promise<void> {
    const sql = `UPDATE carts SET coupon_id = ? WHERE id = ?`;
    if (conn) await executeWithConnection(conn, sql, [couponId, cartId]);
    else await executeStatement(sql, [couponId, cartId]);
  }

  async deleteCart(cartId: number, conn?: PoolConnection): Promise<void> {
    const sql = `DELETE FROM carts WHERE id = ?`;
    if (conn) await executeWithConnection(conn, sql, [cartId]);
    else await executeStatement(sql, [cartId]);
  }
}

export const cartRepository = new CartRepository();
