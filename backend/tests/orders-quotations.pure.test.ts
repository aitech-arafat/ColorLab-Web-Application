import test from 'node:test';
import assert from 'node:assert/strict';
import {
  determineInitialOrderStatus,
  isCustomerCancellationEligible,
  validateOrderStatusTransition,
} from '../src/modules/orders/orders.workflow.js';
import {
  canQuoteTransition,
  isQuotationExpired,
} from '../src/modules/quotations/quotations.workflow.js';
import {
  resolveSafeQuoteFilePath,
  sniffAllowedMagicMime,
} from '../src/modules/quotations/quotations.storage.js';
import { formatDocumentNumber } from '../src/utils/documentNumbering.js';
import { sanitizePlainText } from '../src/utils/sanitizeText.js';

test('formatDocumentNumber formats CLP-ORD and CLP-QTN numbers cleanly with 6-digit padding', () => {
  assert.equal(formatDocumentNumber('CLP-ORD-', 2026, 42, 6), 'CLP-ORD-2026-000042');
  assert.equal(formatDocumentNumber('CLP-QTN', 2026, 7, 6), 'CLP-QTN-2026-000007');
});

test('validateOrderStatusTransition blocks invalid jumps, terminal mutations, and missing artwork/advance prerequisites', () => {
  const invalidJump = validateOrderStatusTransition({
    fromStatus: 'pending',
    toStatus: 'printing',
    requiresArtwork: false,
    artworkStatusContract: 'not_required',
    requiredAdvanceAmount: 0,
    paidAmount: 0,
  });
  assert.equal(invalidJump.allowed, false);
  assert.equal(invalidJump.code, 'INVALID_STATUS_TRANSITION');

  const terminalBlocked = validateOrderStatusTransition({
    fromStatus: 'completed',
    toStatus: 'cancelled',
    requiresArtwork: false,
    artworkStatusContract: 'not_required',
    requiredAdvanceAmount: 0,
    paidAmount: 0,
    reason: 'Try to cancel finished job',
    forceStaffOverride: true,
  });
  assert.equal(terminalBlocked.allowed, false);
  assert.equal(terminalBlocked.code, 'TERMINAL_ORDER_STATUS');

  const artworkGate = validateOrderStatusTransition({
    fromStatus: 'confirmed',
    toStatus: 'production_queued',
    requiresArtwork: true,
    artworkStatusContract: 'pending_upload',
    requiredAdvanceAmount: 0,
    paidAmount: 0,
  });
  assert.equal(artworkGate.allowed, false);
  assert.equal(artworkGate.code, 'ARTWORK_APPROVAL_REQUIRED');

  const advanceGate = validateOrderStatusTransition({
    fromStatus: 'artwork_approved',
    toStatus: 'production_queued',
    requiresArtwork: true,
    artworkStatusContract: 'approved',
    requiredAdvanceAmount: 1500,
    paidAmount: 500,
  });
  assert.equal(advanceGate.allowed, false);
  assert.equal(advanceGate.code, 'ADVANCE_PAYMENT_REQUIRED');

  const validQueue = validateOrderStatusTransition({
    fromStatus: 'artwork_approved',
    toStatus: 'production_queued',
    requiresArtwork: true,
    artworkStatusContract: 'approved',
    requiredAdvanceAmount: 1500,
    paidAmount: 1500,
  });
  assert.equal(validQueue.allowed, true);
});

test('customer cancellation eligibility stops once production has started', () => {
  assert.equal(isCustomerCancellationEligible('pending', 'not_started').eligible, true);
  assert.equal(isCustomerCancellationEligible('printing', 'in_progress').eligible, false);
  assert.equal(isCustomerCancellationEligible('confirmed', 'queued').eligible, false);
});

test('determineInitialOrderStatus respects manual counter orders vs web orders', () => {
  assert.equal(
    determineInitialOrderStatus({
      requiresArtwork: true,
      requiredAdvanceAmount: 500,
      orderSource: 'web_storefront',
    }),
    'pending',
  );
  assert.equal(
    determineInitialOrderStatus({
      requiresArtwork: true,
      requiredAdvanceAmount: 500,
      orderSource: 'admin_manual',
      skipApprovalPending: true,
    }),
    'awaiting_artwork',
  );
  assert.equal(
    determineInitialOrderStatus({
      requiresArtwork: false,
      requiredAdvanceAmount: 500,
      orderSource: 'admin_manual',
      skipApprovalPending: true,
    }),
    'payment_pending',
  );
});

test('quotation workflow transitions and Asia/Dhaka expiry checks operate accurately', () => {
  assert.equal(canQuoteTransition('quoted', 'accepted'), true);
  assert.equal(canQuoteTransition('accepted', 'converted'), true);
  assert.equal(canQuoteTransition('converted', 'quoted'), false);

  assert.equal(
    isQuotationExpired('2026-06-15', new Date('2026-06-15T17:00:00Z')), // 23:00 Asia/Dhaka on June 15
    false,
  );
  assert.equal(
    isQuotationExpired('2026-06-15', new Date('2026-06-15T18:30:00Z')), // 00:30 Asia/Dhaka on June 16
    true,
  );
});

test('quotation storage enforces magic byte inspection and blocks path traversal', () => {
  const pngBuf = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.equal(sniffAllowedMagicMime(pngBuf, '.png'), 'image/png');

  const pdfBuf = Buffer.from('%PDF-1.7\n...', 'ascii');
  assert.equal(sniffAllowedMagicMime(pdfBuf, '.pdf'), 'application/pdf');

  assert.throws(() => sniffAllowedMagicMime(Buffer.from('<html>evil</html>'), '.png'));
  assert.throws(() => resolveSafeQuoteFilePath('../../etc/passwd'));
});

test('sanitizePlainText strips HTML tags and control characters safely', () => {
  assert.equal(
    sanitizePlainText('<b>ColorLab</b> <script>alert(1)</script> Printers\u0000\n'),
    'ColorLab  Printers',
  );
});
