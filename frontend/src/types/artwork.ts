export const ARTWORK_STAGE_KEYS = [
  'customer_upload',
  'designer_review',
  'design_revision',
  'customer_preview',
  'customer_approval',
  'production_approval',
] as const;

export type ArtworkStageKey = (typeof ARTWORK_STAGE_KEYS)[number];

export type ArtworkWorkflowType =
  | 'customer_upload'
  | 'design_service'
  | 'artwork_reuse'
  | 'artwork_modification';

export type ArtworkChoiceMode =
  | 'upload_now'
  | 'upload_later'
  | 'design_service'
  | 'artwork_reuse';

export type ArtworkPriority = 'low' | 'normal' | 'high' | 'urgent';

export type PrepressDecision =
  | 'passed'
  | 'passed_with_warnings'
  | 'correction_required'
  | 'failed';

export type CheckOutcome =
  | 'passed'
  | 'failed'
  | 'warning'
  | 'not_applicable'
  | 'unverified';

export type ArtworkFileCategory =
  | 'print_ready'
  | 'editable_source'
  | 'reference_image'
  | 'supporting_doc'
  | 'proof_file'
  | 'production_file';

export type ArtworkComponent =
  | 'front_side'
  | 'back_side'
  | 'book_cover'
  | 'inner_pages'
  | 'packaging_dieline'
  | 'reference_image'
  | 'logo_asset'
  | 'print_ready_file'
  | 'mockup'
  | 'separation_ref'
  | 'other';

export type FeedbackCategory =
  | 'general'
  | 'text_correction'
  | 'color_correction'
  | 'layout_correction'
  | 'image_replacement'
  | 'logo_correction'
  | 'size_correction'
  | 'content_update'
  | 'other';

export type ApprovalChannel =
  | 'customer_portal'
  | 'staff_in_person'
  | 'staff_telephone'
  | 'staff_email'
  | 'staff_whatsapp'
  | 'internal_technical';

export interface ArtworkRequirementsSnapshot {
  requiresArtwork?: boolean;
  workflowChoice?: ArtworkWorkflowType;
  finishedWidthInch?: number | null;
  finishedHeightInch?: number | null;
  dimensionUnit?: string;
  bleedRequirementMm?: number | null;
  safeAreaMm?: number | null;
  requiredResolutionDpi?: number | null;
  colorModeRequirement?: string;
  sideMode?: 'single_side' | 'double_side';
  pageCount?: number | null;
  requiredFileFormats?: string[];
  fontRequirements?: string;
  finishingRequirements?: string[];
  designServiceIncluded?: boolean;
  artworkSpecNotes?: string | null;
}

export interface DesignBriefPayload {
  designTitle: string;
  designCategory?: string | null;
  designDescription: string;
  requiredText?: string | null;
  companyName?: string | null;
  brandInformation?: string | null;
  preferredColors?: string | null;
  preferredStyle?: string | null;
  requiredDimensions?: string | null;
  printingSpecifications?: string | null;
  preferredCompletionDate?: string | null;
  additionalInstructions?: string | null;
}

export interface PrepressCheckItem {
  checkKey: string;
  labelEn: string;
  labelBn: string;
  verificationMode: 'automated' | 'manual';
  mandatory: boolean;
  outcome: CheckOutcome;
  measuredValue?: string | null;
  notes?: string | null;
}

export interface ArtworkFileView {
  id: number;
  fileUuid: string;
  orderId: number;
  orderItemId: number | null;
  designRequestId: number | null;
  artworkVersionId: number | null;
  versionNumber: number;
  fileRole: string;
  fileCategory: ArtworkFileCategory;
  artworkComponent: ArtworkComponent;
  originalFilename: string;
  fileExtension: string;
  mimeType: string;
  fileSizeBytes: number;
  sha256Hash: string;
  description: string | null;
  validationStatus: string;
  securityStatus: 'pending_review' | 'verified_safe' | 'quarantined' | 'rejected';
  malwareScanStatus: 'not_scanned' | 'quarantined';
  lifecycleStatus: 'active' | 'historical' | 'archived' | 'quarantined' | 'temp_pending';
  isCustomerVisible: boolean;
  canPreviewInBrowser: boolean;
  previewMode: 'raster_image' | 'pdf_object' | 'download_only';
  metadata: Record<string, unknown>;
  quarantinedReason: string | null;
  uploadedBy: number | null;
  uploadedByName: string | null;
  createdAt: string;
}

export interface ArtworkVersionView {
  id: number;
  designRequestId: number;
  versionNumber: number;
  versionLabel: string;
  versionType: string;
  status: string;
  isImmutable: boolean;
  isSuperseded: boolean;
  isWithdrawn: boolean;
  withdrawnReason: string | null;
  authorUserId: number | null;
  authorName: string | null;
  comments: string | null;
  approvalInstructions: string | null;
  isCustomerVisible: boolean;
  primaryFileId: number | null;
  primaryFileChecksum: string | null;
  files: ArtworkFileView[];
  createdAt: string;
}

export interface PrepressReviewView {
  id: number;
  designRequestId: number;
  artworkVersionId: number;
  reviewerUserId: number | null;
  reviewerName: string | null;
  reviewDecision: PrepressDecision;
  measuredWidth: string | null;
  measuredHeight: string | null;
  verifiedResolutionDpi: number | null;
  verifiedColorMode: string | null;
  verifiedPageCount: number | null;
  bleedVerified: CheckOutcome;
  safeAreaVerified: CheckOutcome;
  fontsVerified: CheckOutcome;
  checklistItems: PrepressCheckItem[];
  rejectionReasons: string | null;
  warningsSummary: string | null;
  notes: string | null;
  reviewedAt: string;
}

export interface ArtworkFeedbackView {
  id: number;
  designRequestId: number;
  artworkVersionId: number;
  authorUserId: number | null;
  authorName: string | null;
  authorRole: 'customer' | 'designer' | 'staff';
  feedbackCategory: FeedbackCategory;
  artworkComponent: string | null;
  pageNumber: number | null;
  annotationXPct: number | null;
  annotationYPct: number | null;
  commentText: string;
  isInternal: boolean;
  createdAt: string;
}

export interface ArtworkRevisionRequestView {
  id: number;
  designRequestId: number;
  artworkVersionId: number | null;
  orderFileId: number | null;
  revisionCategory: string | null;
  requestedBy: number | null;
  requestedByName: string | null;
  assignedDesignerId: number | null;
  assignedDesignerName: string | null;
  feedbackText: string;
  status: string;
  acceptedAt: string | null;
  resolvedAt: string | null;
  resolutionNotes: string | null;
  resolvedVersionId: number | null;
  isChargeable: boolean;
  additionalChargeAmount: number;
  createdAt: string;
}

export interface ArtworkApprovalView {
  id: number;
  designRequestId: number;
  artworkVersionId: number | null;
  orderFileId: number;
  approvedFileChecksum: string | null;
  approvalScope: 'customer_approval' | 'production_approval';
  approvalChannel: ApprovalChannel;
  decision: 'approved' | 'changes_requested' | 'rejected';
  approvalStatementVersion: string;
  approvalStatementText: string | null;
  evidenceReference: string | null;
  decidedBy: number | null;
  decidedByName: string | null;
  recordedByStaffId: number | null;
  recordedByStaffName: string | null;
  comments: string | null;
  isValid: boolean;
  invalidatedAt: string | null;
  invalidatedReason: string | null;
  decidedAt: string;
}

export interface ArtworkHistoryView {
  id: number;
  designRequestId: number;
  fromStageKey: ArtworkStageKey | null;
  toStageKey: ArtworkStageKey;
  toStageNameEn: string;
  toStageNameBn: string;
  artworkVersionId: number | null;
  changedBy: number | null;
  changedByName: string | null;
  notes: string | null;
  isCustomerVisible: boolean;
  createdAt: string;
}

export interface ArtworkSummaryItem {
  id: number;
  requestNumber: string;
  orderId: number;
  orderNumber: string;
  orderStatusKey: string;
  orderItemId: number;
  customerId: number | null;
  customerName: string;
  customerPhone: string;
  productId: number | null;
  productNameEn: string;
  productNameBn: string;
  quantity: number;
  title: string;
  workflowType: ArtworkWorkflowType;
  currentStageKey: ArtworkStageKey;
  stageNameEn: string;
  stageNameBn: string;
  customerStageLabelEn: string;
  customerStageLabelBn: string;
  priority: ArtworkPriority;
  assignedDesignerId: number | null;
  assignedDesignerName: string | null;
  currentVersionNumber: number;
  revisionCount: number;
  openRevisionCount: number;
  prepressStatus: string;
  isProductionReady: boolean;
  isOnHold: boolean;
  isOverdue: boolean;
  dueAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ArtworkDetailView extends ArtworkSummaryItem {
  customerEmail: string | null;
  widthInch: number | null;
  heightInch: number | null;
  pricingMethod: string;
  itemSpecSnapshot: Record<string, unknown>;
  artworkRequirements: ArtworkRequirementsSnapshot;
  designCategory: string | null;
  instructions: string | null;
  designBrief: DesignBriefPayload | null;
  assignedAt: string | null;
  designerAcceptedAt: string | null;
  requestedCompletionDate: string | null;
  revisionDueAt: string | null;
  actualCompletedAt: string | null;
  activeProofVersionId: number | null;
  approvedVersionId: number | null;
  productionFileVersionId: number | null;
  productionReleasedAt: string | null;
  includedRevisionLimit: number;
  holdReason: string | null;
  internalNotes: string | null;
  versions: ArtworkVersionView[];
  files: ArtworkFileView[];
  prepressReviews: PrepressReviewView[];
  feedback: ArtworkFeedbackView[];
  revisions: ArtworkRevisionRequestView[];
  approvals: ArtworkApprovalView[];
  history: ArtworkHistoryView[];
  assignments?: {
    id: number;
    designerUserId: number | null;
    designerName: string | null;
    assignedByName: string | null;
    actionType: string;
    priority: string;
    dueAt: string | null;
    notes: string | null;
    createdAt: string;
  }[];
  productionPackage?: {
    id: number;
    approvedArtworkVersionId: number;
    approvalId: number;
    prepressReviewId: number;
    productionVersionId: number | null;
    packageStatus: string;
    primaryProductionFileId: number;
    productionFileChecksum: string;
    fileIds: number[];
    prepressNotes: string | null;
    materialSpecSummary: string | null;
    finishingSummary: string | null;
    preparedByName: string | null;
    preparedAt: string;
    releasedByName: string | null;
    releasedAt: string | null;
  } | null;
  approvalTerms?: {
    version: string;
    titleEn: string;
    titleBn: string;
    statementEn: string;
    statementBn: string;
  };
}

export interface ReusableArtworkFileItem {
  fileId: number;
  fileUuid: string;
  originalFilename: string;
  fileExtension: string;
  fileSizeBytes: number;
  artworkComponent: string;
  orderNumber: string;
  productNameEn: string;
  productNameBn: string;
  createdAt: string;
}

export interface TempUploadResult {
  uploadUuid: string;
  originalFilename: string;
  fileExtension: string;
  mimeType: string;
  fileSizeBytes: number;
  sha256Hash: string;
  warnings: string[];
}

export interface ArtworkAdminSummary {
  totalRequests: number;
  stageCounts: Record<string, number>;
  designServicesTotal: number;
  unassignedDesignRequests: number;
  assignedActive: number;
  productionReadyCount: number;
  attentionRequiredCount: number;
}

export interface EligibleDesignerOption {
  id: number;
  fullName: string;
  email: string;
  roles: string[];
  activeWorkloadCount: number;
}

export interface ProductionArtworkContract {
  orderId: number;
  orderNumber: string;
  allArtworkItemsReady: boolean;
  items: {
    orderItemId: number;
    designRequestId: number;
    requestNumber: string | null;
    productNameEn: string;
    productNameBn: string;
    quantity: number;
    finishedDimensions: string | null;
    printingMethod: string;
    specSummary: Record<string, unknown>;
    finishingRequirements: string[];
    approvedArtworkVersionId: number | null;
    approvedVersionNumber: number | null;
    approvalId: number | null;
    prepressReviewId: number | null;
    prepressDecision: string | null;
    productionReady: boolean;
    readinessBlockers: { code: string; messageEn: string; messageBn: string }[];
    productionFiles: {
      fileId: number;
      fileUuid: string;
      originalFilename: string;
      sha256Hash: string;
      artworkComponent: ArtworkComponent;
      fileSizeBytes: number;
    }[];
  }[];
}

export const PREPRESS_18_CHECKLIST_CATALOG: {
  key: string;
  labelEn: string;
  labelBn: string;
  mandatory: boolean;
}[] = [
  { key: 'file_integrity', labelEn: 'File Integrity & Signature', labelBn: 'ফাইলের অখণ্ডতা ও সিগনেচার', mandatory: true },
  { key: 'finished_dimensions', labelEn: 'Finished Trim Dimensions', labelBn: 'চূড়ান্ত কাটিং মাপ', mandatory: true },
  { key: 'document_dimensions', labelEn: 'Document Canvas Dimensions', labelBn: 'ডকুমেন্ট ক্যানভাস মাপ', mandatory: true },
  { key: 'bleed', labelEn: 'Bleed Margin Verification (e.g. 3mm)', labelBn: 'ব্লিড মার্জিন যাচাই (যেমন ৩ মিমি)', mandatory: true },
  { key: 'safe_area', labelEn: 'Safe Area / Text Margin', labelBn: 'নিরাপদ টেক্সট মার্জিন', mandatory: true },
  { key: 'image_resolution', labelEn: 'Image Resolution (DPI)', labelBn: 'ইমেজ রেজোলিউশন (ডিপিআই)', mandatory: true },
  { key: 'color_mode', labelEn: 'Color Mode (CMYK / Spot / Grayscale)', labelBn: 'কালার মোড (CMYK / স্পট / সাদাকালো)', mandatory: true },
  { key: 'page_count', labelEn: 'Page Count Match', labelBn: 'পৃষ্ঠা সংখ্যা মিল', mandatory: false },
  { key: 'printing_sides', labelEn: 'Single / Double Side Alignment', labelBn: 'একপাশ / দুইপাশ প্রিন্ট বিন্যাস', mandatory: true },
  { key: 'font_embedding', labelEn: 'Fonts Embedded or Outlined / Curves', labelBn: 'ফন্ট এমবেডেড বা আউটলাইন', mandatory: true },
  { key: 'missing_fonts', labelEn: 'No Missing Fonts', labelBn: 'কোনো ফন্ট অনুপস্থিত নেই', mandatory: true },
  { key: 'linked_images', labelEn: 'Linked Raster Assets Present', labelBn: 'লিঙ্কড ইমেজ যুক্ত আছে', mandatory: false },
  { key: 'transparency', labelEn: 'Transparency Flattening Check', labelBn: 'ট্রান্সপারেন্সি যাচাই', mandatory: false },
  { key: 'overprint', labelEn: 'Overprint / Knockout Settings', labelBn: 'ওভারপ্রিন্ট / নকআউট সেটিংস', mandatory: false },
  { key: 'spot_colors', labelEn: 'Spot / Pantone Color Separation', labelBn: 'স্পট কালার সেপারেশন', mandatory: false },
  { key: 'dieline', labelEn: 'Dieline / Crease / Fold Guides', labelBn: 'ডাই-লাইন ও ক্রিজ গাইড', mandatory: false },
  { key: 'orientation', labelEn: 'Page Orientation & Back-Turn', labelBn: 'পৃষ্ঠার দিক ও উল্টানো বিন্যাস', mandatory: true },
  { key: 'finishing_compatibility', labelEn: 'Finishing & Binding Compatibility', labelBn: 'ফিনিশিং ও বাঁধাই উপযোগিতা', mandatory: true },
];
