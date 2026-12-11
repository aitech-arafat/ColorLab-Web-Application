import { z } from 'zod';
import { ALL_ORDER_STATUSES } from './orders.workflow.js';

export const orderStatusFilterSchema = z.object({
  status: z.string().trim().max(48).optional().default('all'),
  channel: z.string().trim().max(32).optional().default('all'),
  source: z.string().trim().max(32).optional().default('all'),
  paymentStatus: z.string().trim().max(32).optional().default('all'),
  q: z.string().trim().max(100).optional().default(''),
  dateFrom: z.string().trim().max(32).optional(),
  dateTo: z.string().trim().max(32).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const updateOrderStatusSchema = z.object({
  statusKey: z.enum(ALL_ORDER_STATUSES),
  notes: z.string().trim().max(500).optional().nullable(),
  isCustomerVisible: z.boolean().optional().default(true),
  forceOverride: z.boolean().optional().default(false),
});

export const addOrderNoteSchema = z.object({
  noteType: z.enum(['internal', 'customer_visible']).default('internal'),
  noteText: z.string().trim().min(2).max(2000),
});

export const addOrderAdjustmentSchema = z.object({
  adjustmentType: z.enum(['surcharge', 'discount', 'correction']),
  amount: z.coerce.number().finite().refine((val) => val !== 0, {
    message: 'Adjustment amount cannot be zero.',
  }),
  reason: z.string().trim().min(4).max(500),
});

export const assignOrderStaffSchema = z.object({
  salesExecutiveId: z.coerce.number().int().positive().nullable(),
});

export const customerCancelRequestSchema = z.object({
  reason: z.string().trim().min(5).max(500),
});

export const reviewCancellationSchema = z.object({
  decision: z.enum(['approved', 'rejected']),
  decisionNote: z.string().trim().min(3).max(500),
  refundRequired: z.boolean().optional().default(false),
});

const manualOrderAddressSchema = z.object({
  label: z.string().trim().max(80).optional().default('Customer Address'),
  recipientName: z.string().trim().min(2).max(150),
  recipientPhone: z.string().trim().min(6).max(30),
  alternativePhone: z.string().trim().max(30).optional().nullable(),
  companyName: z.string().trim().max(191).optional().nullable(),
  addressLine1: z.string().trim().min(5).max(255),
  addressLine2: z.string().trim().max(255).optional().nullable(),
  division: z.string().trim().max(80).optional().nullable(),
  district: z.string().trim().min(2).max(100),
  upazilaThana: z.string().trim().max(120).optional().nullable(),
  postalCode: z.string().trim().max(20).optional().nullable(),
  deliveryInstructions: z.string().trim().max(500).optional().nullable(),
});

export const createManualOrderSchema = z.object({
  customerId: z.coerce.number().int().positive().optional(),
  customerName: z.string().trim().min(2).max(160),
  customerPhone: z.string().trim().min(6).max(30),
  customerEmail: z.string().trim().email().max(191).optional().nullable().or(z.literal('')),
  companyName: z.string().trim().max(191).optional().nullable(),
  orderChannel: z
    .enum(['website', 'walk_in', 'telephone', 'whatsapp', 'corporate', 'institutional'])
    .default('walk_in'),
  deliveryMethodId: z.coerce.number().int().positive().nullable().optional(),
  deliveryZoneId: z.coerce.number().int().positive().nullable().optional(),
  paymentMethodId: z.coerce.number().int().positive().nullable().optional(),
  deliveryCharge: z.coerce.number().min(0).optional(),
  expectedDeliveryDate: z.string().trim().max(24).optional().nullable(),
  customerNotes: z.string().trim().max(1500).optional().nullable(),
  skipApprovalPending: z.boolean().optional().default(true),
  billingAddress: manualOrderAddressSchema.optional(),
  shippingAddress: manualOrderAddressSchema,
  items: z
    .array(
      z.object({
        productId: z.coerce.number().int().positive().nullable().optional(),
        productTitle: z.string().trim().min(2).max(180).optional(),
        quantity: z.coerce.number().int().min(1).max(1_000_000),
        width: z.coerce.number().positive().max(1000).optional().nullable(),
        height: z.coerce.number().positive().max(1000).optional().nullable(),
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
        manualUnitPrice: z.coerce.number().min(0).optional().nullable(),
        notes: z.string().trim().max(500).optional().nullable(),
      }),
    )
    .min(1),
});
