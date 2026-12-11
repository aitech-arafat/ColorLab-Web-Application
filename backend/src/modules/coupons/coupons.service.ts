import { AppError } from '../../errors/AppError.js';
import { executeStatement } from '../../config/database.js';
import type { AuthContextData } from '../auth/auth.types.js';
import { couponsRepository } from './coupons.repository.js';

export class CouponsService {
  async listAdmin(params: {
    q: string;
    status: 'all' | 'active' | 'inactive' | 'archived';
    page: number;
    limit: number;
  }) {
    return couponsRepository.listCoupons(params);
  }

  async getById(id: number) {
    const coupon = await couponsRepository.findById(id);
    if (!coupon) {
      throw new AppError('Coupon not found.', 404, 'COUPON_NOT_FOUND');
    }
    const redemptions = await couponsRepository.listRedemptions(id);
    return { coupon, redemptions };
  }

  async create(actor: AuthContextData, input: Parameters<typeof couponsRepository.createCoupon>[0], meta: { ipAddress: string; userAgent: string }) {
    const existing = await couponsRepository.findByCode(input.code);
    if (existing) {
      throw new AppError('A coupon with this code already exists.', 409, 'DUPLICATE_COUPON_CODE');
    }
    const id = await couponsRepository.createCoupon({ ...input, createdBy: actor.user.id });
    const created = await couponsRepository.findById(id);

    await executeStatement(
      `INSERT INTO system_audit_logs (
        actor_user_id, module_key, action_type, entity_type, entity_id,
        summary, new_values_json, ip_address, user_agent
      ) VALUES (?, 'shopping_cart', 'COUPON_CREATED', 'coupons', ?, ?, ?, ?, ?)`,
      [
        actor.user.id,
        String(id),
        `Created coupon ${input.code.toUpperCase()}`,
        JSON.stringify({ code: input.code.toUpperCase(), discountType: input.discountType, discountValue: input.discountValue }),
        meta.ipAddress,
        meta.userAgent.slice(0, 500),
      ],
    ).catch(() => undefined);

    return created;
  }

  async update(
    actor: AuthContextData,
    id: number,
    patch: Parameters<typeof couponsRepository.updateCoupon>[1],
    meta: { ipAddress: string; userAgent: string },
  ) {
    const existing = await couponsRepository.findById(id);
    if (!existing) {
      throw new AppError('Coupon not found.', 404, 'COUPON_NOT_FOUND');
    }
    await couponsRepository.updateCoupon(id, patch);
    const updated = await couponsRepository.findById(id);

    await executeStatement(
      `INSERT INTO system_audit_logs (
        actor_user_id, module_key, action_type, entity_type, entity_id,
        summary, old_values_json, new_values_json, ip_address, user_agent
      ) VALUES (?, 'shopping_cart', 'COUPON_UPDATED', 'coupons', ?, ?, ?, ?, ?, ?)`,
      [
        actor.user.id,
        String(id),
        `Updated coupon ${existing.code}`,
        JSON.stringify({ isActive: existing.isActive, isArchived: existing.isArchived }),
        JSON.stringify(patch),
        meta.ipAddress,
        meta.userAgent.slice(0, 500),
      ],
    ).catch(() => undefined);

    return updated;
  }

  async listRedemptions(couponId?: number) {
    return couponsRepository.listRedemptions(couponId);
  }
}

export const couponsService = new CouponsService();
