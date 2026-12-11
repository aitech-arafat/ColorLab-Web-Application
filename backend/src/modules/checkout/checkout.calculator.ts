import crypto from 'node:crypto';
import { Decimal } from 'decimal.js';
import { isValidBangladeshPhone } from '../../utils/sanitizeText.js';

export interface CanonicalCartSpecInput {
  productId: number;
  productVariantId?: number | null;
  width?: number | null;
  height?: number | null;
  dimensionUnit?: string;
  pageCount?: number | null;
  sideMode?: 'single_side' | 'double_side';
  colorMode?: string;
  paperTypeId?: number | null;
  gsm?: number | null;
  coverPaperTypeId?: number | null;
  coverGsm?: number | null;
  finishingOptionCodes?: string[];
  finishingOptionIds?: number[];
  isUrgent?: boolean;
  includeDesignService?: boolean;
  selections?: Record<string, string | number | boolean | string[]>;
}

function stableSortValue(val: unknown): unknown {
  if (Array.isArray(val)) {
    return val.map((item) => stableSortValue(item)).sort((a, b) =>
      JSON.stringify(a).localeCompare(JSON.stringify(b)),
    );
  }
  if (val && typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(val as Record<string, unknown>).sort()) {
      const v = (val as Record<string, unknown>)[key];
      if (v !== undefined && v !== null && v !== '') {
        out[key] = stableSortValue(v);
      }
    }
    return out;
  }
  return val;
}

export function buildCanonicalSpecHash(input: CanonicalCartSpecInput): string {
  const canonical = stableSortValue({
    productId: Number(input.productId),
    productVariantId: input.productVariantId ? Number(input.productVariantId) : null,
    width: input.width !== undefined && input.width !== null ? Number(input.width) : null,
    height: input.height !== undefined && input.height !== null ? Number(input.height) : null,
    dimensionUnit: input.dimensionUnit ?? 'in',
    pageCount: input.pageCount ? Number(input.pageCount) : null,
    sideMode: input.sideMode ?? 'double_side',
    colorMode: input.colorMode ?? 'full_color_cmyk',
    paperTypeId: input.paperTypeId ? Number(input.paperTypeId) : null,
    gsm: input.gsm ? Number(input.gsm) : null,
    coverPaperTypeId: input.coverPaperTypeId ? Number(input.coverPaperTypeId) : null,
    coverGsm: input.coverGsm ? Number(input.coverGsm) : null,
    finishingOptionCodes: [...(input.finishingOptionCodes ?? [])].sort(),
    finishingOptionIds: [...(input.finishingOptionIds ?? [])].sort((a, b) => a - b),
    isUrgent: Boolean(input.isUrgent),
    includeDesignService: Boolean(input.includeDesignService),
    selections: input.selections ?? {},
  });

  return crypto.createHash('sha256').update(JSON.stringify(canonical), 'utf8').digest('hex');
}

export function computeRequestPayloadHash(payload: unknown): string {
  return crypto
    .createHash('sha256')
    .update(JSON.stringify(stableSortValue(payload)), 'utf8')
    .digest('hex');
}

export interface CouponCandidate {
  id: number;
  code: string;
  description: string | null;
  scope: 'all_orders' | 'product' | 'category' | 'customer_group';
  applicableProductIds: number[];
  applicableCategoryIds: number[];
  applicableGroupIds: number[];
  discountType: 'percentage' | 'fixed_amount';
  discountValue: number;
  minOrderAmount: number;
  maxDiscountAmount: number | null;
  usageLimit: number | null;
  usageCount: number;
  perCustomerLimit: number | null;
  stackMode: 'stackable' | 'exclusive';
  startsAt: string | null;
  expiresAt: string | null;
  isActive: boolean;
  isArchived: boolean;
}

export interface CouponEvaluationItem {
  productId: number;
  categoryId: number;
  subtotalAfterAutomaticDiscount: number;
  hasAutomaticDiscount: boolean;
  isManualQuote: boolean;
}

export interface CouponEvaluationResult {
  valid: boolean;
  reasonCode:
    | 'VALID'
    | 'COUPON_NOT_FOUND'
    | 'COUPON_INACTIVE'
    | 'COUPON_NOT_STARTED'
    | 'COUPON_EXPIRED'
    | 'COUPON_USAGE_LIMIT_REACHED'
    | 'COUPON_CUSTOMER_LIMIT_REACHED'
    | 'COUPON_MIN_ORDER_NOT_MET'
    | 'COUPON_NOT_ELIGIBLE_ITEMS'
    | 'COUPON_CANNOT_STACK_EXCLUSIVE';
  messageEn: string;
  messageBn: string;
  discountAmount: number;
  eligibleSubtotal: number;
}

export function evaluateCouponEligibility(params: {
  coupon: CouponCandidate | null;
  items: CouponEvaluationItem[];
  customerGroupId: number | null;
  customerRedemptionCount: number;
  now?: Date;
}): CouponEvaluationResult {
  const { coupon, items, customerGroupId, customerRedemptionCount } = params;
  const nowMs = (params.now ?? new Date()).getTime();

  if (!coupon || coupon.isArchived) {
    return {
      valid: false,
      reasonCode: 'COUPON_NOT_FOUND',
      messageEn: 'Coupon code does not exist.',
      messageBn: 'কুপন কোডটি সঠিক নয়।',
      discountAmount: 0,
      eligibleSubtotal: 0,
    };
  }

  if (!coupon.isActive) {
    return {
      valid: false,
      reasonCode: 'COUPON_INACTIVE',
      messageEn: 'This coupon is currently inactive.',
      messageBn: 'এই কুপনটি বর্তমানে নিষ্ক্রিয়।',
      discountAmount: 0,
      eligibleSubtotal: 0,
    };
  }

  if (coupon.startsAt && new Date(coupon.startsAt).getTime() > nowMs) {
    return {
      valid: false,
      reasonCode: 'COUPON_NOT_STARTED',
      messageEn: 'This coupon promotion has not started yet.',
      messageBn: 'এই কুপনের সময়সীমা এখনো শুরু হয়নি।',
      discountAmount: 0,
      eligibleSubtotal: 0,
    };
  }

  if (coupon.expiresAt && new Date(coupon.expiresAt).getTime() < nowMs) {
    return {
      valid: false,
      reasonCode: 'COUPON_EXPIRED',
      messageEn: 'This coupon has expired.',
      messageBn: 'এই কুপনের মেয়াদ শেষ হয়ে গেছে।',
      discountAmount: 0,
      eligibleSubtotal: 0,
    };
  }

  if (coupon.usageLimit !== null && coupon.usageCount >= coupon.usageLimit) {
    return {
      valid: false,
      reasonCode: 'COUPON_USAGE_LIMIT_REACHED',
      messageEn: 'This coupon has reached its maximum usage limit.',
      messageBn: 'এই কুপনটির সর্বোচ্চ ব্যবহার সীমা পূর্ণ হয়েছে।',
      discountAmount: 0,
      eligibleSubtotal: 0,
    };
  }

  if (coupon.perCustomerLimit !== null && customerRedemptionCount >= coupon.perCustomerLimit) {
    return {
      valid: false,
      reasonCode: 'COUPON_CUSTOMER_LIMIT_REACHED',
      messageEn: 'You have reached the usage limit for this coupon.',
      messageBn: 'আপনি এই কুপনটির সর্বোচ্চ ব্যবহার সীমায় পৌঁছেছেন।',
      discountAmount: 0,
      eligibleSubtotal: 0,
    };
  }

  if (coupon.scope === 'customer_group') {
    if (!customerGroupId || !coupon.applicableGroupIds.includes(customerGroupId)) {
      return {
        valid: false,
        reasonCode: 'COUPON_NOT_ELIGIBLE_ITEMS',
        messageEn: 'Your customer account group is not eligible for this coupon.',
        messageBn: 'আপনার কাস্টমার গ্রুপের জন্য এই কুপনটি প্রযোজ্য নয়।',
        discountAmount: 0,
        eligibleSubtotal: 0,
      };
    }
  }

  const eligibleItems = items.filter((item) => {
    if (item.isManualQuote || item.subtotalAfterAutomaticDiscount <= 0) return false;
    if (coupon.scope === 'product') {
      return coupon.applicableProductIds.includes(item.productId);
    }
    if (coupon.scope === 'category') {
      return coupon.applicableCategoryIds.includes(item.categoryId);
    }
    return true;
  });

  if (eligibleItems.length === 0) {
    return {
      valid: false,
      reasonCode: 'COUPON_NOT_ELIGIBLE_ITEMS',
      messageEn: 'None of the items in your cart qualify for this coupon.',
      messageBn: 'আপনার কার্টের কোনো পণ্য এই কুপনের আওতায় পড়ে না।',
      discountAmount: 0,
      eligibleSubtotal: 0,
    };
  }

  if (
    coupon.stackMode === 'exclusive' &&
    eligibleItems.some((item) => item.hasAutomaticDiscount)
  ) {
    return {
      valid: false,
      reasonCode: 'COUPON_CANNOT_STACK_EXCLUSIVE',
      messageEn: 'This exclusive coupon cannot be combined with already-discounted items.',
      messageBn: 'এই কুপনটি ইতিমধ্যে ডিসকাউন্টপ্রাপ্ত পণ্যের সাথে একসাথে ব্যবহার করা যাবে না।',
      discountAmount: 0,
      eligibleSubtotal: 0,
    };
  }

  const cartOrderTotal = items.reduce(
    (sum, item) => sum.plus(new Decimal(item.subtotalAfterAutomaticDiscount)),
    new Decimal(0),
  );
  const eligibleSubtotalDec = eligibleItems.reduce(
    (sum, item) => sum.plus(new Decimal(item.subtotalAfterAutomaticDiscount)),
    new Decimal(0),
  );

  if (cartOrderTotal.lt(new Decimal(coupon.minOrderAmount))) {
    return {
      valid: false,
      reasonCode: 'COUPON_MIN_ORDER_NOT_MET',
      messageEn: `Minimum order amount of ৳${Number(coupon.minOrderAmount).toFixed(2)} is required for this coupon.`,
      messageBn: `এই কুপনটি ব্যবহার করতে ন্যূনতম ৳${Number(coupon.minOrderAmount).toFixed(2)} অর্ডার প্রয়োজন।`,
      discountAmount: 0,
      eligibleSubtotal: Number(eligibleSubtotalDec.toFixed(2)),
    };
  }

  let discountDec =
    coupon.discountType === 'percentage'
      ? eligibleSubtotalDec.times(new Decimal(coupon.discountValue)).dividedBy(100)
      : new Decimal(coupon.discountValue);

  if (coupon.maxDiscountAmount !== null && coupon.maxDiscountAmount > 0) {
    discountDec = Decimal.min(discountDec, new Decimal(coupon.maxDiscountAmount));
  }
  discountDec = Decimal.min(discountDec, eligibleSubtotalDec);
  discountDec = Decimal.max(discountDec, new Decimal(0)).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

  return {
    valid: true,
    reasonCode: 'VALID',
    messageEn: 'Coupon applied.',
    messageBn: 'কুপন প্রয়োগ করা হয়েছে।',
    discountAmount: Number(discountDec.toFixed(2)),
    eligibleSubtotal: Number(eligibleSubtotalDec.toFixed(2)),
  };
}

export interface CheckoutTotalsInputLine {
  subtotal: number;
  itemDiscountAmount: number;
  taxAmount: number;
  isTaxInclusive: boolean;
}

export interface CheckoutTotalsResult {
  subtotalAmount: number;
  itemDiscountAmount: number;
  couponDiscountAmount: number;
  totalDiscountAmount: number;
  deliveryCharge: number;
  taxAmount: number;
  adjustmentAmount: number;
  grandTotal: number;
}

export function calculateCheckoutTotals(params: {
  lines: CheckoutTotalsInputLine[];
  couponDiscountAmount: number;
  deliveryCharge: number;
  adjustmentAmount?: number;
}): CheckoutTotalsResult {
  let subtotalDec = new Decimal(0);
  let itemDiscDec = new Decimal(0);
  let exclusiveTaxDec = new Decimal(0);
  let totalTaxDisplayDec = new Decimal(0);

  for (const line of params.lines) {
    const sub = Decimal.max(0, new Decimal(line.subtotal));
    const disc = Decimal.min(sub, Decimal.max(0, new Decimal(line.itemDiscountAmount)));
    const tax = Decimal.max(0, new Decimal(line.taxAmount));
    subtotalDec = subtotalDec.plus(sub);
    itemDiscDec = itemDiscDec.plus(disc);
    totalTaxDisplayDec = totalTaxDisplayDec.plus(tax);
    if (!line.isTaxInclusive) {
      exclusiveTaxDec = exclusiveTaxDec.plus(tax);
    }
  }

  const netBeforeCoupon = Decimal.max(0, subtotalDec.minus(itemDiscDec));
  const couponDiscDec = Decimal.min(
    netBeforeCoupon,
    Decimal.max(0, new Decimal(params.couponDiscountAmount)),
  );
  const totalDiscDec = itemDiscDec.plus(couponDiscDec);
  const deliveryDec = Decimal.max(0, new Decimal(params.deliveryCharge));
  const adjDec = new Decimal(params.adjustmentAmount ?? 0);

  const grandTotalDec = Decimal.max(
    0,
    subtotalDec.minus(totalDiscDec).plus(deliveryDec).plus(exclusiveTaxDec).plus(adjDec),
  );

  return {
    subtotalAmount: Number(subtotalDec.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2)),
    itemDiscountAmount: Number(itemDiscDec.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2)),
    couponDiscountAmount: Number(couponDiscDec.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2)),
    totalDiscountAmount: Number(totalDiscDec.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2)),
    deliveryCharge: Number(deliveryDec.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2)),
    taxAmount: Number(totalTaxDisplayDec.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2)),
    adjustmentAmount: Number(adjDec.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2)),
    grandTotal: Number(grandTotalDec.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2)),
  };
}

export interface AdvancePolicyCandidate {
  id: number | null;
  policyName: string;
  productId: number | null;
  categoryId: number | null;
  customerGroupId: number | null;
  advanceType: 'none' | 'fixed' | 'percentage' | 'full';
  advanceValue: number;
  minOrderAmount: number | null;
  priority: number;
}

export function calculateRequiredAdvancePayment(params: {
  grandTotal: number;
  policies: AdvancePolicyCandidate[];
  productIds: number[];
  categoryIds: number[];
  customerGroupId: number | null;
  fallbackType?: 'none' | 'fixed' | 'percentage' | 'full';
  fallbackValue?: number;
}): {
  requiredAdvanceAmount: number;
  policySnapshot: {
    policyId: number | null;
    policyName: string;
    advanceType: 'none' | 'fixed' | 'percentage' | 'full';
    advanceValue: number;
  };
} {
  const grandTotalDec = Decimal.max(0, new Decimal(params.grandTotal));
  const matching = params.policies
    .filter((p) => {
      if (p.minOrderAmount !== null && grandTotalDec.lt(new Decimal(p.minOrderAmount))) {
        return false;
      }
      if (p.productId !== null && !params.productIds.includes(p.productId)) return false;
      if (p.categoryId !== null && !params.categoryIds.includes(p.categoryId)) return false;
      if (p.customerGroupId !== null && p.customerGroupId !== params.customerGroupId) return false;
      return true;
    })
    .sort((a, b) => {
      const specA = (a.productId ? 4 : 0) + (a.categoryId ? 2 : 0) + (a.customerGroupId ? 1 : 0);
      const specB = (b.productId ? 4 : 0) + (b.categoryId ? 2 : 0) + (b.customerGroupId ? 1 : 0);
      if (specA !== specB) return specB - specA;
      return a.priority - b.priority;
    });

  const active = matching[0] ?? {
    id: null,
    policyName: 'Default Store Policy',
    productId: null,
    categoryId: null,
    customerGroupId: null,
    advanceType: params.fallbackType ?? 'none',
    advanceValue: params.fallbackValue ?? 0,
    minOrderAmount: null,
    priority: 999,
  };

  let advanceDec = new Decimal(0);
  if (active.advanceType === 'full') {
    advanceDec = grandTotalDec;
  } else if (active.advanceType === 'fixed') {
    advanceDec = Decimal.min(grandTotalDec, Decimal.max(0, new Decimal(active.advanceValue)));
  } else if (active.advanceType === 'percentage') {
    advanceDec = Decimal.min(
      grandTotalDec,
      grandTotalDec.times(Decimal.max(0, new Decimal(active.advanceValue))).dividedBy(100),
    );
  }

  return {
    requiredAdvanceAmount: Number(advanceDec.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2)),
    policySnapshot: {
      policyId: active.id,
      policyName: active.policyName,
      advanceType: active.advanceType,
      advanceValue: Number(active.advanceValue),
    },
  };
}

export function validateBangladeshAddressInput(input: {
  recipientName: string;
  recipientPhone: string;
  addressLine1: string;
  district: string;
}): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!input.recipientName || input.recipientName.trim().length < 2) {
    errors.push('Recipient name must be at least 2 characters.');
  }
  if (!input.recipientPhone || !isValidBangladeshPhone(input.recipientPhone)) {
    errors.push('Please provide a valid Bangladesh mobile phone number (e.g. 01XXXXXXXXX).');
  }
  if (!input.addressLine1 || input.addressLine1.trim().length < 5) {
    errors.push('Street address / House & Road details are required.');
  }
  if (!input.district || input.district.trim().length < 2) {
    errors.push('District is required.');
  }
  return { valid: errors.length === 0, errors };
}
