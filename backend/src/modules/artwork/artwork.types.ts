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

export type ArtworkFileRole =
  | 'customer_original'
  | 'designer_revision'
  | 'print_ready_master'
  | 'proof_preview';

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

export type ArtworkVersionType =
  | 'customer_upload'
  | 'designer_source'
  | 'proof_submission'
  | 'revised_proof'
  | 'production_master';

export type ArtworkVersionStatus =
  | 'draft'
  | 'submitted'
  | 'under_review'
  | 'awaiting_customer_approval'
  | 'revision_requested'
  | 'approved'
  | 'superseded'
  | 'withdrawn'
  | 'production_ready';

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

export type LifecycleStatus =
  | 'active'
  | 'historical'
  | 'archived'
  | 'quarantined'
  | 'temp_pending';

export type SecurityStatus =
  | 'pending_review'
  | 'verified_safe'
  | 'quarantined'
  | 'rejected';

export interface ArtworkRequirementsSnapshot {
  requiresArtwork: boolean;
  workflowChoice: ArtworkWorkflowType;
  finishedWidthInch: number | null;
  finishedHeightInch: number | null;
  dimensionUnit: string;
  bleedRequirementMm: number | null;
  safeAreaMm: number | null;
  requiredResolutionDpi: number | null;
  colorModeRequirement: string;
  sideMode: 'single_side' | 'double_side';
  pageCount: number | null;
  requiredFileFormats: string[];
  fontRequirements: string;
  finishingRequirements: string[];
  designServiceIncluded: boolean;
  artworkSpecNotes: string | null;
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

export interface AutomatedFileInspectionResult {
  extension: string;
  detectedMimeType: string;
  canPreviewInBrowser: boolean;
  previewMode: 'raster_image' | 'pdf_object' | 'download_only';
  widthPx: number | null;
  heightPx: number | null;
  dpiX: number | null;
  dpiY: number | null;
  estimatedPdfPages: number | null;
  pdfVersion: string | null;
  validationStatus: 'valid_signature' | 'warning';
  securityStatus: SecurityStatus;
  malwareScanStatus: 'not_scanned' | 'quarantined';
  warnings: string[];
  automatedChecks: PrepressCheckItem[];
  unverifiedChecks: PrepressCheckItem[];
}

export interface ArtworkFileView {
  id: number;
  fileUuid: string;
  orderId: number;
  orderItemId: number | null;
  designRequestId: number | null;
  artworkVersionId: number | null;
  versionNumber: number;
  fileRole: ArtworkFileRole;
  fileCategory: ArtworkFileCategory;
  artworkComponent: ArtworkComponent;
  originalFilename: string;
  fileExtension: string;
  mimeType: string;
  fileSizeBytes: number;
  sha256Hash: string;
  description: string | null;
  validationStatus: string;
  securityStatus: SecurityStatus;
  malwareScanStatus: 'not_scanned' | 'quarantined';
  lifecycleStatus: LifecycleStatus;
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
  versionType: ArtworkVersionType;
  status: ArtworkVersionStatus;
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

export interface ArtworkReadinessResult {
  ready: boolean;
  designRequestId: number;
  orderItemId: number;
  currentStageKey: ArtworkStageKey;
  blockers: {
    code: string;
    messageEn: string;
    messageBn: string;
  }[];
  summary: {
    hasFiles: boolean;
    allFilesSecurityCleared: boolean;
    prepressPassed: boolean;
    hasValidCustomerApproval: boolean;
    approvalMatchesCurrentVersion: boolean;
    hasProductionPackage: boolean;
    noOpenBlockingRevisions: boolean;
    notOnHold: boolean;
  };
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
