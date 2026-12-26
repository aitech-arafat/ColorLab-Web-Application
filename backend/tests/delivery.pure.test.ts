import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { describe, it } from 'node:test';
import {
  buildCustomerSafeTrackingView,
  buildSafeCourierTrackingUrl,
  calculateDeliveryCharge,
  calculateDeliveryPerformanceMetrics,
  calculateEligibleCodAmount,
  calculateVolumetricWeight,
  deriveOrderStatusFromShipments,
  evaluateShipmentEligibility,
  generateCode39BarcodeSvg,
  generateDeliveryVerificationCode,
  generateOpaqueTrackingToken,
  reconcileCodSettlement,
  resolveSafeDeliveryPath,
  sanitizeCsvCell,
  sniffDeliveryEvidenceMime,
  validateDeliveryTransition,
  verifyCourierWebhookSignature,
  verifyHashedCode,
} from '../src/modules/delivery/delivery.pure.js';

describe('Phase 13 Delivery Pure Engines', () => {
  it('enforces exact 7 canonical delivery status transitions', () => {
    assert.equal(validateDeliveryTransition('pending', 'ready_for_dispatch').allowed, true);
    assert.equal(validateDeliveryTransition('ready_for_dispatch', 'dispatched').allowed, true);
    assert.equal(validateDeliveryTransition('dispatched', 'delivered').allowed, true);
    assert.equal(validateDeliveryTransition('pending', 'delivered').allowed, false);
    assert.equal(validateDeliveryTransition('returned', 'dispatched').allowed, false);
    assert.equal(validateDeliveryTransition('in_transit', 'in_transit').allowed, false);
  });

  it('derives order status from shipments without regression', () => {
    assert.equal(
      deriveOrderStatusFromShipments({
        currentOrderStatus: 'ready_for_delivery',
        totalOrderedQty: 100,
        shipments: [{ statusKey: 'delivered', shippedQty: 100, deliveredQty: 100, cancelled: false }],
      }),
      'delivered',
    );
    assert.equal(
      deriveOrderStatusFromShipments({
        currentOrderStatus: 'delivered',
        totalOrderedQty: 100,
        shipments: [{ statusKey: 'dispatched', shippedQty: 100, deliveredQty: 0, cancelled: false }],
      }),
      null,
    );
    assert.equal(
      deriveOrderStatusFromShipments({
        currentOrderStatus: 'completed',
        totalOrderedQty: 100,
        shipments: [{ statusKey: 'returned', shippedQty: 100, deliveredQty: 0, cancelled: false }],
      }),
      null,
    );
  });

  it('computes volumetric weight using explicit courier divisor only', () => {
    assert.equal(calculateVolumetricWeight({ lengthCm: 50, widthCm: 40, heightCm: 25, divisor: 5000 }), 10);
    assert.equal(calculateVolumetricWeight({ lengthCm: 50, widthCm: 40, heightCm: 25, divisor: null }), null);
  });

  it('calculates delivery charge deterministically and never silently returns 0 for unconfigured pricing', () => {
    const unconfigured = calculateDeliveryCharge({
      methodType: 'courier',
      methodPricingMode: 'zone',
      zoneRequired: true,
      deliveryZoneId: 1,
      zonePricingConfigured: false,
      orderSubtotal: 2000,
      totalQuantity: 100,
      packageCount: 1,
    });
    assert.equal(unconfigured.status, 'quotation_required');
    assert.equal(unconfigured.chargeAmount, null);

    const pickup = calculateDeliveryCharge({
      methodType: 'store_pickup',
      methodPricingMode: 'fixed',
      zoneRequired: false,
      orderSubtotal: 2000,
      totalQuantity: 100,
      packageCount: 1,
    });
    assert.equal(pickup.status, 'calculated');
    assert.equal(pickup.chargeAmount, 0);

    const zoneCalc = calculateDeliveryCharge({
      methodType: 'courier',
      methodPricingMode: 'zone',
      zoneRequired: true,
      deliveryZoneId: 1,
      zonePricingConfigured: true,
      zoneBaseCharge: 120,
      zonePerKgCharge: 20,
      zoneHandlingSurcharge: 30,
      actualWeightKg: 2.5,
      orderSubtotal: 1000,
      totalQuantity: 10,
      packageCount: 1,
    });
    assert.equal(zoneCalc.status, 'calculated');
    assert.equal(zoneCalc.chargeAmount, 200);
  });

  it('blocks ineligible shipments (incomplete production, missing QC, over-quantity, COD exceeds due)', () => {
    const res = evaluateShipmentEligibility({
      orderStatusKey: 'printing',
      isOnHold: false,
      hasBlockingCancellationRequest: false,
      requiresArtwork: true,
      artworkStatusContract: 'pending',
      productionStatusContract: 'in_progress',
      productionCompleted: false,
      qcReleased: false,
      acceptedFinishedQty: 50,
      packagedQty: 50,
      requestedShipQty: 80,
      alreadyAllocatedQty: 40,
      orderedQty: 100,
      hasValidAddress: false,
      requiresAddress: true,
      hasApprovedDeliveryMethod: true,
      stockCheckRequired: false,
      availableStockQty: 0,
      requiredAdvanceAmount: 500,
      verifiedPaidAmount: 0,
      hasAuthorizedCreditTerms: false,
      isCodAllowed: true,
      codAmountRequested: 2000,
      orderDueAmount: 1000,
    });
    assert.equal(res.eligible, false);
    const codes = new Set(res.issues.map((i) => i.code));
    assert.ok(codes.has('ARTWORK_NOT_APPROVED'));
    assert.ok(codes.has('PRODUCTION_INCOMPLETE'));
    assert.ok(codes.has('QC_NOT_RELEASED'));
    assert.ok(codes.has('EXCEEDS_ORDER_QUANTITY'));
    assert.ok(codes.has('COD_EXCEEDS_DUE'));
  });

  it('computes COD obligation and reconciles settlements without artificial balancing', () => {
    const cod = calculateEligibleCodAmount({
      invoiceOrOrderTotal: 5000,
      verifiedAdvancePayments: 1500,
      allocatedPayments: 500,
      approvedCreditNotes: 0,
      refundAdjustments: 0,
      deliveryCharge: 120,
      deliveryChargeAlreadyInTotal: true,
      codServiceFee: 50,
      previouslyCollectedCod: 0,
      otherActiveShipmentCodCommitments: 1000,
    });
    assert.equal(cod.netOutstandingReceivable, 3050);
    assert.equal(cod.maxEligibleCodAmount, 2050);

    const reconciled = reconcileCodSettlement({
      expectedTotal: 2000,
      verifiedCollectionTotal: 2000,
      settledGrossTotal: 2000,
      deliveryFeeDeduction: 120,
      codFeeDeduction: 20,
      otherDeductions: 0,
      adjustmentAmount: 0,
      actualReceivedFunds: 1860,
    });
    assert.equal(reconciled.expectedNetRemittance, 1860);
    assert.equal(reconciled.varianceAmount, 0);
    assert.equal(reconciled.outcome, 'reconciled');

    const short = reconcileCodSettlement({
      expectedTotal: 2000,
      verifiedCollectionTotal: 2000,
      settledGrossTotal: 2000,
      deliveryFeeDeduction: 120,
      codFeeDeduction: 20,
      otherDeductions: 0,
      adjustmentAmount: 0,
      actualReceivedFunds: 1800,
    });
    assert.equal(short.varianceAmount, -60);
    assert.equal(short.outcome, 'under_remittance');
  });

  it('handles opaque tokens, verification codes, HMAC webhooks with replay protection, and safe evidence paths', () => {
    const tok = generateOpaqueTrackingToken();
    assert.ok(tok.rawToken.startsWith('CLT-'));
    assert.equal(tok.tokenHash.length, 64);

    const v = generateDeliveryVerificationCode();
    assert.equal(verifyHashedCode(v.code, v.codeHash), true);
    assert.equal(verifyHashedCode('000000', v.codeHash), false);

    const secret = 'test-secret-key';
    const rawBody = '{"event":"delivered"}';
    const nowTs = String(Math.floor(Date.now() / 1000));
    const sig = crypto.createHmac('sha256', secret).update(`${nowTs}.${rawBody}`).digest('hex');
    assert.equal(
      verifyCourierWebhookSignature({ rawBody, signatureHeader: sig, secret, timestampHeader: nowTs }).valid,
      true,
    );
    const oldTs = String(Math.floor(Date.now() / 1000) - 999);
    const oldSig = crypto.createHmac('sha256', secret).update(`${oldTs}.${rawBody}`).digest('hex');
    assert.equal(
      verifyCourierWebhookSignature({ rawBody, signatureHeader: oldSig, secret, timestampHeader: oldTs }).valid,
      false,
    );

    const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    assert.equal(sniffDeliveryEvidenceMime(pngHeader, 'pod.png'), 'image/png');
    assert.throws(() => sniffDeliveryEvidenceMime(pngHeader, 'pod.exe'));
    assert.throws(() => resolveSafeDeliveryPath('/tmp/ev', '../../etc/passwd'));
  });

  it('neutralizes CSV formulas, emits valid Code 39 SVG, redacts public PII, validates HTTPS tracking URLs, and reports explicit denominators', () => {
    assert.equal(sanitizeCsvCell('=SUM(A1)'), `"'=SUM(A1)"`);
    assert.equal(sanitizeCsvCell('Safe Text'), `"Safe Text"`);

    const svg = generateCode39BarcodeSvg('CLP-SHP-2026-00001');
    assert.ok(svg.startsWith('<svg '));
    assert.ok(svg.includes('<rect '));

    const safeView = buildCustomerSafeTrackingView({
      shipmentNumber: 'CLP-SHP-2026-00001',
      orderNumber: 'CLP-ORD-2026-00001',
      statusKey: 'in_transit',
      deliveryMethodNameEn: 'Courier',
      deliveryMethodNameBn: 'কুরিয়ার',
      courierName: 'Steadfast',
      trackingReference: 'TRK123',
      district: 'Cumilla',
      packageCount: 2,
      expectedDeliveryDate: '2026-12-25',
      expectedDeliveryEndDate: null,
      dispatchedAt: null,
      deliveredAt: null,
      timeline: [],
    });
    assert.equal(safeView.destinationArea, 'Cumilla');
    assert.equal('recipientPhone' in safeView, false);

    assert.equal(
      buildSafeCourierTrackingUrl('https://courier.example.com/track/{tracking}', 'AB 12'),
      'https://courier.example.com/track/AB%2012',
    );
    assert.equal(buildSafeCourierTrackingUrl('http://insecure.example.com/{tracking}', '123'), null);
    assert.equal(buildSafeCourierTrackingUrl('https://courier.example.com?api_key=abc&id={tracking}', '123'), null);

    const zeroMetrics = calculateDeliveryPerformanceMetrics({
      deliveredCount: 0,
      firstAttemptDeliveredCount: 0,
      onTimeDeliveredCount: 0,
      deliveredWithDueDateCount: 0,
      avgDeliveryHoursSum: 0,
      avgDeliveryHoursCount: 0,
    });
    assert.equal(zeroMetrics.firstAttemptDeliveryRatePct, null);
    assert.equal(zeroMetrics.onTimeDeliveryRatePct, null);
    assert.equal(zeroMetrics.firstAttemptDenominator, 0);
  });
});
