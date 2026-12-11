import { z } from 'zod';

export const customerAddressSchema = z.object({
  addressType: z.enum(['billing', 'shipping', 'both']).default('both'),
  label: z.string().trim().min(2).max(80).default('Primary Address'),
  recipientName: z.string().trim().min(2).max(150),
  recipientPhone: z.string().trim().min(6).max(30),
  alternativePhone: z.string().trim().max(30).optional().nullable(),
  companyName: z.string().trim().max(191).optional().nullable(),
  addressLine1: z.string().trim().min(5).max(255),
  addressLine2: z.string().trim().max(255).optional().nullable(),
  division: z.string().trim().min(2).max(80),
  district: z.string().trim().min(2).max(100),
  upazilaThana: z.string().trim().min(2).max(120),
  postalCode: z.string().trim().max(20).optional().nullable(),
  deliveryInstructions: z.string().trim().max(500).optional().nullable(),
  isDefaultBilling: z.boolean().optional().default(false),
  isDefaultDelivery: z.boolean().optional().default(false),
});

export const updateCustomerAddressSchema = customerAddressSchema.partial();

export const checkoutPreviewSchema = z.object({
  deliveryMethodId: z.coerce.number().int().positive().nullable().optional(),
  deliveryZoneId: z.coerce.number().int().positive().nullable().optional(),
  paymentMethodId: z.coerce.number().int().positive().nullable().optional(),
});

const addressSnapshotSchema = z.object({
  label: z.string().trim().max(80).optional(),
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
  saveAddress: z.boolean().optional().default(false),
});

export const placeOrderSchema = z.object({
  idempotencyKey: z.string().trim().min(8).max(128).optional(),
  customerName: z.string().trim().min(2).max(160).optional(),
  customerPhone: z.string().trim().min(6).max(30).optional(),
  customerEmail: z.string().trim().email().max(191).optional().nullable().or(z.literal('')),
  deliveryMethodId: z.coerce.number().int().positive(),
  deliveryZoneId: z.coerce.number().int().positive().nullable().optional(),
  paymentMethodId: z.coerce.number().int().positive(),
  shippingAddressId: z.coerce.number().int().positive().nullable().optional(),
  billingAddressId: z.coerce.number().int().positive().nullable().optional(),
  sameAsShipping: z.boolean().optional().default(true),
  shippingAddress: addressSnapshotSchema.optional(),
  billingAddress: addressSnapshotSchema.optional(),
  customerNotes: z.string().trim().max(1500).optional().nullable(),
  termsAccepted: z.literal(true, {
    error: 'Please accept ColorLab Printers order & printing terms before placing your order.',
  }),
});
