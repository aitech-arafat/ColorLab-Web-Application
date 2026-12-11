import { z } from 'zod';

const bdPhoneSchema = z
  .string()
  .trim()
  .min(10)
  .max(25);

export const customerDirectoryQuerySchema = z.object({
  q: z.string().trim().max(120).optional().default(''),
  customerType: z.enum(['all', 'individual', 'business']).optional().default('all'),
  classificationId: z.coerce.number().int().positive().optional(),
  customerGroupId: z.coerce.number().int().positive().optional(),
  status: z
    .enum(['all', 'active', 'inactive', 'restricted', 'blocked', 'archived'])
    .optional()
    .default('all'),
  assignedSalesExecutiveId: z.coerce.number().int().positive().optional(),
  regFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  regTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  sortBy: z
    .enum(['created_at', 'display_name', 'customer_code', 'orders_count', 'last_order_at'])
    .optional()
    .default('created_at'),
  sortDir: z.enum(['asc', 'desc']).optional().default('desc'),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
});

export const duplicateCheckSchema = z.object({
  phone: z.string().trim().max(30).optional().nullable(),
  whatsappNumber: z.string().trim().max(30).optional().nullable(),
  email: z.string().trim().email().max(191).optional().nullable().or(z.literal('')),
  companyName: z.string().trim().max(191).optional().nullable(),
  displayName: z.string().trim().max(160).optional().nullable(),
  excludeCustomerId: z.coerce.number().int().positive().optional(),
});

export const createCustomerSchema = z.object({
  customerType: z.enum(['individual', 'business']).default('individual'),
  classificationId: z.coerce.number().int().positive().optional().nullable(),
  customerGroupId: z.coerce.number().int().positive().optional().nullable(),
  displayName: z.string().trim().min(2).max(160),
  companyName: z.string().trim().max(191).optional().nullable(),
  contactPerson: z.string().trim().max(150).optional().nullable(),
  department: z.string().trim().max(120).optional().nullable(),
  designation: z.string().trim().max(120).optional().nullable(),
  customerSource: z
    .enum([
      'website',
      'walk_in',
      'telephone',
      'whatsapp',
      'email',
      'referral',
      'corporate',
      'institutional',
      'admin_manual',
    ])
    .optional()
    .default('admin_manual'),
  assignedSalesExecutiveId: z.coerce.number().int().positive().optional().nullable(),
  phone: bdPhoneSchema,
  alternatePhone: z.string().trim().max(30).optional().nullable(),
  whatsappNumber: z.string().trim().max(30).optional().nullable(),
  email: z.string().trim().email().max(191).optional().nullable().or(z.literal('')),
  preferredLanguage: z.enum(['en', 'bn']).optional().default('en'),
  preferredChannel: z
    .enum(['phone', 'whatsapp', 'email', 'in_person', 'portal'])
    .optional()
    .default('phone'),
  taxBinTin: z.string().trim().max(64).optional().nullable(),
  businessRegistrationNo: z.string().trim().max(100).optional().nullable(),
  requiresPoReference: z.boolean().optional().default(false),
  paymentTermType: z
    .enum([
      'advance_required',
      'full_payment_required',
      'partial_advance',
      'payment_on_delivery',
      'approved_credit',
    ])
    .optional()
    .default('advance_required'),
  paymentDueDays: z.coerce.number().int().min(0).max(365).optional().default(0),
  paymentConditions: z.string().trim().max(500).optional().nullable(),
  printingPreferences: z.record(z.string(), z.unknown()).optional(),
  internalNotesSummary: z.string().trim().max(500).optional().nullable(),
  ignoreDuplicateWarning: z.boolean().optional().default(false),
  address: z
    .object({
      addressType: z.enum(['billing', 'shipping', 'both']).default('both'),
      label: z.string().trim().min(1).max(80).default('Primary'),
      recipientName: z.string().trim().min(2).max(150),
      recipientPhone: bdPhoneSchema,
      addressLine1: z.string().trim().min(3).max(255),
      addressLine2: z.string().trim().max(255).optional().nullable(),
      division: z.string().trim().max(80).optional().nullable(),
      areaThana: z.string().trim().max(120).optional().nullable(),
      district: z.string().trim().min(2).max(100),
      postalCode: z.string().trim().max(20).optional().nullable(),
    })
    .optional()
    .nullable(),
});

export const updateCustomerSchema = z.object({
  customerType: z.enum(['individual', 'business']).optional(),
  classificationId: z.coerce.number().int().positive().optional().nullable(),
  customerGroupId: z.coerce.number().int().positive().optional().nullable(),
  displayName: z.string().trim().min(2).max(160).optional(),
  companyName: z.string().trim().max(191).optional().nullable(),
  contactPerson: z.string().trim().max(150).optional().nullable(),
  department: z.string().trim().max(120).optional().nullable(),
  designation: z.string().trim().max(120).optional().nullable(),
  customerSource: z
    .enum([
      'website',
      'walk_in',
      'telephone',
      'whatsapp',
      'email',
      'referral',
      'corporate',
      'institutional',
      'admin_manual',
    ])
    .optional(),
  phone: bdPhoneSchema.optional(),
  alternatePhone: z.string().trim().max(30).optional().nullable(),
  whatsappNumber: z.string().trim().max(30).optional().nullable(),
  email: z.string().trim().email().max(191).optional().nullable().or(z.literal('')),
  preferredLanguage: z.enum(['en', 'bn']).optional(),
  preferredChannel: z.enum(['phone', 'whatsapp', 'email', 'in_person', 'portal']).optional(),
  taxBinTin: z.string().trim().max(64).optional().nullable(),
  businessRegistrationNo: z.string().trim().max(100).optional().nullable(),
  requiresPoReference: z.boolean().optional(),
  printingPreferences: z.record(z.string(), z.unknown()).optional(),
  internalNotesSummary: z.string().trim().max(500).optional().nullable(),
  status: z.enum(['active', 'inactive', 'restricted', 'blocked']).optional(),
  statusReason: z.string().trim().max(500).optional().nullable(),
});

export const archiveCustomerSchema = z.object({
  reason: z.string().trim().min(3).max(500),
});

export const assignCustomerSchema = z.object({
  salesExecutiveId: z.coerce.number().int().positive().nullable(),
  reason: z.string().trim().max(500).optional().nullable(),
});

export const bulkCustomerActionSchema = z.object({
  customerIds: z.array(z.coerce.number().int().positive()).min(1).max(100),
  action: z.enum(['assign_group', 'assign_sales_executive', 'activate', 'deactivate', 'archive']),
  customerGroupId: z.coerce.number().int().positive().optional().nullable(),
  salesExecutiveId: z.coerce.number().int().positive().optional().nullable(),
  reason: z.string().trim().max(500).optional().nullable(),
});

export const customerContactSchema = z.object({
  contactRole: z
    .enum(['primary', 'billing', 'delivery', 'procurement', 'executive', 'other'])
    .default('other'),
  fullName: z.string().trim().min(2).max(150),
  department: z.string().trim().max(120).optional().nullable(),
  designation: z.string().trim().max(120).optional().nullable(),
  phone: bdPhoneSchema,
  alternatePhone: z.string().trim().max(30).optional().nullable(),
  email: z.string().trim().email().max(191).optional().nullable().or(z.literal('')),
  whatsappNumber: z.string().trim().max(30).optional().nullable(),
  isPrimary: z.boolean().optional().default(false),
  isActive: z.boolean().optional().default(true),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const customerAddressSchema = z.object({
  addressType: z.enum(['billing', 'shipping', 'both']).default('both'),
  label: z.string().trim().min(1).max(80),
  recipientName: z.string().trim().min(2).max(150),
  recipientPhone: bdPhoneSchema,
  addressLine1: z.string().trim().min(3).max(255),
  addressLine2: z.string().trim().max(255).optional().nullable(),
  division: z.string().trim().max(80).optional().nullable(),
  areaThana: z.string().trim().max(120).optional().nullable(),
  district: z.string().trim().min(2).max(100),
  postalCode: z.string().trim().max(20).optional().nullable(),
  isDefault: z.boolean().optional().default(false),
  isDefaultBilling: z.boolean().optional().default(false),
  isDefaultDelivery: z.boolean().optional().default(false),
});

export const customerNoteSchema = z.object({
  noteCategory: z
    .enum([
      'general',
      'sales',
      'communication',
      'printing_preference',
      'internal_service',
      'follow_up',
    ])
    .default('general'),
  noteText: z.string().trim().min(2).max(4000),
  isInternal: z.boolean().optional().default(true),
});

export const customerSpecialPricingSchema = z.object({
  productId: z.coerce.number().int().positive().optional().nullable(),
  categoryId: z.coerce.number().int().positive().optional().nullable(),
  arrangementType: z
    .enum(['contract_discount', 'special_quote_terms', 'group_pricing', 'rate_eligibility'])
    .default('contract_discount'),
  title: z.string().trim().min(2).max(180),
  discountPercent: z.coerce.number().min(0).max(50).default(0),
  specialTerms: z.string().trim().max(500).optional().nullable(),
  effectiveFrom: z.string().datetime().optional(),
  effectiveTo: z.string().datetime().optional().nullable(),
  isActive: z.boolean().optional().default(true),
});

export const paymentTermsSchema = z.object({
  paymentTermType: z.enum([
    'advance_required',
    'full_payment_required',
    'partial_advance',
    'payment_on_delivery',
    'approved_credit',
  ]),
  paymentDueDays: z.coerce.number().int().min(0).max(365).default(0),
  paymentConditions: z.string().trim().max(500).optional().nullable(),
});

export const creditDecisionSchema = z.object({
  creditEligible: z.boolean(),
  creditStatus: z.enum([
    'not_applicable',
    'pending_review',
    'approved',
    'restricted',
    'suspended',
  ]),
  creditLimit: z.coerce.number().min(0).max(100_000_000),
  approvalReference: z.string().trim().max(120).optional().nullable(),
  restrictionReason: z.string().trim().max(500).optional().nullable(),
  manualLedgerAcknowledgement: z.boolean().optional().default(false),
});

export const linkAccountSchema = z.object({
  action: z.enum(['link_existing', 'unlink', 'send_invitation']),
  userId: z.coerce.number().int().positive().optional(),
  email: z.string().trim().email().max(191).optional(),
  verificationMethod: z
    .enum(['verified_email_match', 'verified_phone_match', 'admin_manual_verification', 'portal_invite'])
    .default('admin_manual_verification'),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const classificationCreateSchema = z.object({
  classificationKey: z
    .string()
    .trim()
    .min(2)
    .max(64)
    .regex(/^[a-z0-9_]+$/),
  nameEn: z.string().trim().min(2).max(120),
  nameBn: z.string().trim().min(2).max(120),
  descriptionEn: z.string().trim().max(300).optional().nullable(),
  descriptionBn: z.string().trim().max(300).optional().nullable(),
  baseType: z.enum(['individual', 'business']).default('business'),
  sortOrder: z.coerce.number().int().min(0).max(999).optional().default(50),
  isActive: z.boolean().optional().default(true),
});

export const classificationUpdateSchema = classificationCreateSchema
  .omit({ classificationKey: true })
  .partial();

export const importConfirmSchema = z.object({
  skipDuplicates: z.boolean().optional().default(true),
  rows: z
    .array(
      z.object({
        displayName: z.string().trim().min(2).max(160),
        customerType: z.enum(['individual', 'business']).default('individual'),
        classificationKey: z.string().trim().max(64).optional().nullable(),
        companyName: z.string().trim().max(191).optional().nullable(),
        contactPerson: z.string().trim().max(150).optional().nullable(),
        phone: bdPhoneSchema,
        alternatePhone: z.string().trim().max(30).optional().nullable(),
        whatsappNumber: z.string().trim().max(30).optional().nullable(),
        email: z.string().trim().email().max(191).optional().nullable().or(z.literal('')),
        district: z.string().trim().max(100).optional().nullable(),
        addressLine1: z.string().trim().max(255).optional().nullable(),
        taxBinTin: z.string().trim().max(64).optional().nullable(),
        customerSource: z
          .enum([
            'website',
            'walk_in',
            'telephone',
            'whatsapp',
            'email',
            'referral',
            'corporate',
            'institutional',
            'admin_manual',
          ])
          .default('admin_manual'),
        preferredLanguage: z.enum(['en', 'bn']).default('en'),
        paymentTermType: z
          .enum([
            'advance_required',
            'full_payment_required',
            'partial_advance',
            'payment_on_delivery',
            'approved_credit',
          ])
          .default('advance_required'),
      }),
    )
    .min(1)
    .max(500),
});

export const exportQuerySchema = customerDirectoryQuerySchema
  .omit({ page: true, limit: true })
  .extend({
    columns: z.string().trim().optional(),
  });
