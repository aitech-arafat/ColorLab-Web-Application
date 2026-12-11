import { z } from 'zod';
import { ARTWORK_STAGE_KEYS } from './artwork.types.js';

export const ARTWORK_COMPONENT_ENUM = z.enum([
  'front_side',
  'back_side',
  'book_cover',
  'inner_pages',
  'packaging_dieline',
  'reference_image',
  'logo_asset',
  'print_ready_file',
  'mockup',
  'separation_ref',
  'other',
]);

export const ARTWORK_FILE_CATEGORY_ENUM = z.enum([
  'print_ready',
  'editable_source',
  'reference_image',
  'supporting_doc',
  'proof_file',
  'production_file',
]);

export const FEEDBACK_CATEGORY_ENUM = z.enum([
  'general',
  'text_correction',
  'color_correction',
  'layout_correction',
  'image_replacement',
  'logo_correction',
  'size_correction',
  'content_update',
  'other',
]);

export const customerUploadFileMetaSchema = z.object({
  artworkComponent: ARTWORK_COMPONENT_ENUM.optional().default('print_ready_file'),
  fileCategory: ARTWORK_FILE_CATEGORY_ENUM.optional().default('print_ready'),
  description: z.string().trim().max(500).optional().nullable(),
  comments: z.string().trim().max(1500).optional().nullable(),
});

export const createDesignRequestSchema = z.object({
  orderId: z.coerce.number().int().positive(),
  orderItemId: z.coerce.number().int().positive(),
  designTitle: z.string().trim().min(3).max(180),
  designCategory: z.string().trim().max(120).optional().nullable(),
  designDescription: z.string().trim().min(10).max(4000),
  requiredText: z.string().trim().max(3000).optional().nullable(),
  companyName: z.string().trim().max(180).optional().nullable(),
  brandInformation: z.string().trim().max(2000).optional().nullable(),
  preferredColors: z.string().trim().max(500).optional().nullable(),
  preferredStyle: z.string().trim().max(500).optional().nullable(),
  requiredDimensions: z.string().trim().max(255).optional().nullable(),
  printingSpecifications: z.string().trim().max(1500).optional().nullable(),
  preferredCompletionDate: z.string().trim().max(32).optional().nullable(),
  additionalInstructions: z.string().trim().max(2000).optional().nullable(),
});

export const reuseArtworkSchema = z.object({
  sourceOrderFileId: z.coerce.number().int().positive(),
  notes: z.string().trim().max(1000).optional().nullable(),
});

export const artworkFeedbackSchema = z.object({
  artworkVersionId: z.coerce.number().int().positive(),
  feedbackCategory: FEEDBACK_CATEGORY_ENUM.default('general'),
  artworkComponent: z.string().trim().max(64).optional().nullable(),
  pageNumber: z.coerce.number().int().positive().max(2000).optional().nullable(),
  annotationXPct: z.coerce.number().min(0).max(100).optional().nullable(),
  annotationYPct: z.coerce.number().min(0).max(100).optional().nullable(),
  commentText: z.string().trim().min(2).max(2000),
  isInternal: z.boolean().optional().default(false),
});

export const requestRevisionSchema = z.object({
  artworkVersionId: z.coerce.number().int().positive(),
  orderFileId: z.coerce.number().int().positive().optional().nullable(),
  revisionCategory: FEEDBACK_CATEGORY_ENUM.default('general'),
  feedbackText: z.string().trim().min(5).max(3000),
});

export const customerApprovalSchema = z.object({
  artworkVersionId: z.coerce.number().int().positive(),
  confirmedTerms: z.literal(true, {
    message: 'You must explicitly confirm the artwork approval statement.',
  }),
  comments: z.string().trim().max(500).optional().nullable(),
});

export const assignDesignerSchema = z.object({
  designerUserId: z.coerce.number().int().positive(),
  priority: z.enum(['low', 'normal', 'high', 'urgent']).default('normal'),
  dueAt: z.string().trim().max(40).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const updateScheduleSchema = z.object({
  priority: z.enum(['low', 'normal', 'high', 'urgent']).optional(),
  dueAt: z.string().trim().max(40).optional().nullable(),
  revisionDueAt: z.string().trim().max(40).optional().nullable(),
  includedRevisionLimit: z.coerce.number().int().min(0).max(50).optional(),
  isOnHold: z.boolean().optional(),
  holdReason: z.string().trim().max(500).optional().nullable(),
  internalNotes: z.string().trim().max(3000).optional().nullable(),
});

export const prepressCheckItemSchema = z.object({
  checkKey: z.string().trim().min(2).max(64),
  outcome: z.enum(['passed', 'failed', 'warning', 'not_applicable', 'unverified']),
  measuredValue: z.string().trim().max(120).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const prepressReviewSchema = z.object({
  artworkVersionId: z.coerce.number().int().positive(),
  reviewDecision: z.enum(['passed', 'passed_with_warnings', 'correction_required', 'failed']),
  measuredWidth: z.string().trim().max(64).optional().nullable(),
  measuredHeight: z.string().trim().max(64).optional().nullable(),
  verifiedResolutionDpi: z.coerce.number().int().min(36).max(4800).optional().nullable(),
  verifiedColorMode: z.string().trim().max(64).optional().nullable(),
  verifiedPageCount: z.coerce.number().int().positive().max(5000).optional().nullable(),
  bleedVerified: z.enum(['passed', 'failed', 'warning', 'not_applicable', 'unverified']),
  safeAreaVerified: z.enum(['passed', 'failed', 'warning', 'not_applicable', 'unverified']),
  fontsVerified: z.enum(['passed', 'failed', 'warning', 'not_applicable', 'unverified']),
  checklistItems: z.array(prepressCheckItemSchema).min(5),
  rejectionReasons: z.string().trim().max(2000).optional().nullable(),
  warningsSummary: z.string().trim().max(2000).optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
});

export const submitProofSchema = z.object({
  comments: z.string().trim().max(2000).optional().nullable(),
  approvalInstructions: z.string().trim().max(1000).optional().nullable(),
  artworkComponent: ARTWORK_COMPONENT_ENUM.optional().default('print_ready_file'),
  isCustomerVisible: z.coerce.boolean().optional().default(true),
  resolvesRevisionId: z.coerce.number().int().positive().optional().nullable(),
});

export const withdrawProofSchema = z.object({
  reason: z.string().trim().min(5).max(500),
});

export const requestCorrectionSchema = z.object({
  artworkVersionId: z.coerce.number().int().positive(),
  reason: z.string().trim().min(5).max(2000),
});

export const revisionActionSchema = z.object({
  status: z.enum(['in_review', 'accepted', 'in_progress', 'addressed', 'closed']),
  resolutionNotes: z.string().trim().max(2000).optional().nullable(),
  resolvedVersionId: z.coerce.number().int().positive().optional().nullable(),
  applyRevisionCharge: z.boolean().optional().default(false),
  additionalChargeAmount: z.coerce.number().min(0).max(100000).optional().default(0),
});

export const staffAssistedApprovalSchema = z.object({
  artworkVersionId: z.coerce.number().int().positive(),
  approvalChannel: z.enum([
    'staff_in_person',
    'staff_telephone',
    'staff_email',
    'staff_whatsapp',
  ]),
  evidenceReference: z.string().trim().min(4).max(500),
  comments: z.string().trim().max(500).optional().nullable(),
});

export const transitionStageSchema = z.object({
  toStageKey: z.enum(ARTWORK_STAGE_KEYS),
  reason: z.string().trim().max(500).optional().nullable(),
  isCustomerVisible: z.boolean().optional().default(true),
});

export const listAdminArtworkQuerySchema = z.object({
  stage: z.string().trim().optional(),
  workflowType: z.string().trim().optional(),
  priority: z.string().trim().optional(),
  designerId: z.string().trim().optional(),
  unassignedOnly: z.string().trim().optional(),
  attentionOnly: z.string().trim().optional(),
  orderId: z.coerce.number().int().positive().optional(),
  customerId: z.coerce.number().int().positive().optional(),
  q: z.string().trim().max(120).optional(),
  dateFrom: z.string().trim().max(32).optional(),
  dateTo: z.string().trim().max(32).optional(),
  sortBy: z.enum(['updated_at', 'due_at', 'priority', 'created_at']).optional().default('updated_at'),
  sortDir: z.enum(['asc', 'desc']).optional().default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

export const storageFileActionSchema = z.object({
  action: z.enum(['quarantine', 'verify_safe', 'archive']),
  reason: z.string().trim().max(500).optional().nullable(),
});
