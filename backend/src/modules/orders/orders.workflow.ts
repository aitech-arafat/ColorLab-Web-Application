export const STANDARD_ORDER_STATUSES = [
  'pending',
  'confirmed',
  'awaiting_artwork',
  'artwork_review',
  'artwork_approved',
  'payment_pending',
  'paid_verified',
  'production_queued',
  'printing',
  'finishing',
  'quality_check',
  'ready_for_delivery',
  'dispatched',
  'delivered',
  'completed',
] as const;

export const EXCEPTION_ORDER_STATUSES = [
  'cancelled',
  'rejected',
  'on_hold',
  'refunded',
] as const;

export const ALL_ORDER_STATUSES = [
  ...STANDARD_ORDER_STATUSES,
  ...EXCEPTION_ORDER_STATUSES,
] as const;

export type OrderStatusKey = (typeof ALL_ORDER_STATUSES)[number];

export const TERMINAL_ORDER_STATUSES = new Set<OrderStatusKey>([
  'completed',
  'cancelled',
  'rejected',
  'refunded',
]);

export const CUSTOMER_CANCELLABLE_STATUSES = new Set<OrderStatusKey>([
  'pending',
  'confirmed',
  'awaiting_artwork',
  'artwork_review',
  'payment_pending',
  'on_hold',
]);

export const ALLOWED_STATUS_TRANSITIONS: Record<OrderStatusKey, readonly OrderStatusKey[]> = {
  pending: ['confirmed', 'awaiting_artwork', 'payment_pending', 'on_hold', 'cancelled', 'rejected'],
  confirmed: [
    'awaiting_artwork',
    'artwork_approved',
    'payment_pending',
    'paid_verified',
    'production_queued',
    'on_hold',
    'cancelled',
  ],
  awaiting_artwork: ['artwork_review', 'artwork_approved', 'payment_pending', 'on_hold', 'cancelled'],
  artwork_review: ['awaiting_artwork', 'artwork_approved', 'on_hold', 'cancelled'],
  artwork_approved: ['payment_pending', 'paid_verified', 'production_queued', 'on_hold', 'cancelled'],
  payment_pending: ['paid_verified', 'production_queued', 'on_hold', 'cancelled'],
  paid_verified: ['production_queued', 'awaiting_artwork', 'on_hold', 'cancelled', 'refunded'],
  production_queued: ['printing', 'on_hold', 'cancelled'],
  printing: ['finishing', 'on_hold'],
  finishing: ['quality_check', 'on_hold'],
  quality_check: ['ready_for_delivery', 'printing', 'finishing', 'on_hold'],
  ready_for_delivery: ['dispatched', 'delivered', 'on_hold'],
  dispatched: ['delivered', 'on_hold'],
  delivered: ['completed', 'refunded'],
  completed: [],
  cancelled: [],
  rejected: [],
  on_hold: [
    'confirmed',
    'awaiting_artwork',
    'artwork_review',
    'artwork_approved',
    'payment_pending',
    'paid_verified',
    'production_queued',
    'printing',
    'finishing',
    'quality_check',
    'ready_for_delivery',
    'cancelled',
    'rejected',
  ],
  refunded: [],
};

export interface TransitionValidationInput {
  fromStatus: OrderStatusKey;
  toStatus: OrderStatusKey;
  requiresArtwork: boolean;
  artworkStatusContract: string;
  requiredAdvanceAmount: number;
  paidAmount: number;
  reason?: string | null;
  forceStaffOverride?: boolean;
}

export interface TransitionValidationResult {
  allowed: boolean;
  code: string;
  messageEn: string;
  messageBn: string;
}

export function validateOrderStatusTransition(
  input: TransitionValidationInput,
): TransitionValidationResult {
  if (input.fromStatus === input.toStatus) {
    return {
      allowed: false,
      code: 'SAME_STATUS',
      messageEn: 'Order is already in the selected status.',
      messageBn: 'অর্ডারটি ইতিমধ্যে এই অবস্থায় রয়েছে।',
    };
  }

  if (TERMINAL_ORDER_STATUSES.has(input.fromStatus)) {
    return {
      allowed: false,
      code: 'TERMINAL_ORDER_STATUS',
      messageEn: `Orders in terminal status (${input.fromStatus}) cannot transition further.`,
      messageBn: 'চূড়ান্ত অবস্থায় থাকা অর্ডার পরিবর্তন করা যাবে না।',
    };
  }

  const allowedTargets = ALLOWED_STATUS_TRANSITIONS[input.fromStatus] ?? [];
  if (!allowedTargets.includes(input.toStatus) && !input.forceStaffOverride) {
    return {
      allowed: false,
      code: 'INVALID_STATUS_TRANSITION',
      messageEn: `Cannot move order directly from "${input.fromStatus}" to "${input.toStatus}".`,
      messageBn: `অর্ডার সরাসরি "${input.fromStatus}" থেকে "${input.toStatus}" অবস্থায় নেওয়া যাবে না।`,
    };
  }

  if (
    input.toStatus === 'production_queued' &&
    input.requiresArtwork &&
    !['approved', 'bypassed'].includes(input.artworkStatusContract) &&
    !input.forceStaffOverride
  ) {
    return {
      allowed: false,
      code: 'ARTWORK_APPROVAL_REQUIRED',
      messageEn: 'Artwork must be approved before queuing order for production.',
      messageBn: 'প্রোডাকশনে পাঠানোর আগে আর্টওয়ার্ক অনুমোদিত হতে হবে।',
    };
  }

  if (
    input.toStatus === 'production_queued' &&
    input.requiredAdvanceAmount > 0 &&
    input.paidAmount < input.requiredAdvanceAmount &&
    !input.forceStaffOverride
  ) {
    return {
      allowed: false,
      code: 'ADVANCE_PAYMENT_REQUIRED',
      messageEn: `Required advance payment of ৳${input.requiredAdvanceAmount.toFixed(2)} must be verified before production.`,
      messageBn: `প্রোডাকশনের আগে নির্ধারিত ৳${input.requiredAdvanceAmount.toFixed(2)} অগ্রিম পেমেন্ট যাচাই প্রয়োজন।`,
    };
  }

  if (
    (input.toStatus === 'cancelled' || input.toStatus === 'rejected') &&
    (!input.reason || input.reason.trim().length < 5)
  ) {
    return {
      allowed: false,
      code: 'CANCELLATION_REASON_REQUIRED',
      messageEn: 'A clear reason (minimum 5 characters) is required when cancelling or rejecting an order.',
      messageBn: 'অর্ডার বাতিল বা প্রত্যাখ্যান করতে স্পষ্ট কারণ উল্লেখ করা আবশ্যক।',
    };
  }

  return {
    allowed: true,
    code: 'ALLOWED',
    messageEn: 'Transition allowed.',
    messageBn: 'পরিবর্তন অনুমোদিত।',
  };
}

export function isCustomerCancellationEligible(
  statusKey: OrderStatusKey,
  productionStatusContract: string,
): { eligible: boolean; reasonEn: string; reasonBn: string } {
  if (!CUSTOMER_CANCELLABLE_STATUSES.has(statusKey)) {
    return {
      eligible: false,
      reasonEn: `Orders in "${statusKey}" stage cannot be cancelled online. Please contact our press desk at 01575820538.`,
      reasonBn: `"${statusKey}" ধাপে থাকা অর্ডার অনলাইনে বাতিল করা যাবে না। অনুগ্রহ করে 01575820538 নম্বরে যোগাযোগ করুন।`,
    };
  }
  if (productionStatusContract !== 'not_started') {
    return {
      eligible: false,
      reasonEn: 'Production work has already started on this order.',
      reasonBn: 'এই অর্ডারের প্রোডাকশন কাজ ইতিমধ্যে শুরু হয়ে গেছে।',
    };
  }
  return {
    eligible: true,
    reasonEn: 'Order is eligible for cancellation review.',
    reasonBn: 'অর্ডারটি বাতিলের আবেদনের যোগ্য।',
  };
}

export function determineInitialOrderStatus(params: {
  requiresArtwork: boolean;
  requiredAdvanceAmount: number;
  orderSource: 'web_storefront' | 'admin_manual' | 'quotation_converted';
  skipApprovalPending?: boolean;
}): OrderStatusKey {
  if (params.orderSource === 'admin_manual' && params.skipApprovalPending) {
    if (params.requiresArtwork) return 'awaiting_artwork';
    if (params.requiredAdvanceAmount > 0) return 'payment_pending';
    return 'confirmed';
  }
  return 'pending';
}
