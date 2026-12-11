import type { QuotationStatus } from './quotations.workflow.js';

export interface QuotationItemView {
  id: number;
  productId: number | null;
  skuSnapshot: string | null;
  productVariantId: number | null;
  itemTitle: string;
  quantity: number;
  widthInch: number | null;
  heightInch: number | null;
  pricingMethod: string;
  specSnapshot: Record<string, unknown>;
  pricingSnapshot: unknown;
  internalCostSnapshot?: Record<string, unknown> | null;
  unitPrice: number;
  discountAmount: number;
  taxAmount: number;
  lineTotal: number;
  isManualOverride: boolean;
  notes: string | null;
}

export interface QuotationVersionView {
  id: number;
  versionNumber: number;
  statusAtVersion: QuotationStatus;
  subtotalAmount: number;
  discountAmount: number;
  deliveryCharge: number;
  taxAmount: number;
  totalAmount: number;
  requiredAdvanceAmount: number;
  validUntil: string | null;
  termsText: string | null;
  changeSummary: string | null;
  createdBy: number | null;
  createdByName: string | null;
  createdAt: string;
  itemsSnapshot: QuotationItemView[];
}

export interface QuotationAttachmentView {
  id: number;
  quoteId: number;
  originalFilename: string;
  mimeType: string;
  fileSizeBytes: number;
  sha256Hash: string;
  uploadedBy: number | null;
  createdAt: string;
}

export interface QuotationSummaryView {
  id: number;
  quoteNumber: string;
  customerId: number | null;
  contactName: string;
  contactPhone: string;
  contactEmail: string | null;
  companyName: string | null;
  categoryId: number | null;
  productId: number | null;
  status: QuotationStatus;
  activeVersionNumber: number;
  validUntil: string | null;
  isExpired: boolean;
  subtotalAmount: number;
  discountAmount: number;
  deliveryCharge: number;
  taxAmount: number;
  totalAmount: number;
  requiredAdvanceAmount: number;
  convertedOrderId: number | null;
  convertedOrderNumber: string | null;
  assignedTo: number | null;
  assignedToName: string | null;
  itemCount: number;
  attachmentCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface QuotationDetailView extends QuotationSummaryView {
  deliveryMethodId: number | null;
  deliveryZoneId: number | null;
  paymentTerms: string | null;
  termsText: string | null;
  notes: string | null;
  revisionNotes: string | null;
  customerDecisionNote: string | null;
  acceptedAt: string | null;
  acceptedVersion: number | null;
  items: QuotationItemView[];
  versions: QuotationVersionView[];
  attachments: QuotationAttachmentView[];
}
