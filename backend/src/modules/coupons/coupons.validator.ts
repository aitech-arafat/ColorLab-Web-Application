import { z } from 'zod';

const nullablePositiveIntArray = z.array(z.coerce.number().int().positive()).optional().default([]);

const couponBaseSchema = z.object({
  code: z
    .string()
    .trim()
    .min(3)
    .max(64)
    .regex(/^[A-Za-z0-9_-]+$/, 'Coupon code may contain letters, numbers, hyphens, and underscores only.'),
  description: z.string().trim().max(255).nullable().optional(),
  scope: z.enum(['all_orders', 'product', 'category', 'customer_group']).default('all_orders'),
  applicableProductIds: nullablePositiveIntArray,
  applicableCategoryIds: nullablePositiveIntArray,
  applicableGroupIds: nullablePositiveIntArray,
  discountType: z.enum(['percentage', 'fixed_amount']),
  discountValue: z.coerce.number().positive(),
  minOrderAmount: z.coerce.number().min(0).default(0),
  maxDiscountAmount: z.coerce.number().positive().nullable().optional(),
  usageLimit: z.coerce.number().int().positive().nullable().optional(),
  perCustomerLimit: z.coerce.number().int().positive().nullable().optional(),
  stackMode: z.enum(['stackable', 'exclusive']).default('exclusive'),
  startsAt: z.string().datetime({ offset: true }).or(z.string().min(10)).nullable().optional(),
  expiresAt: z.string().datetime({ offset: true }).or(z.string().min(10)).nullable().optional(),
  isActive: z.boolean().optional().default(true),
});

export const createCouponSchema = couponBaseSchema.refine(
  (data) => !(data.discountType === 'percentage' && data.discountValue > 100),
  { message: 'Percentage coupon value cannot exceed 100%.', path: ['discountValue'] },
);

export const updateCouponSchema = couponBaseSchema
  .omit({ code: true })
  .partial()
  .extend({
    isArchived: z.boolean().optional(),
  })
  .refine(
    (data) => !(data.discountType === 'percentage' && (data.discountValue ?? 0) > 100),
    { message: 'Percentage coupon value cannot exceed 100%.', path: ['discountValue'] },
  );

export const listCouponsQuerySchema = z.object({
  q: z.string().trim().max(80).optional().default(''),
  status: z.enum(['all', 'active', 'inactive', 'archived']).optional().default('all'),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
});
