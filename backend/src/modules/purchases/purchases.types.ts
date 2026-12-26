export const PO_STATUSES = [
  'draft',
  'ordered',
  'partially_received',
  'received',
  'cancelled',
  'closed',
] as const;

export type PurchaseOrderStatus = (typeof PO_STATUSES)[number];

export const PO_APPROVAL_STATUSES = [
  'not_required',
  'pending_approval',
  'approved',
  'rejected',
] as const;

export type PoApprovalStatus = (typeof PO_APPROVAL_STATUSES)[number];

export const GRN_STATUSES = ['draft', 'inspected', 'posted', 'cancelled'] as const;
export type GrnStatus = (typeof GRN_STATUSES)[number];

export const INVOICE_MATCHING_STATUSES = [
  'pending',
  'matched',
  'quantity_mismatch',
  'price_mismatch',
  'manual_override',
] as const;

export type InvoiceMatchingStatus = (typeof INVOICE_MATCHING_STATUSES)[number];
