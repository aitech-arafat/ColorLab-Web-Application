import { z } from 'zod';

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;
const positiveId = z.coerce.number().int().positive();
const nonNegMoney = z.coerce.number().min(0).max(999_999_999.99);
const posMoney = z.coerce.number().positive().max(999_999_999.99);

export const idParamSchema = z.object({
  id: positiveId,
});

export const createAccountSchema = z.object({
  accountGroupId: positiveId,
  parentAccountId: positiveId.nullable().optional(),
  accountCode: z.string().trim().min(2).max(32).regex(/^[A-Za-z0-9._-]+$/),
  nameEn: z.string().trim().min(2).max(150),
  nameBn: z.string().trim().min(1).max(150),
  accountSubtype: z.enum([
    'general',
    'cash',
    'bank',
    'receivable',
    'payable',
    'inventory',
    'revenue',
    'cogs',
    'expense',
    'tax',
    'equity',
  ]),
  normalBalance: z.enum(['debit', 'credit']),
  isPostingAllowed: z.boolean().default(true),
  isControlAccount: z.boolean().default(false),
  description: z.string().trim().max(500).nullable().optional(),
});

export const updateAccountSchema = z.object({
  accountGroupId: positiveId.optional(),
  parentAccountId: positiveId.nullable().optional(),
  nameEn: z.string().trim().min(2).max(150).optional(),
  nameBn: z.string().trim().min(1).max(150).optional(),
  isPostingAllowed: z.boolean().optional(),
  isActive: z.boolean().optional(),
  description: z.string().trim().max(500).nullable().optional(),
});

export const createAccountGroupSchema = z.object({
  accountTypeId: positiveId,
  parentGroupId: positiveId.nullable().optional(),
  groupCode: z.string().trim().min(2).max(32).regex(/^[A-Za-z0-9._-]+$/),
  nameEn: z.string().trim().min(2).max(120),
  nameBn: z.string().trim().min(1).max(120),
  sortOrder: z.coerce.number().int().min(0).max(9999).default(50),
  description: z.string().trim().max(255).nullable().optional(),
});

export const createFinancialPeriodSchema = z.object({
  periodName: z.string().trim().min(2).max(80),
  fiscalYearLabel: z.string().trim().max(32).nullable().optional(),
  startDate: z.string().regex(isoDateRegex),
  endDate: z.string().regex(isoDateRegex),
  isYearEnd: z.boolean().default(false),
});

export const closePeriodSchema = z.object({
  postClosingEntry: z.boolean().default(false),
  notes: z.string().trim().max(500).optional(),
});

export const reopenPeriodSchema = z.object({
  reason: z.string().trim().min(5).max(500),
});

export const journalLineSchema = z.object({
  accountId: positiveId,
  debitAmount: nonNegMoney.default(0),
  creditAmount: nonNegMoney.default(0),
  memo: z.string().trim().max(255).nullable().optional(),
  partyType: z.enum(['customer', 'supplier', 'staff', 'none']).default('none'),
  partyId: positiveId.nullable().optional(),
  costCenter: z.string().trim().max(64).nullable().optional(),
  productionJobId: positiveId.nullable().optional(),
  orderId: positiveId.nullable().optional(),
});

export const createJournalEntrySchema = z.object({
  voucherType: z
    .enum([
      'journal',
      'receipt',
      'payment',
      'contra',
      'sales',
      'purchase',
      'credit_note',
      'debit_note',
      'inventory',
      'production',
      'opening',
      'closing',
    ])
    .default('journal'),
  entryDate: z.string().regex(isoDateRegex),
  transactionDate: z.string().regex(isoDateRegex).optional(),
  description: z.string().trim().min(3).max(500),
  referenceNumber: z.string().trim().max(64).nullable().optional(),
  costCenter: z.string().trim().max(64).nullable().optional(),
  productionJobId: positiveId.nullable().optional(),
  submitAction: z.enum(['draft', 'submit', 'post']).default('draft'),
  idempotencyKey: z.string().trim().max(128).optional(),
  lines: z.array(journalLineSchema).min(2).max(100),
});

export const rejectReasonSchema = z.object({
  reason: z.string().trim().min(3).max(500),
});

export const reverseJournalSchema = z.object({
  reversalDate: z.string().regex(isoDateRegex).optional(),
  reason: z.string().trim().min(3).max(500),
});

export const updateEventMappingSchema = z.object({
  debitAccountId: positiveId.nullable().optional(),
  creditAccountId: positiveId.nullable().optional(),
  taxAccountId: positiveId.nullable().optional(),
  clearingAccountId: positiveId.nullable().optional(),
  isAutoPostEnabled: z.boolean().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

export const updateAccountingPoliciesSchema = z.object({
  fiscalYearStartMonth: z.coerce.number().int().min(1).max(12).optional(),
  revenueRecognitionTrigger: z.enum(['on_invoice_issue', 'on_delivery', 'on_order_confirmed']).optional(),
  cogsRecognitionTrigger: z.enum(['on_production_completion', 'on_delivery', 'on_invoice_issue']).optional(),
  requireJournalApproval: z.boolean().optional(),
  journalApprovalThresholdBdt: nonNegMoney.optional(),
  expenseApprovalThresholdBdt: nonNegMoney.optional(),
  refundRequiresDualApproval: z.boolean().optional(),
  backdatedPostingDaysLimit: z.coerce.number().int().min(0).max(3650).optional(),
  vatBinNumber: z.string().trim().max(64).optional(),
  tinNumber: z.string().trim().max(64).optional(),
});

export const createSalesInvoiceSchema = z.object({
  orderId: positiveId,
  invoiceType: z.enum(['proforma', 'commercial']).default('commercial'),
  issueDate: z.string().regex(isoDateRegex).optional(),
  dueDate: z.string().regex(isoDateRegex).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
  issueImmediately: z.boolean().default(true),
  items: z
    .array(
      z.object({
        orderItemId: positiveId.nullable().optional(),
        descriptionEn: z.string().trim().min(1).max(255),
        descriptionBn: z.string().trim().max(255).nullable().optional(),
        quantity: z.coerce.number().positive(),
        unitPrice: z.coerce.number().min(0),
        discountAmount: nonNegMoney.default(0),
        taxRatePercent: z.coerce.number().min(0).max(100).default(0),
      }),
    )
    .optional(),
  discountAmount: nonNegMoney.optional(),
  deliveryCharge: nonNegMoney.optional(),
  taxAmount: nonNegMoney.optional(),
});

export const createCreditNoteSchema = z.object({
  salesInvoiceId: positiveId.nullable().optional(),
  orderId: positiveId.nullable().optional(),
  customerId: positiveId,
  issueDate: z.string().regex(isoDateRegex).optional(),
  amount: posMoney,
  taxAmount: nonNegMoney.default(0),
  creditType: z
    .enum(['invoice_adjustment', 'sales_return', 'overcharge', 'refund_credit'])
    .default('invoice_adjustment'),
  reason: z.string().trim().min(3).max(500),
});

export const createDebitNoteSchema = z.object({
  supplierInvoiceId: positiveId.nullable().optional(),
  purchaseOrderId: positiveId.nullable().optional(),
  purchaseReturnId: positiveId.nullable().optional(),
  supplierId: positiveId,
  issueDate: z.string().regex(isoDateRegex).optional(),
  amount: posMoney,
  taxAmount: nonNegMoney.default(0),
  reason: z.string().trim().min(3).max(500),
});

export const createExpenseSchema = z.object({
  expenseCategoryId: positiveId,
  paymentAccountId: positiveId,
  expenseDate: z.string().regex(isoDateRegex),
  amount: posMoney,
  taxAmount: nonNegMoney.default(0),
  payeeName: z.string().trim().max(150).nullable().optional(),
  supplierId: positiveId.nullable().optional(),
  productionJobId: positiveId.nullable().optional(),
  orderId: positiveId.nullable().optional(),
  referenceNo: z.string().trim().max(120).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

export const createExpenseCategorySchema = z.object({
  code: z.string().trim().min(2).max(48).regex(/^[a-z0-9_-]+$/i),
  nameEn: z.string().trim().min(2).max(120),
  nameBn: z.string().trim().min(1).max(120),
  defaultAccountId: positiveId.nullable().optional(),
});

export const createIncomeSchema = z.object({
  incomeCategoryId: positiveId.nullable().optional(),
  incomeAccountId: positiveId,
  paymentAccountId: positiveId,
  incomeDate: z.string().regex(isoDateRegex),
  amount: posMoney,
  sourceDescription: z.string().trim().min(3).max(255),
  partyType: z.enum(['customer', 'supplier', 'other', 'none']).default('none'),
  partyId: positiveId.nullable().optional(),
  referenceNo: z.string().trim().max(120).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

export const createSupplierPaymentSchema = z.object({
  supplierId: positiveId,
  purchaseOrderId: positiveId.nullable().optional(),
  paymentAccountId: positiveId,
  paymentMethodId: positiveId.nullable().optional(),
  paymentDate: z.string().regex(isoDateRegex).optional(),
  amount: posMoney,
  isAdvance: z.boolean().default(false),
  referenceNo: z.string().trim().max(120).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
  idempotencyKey: z.string().trim().max(128).optional(),
  allocations: z
    .array(
      z.object({
        supplierInvoiceId: positiveId,
        allocatedAmount: posMoney,
      }),
    )
    .default([]),
});

export const createAccountTransferSchema = z.object({
  fromPaymentAccountId: positiveId,
  toPaymentAccountId: positiveId,
  transferDate: z.string().regex(isoDateRegex),
  amount: posMoney,
  feeAmount: nonNegMoney.default(0),
  referenceNo: z.string().trim().max(120).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

export const createChequeSchema = z.object({
  chequeNumber: z.string().trim().min(2).max(64),
  direction: z.enum(['received', 'issued']),
  partyType: z.enum(['customer', 'supplier', 'other']),
  partyId: positiveId.nullable().optional(),
  paymentId: positiveId.nullable().optional(),
  purchasePaymentId: positiveId.nullable().optional(),
  paymentAccountId: positiveId.nullable().optional(),
  bankName: z.string().trim().min(2).max(150),
  branchName: z.string().trim().max(120).nullable().optional(),
  issueDate: z.string().regex(isoDateRegex),
  chequeDate: z.string().regex(isoDateRegex),
  amount: posMoney,
});

export const updateChequeStatusSchema = z.object({
  status: z.enum(['deposited', 'presented', 'cleared', 'bounced', 'cancelled']),
  paymentAccountId: positiveId.nullable().optional(),
  actionDate: z.string().regex(isoDateRegex).optional(),
  bounceReason: z.string().trim().max(500).nullable().optional(),
});

export const createBankReconSessionSchema = z.object({
  paymentAccountId: positiveId,
  statementStartDate: z.string().regex(isoDateRegex),
  statementEndDate: z.string().regex(isoDateRegex),
  openingStatementBalance: z.coerce.number(),
  closingStatementBalance: z.coerce.number(),
  notes: z.string().trim().max(500).nullable().optional(),
  lines: z
    .array(
      z.object({
        transactionDate: z.string().regex(isoDateRegex),
        valueDate: z.string().regex(isoDateRegex).nullable().optional(),
        description: z.string().trim().min(1).max(255),
        bankReference: z.string().trim().max(120).nullable().optional(),
        debitAmount: nonNegMoney.default(0),
        creditAmount: nonNegMoney.default(0),
        runningBalance: z.coerce.number().nullable().optional(),
      }),
    )
    .default([]),
});

export const matchBankStatementLineSchema = z.object({
  matchStatus: z.enum(['matched', 'excluded', 'unmatched', 'adjustment_posted']),
  matchedJournalLineId: positiveId.nullable().optional(),
  matchedPaymentId: positiveId.nullable().optional(),
  matchedExpenseId: positiveId.nullable().optional(),
  matchedTransferId: positiveId.nullable().optional(),
  adjustmentAccountId: positiveId.nullable().optional(),
});

export const createOpeningBalanceBatchSchema = z.object({
  effectiveDate: z.string().regex(isoDateRegex),
  notes: z.string().trim().max(500).nullable().optional(),
  postImmediately: z.boolean().default(false),
  lines: z
    .array(
      z.object({
        accountId: positiveId,
        paymentAccountId: positiveId.nullable().optional(),
        partyType: z.enum(['customer', 'supplier', 'none']).default('none'),
        partyId: positiveId.nullable().optional(),
        debitAmount: nonNegMoney.default(0),
        creditAmount: nonNegMoney.default(0),
        memo: z.string().trim().max(255).nullable().optional(),
      }),
    )
    .min(1)
    .max(200),
});

export const createEquityTxSchema = z.object({
  transactionType: z.enum([
    'capital_injection',
    'owner_drawing',
    'dividend_distribution',
    'retained_earnings_transfer',
  ]),
  transactionDate: z.string().regex(isoDateRegex),
  equityAccountId: positiveId,
  paymentAccountId: positiveId.nullable().optional(),
  amount: posMoney,
  notes: z.string().trim().max(500).nullable().optional(),
});

export const createLoanAccountSchema = z.object({
  loanCode: z.string().trim().min(2).max(40),
  lenderName: z.string().trim().min(2).max(150),
  loanAccountId: positiveId,
  interestExpenseAccountId: positiveId.nullable().optional(),
  principalAmount: posMoney,
  startDate: z.string().regex(isoDateRegex),
  maturityDate: z.string().regex(isoDateRegex).nullable().optional(),
  paymentAccountId: positiveId.nullable().optional(),
  postDisbursementJournal: z.boolean().default(false),
  notes: z.string().trim().max(500).nullable().optional(),
});

export const createFixedAssetSchema = z.object({
  assetCode: z.string().trim().min(2).max(40),
  assetNameEn: z.string().trim().min(2).max(180),
  assetNameBn: z.string().trim().max(180).nullable().optional(),
  assetAccountId: positiveId,
  acquisitionDate: z.string().regex(isoDateRegex),
  acquisitionCost: posMoney,
  salvageValue: nonNegMoney.default(0),
  usefulLifeMonths: z.coerce.number().int().positive().max(1200).nullable().optional(),
  paymentAccountId: positiveId.nullable().optional(),
  postAcquisitionJournal: z.boolean().default(false),
  notes: z.string().trim().max(500).nullable().optional(),
});

export const dateRangeQuerySchema = z.object({
  fromDate: z.string().regex(isoDateRegex).optional(),
  toDate: z.string().regex(isoDateRegex).optional(),
  asOfDate: z.string().regex(isoDateRegex).optional(),
  format: z.enum(['json', 'csv']).default('json'),
});
