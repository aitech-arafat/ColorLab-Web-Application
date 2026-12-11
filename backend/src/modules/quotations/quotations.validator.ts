import { z } from 'zod';
import { QUOTATION_STATUSES } from './quotations.workflow.js';

export const submitPublicQuotationSchema = z.object({
  contactName: z.string().trim().min(2).max(150),
  contactPhone: z.string().trim().min(6).max(30),
  contactEmail: z.string().trim().email().max(191).optional().nullable().or(z.literal('')),
  companyName: z.string().trim().max(191).optional().nullable(),
  categoryId: z.coerce.number().int().positive().optional().nullable(),
  productId: z.coerce.number().int().positive().optional().nullable(),
  itemTitle: z.string().trim().min(2).max(180),
  quantity: z.coerce.number().int().min(1).max(10_000_000),
  width: z.coerce.number().positive().max(2000).optional().nullable(),
  height: z.coerce.number().positive().max(2000).optional().nullable(),
  dimensionUnit: z.enum(['mm', 'cm', 'in', 'ft', 'm']).optional().default('in'),
  paperStock: z.string().trim().max(150).optional().nullable(),
  finishingSummary: z.string().trim().max(300).optional().nullable(),
  deliveryLocation: z.string().trim().max(200).optional().nullable(),
  expectedTimeline: z.string().trim().max(120).optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
  specifications: z
    .record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.array(z.string())]))
    .optional()
    .default({}),
});

export const quotationFilterSchema = z.object({
  status: z.string().trim().max(32).optional().default('all'),
  q: z.string().trim().max(100).optional().default(''),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const adminQuoteItemInputSchema = z.object({
  productId: z.coerce.number().int().positive().nullable().optional(),
  itemTitle: z.string().trim().min(2).max(180),
  quantity: z.coerce.number().int().min(1).max(10_000_000),
  widthInch: z.coerce.number().positive().max(2000).optional().nullable(),
  heightInch: z.coerce.number().positive().max(2000).optional().nullable(),
  dimensionUnit: z.enum(['mm', 'cm', 'in', 'ft', 'm']).optional().default('in'),
  pageCount: z.coerce.number().int().positive().optional().nullable(),
  sideMode: z.enum(['single_side', 'double_side']).optional().default('double_side'),
  colorMode: z
    .enum(['black_white', 'single_color', 'two_color', 'full_color_cmyk'])
    .optional()
    .default('full_color_cmyk'),
  paperTypeId: z.coerce.number().int().positive().optional().nullable(),
  gsm: z.coerce.number().int().positive().optional().nullable(),
  finishingOptionCodes: z.array(z.string().trim().max(64)).optional().default([]),
  isUrgent: z.boolean().optional().default(false),
  includeDesignService: z.boolean().optional().default(false),
  selections: z
    .record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.array(z.string())]))
    .optional()
    .default({}),
  useDynamicPricing: z.boolean().optional().default(false),
  unitPrice: z.coerce.number().min(0).optional(),
  discountAmount: z.coerce.number().min(0).optional().default(0),
  taxAmount: z.coerce.number().min(0).optional().default(0),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const adminCreateQuoteSchema = z.object({
  customerId: z.coerce.number().int().positive().optional().nullable(),
  contactName: z.string().trim().min(2).max(150),
  contactPhone: z.string().trim().min(6).max(30),
  contactEmail: z.string().trim().email().max(191).optional().nullable().or(z.literal('')),
  companyName: z.string().trim().max(191).optional().nullable(),
  categoryId: z.coerce.number().int().positive().optional().nullable(),
  productId: z.coerce.number().int().positive().optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
  items: z.array(adminQuoteItemInputSchema).min(1),
});

export const adminUpdateQuoteSchema = z.object({
  status: z.enum(QUOTATION_STATUSES).optional(),
  assignedTo: z.coerce.number().int().positive().nullable().optional(),
  validUntil: z.string().trim().max(24).optional().nullable(),
  deliveryMethodId: z.coerce.number().int().positive().nullable().optional(),
  deliveryZoneId: z.coerce.number().int().positive().nullable().optional(),
  deliveryCharge: z.coerce.number().min(0).optional().default(0),
  discountAmount: z.coerce.number().min(0).optional().default(0),
  requiredAdvanceAmount: z.coerce.number().min(0).optional().default(0),
  paymentTerms: z.string().trim().max(500).optional().nullable(),
  termsText: z.string().trim().max(3000).optional().nullable(),
  revisionNotes: z.string().trim().max(2000).optional().nullable(),
  changeSummary: z.string().trim().max(500).optional().nullable(),
  publishVersion: z.boolean().optional().default(false),
  items: z.array(adminQuoteItemInputSchema).min(1),
});

export const customerQuoteDecisionSchema = z.object({
  decision: z.enum(['accept', 'reject', 'request_revision']),
  note: z.string().trim().max(500).optional().nullable(),
});

export const convertQuoteToOrderSchema = z.object({
  deliveryMethodId: z.coerce.number().int().positive().optional().nullable(),
  deliveryZoneId: z.coerce.number().int().positive().optional().nullable(),
  paymentMethodId: z.coerce.number().int().positive().optional().nullable(),
  shippingAddressId: z.coerce.number().int().positive().optional().nullable(),
  shippingAddress: z
    .object({
      recipientName: z.string().trim().min(2).max(150),
      recipientPhone: z.string().trim().min(6).max(30),
      addressLine1: z.string().trim().min(5).max(255),
      addressLine2: z.string().trim().max(255).optional().nullable(),
      division: z.string().trim().max(80).optional().nullable(),
      district: z.string().trim().min(2).max(100),
      upazilaThana: z.string().trim().max(120).optional().nullable(),
      postalCode: z.string().trim().max(20).optional().nullable(),
    })
    .optional(),
  customerNotes: z.string().trim().max(1500).optional().nullable(),
});
