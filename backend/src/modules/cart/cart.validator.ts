import { z } from 'zod';

const selectionValueSchema = z.union([
  z.string().max(250),
  z.number(),
  z.boolean(),
  z.array(z.string().max(120)).max(30),
]);

export const addCartItemSchema = z.object({
  productSlug: z.string().trim().min(1).max(160).optional(),
  productId: z.coerce.number().int().positive().optional(),
  productVariantId: z.coerce.number().int().positive().nullable().optional(),
  quantity: z.coerce.number().int().min(1).max(1_000_000),
  width: z.coerce.number().positive().max(10000).nullable().optional(),
  height: z.coerce.number().positive().max(10000).nullable().optional(),
  dimensionUnit: z.enum(['mm', 'cm', 'in', 'ft', 'm']).optional().default('in'),
  pageCount: z.coerce.number().int().min(1).max(5000).nullable().optional(),
  sideMode: z.enum(['single_side', 'double_side']).optional().default('double_side'),
  colorMode: z
    .enum(['black_white', 'single_color', 'two_color', 'full_color_cmyk'])
    .optional()
    .default('full_color_cmyk'),
  paperTypeId: z.coerce.number().int().positive().nullable().optional(),
  gsm: z.coerce.number().int().min(40).max(1000).nullable().optional(),
  coverPaperTypeId: z.coerce.number().int().positive().nullable().optional(),
  coverGsm: z.coerce.number().int().min(40).max(1000).nullable().optional(),
  finishingOptionIds: z.array(z.coerce.number().int().positive()).max(30).optional().default([]),
  finishingOptionCodes: z.array(z.string().trim().min(1).max(80)).max(30).optional().default([]),
  isUrgent: z.boolean().optional().default(false),
  includeDesignService: z.boolean().optional().default(false),
  artworkChoice: z
    .enum(['customer_upload', 'design_service', 'submit_after_order', 'artwork_reuse'])
    .optional(),
  tempUploadUuids: z.array(z.string().trim().min(10).max(64)).max(10).optional().default([]),
  designBriefNotes: z.string().trim().max(1500).nullable().optional(),
  reusedSourceFileId: z.coerce.number().int().positive().nullable().optional(),
  selections: z.record(z.string(), selectionValueSchema).optional().default({}),
  notes: z.string().trim().max(500).nullable().optional(),
});

export const updateCartItemSchema = addCartItemSchema
  .omit({ productSlug: true, productId: true })
  .partial()
  .extend({
    quantity: z.coerce.number().int().min(1).max(1_000_000).optional(),
  });

export const applyCouponSchema = z.object({
  code: z.string().trim().min(2).max(64),
});
