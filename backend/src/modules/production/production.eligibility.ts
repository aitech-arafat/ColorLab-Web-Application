import type {
  ProductionEligibilityBlocker,
  ProductionEligibilityResult,
} from './production.types.js';

export interface ProductionEligibilityInput {
  orderId: number;
  orderNumber: string;
  orderStatusKey: string;
  requiresArtwork: boolean;
  artworkStatusContract: string;
  artworkGateReady: boolean;
  artworkGateBlockers: Array<{ code: string; messageEn: string; messageBn: string }>;
  requiredAdvanceAmount: number;
  paidAmount: number;
  allowCreditOverride: boolean;
  hasItemsWithValidQuantity: boolean;
}

const TERMINAL_BLOCKED_STATUSES = new Set(['cancelled', 'rejected', 'refunded']);
const CONFIRMED_OR_LATER_STATUSES = new Set([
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
]);

export function evaluateProductionEligibility(
  input: ProductionEligibilityInput,
): ProductionEligibilityResult {
  const blockers: ProductionEligibilityBlocker[] = [];

  const isTerminal = TERMINAL_BLOCKED_STATUSES.has(input.orderStatusKey);
  const isOnHold = input.orderStatusKey === 'on_hold';
  const orderConfirmed = CONFIRMED_OR_LATER_STATUSES.has(input.orderStatusKey);

  if (isTerminal) {
    blockers.push({
      code: 'ORDER_TERMINAL_BLOCKED',
      category: 'order',
      severity: 'hard_blocker',
      messageEn: `Order is in "${input.orderStatusKey}" status and cannot enter production.`,
      messageBn: `অর্ডারটি "${input.orderStatusKey}" অবস্থায় থাকায় প্রোডাকশনে নেওয়া যাবে না।`,
    });
  } else if (isOnHold) {
    blockers.push({
      code: 'ORDER_ON_HOLD',
      category: 'order',
      severity: 'hard_blocker',
      messageEn: 'Order is currently on hold. Resolve the order hold before releasing production.',
      messageBn: 'অর্ডারটি বর্তমানে স্থগিত (On Hold) রয়েছে। প্রোডাকশন শুরুর আগে হোল্ড সমাধান করুন।',
    });
  } else if (!orderConfirmed) {
    blockers.push({
      code: 'ORDER_CONFIRMATION_REQUIRED',
      category: 'order',
      severity: 'hard_blocker',
      messageEn: 'Order must be confirmed before creating or releasing production jobs.',
      messageBn: 'প্রোডাকশন জব তৈরি বা রিলিজ করার আগে অর্ডার নিশ্চিত (Confirmed) হতে হবে।',
    });
  }

  if (!input.hasItemsWithValidQuantity) {
    blockers.push({
      code: 'INVALID_ORDER_QUANTITIES',
      category: 'specification',
      severity: 'hard_blocker',
      messageEn: 'Order must contain at least one printable item with quantity greater than zero.',
      messageBn: 'অর্ডারে শূন্যের চেয়ে বেশি পরিমাণের অন্তত একটি প্রিন্ট আইটেম থাকতে হবে।',
    });
  }

  let artworkReady = true;
  if (input.requiresArtwork) {
    const bypassed = input.artworkStatusContract === 'bypassed';
    artworkReady = bypassed || input.artworkGateReady;
    if (!artworkReady) {
      if (input.artworkGateBlockers.length > 0) {
        for (const ab of input.artworkGateBlockers) {
          blockers.push({
            code: ab.code,
            category: 'artwork',
            severity: 'planning_only',
            messageEn: ab.messageEn,
            messageBn: ab.messageBn,
          });
        }
      } else {
        blockers.push({
          code: 'ARTWORK_NOT_PRODUCTION_READY',
          category: 'artwork',
          severity: 'planning_only',
          messageEn:
            'Customer-approved artwork and ready production files are required before production execution.',
          messageBn: 'প্রোডাকশন শুরু করার আগে গ্রাহক-অনুমোদিত আর্টওয়ার্ক ও প্রোডাকশন ফাইল প্রয়োজন।',
        });
      }
    }
  }

  const advanceShortfall =
    input.requiredAdvanceAmount > 0 && input.paidAmount < input.requiredAdvanceAmount;
  const paymentCleared = !advanceShortfall || input.allowCreditOverride;
  if (advanceShortfall && !input.allowCreditOverride) {
    blockers.push({
      code: 'ADVANCE_PAYMENT_REQUIRED',
      category: 'payment',
      severity: 'planning_only',
      messageEn: `Required advance payment of ৳${input.requiredAdvanceAmount.toFixed(2)} is not yet verified (paid ৳${input.paidAmount.toFixed(2)}).`,
      messageBn: `নির্ধারিত ৳${input.requiredAdvanceAmount.toFixed(2)} অগ্রিম পেমেন্ট এখনো যাচাই হয়নি (পরিশোধিত ৳${input.paidAmount.toFixed(2)})।`,
    });
  }

  const hasHardBlocker = blockers.some((b) => b.severity === 'hard_blocker');
  const canPlanDraft = !hasHardBlocker;
  const canReleaseExecution = !hasHardBlocker && blockers.length === 0;

  return {
    orderId: input.orderId,
    orderNumber: input.orderNumber,
    canPlanDraft,
    canReleaseExecution,
    creditOverrideAllowed: advanceShortfall && input.allowCreditOverride,
    requiresArtwork: input.requiresArtwork,
    artworkReady,
    paymentCleared,
    orderConfirmed,
    orderNotHeldOrCancelled: !isTerminal && !isOnHold,
    blockers,
    checkedAt: new Date().toISOString(),
  };
}
