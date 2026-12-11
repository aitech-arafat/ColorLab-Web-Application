import { z } from 'zod';

export const inquiryListQuerySchema = z.object({
  status: z
    .enum(['all', 'new', 'contacted', 'qualified', 'quoted', 'won', 'lost', 'closed'])
    .optional()
    .default('all'),
  assignedSalesExecutiveId: z.coerce.number().int().positive().optional(),
  q: z.string().trim().max(120).optional().default(''),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
});

export const createInquirySchema = z.object({
  customerId: z.coerce.number().int().positive().optional().nullable(),
  prospectName: z.string().trim().min(2).max(160),
  prospectPhone: z.string().trim().min(10).max(25),
  prospectEmail: z.string().trim().email().max(191).optional().nullable().or(z.literal('')),
  companyName: z.string().trim().max(191).optional().nullable(),
  inquirySource: z
    .enum([
      'website_contact',
      'telephone',
      'whatsapp',
      'walk_in',
      'email',
      'referral',
      'existing_customer',
    ])
    .default('telephone'),
  subject: z.string().trim().min(3).max(200),
  printingRequirements: z.string().trim().min(3).max(5000),
  categoryId: z.coerce.number().int().positive().optional().nullable(),
  estimatedQuantity: z.coerce.number().int().positive().max(10_000_000).optional().nullable(),
  expectedCompletionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  assignedSalesExecutiveId: z.coerce.number().int().positive().optional().nullable(),
  followUpDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
});

export const updateInquirySchema = z.object({
  customerId: z.coerce.number().int().positive().optional().nullable(),
  status: z.enum(['new', 'contacted', 'qualified', 'quoted', 'won', 'lost', 'closed']).optional(),
  assignedSalesExecutiveId: z.coerce.number().int().positive().optional().nullable(),
  followUpDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  subject: z.string().trim().min(3).max(200).optional(),
  printingRequirements: z.string().trim().min(3).max(5000).optional(),
});

export const createCommunicationSchema = z.object({
  inquiryId: z.coerce.number().int().positive().optional().nullable(),
  quoteId: z.coerce.number().int().positive().optional().nullable(),
  orderId: z.coerce.number().int().positive().optional().nullable(),
  channel: z
    .enum([
      'telephone',
      'in_person',
      'email',
      'whatsapp',
      'website_inquiry',
      'quotation_discussion',
      'order_update',
      'artwork_discussion',
      'follow_up',
    ])
    .default('telephone'),
  direction: z.enum(['inbound', 'outbound', 'internal_summary']).default('outbound'),
  subject: z.string().trim().min(2).max(200),
  summary: z.string().trim().min(3).max(4000),
  communicationAt: z.string().datetime().optional(),
  followUpRequired: z.boolean().optional().default(false),
  nextFollowUpAt: z.string().datetime().optional().nullable(),
});

export const followUpListQuerySchema = z.object({
  status: z.enum(['all', 'pending', 'completed', 'cancelled']).optional().default('pending'),
  overdueOnly: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  assignedStaffId: z.coerce.number().int().positive().optional(),
  customerId: z.coerce.number().int().positive().optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(25),
});

export const createFollowUpSchema = z.object({
  customerId: z.coerce.number().int().positive(),
  inquiryId: z.coerce.number().int().positive().optional().nullable(),
  quoteId: z.coerce.number().int().positive().optional().nullable(),
  orderId: z.coerce.number().int().positive().optional().nullable(),
  assignedStaffId: z.coerce.number().int().positive().optional(),
  title: z.string().trim().min(2).max(200),
  followUpDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  followUpTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).optional().nullable(),
  priority: z.enum(['low', 'normal', 'high', 'urgent']).default('normal'),
  instructions: z.string().trim().max(2000).optional().nullable(),
});

export const completeFollowUpSchema = z.object({
  completionNotes: z.string().trim().min(2).max(2000),
});

export const customerDocumentMetaSchema = z.object({
  documentCategory: z
    .enum([
      'purchase_order',
      'business_registration',
      'customer_agreement',
      'pricing_agreement',
      'tax_registration',
      'printing_requirement',
      'other',
    ])
    .default('other'),
  title: z.string().trim().min(2).max(180),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const serviceIssueListQuerySchema = z.object({
  status: z
    .enum(['all', 'open', 'in_progress', 'awaiting_customer', 'resolved', 'closed'])
    .optional()
    .default('all'),
  priority: z.enum(['all', 'low', 'normal', 'high', 'urgent']).optional().default('all'),
  customerId: z.coerce.number().int().positive().optional(),
  q: z.string().trim().max(120).optional().default(''),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
});

export const createServiceIssueSchema = z.object({
  customerId: z.coerce.number().int().positive(),
  orderId: z.coerce.number().int().positive().optional().nullable(),
  category: z
    .enum([
      'order_inquiry',
      'printing_quality',
      'artwork_concern',
      'delivery_concern',
      'payment_inquiry',
      'quotation_inquiry',
      'product_specification',
      'other',
    ])
    .default('order_inquiry'),
  subject: z.string().trim().min(3).max(200),
  description: z.string().trim().min(5).max(5000),
  priority: z.enum(['low', 'normal', 'high', 'urgent']).default('normal'),
  assignedStaffId: z.coerce.number().int().positive().optional().nullable(),
});

export const updateServiceIssueSchema = z.object({
  status: z.enum(['open', 'in_progress', 'awaiting_customer', 'resolved', 'closed']).optional(),
  priority: z.enum(['low', 'normal', 'high', 'urgent']).optional(),
  assignedStaffId: z.coerce.number().int().positive().optional().nullable(),
  resolutionNotes: z.string().trim().max(4000).optional().nullable(),
});

export const resolveServiceIssueSchema = z.object({
  resolutionNotes: z.string().trim().min(5).max(4000),
  status: z.enum(['resolved', 'closed']).optional().default('resolved'),
});

export const customerPortalProfileUpdateSchema = z.object({
  displayName: z.string().trim().min(2).max(160).optional(),
  companyName: z.string().trim().max(191).optional().nullable(),
  contactPerson: z.string().trim().max(150).optional().nullable(),
  phone: z.string().trim().min(10).max(25).optional(),
  alternatePhone: z.string().trim().max(30).optional().nullable(),
  whatsappNumber: z.string().trim().max(30).optional().nullable(),
  preferredLanguage: z.enum(['en', 'bn']).optional(),
  preferredChannel: z.enum(['phone', 'whatsapp', 'email', 'in_person', 'portal']).optional(),
  taxBinTin: z.string().trim().max(64).optional().nullable(),
});
