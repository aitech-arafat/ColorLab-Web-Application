import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import {
  executeStatement,
  executeWithConnection,
  queryRows,
  queryWithConnection,
} from '../../config/database.js';
import type { CouponCandidate } from '../checkout/checkout.calculator.js';
import type { CouponRecord, CouponRedemptionRecord } from './coupons.types.js';

interface CouponRow extends RowDataPacket {
  id: string | number;
  code: string;
  description: string | null;
  scope: 'all_orders' | 'product' | 'category' | 'customer_group';
  applicable_product_ids_json: unknown;
  applicable_category_ids_json: unknown;
  applicable_group_ids_json: unknown;
  discount_type: 'percentage' | 'fixed_amount';
  discount_value: string | number;
  min_order_amount: string | number;
  max_discount_amount: string | number | null;
  usage_limit: number | null;
  usage_count: number;
  per_customer_limit: number | null;
  stack_mode: 'stackable' | 'exclusive';
  starts_at: string | Date | null;
  expires_at: string | Date | null;
  is_active: number;
  is_archived: number;
  created_by: string | number | null;
  created_at: string | Date;
  updated_at: string | Date;
}

function parseIdArray(raw: unknown): number[] {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.map((n) => Number(n)).filter((n) => Number.isFinite(n));
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed.map((n) => Number(n)).filter((n) => Number.isFinite(n))
        : [];
    } catch {
      return [];
    }
  }
  return [];
}

function toIsoNullable(val: string | Date | null | undefined): string | null {
  if (!val) return null;
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function mapCouponRow(row: CouponRow): CouponRecord {
  return {
    id: Number(row.id),
    code: String(row.code),
    description: row.description,
    scope: row.scope ?? 'all_orders',
    applicableProductIds: parseIdArray(row.applicable_product_ids_json),
    applicableCategoryIds: parseIdArray(row.applicable_category_ids_json),
    applicableGroupIds: parseIdArray(row.applicable_group_ids_json),
    discountType: row.discount_type,
    discountValue: Number(row.discount_value),
    minOrderAmount: Number(row.min_order_amount),
    maxDiscountAmount:
      row.max_discount_amount !== null && row.max_discount_amount !== undefined
        ? Number(row.max_discount_amount)
        : null,
    usageLimit: row.usage_limit !== null && row.usage_limit !== undefined ? Number(row.usage_limit) : null,
    usageCount: Number(row.usage_count ?? 0),
    perCustomerLimit:
      row.per_customer_limit !== null && row.per_customer_limit !== undefined
        ? Number(row.per_customer_limit)
        : null,
    stackMode: row.stack_mode ?? 'exclusive',
    startsAt: toIsoNullable(row.starts_at),
    expiresAt: toIsoNullable(row.expires_at),
    isActive: Boolean(row.is_active),
    isArchived: Boolean(row.is_archived),
    createdBy: row.created_by ? Number(row.created_by) : null,
    createdAt: toIsoNullable(row.created_at) ?? new Date().toISOString(),
    updatedAt: toIsoNullable(row.updated_at) ?? new Date().toISOString(),
  };
}

export class CouponsRepository {
  async findByCode(code: string, conn?: PoolConnection, forUpdate = false): Promise<CouponCandidate | null> {
    const normalized = code.trim().toUpperCase();
    const sql = `SELECT * FROM coupons WHERE UPPER(code) = ? LIMIT 1${forUpdate ? ' FOR UPDATE' : ''}`;
    const rows = conn
      ? await queryWithConnection<CouponRow[]>(conn, sql, [normalized])
      : await queryRows<CouponRow[]>(sql, [normalized]);
    return rows[0] ? mapCouponRow(rows[0]) : null;
  }

  async findById(id: number): Promise<CouponRecord | null> {
    const rows = await queryRows<CouponRow[]>(`SELECT * FROM coupons WHERE id = ? LIMIT 1`, [id]);
    return rows[0] ? mapCouponRow(rows[0]) : null;
  }

  async lockById(conn: PoolConnection, id: number): Promise<CouponCandidate | null> {
    const rows = await queryWithConnection<CouponRow[]>(
      conn,
      `SELECT * FROM coupons WHERE id = ? LIMIT 1 FOR UPDATE`,
      [id],
    );
    return rows[0] ? mapCouponRow(rows[0]) : null;
  }

  async countCustomerRedemptions(
    couponId: number,
    customerId: number | null,
    conn?: PoolConnection,
  ): Promise<number> {
    if (!customerId) return 0;
    const sql = `SELECT COUNT(*) AS cnt FROM coupon_redemptions
                 WHERE coupon_id = ? AND customer_id = ? AND status IN ('reserved', 'redeemed')`;
    const rows = conn
      ? await queryWithConnection<RowDataPacket[]>(conn, sql, [couponId, customerId])
      : await queryRows<RowDataPacket[]>(sql, [couponId, customerId]);
    return Number(rows[0]?.cnt ?? 0);
  }

  async reserveAndRedeemForOrder(
    conn: PoolConnection,
    params: {
      couponId: number;
      orderId: number;
      customerId: number | null;
      userId: number | null;
      discountApplied: number;
    },
  ): Promise<void> {
    await executeWithConnection(
      conn,
      `UPDATE coupons SET usage_count = usage_count + 1 WHERE id = ?`,
      [params.couponId],
    );
    await executeWithConnection(
      conn,
      `INSERT INTO coupon_redemptions (
        coupon_id, order_id, customer_id, user_id, discount_applied, status, redeemed_at
      ) VALUES (?, ?, ?, ?, ?, 'redeemed', UTC_TIMESTAMP())`,
      [
        params.couponId,
        params.orderId,
        params.customerId,
        params.userId,
        params.discountApplied.toFixed(2),
      ],
    );
  }

  async releaseCouponRedemptionForOrder(conn: PoolConnection, orderId: number): Promise<void> {
    const rows = await queryWithConnection<RowDataPacket[]>(
      conn,
      `SELECT id, coupon_id, status FROM coupon_redemptions WHERE order_id = ? AND status IN ('reserved', 'redeemed') FOR UPDATE`,
      [orderId],
    );
    for (const row of rows) {
      await executeWithConnection(
        conn,
        `UPDATE coupon_redemptions SET status = 'released', released_at = UTC_TIMESTAMP() WHERE id = ?`,
        [Number(row.id)],
      );
      await executeWithConnection(
        conn,
        `UPDATE coupons SET usage_count = GREATEST(0, usage_count - 1) WHERE id = ?`,
        [Number(row.coupon_id)],
      );
    }
  }

  async listCoupons(params: {
    q: string;
    status: 'all' | 'active' | 'inactive' | 'archived';
    page: number;
    limit: number;
  }): Promise<{ items: CouponRecord[]; total: number }> {
    const where: string[] = [];
    const args: (string | number)[] = [];

    if (params.q) {
      where.push('(code LIKE ? OR description LIKE ?)');
      const pat = `%${params.q}%`;
      args.push(pat, pat);
    }
    if (params.status === 'active') {
      where.push('is_active = 1 AND is_archived = 0');
    } else if (params.status === 'inactive') {
      where.push('is_active = 0 AND is_archived = 0');
    } else if (params.status === 'archived') {
      where.push('is_archived = 1');
    }

    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const countRows = await queryRows<RowDataPacket[]>(
      `SELECT COUNT(*) AS cnt FROM coupons ${whereSql}`,
      args,
    );
    const total = Number(countRows[0]?.cnt ?? 0);
    const offset = (params.page - 1) * params.limit;

    const rows = await queryRows<CouponRow[]>(
      `SELECT * FROM coupons ${whereSql} ORDER BY id DESC LIMIT ? OFFSET ?`,
      [...args, params.limit, offset],
    );

    return { items: rows.map(mapCouponRow), total };
  }

  async createCoupon(input: {
    code: string;
    description?: string | null;
    scope: 'all_orders' | 'product' | 'category' | 'customer_group';
    applicableProductIds: number[];
    applicableCategoryIds: number[];
    applicableGroupIds: number[];
    discountType: 'percentage' | 'fixed_amount';
    discountValue: number;
    minOrderAmount: number;
    maxDiscountAmount?: number | null;
    usageLimit?: number | null;
    perCustomerLimit?: number | null;
    stackMode: 'stackable' | 'exclusive';
    startsAt?: string | null;
    expiresAt?: string | null;
    isActive: boolean;
    createdBy: number;
  }): Promise<number> {
    const res = await executeStatement(
      `INSERT INTO coupons (
        code, description, scope, applicable_product_ids_json, applicable_category_ids_json,
        applicable_group_ids_json, discount_type, discount_value, min_order_amount,
        max_discount_amount, usage_limit, per_customer_limit, stack_mode,
        starts_at, expires_at, is_active, is_archived, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
      [
        input.code.trim().toUpperCase(),
        input.description ?? null,
        input.scope,
        JSON.stringify(input.applicableProductIds ?? []),
        JSON.stringify(input.applicableCategoryIds ?? []),
        JSON.stringify(input.applicableGroupIds ?? []),
        input.discountType,
        input.discountValue.toFixed(2),
        input.minOrderAmount.toFixed(2),
        input.maxDiscountAmount !== undefined && input.maxDiscountAmount !== null
          ? input.maxDiscountAmount.toFixed(2)
          : null,
        input.usageLimit ?? null,
        input.perCustomerLimit ?? null,
        input.stackMode,
        input.startsAt ? new Date(input.startsAt) : null,
        input.expiresAt ? new Date(input.expiresAt) : null,
        input.isActive ? 1 : 0,
        input.createdBy,
      ],
    );
    return Number(res.insertId);
  }

  async updateCoupon(
    id: number,
    patch: Partial<{
      description: string | null;
      scope: 'all_orders' | 'product' | 'category' | 'customer_group';
      applicableProductIds: number[];
      applicableCategoryIds: number[];
      applicableGroupIds: number[];
      discountType: 'percentage' | 'fixed_amount';
      discountValue: number;
      minOrderAmount: number;
      maxDiscountAmount: number | null;
      usageLimit: number | null;
      perCustomerLimit: number | null;
      stackMode: 'stackable' | 'exclusive';
      startsAt: string | null;
      expiresAt: string | null;
      isActive: boolean;
      isArchived: boolean;
    }>,
  ): Promise<void> {
    const sets: string[] = [];
    const params: (string | number | Date | null)[] = [];

    if (patch.description !== undefined) {
      sets.push('description = ?');
      params.push(patch.description);
    }
    if (patch.scope !== undefined) {
      sets.push('scope = ?');
      params.push(patch.scope);
    }
    if (patch.applicableProductIds !== undefined) {
      sets.push('applicable_product_ids_json = ?');
      params.push(JSON.stringify(patch.applicableProductIds));
    }
    if (patch.applicableCategoryIds !== undefined) {
      sets.push('applicable_category_ids_json = ?');
      params.push(JSON.stringify(patch.applicableCategoryIds));
    }
    if (patch.applicableGroupIds !== undefined) {
      sets.push('applicable_group_ids_json = ?');
      params.push(JSON.stringify(patch.applicableGroupIds));
    }
    if (patch.discountType !== undefined) {
      sets.push('discount_type = ?');
      params.push(patch.discountType);
    }
    if (patch.discountValue !== undefined) {
      sets.push('discount_value = ?');
      params.push(patch.discountValue.toFixed(2));
    }
    if (patch.minOrderAmount !== undefined) {
      sets.push('min_order_amount = ?');
      params.push(patch.minOrderAmount.toFixed(2));
    }
    if (patch.maxDiscountAmount !== undefined) {
      sets.push('max_discount_amount = ?');
      params.push(
        patch.maxDiscountAmount !== null ? patch.maxDiscountAmount.toFixed(2) : null,
      );
    }
    if (patch.usageLimit !== undefined) {
      sets.push('usage_limit = ?');
      params.push(patch.usageLimit);
    }
    if (patch.perCustomerLimit !== undefined) {
      sets.push('per_customer_limit = ?');
      params.push(patch.perCustomerLimit);
    }
    if (patch.stackMode !== undefined) {
      sets.push('stack_mode = ?');
      params.push(patch.stackMode);
    }
    if (patch.startsAt !== undefined) {
      sets.push('starts_at = ?');
      params.push(patch.startsAt ? new Date(patch.startsAt) : null);
    }
    if (patch.expiresAt !== undefined) {
      sets.push('expires_at = ?');
      params.push(patch.expiresAt ? new Date(patch.expiresAt) : null);
    }
    if (patch.isActive !== undefined) {
      sets.push('is_active = ?');
      params.push(patch.isActive ? 1 : 0);
    }
    if (patch.isArchived !== undefined) {
      sets.push('is_archived = ?');
      params.push(patch.isArchived ? 1 : 0);
    }

    if (sets.length === 0) return;
    await executeStatement(`UPDATE coupons SET ${sets.join(', ')} WHERE id = ?`, [...params, id]);
  }

  async listRedemptions(couponId?: number): Promise<CouponRedemptionRecord[]> {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT cr.*, c.code AS coupon_code, o.order_number, cust.display_name AS customer_name
       FROM coupon_redemptions cr
       INNER JOIN coupons c ON c.id = cr.coupon_id
       INNER JOIN orders o ON o.id = cr.order_id
       LEFT JOIN customers cust ON cust.id = cr.customer_id
       ${couponId ? 'WHERE cr.coupon_id = ?' : ''}
       ORDER BY cr.id DESC
       LIMIT 100`,
      couponId ? [couponId] : [],
    );

    return rows.map((row) => ({
      id: Number(row.id),
      couponId: Number(row.coupon_id),
      couponCode: String(row.coupon_code),
      orderId: Number(row.order_id),
      orderNumber: String(row.order_number),
      customerId: row.customer_id ? Number(row.customer_id) : null,
      customerName: row.customer_name ? String(row.customer_name) : null,
      discountApplied: Number(row.discount_applied),
      status: row.status as 'reserved' | 'redeemed' | 'released',
      redeemedAt: toIsoNullable(row.redeemed_at) ?? new Date().toISOString(),
      releasedAt: toIsoNullable(row.released_at),
    }));
  }
}

export const couponsRepository = new CouponsRepository();
