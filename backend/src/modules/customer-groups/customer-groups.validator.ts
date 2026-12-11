import { z } from 'zod';

export const customerGroupCreateSchema = z.object({
  groupCode: z
    .string()
    .trim()
    .min(2)
    .max(50)
    .regex(/^[a-z0-9_-]+$/i),
  nameEn: z.string().trim().min(2).max(100),
  nameBn: z.string().trim().min(2).max(100),
  description: z.string().trim().max(500).optional().nullable(),
  defaultDiscountPercent: z.coerce.number().min(0).max(50).default(0),
  pricingEligibility: z.boolean().default(true),
  discountEligibility: z.boolean().default(true),
  paymentTermType: z
    .enum([
      'advance_required',
      'full_payment_required',
      'partial_advance',
      'payment_on_delivery',
      'approved_credit',
    ])
    .default('advance_required'),
  paymentDueDays: z.coerce.number().int().min(0).max(365).default(0),
  notes: z.string().trim().max(500).optional().nullable(),
  isActive: z.boolean().default(true),
});

export const customerGroupUpdateSchema = customerGroupCreateSchema.partial();

export const groupSpecialPricingSchema = z.object({
  productId: z.coerce.number().int().positive().optional().nullable(),
  categoryId: z.coerce.number().int().positive().optional().nullable(),
  arrangementType: z
    .enum(['contract_discount', 'special_quote_terms', 'group_pricing', 'rate_eligibility'])
    .default('group_pricing'),
  title: z.string().trim().min(2).max(180),
  discountPercent: z.coerce.number().min(0).max(50).default(0),
  specialTerms: z.string().trim().max(500).optional().nullable(),
  effectiveFrom: z.string().datetime().optional(),
  effectiveTo: z.string().datetime().optional().nullable(),
  isActive: z.boolean().optional().default(true),
});
