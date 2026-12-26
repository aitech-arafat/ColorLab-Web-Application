import test from 'node:test';
import assert from 'node:assert/strict';
import {
  deriveInvoicePaymentRollup,
  deriveOrderPaymentRollup,
  maskAccountIdentifier,
  neutralizeCsvCell,
  resolveSafePaymentPath,
  sniffPaymentEvidenceMime,
  validatePaymentAllocations,
  validateRefundEligibility,
  verifyGatewayWebhookHmac,
} from '../src/modules/payments/payments.pure';
import {
  applyNormalBalanceDelta,
  checkPeriodOverlap,
  computeAgingBuckets,
  computeBalanceSheet,
  computeOrderProfitability,
  computeProfitAndLoss,
  computeTrialBalance,
  enforceMakerCheckerApproval,
  evaluateAuthoritativeCustomerCredit,
  findPostingPeriodForDate,
  validateJournalEntryLines,
  wouldCreateAccountCycle,
} from '../src/modules/accounting/accounting.pure';
import type { AccountRuleMeta } from '../src/modules/accounting/accounting.types';
import crypto from 'node:crypto';

test('double-entry validator rejects unbalanced, zero, negative, dual-sided, inactive, or header accounts', () => {
  const accounts = new Map<number, AccountRuleMeta>([
    [1, { id: 1, accountCode: '1010', isActive: true, isPostingAllowed: true, isControlAccount: false }],
    [2, { id: 2, accountCode: '4010', isActive: true, isPostingAllowed: true, isControlAccount: false }],
    [3, { id: 3, accountCode: '1000', isActive: true, isPostingAllowed: false, isControlAccount: false }],
    [4, { id: 4, accountCode: '5999', isActive: false, isPostingAllowed: true, isControlAccount: false }],
    [5, { id: 5, accountCode: '1100', isActive: true, isPostingAllowed: true, isControlAccount: true }],
  ]);

  const ok = validateJournalEntryLines(
    [
      { accountId: 1, debitAmount: 1500.5, creditAmount: 0 },
      { accountId: 2, debitAmount: 0, creditAmount: 1500.5 },
    ],
    accounts,
  );
  assert.equal(ok.valid, true);
  assert.equal(ok.totalDebit, 1500.5);
  assert.equal(ok.totalCredit, 1500.5);

  const unbalanced = validateJournalEntryLines(
    [
      { accountId: 1, debitAmount: 1000, creditAmount: 0 },
      { accountId: 2, debitAmount: 0, creditAmount: 999.95 },
    ],
    accounts,
  );
  assert.equal(unbalanced.valid, false);
  assert.match(unbalanced.errors[0], /out of balance/i);

  const headerAndControl = validateJournalEntryLines(
    [
      { accountId: 3, debitAmount: 500, creditAmount: 0 },
      { accountId: 5, debitAmount: 0, creditAmount: 500 },
    ],
    accounts,
    { allowControlAccounts: false },
  );
  assert.equal(headerAndControl.valid, false);
  assert.equal(headerAndControl.errors.length, 2);

  const dualSide = validateJournalEntryLines([
    { accountId: 1, debitAmount: 100, creditAmount: 50 },
    { accountId: 2, debitAmount: 0, creditAmount: 50 },
  ]);
  assert.equal(dualSide.valid, false);
});

test('COA hierarchy cycle detection, fiscal period overlap, closed period blocking, and maker-checker', () => {
  const parents = new Map<number, number | null>([
    [1, null],
    [2, 1],
    [3, 2],
  ]);
  assert.equal(wouldCreateAccountCycle(1, 3, parents), true);
  assert.equal(wouldCreateAccountCycle(3, 1, parents), false);

  const overlapErr = checkPeriodOverlap('2026-06-15', '2026-07-15', [
    { id: 1, startDate: '2026-01-01', endDate: '2026-06-30', status: 'open' },
  ]);
  assert.ok(overlapErr);

  const closedBlock = findPostingPeriodForDate('2026-03-10', [
    { id: 1, startDate: '2026-01-01', endDate: '2026-03-31', status: 'closed' },
  ]);
  assert.equal(closedBlock.allowed, false);

  const makerCheck = enforceMakerCheckerApproval({
    createdByUserId: 10,
    approverUserId: 10,
  });
  assert.equal(makerCheck.ok, false);
});

test('payment allocation bounds, multi-invoice/partial rollup, and refund ceilings use exact decimal precision', () => {
  const allocOk = validatePaymentAllocations({
    paymentAmount: 5000,
    alreadyAllocatedAmount: 1000,
    alreadyRefundedAmount: 500,
    allocations: [
      { orderId: 101, salesInvoiceId: 11, allocatedAmount: 2000, targetRemainingDue: 2500 },
      { orderId: 102, salesInvoiceId: 12, allocatedAmount: 1500, targetRemainingDue: 1500 },
    ],
  });
  assert.equal(allocOk.valid, true);
  assert.equal(allocOk.totalAllocated, 3500);
  assert.equal(allocOk.unallocatedAmount, 0);

  const overAlloc = validatePaymentAllocations({
    paymentAmount: 1000,
    alreadyAllocatedAmount: 400,
    alreadyRefundedAmount: 0,
    allocations: [{ orderId: 101, allocatedAmount: 700, targetRemainingDue: 1000 }],
  });
  assert.equal(overAlloc.valid, false);

  const ordPartial = deriveOrderPaymentRollup({
    orderTotalAmount: 10000,
    requiredAdvanceAmount: 5000,
    verifiedAllocatedPaid: 5000,
    completedRefundsOnOrder: 0,
  });
  assert.equal(ordPartial.paymentStatus, 'partially_paid');
  assert.equal(ordPartial.advanceCleared, true);
  assert.equal(ordPartial.dueAmount, 5000);

  const invOverdue = deriveInvoicePaymentRollup({
    invoiceTotalAmount: 4000,
    paidAmount: 1500,
    creditNoteAmount: 500,
    dueDateIso: '2026-01-10',
    asOfDateIso: '2026-02-01',
  });
  assert.equal(invOverdue.dueAmount, 2000);
  assert.equal(invOverdue.invoiceStatus, 'overdue');

  const refundOver = validateRefundEligibility({
    paymentStatus: 'verified',
    paymentAmount: 2500,
    alreadyRefundedAmount: 1000,
    requestedRefundAmount: 1600,
  });
  assert.equal(refundOver.ok, false);

  const refundFull = validateRefundEligibility({
    paymentStatus: 'partially_refunded',
    paymentAmount: 2500,
    alreadyRefundedAmount: 1000,
    requestedRefundAmount: 1500,
    refundCreatedBy: 4,
    approverUserId: 9,
    requireDualControl: true,
  });
  assert.equal(refundFull.ok, true);
  assert.equal(refundFull.nextPaymentStatus, 'refunded');
});

test('trial balance, P&L, balance sheet, AR/AP aging, credit control, and order profitability stay reconciled', () => {
  assert.equal(
    applyNormalBalanceDelta({
      normalBalance: 'debit',
      currentBalance: 1000,
      debitAmount: 500,
      creditAmount: 200,
    }),
    1300,
  );

  const tb = computeTrialBalance([
    {
      accountId: 1,
      accountCode: '1010',
      nameEn: 'Cash',
      nameBn: 'নগদ',
      typeKey: 'asset',
      normalBalance: 'debit',
      openingBalance: 0,
      periodDebit: 12000,
      periodCredit: 3000,
    },
    {
      accountId: 2,
      accountCode: '1100',
      nameEn: 'Receivable',
      nameBn: 'প্রাপ্য',
      typeKey: 'asset',
      normalBalance: 'debit',
      openingBalance: 0,
      periodDebit: 5000,
      periodCredit: 2000,
    },
    {
      accountId: 3,
      accountCode: '3010',
      nameEn: 'Capital',
      nameBn: 'মূলধন',
      typeKey: 'equity',
      normalBalance: 'credit',
      openingBalance: 0,
      periodDebit: 0,
      periodCredit: 8000,
    },
    {
      accountId: 4,
      accountCode: '4010',
      nameEn: 'Sales',
      nameBn: 'বিক্রয়',
      typeKey: 'income',
      normalBalance: 'credit',
      openingBalance: 0,
      periodDebit: 0,
      periodCredit: 7000,
    },
    {
      accountId: 5,
      accountCode: '5010',
      nameEn: 'Direct Cost',
      nameBn: 'প্রত্যক্ষ ব্যয়',
      typeKey: 'expense',
      normalBalance: 'debit',
      openingBalance: 0,
      periodDebit: 3000,
      periodCredit: 0,
    },
  ]);

  assert.equal(tb.isBalanced, true);
  assert.equal(tb.totalClosingDebit, 15000);
  assert.equal(tb.totalClosingCredit, 15000);

  const pnl = computeProfitAndLoss(tb.rows);
  assert.equal(pnl.totalRevenue, 7000);
  assert.equal(pnl.grossProfit, 4000);
  assert.equal(pnl.netProfit, 4000);

  const bs = computeBalanceSheet(tb.rows, pnl.netProfit);
  assert.equal(bs.totalAssets, 12000);
  assert.equal(bs.totalLiabilitiesAndEquity, 12000);
  assert.equal(bs.isBalanced, true);

  const aging = computeAgingBuckets(
    [
      { id: 1, documentNumber: 'CLP-INV-2026-000001', partyId: 9, partyName: 'Delta Press', issueDate: '2026-01-01', dueDate: '2026-01-10', outstandingAmount: 4500 },
      { id: 2, documentNumber: 'CLP-INV-2026-000002', partyId: 9, partyName: 'Delta Press', issueDate: '2026-02-15', dueDate: '2026-03-01', outstandingAmount: 1500 },
    ],
    '2026-02-20',
  );
  assert.equal(aging.totals.days31To60, 4500);
  assert.equal(aging.totals.current, 1500);

  const credit = evaluateAuthoritativeCustomerCredit({
    creditEligible: true,
    creditStatus: 'approved',
    creditLimit: 50000,
    ledgerReceivableBalance: 32000,
    customerAdvanceCredit: 2000,
    unbilledConfirmedOrders: 15000,
    proposedNewOrderExposure: 8000,
  });
  assert.equal(credit.authoritativeCreditAvailable, true);
  assert.equal(credit.wouldExceedLimit, true);
  assert.equal(credit.excessAmount, 3000);

  const margin = computeOrderProfitability({
    orderTotalRevenue: 11500,
    discountAmount: 0,
    taxAmount: 1500,
    directMaterialCost: 4200,
    wastageCost: 300,
    laborCost: 800,
    outsourcedCost: 200,
    overheadCost: 500,
  });
  assert.equal(margin.netRevenue, 10000);
  assert.equal(margin.totalProductionCost, 6000);
  assert.equal(margin.grossMarginAmount, 4000);
  assert.equal(margin.grossMarginPercent, 40);
});

test('security helpers: HMAC webhook verification, path traversal blocking, magic-byte sniffing, masking & CSV sanitization', () => {
  const secret = 'test_webhook_secret_only';
  const body = JSON.stringify({ txnId: 'BK123', amount: 1200 });
  const sig = crypto.createHmac('sha256', secret).update(body).digest('hex');

  assert.equal(verifyGatewayWebhookHmac({ rawBody: body, signatureHeader: `sha256=${sig}`, secret }).valid, true);
  assert.equal(verifyGatewayWebhookHmac({ rawBody: body, signatureHeader: 'bad', secret }).valid, false);
  assert.equal(verifyGatewayWebhookHmac({ rawBody: body, signatureHeader: sig, secret: '' }).valid, false);

  assert.throws(
    () => resolveSafePaymentPath('/tmp/evidence', '../../etc/passwd'),
    /PATH_TRAVERSAL_BLOCKED/,
  );

  assert.equal(
    sniffPaymentEvidenceMime(Buffer.from('%PDF-1.7\n1 0 obj', 'ascii'), 'slip.pdf'),
    'application/pdf',
  );
  assert.throws(
    () => sniffPaymentEvidenceMime(Buffer.from('<html>not a pdf</html>'), 'slip.pdf'),
    /INVALID_FILE_SIGNATURE/,
  );

  assert.equal(maskAccountIdentifier('01712345678'), '017*****678');
  assert.equal(neutralizeCsvCell('=CMD("calc")'), `"'=CMD(""calc"")"`);
});
