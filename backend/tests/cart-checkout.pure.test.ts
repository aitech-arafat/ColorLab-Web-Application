import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCanonicalSpecHash,
  calculateCheckoutTotals,
  calculateRequiredAdvancePayment,
  computeRequestPayloadHash,
  evaluateCouponEligibility,
  validateBangladeshAddressInput,
  type CouponCandidate,
} from '../src/modules/checkout/checkout.calculator.js';
import { normalizeBangladeshPhone } from '../src/utils/sanitizeText.js';

function makeBaseCoupon(overrides: Partial<CouponCandidate> = {}): CouponCandidate {
  return {
    id: 1,
    code: 'COLORLAB10',
    description: '10% off offset prints',
    scope: 'all_orders',
    applicableProductIds: [],
    applicableCategoryIds: [],
    applicableGroupIds: [],
    discountType: 'percentage',
    discountValue: 10,
    minOrderAmount: 500,
    maxDiscountAmount: 1000,
    usageLimit: 100,
    usageCount: 2,
    perCustomerLimit: 2,
    stackMode: 'exclusive',
    startsAt: '2026-01-01T00:00:00Z',
    expiresAt: '2027-12-31T23:59:59Z',
    isActive: true,
    isArchived: false,
    ...overrides,
  };
}

test('buildCanonicalSpecHash produces identical hashes regardless of key/finishing order', () => {
  const hashA = buildCanonicalSpecHash({
    productId: 12,
    width: 3.5,
    height: 2,
    dimensionUnit: 'in',
    sideMode: 'double_side',
    finishingOptionCodes: ['spot_uv', 'matte_lamination'],
    selections: { corner: 'rounded', paper: '300gsm' },
  });
  const hashB = buildCanonicalSpecHash({
    productId: 12,
    width: 3.5,
    height: 2,
    dimensionUnit: 'in',
    sideMode: 'double_side',
    finishingOptionCodes: ['matte_lamination', 'spot_uv'],
    selections: { paper: '300gsm', corner: 'rounded' },
  });
  const hashDifferent = buildCanonicalSpecHash({
    productId: 12,
    width: 3.5,
    height: 2,
    dimensionUnit: 'in',
    sideMode: 'single_side',
    finishingOptionCodes: ['matte_lamination', 'spot_uv'],
    selections: { paper: '300gsm', corner: 'rounded' },
  });

  assert.equal(hashA, hashB);
  assert.notEqual(hashA, hashDifferent);
});

test('evaluateCouponEligibility enforces minimum order, caps percentage discounts, and blocks exclusive stacking', () => {
  const now = new Date('2026-06-15T10:00:00Z');
  const coupon = makeBaseCoupon();

  const valid = evaluateCouponEligibility({
    coupon,
    items: [{ productId: 10, categoryId: 1, subtotalAfterAutomaticDiscount: 2000, hasAutomaticDiscount: false, isManualQuote: false }],
    customerGroupId: null,
    customerRedemptionCount: 0,
    now,
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.discountAmount, 200);

  const capped = evaluateCouponEligibility({
    coupon,
    items: [{ productId: 10, categoryId: 1, subtotalAfterAutomaticDiscount: 25000, hasAutomaticDiscount: false, isManualQuote: false }],
    customerGroupId: null,
    customerRedemptionCount: 0,
    now,
  });
  assert.equal(capped.valid, true);
  assert.equal(capped.discountAmount, 1000);

  const belowMin = evaluateCouponEligibility({
    coupon,
    items: [{ productId: 10, categoryId: 1, subtotalAfterAutomaticDiscount: 350, hasAutomaticDiscount: false, isManualQuote: false }],
    customerGroupId: null,
    customerRedemptionCount: 0,
    now,
  });
  assert.equal(belowMin.valid, false);
  assert.equal(belowMin.reasonCode, 'COUPON_MIN_ORDER_NOT_MET');

  const exclusiveBlocked = evaluateCouponEligibility({
    coupon,
    items: [{ productId: 10, categoryId: 1, subtotalAfterAutomaticDiscount: 1500, hasAutomaticDiscount: true, isManualQuote: false }],
    customerGroupId: null,
    customerRedemptionCount: 0,
    now,
  });
  assert.equal(exclusiveBlocked.valid, false);
  assert.equal(exclusiveBlocked.reasonCode, 'COUPON_CANNOT_STACK_EXCLUSIVE');
});

test('evaluateCouponEligibility checks product scope, customer limits, and expiration', () => {
  const now = new Date('2026-06-15T10:00:00Z');

  const productScoped = makeBaseCoupon({
    scope: 'product',
    applicableProductIds: [55],
    discountType: 'fixed_amount',
    discountValue: 150,
  });
  const wrongProduct = evaluateCouponEligibility({
    coupon: productScoped,
    items: [{ productId: 99, categoryId: 1, subtotalAfterAutomaticDiscount: 1200, hasAutomaticDiscount: false, isManualQuote: false }],
    customerGroupId: null,
    customerRedemptionCount: 0,
    now,
  });
  assert.equal(wrongProduct.valid, false);
  assert.equal(wrongProduct.reasonCode, 'COUPON_NOT_ELIGIBLE_ITEMS');

  const expired = evaluateCouponEligibility({
    coupon: makeBaseCoupon({ expiresAt: '2026-05-01T00:00:00Z' }),
    items: [{ productId: 10, categoryId: 1, subtotalAfterAutomaticDiscount: 1200, hasAutomaticDiscount: false, isManualQuote: false }],
    customerGroupId: null,
    customerRedemptionCount: 0,
    now,
  });
  assert.equal(expired.valid, false);
  assert.equal(expired.reasonCode, 'COUPON_EXPIRED');

  const limitReached = evaluateCouponEligibility({
    coupon: makeBaseCoupon({ perCustomerLimit: 1 }),
    items: [{ productId: 10, categoryId: 1, subtotalAfterAutomaticDiscount: 1200, hasAutomaticDiscount: false, isManualQuote: false }],
    customerGroupId: null,
    customerRedemptionCount: 1,
    now,
  });
  assert.equal(limitReached.valid, false);
  assert.equal(limitReached.reasonCode, 'COUPON_CUSTOMER_LIMIT_REACHED');
});

test('calculateCheckoutTotals computes decimal-exact BDT totals for inclusive vs exclusive tax', () => {
  const exclusive = calculateCheckoutTotals({
    lines: [
      { subtotal: 1000.33, itemDiscountAmount: 50.11, taxAmount: 47.51, isTaxInclusive: false },
      { subtotal: 500, itemDiscountAmount: 0, taxAmount: 25, isTaxInclusive: false },
    ],
    couponDiscountAmount: 100,
    deliveryCharge: 80,
    adjustmentAmount: -20,
  });

  assert.equal(exclusive.subtotalAmount, 1500.33);
  assert.equal(exclusive.itemDiscountAmount, 50.11);
  assert.equal(exclusive.couponDiscountAmount, 100);
  assert.equal(exclusive.totalDiscountAmount, 150.11);
  assert.equal(exclusive.taxAmount, 72.51);
  // 1500.33 - 150.11 + 80 + 72.51 - 20 = 1482.73
  assert.equal(exclusive.grandTotal, 1482.73);

  const inclusive = calculateCheckoutTotals({
    lines: [{ subtotal: 1000, itemDiscountAmount: 0, taxAmount: 130.43, isTaxInclusive: true }],
    couponDiscountAmount: 0,
    deliveryCharge: 0,
  });
  assert.equal(inclusive.taxAmount, 130.43);
  assert.equal(inclusive.grandTotal, 1000);
});

test('calculateRequiredAdvancePayment selects most specific policy and computes percentage advance', () => {
  const res = calculateRequiredAdvancePayment({
    grandTotal: 4000,
    policies: [
      {
        id: 1,
        policyName: 'Store Default 25%',
        productId: null,
        categoryId: null,
        customerGroupId: null,
        advanceType: 'percentage',
        advanceValue: 25,
        minOrderAmount: 0,
        priority: 100,
      },
      {
        id: 2,
        policyName: 'Custom Banner 50% Advance',
        productId: 77,
        categoryId: null,
        customerGroupId: null,
        advanceType: 'percentage',
        advanceValue: 50,
        minOrderAmount: 1000,
        priority: 50,
      },
    ],
    productIds: [77],
    categoryIds: [3],
    customerGroupId: null,
  });

  assert.equal(res.policySnapshot.policyId, 2);
  assert.equal(res.requiredAdvanceAmount, 2000);
});

test('Bangladesh phone normalization and address validation enforce local phone formats', () => {
  assert.equal(normalizeBangladeshPhone('+880 1575-820538'), '01575820538');
  assert.equal(normalizeBangladeshPhone('8801711223344'), '01711223344');

  const ok = validateBangladeshAddressInput({
    recipientName: 'Tariq Mahmud',
    recipientPhone: '01575820538',
    addressLine1: 'House 12, Laksam Bypass',
    district: 'Cumilla',
  });
  assert.equal(ok.valid, true);

  const bad = validateBangladeshAddressInput({
    recipientName: 'A',
    recipientPhone: '123',
    addressLine1: 'No',
    district: '',
  });
  assert.equal(bad.valid, false);
  assert.equal(bad.errors.length, 4);

  const h1 = computeRequestPayloadHash({ a: 1, b: 2 });
  const h2 = computeRequestPayloadHash({ b: 2, a: 1 });
  assert.equal(h1, h2);
});
