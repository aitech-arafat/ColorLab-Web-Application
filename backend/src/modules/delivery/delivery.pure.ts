import crypto from 'node:crypto';
import path from 'node:path';
import { Decimal } from 'decimal.js';
import type { OrderStatusKey } from '../orders/orders.workflow.js';
import {
  CANONICAL_DELIVERY_STATUSES,
  type CodCalculationInput,
  type CodCalculationResult,
  type DeliveryChargeCalculationInput,
  type DeliveryChargeCalculationResult,
  type DeliveryOperationalEvent,
  type DeliveryStatusKey,
  type SettlementReconciliationInput,
  type SettlementReconciliationResult,
  type ShipmentEligibilityInput,
  type ShipmentEligibilityIssue,
  type ShipmentEligibilityResult,
} from './delivery.types.js';

export function roundMoney(value: Decimal.Value): number {
  return new Decimal(value || 0).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber();
}

export function roundWeight(value: Decimal.Value): number {
  return new Decimal(value || 0).toDecimalPlaces(3, Decimal.ROUND_HALF_UP).toNumber();
}

export function isCanonicalDeliveryStatus(value: string): value is DeliveryStatusKey {
  return (CANONICAL_DELIVERY_STATUSES as readonly string[]).includes(value);
}

/**
 * Exact 7 canonical delivery statuses transition table.
 * Operational events map strictly to these 7 canonical statuses.
 */
export const ALLOWED_DELIVERY_TRANSITIONS: Record<DeliveryStatusKey, readonly DeliveryStatusKey[]> = {
  pending: ['ready_for_dispatch', 'returned'],
  ready_for_dispatch: ['pending', 'dispatched', 'delivered', 'returned'],
  dispatched: ['in_transit', 'delivered', 'failed_delivery', 'returned'],
  in_transit: ['delivered', 'failed_delivery', 'returned'],
  delivered: ['returned'],
  failed_delivery: ['ready_for_dispatch', 'dispatched', 'in_transit', 'delivered', 'returned'],
  returned: [],
};

export function mapOperationalEventToStatus(
  event: DeliveryOperationalEvent,
  currentStatus: DeliveryStatusKey,
): DeliveryStatusKey | null {
  switch (event) {
    case 'prepare':
      return 'ready_for_dispatch';
    case 'ready_for_pickup':
      return 'ready_for_dispatch';
    case 'dispatch':
    case 'handover':
      return 'dispatched';
    case 'in_transit':
      return 'in_transit';
    case 'delivery_attempt_failed':
      return 'failed_delivery';
    case 'reschedule':
      return currentStatus === 'failed_delivery' ? 'ready_for_dispatch' : currentStatus;
    case 'deliver':
    case 'customer_pickup_complete':
      return 'delivered';
    case 'initiate_return':
    case 'receive_return':
      return 'returned';
    case 'cancel':
      return currentStatus === 'pending' || currentStatus === 'ready_for_dispatch' ? 'returned' : null;
    default:
      return null;
  }
}

export function validateDeliveryTransition(
  fromStatus: DeliveryStatusKey,
  toStatus: DeliveryStatusKey,
): { allowed: boolean; code: string; messageEn: string; messageBn: string } {
  if (fromStatus === toStatus) {
    return {
      allowed: false,
      code: 'SAME_DELIVERY_STATUS',
      messageEn: `Shipment is already in "${fromStatus}" status.`,
      messageBn: `শিপমেন্টটি ইতিমধ্যে "${fromStatus}" অবস্থায় রয়েছে।`,
    };
  }
  const allowedTargets = ALLOWED_DELIVERY_TRANSITIONS[fromStatus] ?? [];
  if (!allowedTargets.includes(toStatus)) {
    return {
      allowed: false,
      code: 'INVALID_DELIVERY_TRANSITION',
      messageEn: `Cannot move shipment from "${fromStatus}" to "${toStatus}".`,
      messageBn: `শিপমেন্ট "${fromStatus}" থেকে "${toStatus}" অবস্থায় নেওয়া যাবে না।`,
    };
  }
  return {
    allowed: true,
    code: 'ALLOWED',
    messageEn: 'Delivery status transition allowed.',
    messageBn: 'ডেলিভারি অবস্থা পরিবর্তন অনুমোদিত।',
  };
}

/**
 * Derive authoritative order fulfillment status from all non-cancelled shipments.
 * Never regresses order status and never marks an order financially settled/completed purely on delivery.
 */
export function deriveOrderStatusFromShipments(params: {
  currentOrderStatus: OrderStatusKey;
  totalOrderedQty: number;
  shipments: Array<{
    statusKey: DeliveryStatusKey;
    shippedQty: number;
    deliveredQty: number;
    cancelled: boolean;
  }>;
}): OrderStatusKey | null {
  const active = params.shipments.filter((s) => !s.cancelled);
  if (active.length === 0) return null;

  // Never alter terminal order statuses automatically
  if (['completed', 'cancelled', 'rejected', 'refunded'].includes(params.currentOrderStatus)) {
    return null;
  }

  const totalDelivered = active.reduce((acc, s) => acc + Math.max(0, s.deliveredQty), 0);
  const anyDispatchedOrTransit = active.some((s) =>
    ['dispatched', 'in_transit', 'delivered', 'failed_delivery'].includes(s.statusKey),
  );
  const allActiveDelivered = active.every((s) => s.statusKey === 'delivered');

  if (
    params.totalOrderedQty > 0 &&
    totalDelivered >= params.totalOrderedQty &&
    allActiveDelivered
  ) {
    return 'delivered';
  }

  // Only advance forward from ready_for_delivery/quality_check/finishing/printing/production_queued
  if (anyDispatchedOrTransit) {
    if (params.currentOrderStatus === 'delivered') {
      return null; // Never regress from delivered
    }
    return 'dispatched';
  }

  if (
    active.some((s) => s.statusKey === 'ready_for_dispatch') &&
    ['quality_check', 'finishing', 'printing', 'production_queued', 'paid_verified', 'confirmed'].includes(
      params.currentOrderStatus,
    )
  ) {
    return 'ready_for_delivery';
  }

  return null;
}

/**
 * Volumetric weight calculation using an explicit courier-specific divisor (no hardcoded universal divisor).
 */
export function calculateVolumetricWeight(params: {
  lengthCm: number | null | undefined;
  widthCm: number | null | undefined;
  heightCm: number | null | undefined;
  divisor: number | null | undefined;
}): number | null {
  const l = Number(params.lengthCm ?? 0);
  const w = Number(params.widthCm ?? 0);
  const h = Number(params.heightCm ?? 0);
  const d = Number(params.divisor ?? 0);
  if (!(l > 0 && w > 0 && h > 0 && d > 0)) {
    return null;
  }
  return roundWeight(new Decimal(l).mul(w).mul(h).div(d));
}

export function getChargeableWeightKg(
  actualWeightKg: number | null | undefined,
  volumetricWeightKg: number | null | undefined,
): number | null {
  const actual = Number(actualWeightKg ?? 0);
  const vol = Number(volumetricWeightKg ?? 0);
  if (actual <= 0 && vol <= 0) return null;
  return roundWeight(Decimal.max(actual, vol));
}

/**
 * Centralized decimal-safe server-side delivery charge engine.
 * Never silently returns 0.00 for unconfigured methods or zones.
 */
export function calculateDeliveryCharge(
  input: DeliveryChargeCalculationInput,
): DeliveryChargeCalculationResult {
  const breakdown: Array<{ label: string; amount: number }> = [];
  const chargeableWeight = getChargeableWeightKg(input.actualWeightKg, input.volumetricWeightKg);

  // Store pickup is explicitly 0.00 unless overridden by fixedCharge
  if (input.methodType === 'store_pickup') {
    const fixed = roundMoney(input.methodFixedCharge ?? 0);
    return {
      status: 'calculated',
      chargeAmount: fixed,
      currency: 'BDT',
      chargeableWeightKg: chargeableWeight,
      appliedBreakdown: [{ label: 'Customer Pickup (Press Counter)', amount: fixed }],
      reasonCode: 'STORE_PICKUP',
      messageEn: 'Customer pickup selected.',
      messageBn: 'অফিস থেকে সংগ্রহ নির্বাচিত হয়েছে।',
    };
  }

  // Check active delivery pricing rules first (sorted by priority asc)
  const matchingRules = (input.rules ?? [])
    .filter((r) => {
      if (!r.isActive) return false;
      if (r.deliveryMethodId && input.deliveryMethodId && r.deliveryMethodId !== input.deliveryMethodId) {
        return false;
      }
      if (r.deliveryZoneId && input.deliveryZoneId && r.deliveryZoneId !== input.deliveryZoneId) {
        return false;
      }
      if (r.courierProviderId && input.courierProviderId && r.courierProviderId !== input.courierProviderId) {
        return false;
      }
      if (r.minWeightKg != null && (chargeableWeight == null || chargeableWeight < r.minWeightKg)) {
        return false;
      }
      if (r.maxWeightKg != null && (chargeableWeight == null || chargeableWeight > r.maxWeightKg)) {
        return false;
      }
      if (r.minOrderValue != null && input.orderSubtotal < r.minOrderValue) {
        return false;
      }
      if (r.maxOrderValue != null && input.orderSubtotal > r.maxOrderValue) {
        return false;
      }
      if (r.minQuantity != null && input.totalQuantity < r.minQuantity) {
        return false;
      }
      if (r.maxQuantity != null && input.totalQuantity > r.maxQuantity) {
        return false;
      }
      return true;
    })
    .sort((a, b) => a.priority - b.priority);

  const primaryRule = matchingRules.find((r) => r.pricingType !== 'handling_surcharge');
  const surcharges = matchingRules.filter((r) => r.pricingType === 'handling_surcharge' && r.isStackable);

  if (primaryRule) {
    if (primaryRule.pricingType === 'manual_quote') {
      return {
        status: 'quotation_required',
        chargeAmount: null,
        currency: 'BDT',
        chargeableWeightKg: chargeableWeight,
        appliedBreakdown: [],
        reasonCode: 'MANUAL_QUOTE_REQUIRED',
        messageEn: 'Delivery charge requires manual quotation for this shipment.',
        messageBn: 'এই শিপমেন্টের ডেলিভারি চার্জের জন্য ম্যানুয়াল কোটেশন প্রয়োজন।',
      };
    }

    if (primaryRule.pricingType === 'free_above') {
      return {
        status: 'calculated',
        chargeAmount: 0,
        currency: 'BDT',
        chargeableWeightKg: chargeableWeight,
        appliedBreakdown: [{ label: `Free Delivery Rule (${primaryRule.ruleCode})`, amount: 0 }],
        reasonCode: 'FREE_DELIVERY_RULE',
        messageEn: 'Eligible for free delivery rule.',
        messageBn: 'বিনামূল্যে ডেলিভারি নিয়মের জন্য উপযুক্ত।',
      };
    }

    let total = new Decimal(primaryRule.baseAmount || 0);
    if (primaryRule.pricingType === 'weight') {
      if (chargeableWeight == null) {
        return {
          status: 'quotation_required',
          chargeAmount: null,
          currency: 'BDT',
          chargeableWeightKg: null,
          appliedBreakdown: [],
          reasonCode: 'WEIGHT_REQUIRED',
          messageEn: 'Package weight is required to compute weight-based delivery charge.',
          messageBn: 'ওজন ভিত্তিক ডেলিভারি চার্জ হিসাবের জন্য প্যাকেজের ওজন প্রয়োজন।',
        };
      }
      total = total.plus(new Decimal(chargeableWeight).mul(primaryRule.ratePerUnit || 0));
    } else if (primaryRule.pricingType === 'package') {
      total = total.plus(new Decimal(Math.max(1, input.packageCount)).mul(primaryRule.ratePerUnit || 0));
    } else if (primaryRule.pricingType === 'quantity') {
      total = total.plus(new Decimal(Math.max(0, input.totalQuantity)).mul(primaryRule.ratePerUnit || 0));
    } else if (primaryRule.pricingType === 'distance') {
      if (!(input.distanceKm && input.distanceKm > 0)) {
        return {
          status: 'quotation_required',
          chargeAmount: null,
          currency: 'BDT',
          chargeableWeightKg: chargeableWeight,
          appliedBreakdown: [],
          reasonCode: 'DISTANCE_REQUIRED',
          messageEn: 'Verified distance (km) is required for distance-based delivery pricing.',
          messageBn: 'দূরত্ব ভিত্তিক ডেলিভারি চার্জের জন্য যাচাইকৃত দূরত্ব প্রয়োজন।',
        };
      }
      total = total.plus(new Decimal(input.distanceKm).mul(primaryRule.ratePerUnit || 0));
    }

    breakdown.push({ label: `Rule ${primaryRule.ruleCode}`, amount: roundMoney(total) });

    for (const s of surcharges) {
      const sAmt = roundMoney(new Decimal(s.baseAmount || 0).plus(new Decimal(s.ratePerUnit || 0)));
      total = total.plus(sAmt);
      breakdown.push({ label: `Handling Surcharge (${s.ruleCode})`, amount: sAmt });
    }

    if (primaryRule.minCharge != null && total.lt(primaryRule.minCharge)) {
      total = new Decimal(primaryRule.minCharge);
    }
    if (primaryRule.maxCharge != null && total.gt(primaryRule.maxCharge)) {
      total = new Decimal(primaryRule.maxCharge);
    }

    return {
      status: 'calculated',
      chargeAmount: roundMoney(total),
      currency: 'BDT',
      chargeableWeightKg: chargeableWeight,
      appliedBreakdown: breakdown,
      reasonCode: 'RULE_APPLIED',
      messageEn: 'Delivery charge calculated from configured pricing rule.',
      messageBn: 'নির্ধারিত প্রাইসিং নিয়ম অনুযায়ী ডেলিভারি চার্জ হিসাব করা হয়েছে।',
    };
  }

  // Method-level explicit manual quote
  if (input.methodPricingMode === 'manual_quote' && !input.zonePricingConfigured) {
    return {
      status: 'quotation_required',
      chargeAmount: null,
      currency: 'BDT',
      chargeableWeightKg: chargeableWeight,
      appliedBreakdown: [],
      reasonCode: 'QUOTATION_REQUIRED',
      messageEn: 'Delivery pricing is not configured for automatic calculation; manual quote required.',
      messageBn: 'স্বয়ংক্রিয় ডেলিভারি চার্জ নির্ধারিত নেই; ম্যানুয়াল কোটেশন প্রয়োজন।',
    };
  }

  // Method-level fixed charge
  if (input.methodPricingMode === 'fixed' && input.methodFixedCharge != null) {
    const fixed = roundMoney(input.methodFixedCharge);
    return {
      status: 'calculated',
      chargeAmount: fixed,
      currency: 'BDT',
      chargeableWeightKg: chargeableWeight,
      appliedBreakdown: [{ label: 'Fixed Method Charge', amount: fixed }],
      reasonCode: 'METHOD_FIXED',
      messageEn: 'Fixed delivery charge applied.',
      messageBn: 'নির্ধারিত ফিক্সড ডেলিভারি চার্জ প্রযোজ্য হয়েছে।',
    };
  }

  // Zone-based calculation
  if (input.zoneRequired && input.deliveryZoneId == null) {
    return {
      status: 'unavailable',
      chargeAmount: null,
      currency: 'BDT',
      chargeableWeightKg: chargeableWeight,
      appliedBreakdown: [],
      reasonCode: 'ZONE_REQUIRED',
      messageEn: 'Select a delivery zone to calculate delivery charges.',
      messageBn: 'ডেলিভারি চার্জ হিসাবের জন্য একটি ডেলিভারি জোন নির্বাচন করুন।',
    };
  }

  if (input.deliveryZoneId != null && input.zonePricingConfigured) {
    if (input.zoneFreeAboveAmount != null && input.orderSubtotal >= input.zoneFreeAboveAmount) {
      return {
        status: 'calculated',
        chargeAmount: 0,
        currency: 'BDT',
        chargeableWeightKg: chargeableWeight,
        appliedBreakdown: [{ label: 'Free Delivery Threshold Met', amount: 0 }],
        reasonCode: 'ZONE_FREE_ABOVE',
        messageEn: 'Order subtotal qualifies for free delivery in this zone.',
        messageBn: 'এই জোনে বিনামূল্যে ডেলিভারির শর্ত পূরণ হয়েছে।',
      };
    }

    let total = new Decimal(input.zoneBaseCharge ?? 0);
    breakdown.push({ label: 'Zone Base Charge', amount: roundMoney(total) });

    if (input.zonePerKgCharge && input.zonePerKgCharge > 0 && chargeableWeight && chargeableWeight > 0) {
      const wCost = new Decimal(chargeableWeight).mul(input.zonePerKgCharge);
      total = total.plus(wCost);
      breakdown.push({ label: `Weight Charge (${chargeableWeight} kg)`, amount: roundMoney(wCost) });
    }
    if (input.zonePerPackageCharge && input.zonePerPackageCharge > 0 && input.packageCount > 1) {
      const pCost = new Decimal(input.packageCount - 1).mul(input.zonePerPackageCharge);
      total = total.plus(pCost);
      breakdown.push({ label: `Additional Packages (${input.packageCount - 1})`, amount: roundMoney(pCost) });
    }
    if (input.zonePerUnitCharge && input.zonePerUnitCharge > 0 && input.totalQuantity > 0) {
      const uCost = new Decimal(input.totalQuantity).mul(input.zonePerUnitCharge);
      total = total.plus(uCost);
      breakdown.push({ label: 'Quantity Charge', amount: roundMoney(uCost) });
    }
    if (input.zoneHandlingSurcharge && input.zoneHandlingSurcharge > 0) {
      total = total.plus(input.zoneHandlingSurcharge);
      breakdown.push({ label: 'Handling Surcharge', amount: roundMoney(input.zoneHandlingSurcharge) });
    }

    if (input.zoneMinCharge != null && total.lt(input.zoneMinCharge)) {
      total = new Decimal(input.zoneMinCharge);
    }
    if (input.zoneMaxCharge != null && total.gt(input.zoneMaxCharge)) {
      total = new Decimal(input.zoneMaxCharge);
    }

    return {
      status: 'calculated',
      chargeAmount: roundMoney(total),
      currency: 'BDT',
      chargeableWeightKg: chargeableWeight,
      appliedBreakdown: breakdown,
      reasonCode: 'ZONE_CALCULATED',
      messageEn: 'Delivery charge calculated from zone configuration.',
      messageBn: 'জোন কনফিগারেশন অনুযায়ী ডেলিভারি চার্জ হিসাব করা হয়েছে।',
    };
  }

  return {
    status: 'quotation_required',
    chargeAmount: null,
    currency: 'BDT',
    chargeableWeightKg: chargeableWeight,
    appliedBreakdown: [],
    reasonCode: 'PRICING_UNCONFIGURED',
    messageEn: 'No active pricing rate configured for the selected delivery method and zone.',
    messageBn: 'নির্বাচিত ডেলিভারি পদ্ধতি ও জোনের জন্য কোনো সক্রিয় চার্জ নির্ধারিত নেই।',
  };
}

/**
 * Centralized Delivery Eligibility Gate.
 * Prevents unauthorized or premature dispatch of incomplete/rejected/over-allocated orders.
 */
export function evaluateShipmentEligibility(
  input: ShipmentEligibilityInput,
): ShipmentEligibilityResult {
  const issues: ShipmentEligibilityIssue[] = [];
  const remainingEligibleQty = Math.max(0, input.orderedQty - input.alreadyAllocatedQty);

  if (['pending', 'cancelled', 'rejected', 'refunded'].includes(input.orderStatusKey)) {
    issues.push({
      code: 'ORDER_NOT_ELIGIBLE',
      severity: 'blocking',
      messageEn: `Order status "${input.orderStatusKey}" is not eligible for shipment.`,
      messageBn: `"${input.orderStatusKey}" অবস্থায় থাকা অর্ডার শিপমেন্টের জন্য উপযুক্ত নয়।`,
    });
  }
  if (input.isOnHold) {
    issues.push({
      code: 'ORDER_ON_HOLD',
      severity: 'blocking',
      messageEn: 'Order is currently on hold and cannot be dispatched.',
      messageBn: 'অর্ডারটি বর্তমানে স্থগিত রয়েছে এবং ডিসপ্যাচ করা যাবে না।',
    });
  }
  if (input.hasBlockingCancellationRequest) {
    issues.push({
      code: 'CANCELLATION_PENDING',
      severity: 'blocking',
      messageEn: 'Order has a pending cancellation request blocking shipment.',
      messageBn: 'অর্ডার বাতিলের আবেদন বিবেচনাধীন থাকায় শিপমেন্ট স্থগিত।',
    });
  }
  if (input.requiresArtwork && !['approved', 'bypassed'].includes(input.artworkStatusContract)) {
    issues.push({
      code: 'ARTWORK_NOT_APPROVED',
      severity: 'blocking',
      messageEn: 'Approved artwork is required before shipment.',
      messageBn: 'শিপমেন্টের আগে অনুমোদিত আর্টওয়ার্ক প্রয়োজন।',
    });
  }
  if (!input.productionCompleted) {
    issues.push({
      code: 'PRODUCTION_INCOMPLETE',
      severity: 'blocking',
      messageEn: 'Production is not yet completed for this shipment.',
      messageBn: 'এই শিপমেন্টের প্রোডাকশন এখনো সম্পন্ন হয়নি।',
    });
  }
  if (!input.qcReleased) {
    issues.push({
      code: 'QC_NOT_RELEASED',
      severity: 'blocking',
      messageEn: 'Quality control release is required before shipping.',
      messageBn: 'শিপমেন্টের আগে কোয়ালিটি কন্ট্রোল (QC) ছাড়পত্র প্রয়োজন।',
    });
  }
  if (input.requestedShipQty <= 0) {
    issues.push({
      code: 'INVALID_SHIP_QUANTITY',
      severity: 'blocking',
      messageEn: 'Shipment quantity must be greater than zero.',
      messageBn: 'শিপমেন্ট পরিমাণ শূন্যের বেশি হতে হবে।',
    });
  }
  if (input.requestedShipQty > remainingEligibleQty) {
    issues.push({
      code: 'EXCEEDS_ORDER_QUANTITY',
      severity: 'blocking',
      messageEn: `Requested quantity (${input.requestedShipQty}) exceeds remaining eligible order quantity (${remainingEligibleQty}).`,
      messageBn: `চাওয়া পরিমাণ (${input.requestedShipQty}) অবশিষ্ট অনুমোদিত অর্ডার পরিমাণের (${remainingEligibleQty}) চেয়ে বেশি।`,
    });
  }
  if (input.acceptedFinishedQty > 0 && input.requestedShipQty > input.acceptedFinishedQty) {
    issues.push({
      code: 'EXCEEDS_ACCEPTED_FINISHED_QTY',
      severity: 'blocking',
      messageEn: `Shipment quantity (${input.requestedShipQty}) exceeds accepted finished goods (${input.acceptedFinishedQty}).`,
      messageBn: `শিপমেন্ট পরিমাণ অনুমোদিত তৈরি পণ্যের চেয়ে বেশি।`,
    });
  }
  if (input.packagedQty > 0 && input.packagedQty < input.requestedShipQty) {
    issues.push({
      code: 'PACKAGING_INCOMPLETE',
      severity: 'warning',
      messageEn: `Packaged quantity (${input.packagedQty}) is less than requested shipment quantity (${input.requestedShipQty}).`,
      messageBn: `প্যাকেজ করা পরিমাণ শিপমেন্ট পরিমাণের চেয়ে কম।`,
    });
  }
  if (input.stockCheckRequired && input.availableStockQty < input.requestedShipQty) {
    issues.push({
      code: 'INSUFFICIENT_FINISHED_STOCK',
      severity: 'blocking',
      messageEn: `Insufficient finished goods stock (${input.availableStockQty} available, ${input.requestedShipQty} needed).`,
      messageBn: `পর্যাপ্ত তৈরি পণ্য স্টক নেই (${input.availableStockQty} উপলব্ধ)।`,
    });
  }
  if (!input.hasApprovedDeliveryMethod) {
    issues.push({
      code: 'DELIVERY_METHOD_REQUIRED',
      severity: 'blocking',
      messageEn: 'An active delivery method must be selected.',
      messageBn: 'একটি সক্রিয় ডেলিভারি পদ্ধতি নির্বাচন করতে হবে।',
    });
  }
  if (input.requiresAddress && !input.hasValidAddress) {
    issues.push({
      code: 'ADDRESS_REQUIRED',
      severity: 'blocking',
      messageEn: 'A complete recipient delivery address is required.',
      messageBn: 'সম্পূর্ণ ডেলিভারি ঠিকানা প্রদান করা আবশ্যক।',
    });
  }
  if (
    input.requiredAdvanceAmount > 0 &&
    input.verifiedPaidAmount < input.requiredAdvanceAmount &&
    !input.hasAuthorizedCreditTerms
  ) {
    issues.push({
      code: 'ADVANCE_PAYMENT_REQUIRED',
      severity: 'blocking',
      messageEn: `Required advance payment (৳${input.requiredAdvanceAmount.toFixed(2)}) has not been verified.`,
      messageBn: `নির্ধারিত অগ্রিম পেমেন্ট (৳${input.requiredAdvanceAmount.toFixed(2)}) যাচাই হয়নি।`,
    });
  }
  if (input.codAmountRequested > 0) {
    if (!input.isCodAllowed) {
      issues.push({
        code: 'COD_NOT_ALLOWED',
        severity: 'blocking',
        messageEn: 'Cash on Delivery is not allowed for this delivery method, zone, or order.',
        messageBn: 'এই ডেলিভারি পদ্ধতি, জোন বা অর্ডারের জন্য ক্যাশ অন ডেলিভারি অনুমোদিত নয়।',
      });
    }
    if (input.codAmountRequested > input.orderDueAmount + 0.009) {
      issues.push({
        code: 'COD_EXCEEDS_DUE',
        severity: 'blocking',
        messageEn: `COD amount (৳${input.codAmountRequested.toFixed(2)}) exceeds outstanding order due (৳${input.orderDueAmount.toFixed(2)}).`,
        messageBn: `সিওডি পরিমাণ বকেয়া অর্থের চেয়ে বেশি হতে পারে না।`,
      });
    }
  }

  return {
    eligible: !issues.some((i) => i.severity === 'blocking'),
    issues,
    remainingEligibleQty,
  };
}

/**
 * Decimal-safe Cash on Delivery calculation preventing duplicate collection across multiple shipments.
 */
export function calculateEligibleCodAmount(input: CodCalculationInput): CodCalculationResult {
  const gross = new Decimal(input.invoiceOrOrderTotal || 0)
    .plus(input.deliveryChargeAlreadyInTotal ? 0 : input.deliveryCharge || 0)
    .plus(input.codServiceFee || 0);

  const credits = new Decimal(input.verifiedAdvancePayments || 0)
    .plus(input.allocatedPayments || 0)
    .plus(input.approvedCreditNotes || 0)
    .minus(input.refundAdjustments || 0);

  const netOutstanding = Decimal.max(0, gross.minus(credits));
  const alreadyCommitted = new Decimal(input.previouslyCollectedCod || 0).plus(
    input.otherActiveShipmentCodCommitments || 0,
  );
  const maxEligible = Decimal.max(0, netOutstanding.minus(alreadyCommitted));

  return {
    grossObligation: roundMoney(gross),
    totalCreditsAndPayments: roundMoney(Decimal.max(0, credits)),
    netOutstandingReceivable: roundMoney(netOutstanding),
    maxEligibleCodAmount: roundMoney(maxEligible),
    recommendedCodAmount: roundMoney(maxEligible),
  };
}

/**
 * Reconcile courier COD settlement with zero artificial balancing entries.
 */
export function reconcileCodSettlement(
  input: SettlementReconciliationInput,
): SettlementReconciliationResult {
  const totalFees = new Decimal(input.deliveryFeeDeduction || 0)
    .plus(input.codFeeDeduction || 0)
    .plus(input.otherDeductions || 0)
    .minus(input.adjustmentAmount || 0);

  const expectedNet = new Decimal(input.settledGrossTotal || 0).minus(totalFees);
  const received = new Decimal(input.actualReceivedFunds || 0);
  const variance = received.minus(expectedNet);
  const remainingReceivable = Decimal.max(
    0,
    new Decimal(input.expectedTotal || 0).minus(input.settledGrossTotal || 0),
  );

  let outcome: SettlementReconciliationResult['outcome'] = 'reconciled';
  if (input.isDisputed) {
    outcome = 'disputed';
  } else if (input.hasDuplicateItems) {
    outcome = 'duplicate';
  } else if (input.hasUnmatchedItems) {
    outcome = 'unmatched';
  } else if (input.settledGrossTotal <= 0 && input.expectedTotal > 0) {
    outcome = 'missing';
  } else if (variance.abs().lte(0.01) && remainingReceivable.lte(0.01)) {
    outcome = 'reconciled';
  } else if (variance.gt(0.01)) {
    outcome = 'over_remittance';
  } else if (variance.lt(-0.01)) {
    outcome = 'under_remittance';
  } else if (remainingReceivable.gt(0.01)) {
    outcome = 'partial';
  }

  return {
    totalFeesAndDeductions: roundMoney(totalFees),
    expectedNetRemittance: roundMoney(expectedNet),
    varianceAmount: roundMoney(variance),
    remainingReceivable: roundMoney(remainingReceivable),
    outcome,
  };
}

/**
 * Opaque tracking token generation & SHA-256 hashing.
 */
export function generateOpaqueTrackingToken(): { rawToken: string; tokenHash: string } {
  const rawToken = `CLT-${crypto.randomBytes(12).toString('base64url').toUpperCase()}`;
  return { rawToken, tokenHash: hashTrackingToken(rawToken) };
}

export function hashTrackingToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken.trim()).digest('hex');
}

/**
 * Optional single-use delivery/pickup verification code (separate from auth OTPs).
 */
export function generateDeliveryVerificationCode(): { code: string; codeHash: string } {
  const num = crypto.randomInt(100000, 999999);
  const code = String(num);
  return { code, codeHash: crypto.createHash('sha256').update(code).digest('hex') };
}

export function verifyHashedCode(inputCode: string, expectedHash: string): boolean {
  const actualHash = crypto.createHash('sha256').update(inputCode.trim()).digest('hex');
  const a = Buffer.from(actualHash, 'hex');
  const b = Buffer.from(expectedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * HMAC-SHA256 webhook signature & timestamp replay guard.
 */
export function verifyCourierWebhookSignature(params: {
  rawBody: string;
  signatureHeader: string;
  secret: string;
  timestampHeader?: string | null;
  maxAgeSeconds?: number;
}): { valid: boolean; reason?: string } {
  if (!params.secret) return { valid: false, reason: 'WEBHOOK_SECRET_NOT_CONFIGURED' };
  if (!params.signatureHeader) return { valid: false, reason: 'SIGNATURE_MISSING' };

  if (params.timestampHeader) {
    const ts = Number(params.timestampHeader);
    const maxAge = params.maxAgeSeconds ?? 300;
    const nowSec = Math.floor(Date.now() / 1000);
    if (!Number.isFinite(ts) || Math.abs(nowSec - ts) > maxAge) {
      return { valid: false, reason: 'TIMESTAMP_OUT_OF_WINDOW' };
    }
  }

  const normalized = params.signatureHeader.replace(/^sha256=/i, '').trim().toLowerCase();
  const payload = params.timestampHeader ? `${params.timestampHeader}.${params.rawBody}` : params.rawBody;
  const expected = crypto.createHmac('sha256', params.secret).update(payload).digest('hex').toLowerCase();

  try {
    const a = Buffer.from(normalized, 'hex');
    const b = Buffer.from(expected, 'hex');
    if (a.length !== b.length || a.length === 0) return { valid: false, reason: 'SIGNATURE_MISMATCH' };
    return crypto.timingSafeEqual(a, b) ? { valid: true } : { valid: false, reason: 'SIGNATURE_MISMATCH' };
  } catch {
    return { valid: false, reason: 'SIGNATURE_MALFORMED' };
  }
}

/**
 * Magic-byte MIME verification for private delivery evidence storage.
 */
export function sniffDeliveryEvidenceMime(buffer: Buffer, originalName: string): string {
  const ext = path.extname(originalName).toLowerCase();
  if (buffer.length < 12) throw new Error('EVIDENCE_FILE_TOO_SMALL');

  const isPdf = buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  const isPng =
    buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isWebp =
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP';

  if (ext === '.pdf' && isPdf) return 'application/pdf';
  if (ext === '.png' && isPng) return 'image/png';
  if ((ext === '.jpg' || ext === '.jpeg') && isJpeg) return 'image/jpeg';
  if (ext === '.webp' && isWebp) return 'image/webp';

  throw new Error('UNSUPPORTED_OR_MISMATCHED_EVIDENCE_SIGNATURE');
}

export function resolveSafeDeliveryPath(rootDir: string, relativePath: string): string {
  const normalizedRoot = path.resolve(rootDir);
  const resolved = path.resolve(normalizedRoot, relativePath);
  if (!resolved.startsWith(`${normalizedRoot}${path.sep}`)) {
    throw new Error('PATH_TRAVERSAL_BLOCKED');
  }
  return resolved;
}

/**
 * Neutralize spreadsheet formula injection on CSV exports.
 */
export function sanitizeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

/**
 * Genuine Code 39 Barcode SVG generator (machine-readable, never decorative fake patterns).
 */
const CODE39_PATTERNS: Record<string, string> = {
  '0': 'nnnwwnwnn', '1': 'wnnwnnnnw', '2': 'nnwwnnnnw', '3': 'wnwwnnnnn', '4': 'nnnwwnnnw',
  '5': 'wnnwwnnnn', '6': 'nnwwwnnnn', '7': 'nnnwnnwnw', '8': 'wnnwnnwnn', '9': 'nnwwnnwnn',
  A: 'wnnnnwnnw', B: 'nnwnnwnnw', C: 'wnwnnwnnn', D: 'nnnnwwnnw', E: 'wnnnwwnnn',
  F: 'nnwnwwnnn', G: 'nnnnnwwnw', H: 'wnnnnwwnn', I: 'nnwnnwwnn', J: 'nnnnwwwnn',
  K: 'wnnnnnnww', L: 'nnwnnnnww', M: 'wnwnnnnwn', N: 'nnnnwnnww', O: 'wnnnwnnwn',
  P: 'nnwnwnnwn', Q: 'nnnnnnwww', R: 'wnnnnnwwn', S: 'nnwnnnwwn', T: 'nnnnwnwwn',
  U: 'wwnnnnnnw', V: 'nwwnnnnnw', W: 'wwwnnnnnn', X: 'nwnnwnnnw', Y: 'wwnnwnnnn',
  Z: 'nwwnwnnnn', '-': 'nwnnnnwnw', '.': 'wwnnnnwnn', ' ': 'nwwnnnwnn', $: 'nwnwnwnnn',
  '/': 'nwnwnnnwn', '+': 'nwnnnwnwn', '%': 'nnnwnwnwn', '*': 'nwnnwnwnn',
};

export function generateCode39BarcodeSvg(value: string, height = 44): string {
  const clean = value.toUpperCase().replace(/[^0-9A-Z\-. $/+%]/g, '');
  if (!clean) return '';
  const encoded = `*${clean}*`;
  const narrow = 1.6;
  const wide = 4;
  let x = 8;
  const rects: string[] = [];

  for (const ch of encoded) {
    const pattern = CODE39_PATTERNS[ch];
    if (!pattern) continue;
    for (let i = 0; i < pattern.length; i += 1) {
      const w = pattern[i] === 'w' ? wide : narrow;
      if (i % 2 === 0) {
        rects.push(`<rect x="${x.toFixed(1)}" y="4" width="${w}" height="${height}" fill="#142B4A" />`);
      }
      x += w;
    }
    x += narrow; // inter-character gap
  }

  const totalWidth = Math.ceil(x + 8);
  const safeLabel = clean.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalWidth} ${height + 20}" width="${totalWidth}" height="${height + 20}" role="img" aria-label="Barcode ${safeLabel}"><rect width="100%" height="100%" fill="#FFFFFF"/>${rects.join('')}<text x="${(totalWidth / 2).toFixed(1)}" y="${height + 16}" font-family="monospace" font-size="11" text-anchor="middle" fill="#142B4A">${safeLabel}</text></svg>`;
}

/**
 * Redact PII strictly for public tracking responses.
 */
export function buildCustomerSafeTrackingView(row: {
  shipmentNumber: string;
  orderNumber: string;
  statusKey: DeliveryStatusKey;
  deliveryMethodNameEn: string;
  deliveryMethodNameBn: string;
  courierName: string | null;
  trackingReference: string | null;
  district: string | null;
  packageCount: number;
  expectedDeliveryDate: string | null;
  expectedDeliveryEndDate: string | null;
  dispatchedAt: string | null;
  deliveredAt: string | null;
  timeline: Array<{
    toStatusKey: string;
    reason: string | null;
    createdAt: string;
  }>;
}) {
  return {
    shipmentNumber: row.shipmentNumber,
    orderNumber: row.orderNumber,
    statusKey: row.statusKey,
    deliveryMethodNameEn: row.deliveryMethodNameEn,
    deliveryMethodNameBn: row.deliveryMethodNameBn,
    courierName: row.courierName,
    trackingReference: row.trackingReference,
    destinationArea: row.district || null, // Area/district only — no street address, phone, or email
    packageCount: row.packageCount,
    expectedDeliveryDate: row.expectedDeliveryDate,
    expectedDeliveryEndDate: row.expectedDeliveryEndDate,
    dispatchedAt: row.dispatchedAt,
    deliveredAt: row.deliveredAt,
    timeline: row.timeline,
  };
}

/**
 * Calculate delivery performance metrics honestly with explicit denominators.
 * Returns null instead of fabricating 0% or 100% when denominator is 0.
 */
export function calculateDeliveryPerformanceMetrics(stats: {
  deliveredCount: number;
  firstAttemptDeliveredCount: number;
  onTimeDeliveredCount: number;
  deliveredWithDueDateCount: number;
  avgDeliveryHoursSum: number;
  avgDeliveryHoursCount: number;
}) {
  const firstAttemptRate =
    stats.deliveredCount > 0
      ? roundMoney(new Decimal(stats.firstAttemptDeliveredCount).div(stats.deliveredCount).mul(100))
      : null;
  const onTimeRate =
    stats.deliveredWithDueDateCount > 0
      ? roundMoney(new Decimal(stats.onTimeDeliveredCount).div(stats.deliveredWithDueDateCount).mul(100))
      : null;
  const avgDurationHours =
    stats.avgDeliveryHoursCount > 0
      ? roundMoney(new Decimal(stats.avgDeliveryHoursSum).div(stats.avgDeliveryHoursCount))
      : null;

  return {
    firstAttemptDeliveryRatePct: firstAttemptRate,
    firstAttemptDenominator: stats.deliveredCount,
    onTimeDeliveryRatePct: onTimeRate,
    onTimeDenominator: stats.deliveredWithDueDateCount,
    averageDeliveryDurationHours: avgDurationHours,
    averageDurationDenominator: stats.avgDeliveryHoursCount,
  };
}

/**
 * Validate tracking URL template safely (https only, no credentials).
 */
export function buildSafeCourierTrackingUrl(
  template: string | null | undefined,
  trackingNumber: string | null | undefined,
): string | null {
  if (!template || !trackingNumber) return null;
  const trimmed = template.trim();
  if (!/^https:\/\//i.test(trimmed)) return null;
  if (/password|token|secret|api_key|key=/i.test(trimmed)) return null;
  const encoded = encodeURIComponent(trackingNumber.trim());
  return trimmed.includes('{tracking}') ? trimmed.replace(/\{tracking\}/g, encoded) : `${trimmed}${encoded}`;
}
