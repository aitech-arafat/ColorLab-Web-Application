export const QUOTATION_STATUSES = [
  'requested',
  'in_review',
  'quoted',
  'accepted',
  'rejected',
  'expired',
  'converted',
] as const;

export type QuotationStatus = (typeof QUOTATION_STATUSES)[number];

export const ALLOWED_QUOTE_TRANSITIONS: Record<QuotationStatus, readonly QuotationStatus[]> = {
  requested: ['in_review', 'quoted', 'rejected', 'expired'],
  in_review: ['quoted', 'rejected', 'expired'],
  quoted: ['in_review', 'quoted', 'accepted', 'rejected', 'expired'],
  accepted: ['converted', 'rejected', 'expired'],
  rejected: ['in_review', 'quoted'],
  expired: ['in_review', 'quoted'],
  converted: [],
};

export function canQuoteTransition(from: QuotationStatus, to: QuotationStatus): boolean {
  return (ALLOWED_QUOTE_TRANSITIONS[from] ?? []).includes(to);
}

export function isQuotationExpired(validUntil: string | null | undefined, now = new Date()): boolean {
  if (!validUntil) return false;
  const dt = new Date(`${validUntil.slice(0, 10)}T23:59:59.999+06:00`);
  return !Number.isNaN(dt.getTime()) && now.getTime() > dt.getTime();
}
