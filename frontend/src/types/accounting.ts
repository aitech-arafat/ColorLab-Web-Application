export interface FinanceAccountSummary {
  id: number;
  accountCode: string;
  accountName: string;
  accountNameBn?: string | null;
  accountType: 'asset' | 'liability' | 'equity' | 'revenue' | 'expense';
  accountSubtype: string;
  normalBalance: 'debit' | 'credit';
  currentBalance: number;
  groupId: number | null;
  groupCode: string | null;
  groupNameEn: string | null;
  parentAccountId: number | null;
  isSystem: boolean;
  isControlAccount: boolean;
  isPostingAllowed: boolean;
  isActive: boolean;
  description?: string | null;
}

export interface FinanceAccountGroup {
  id: number;
  groupCode: string;
  nameEn: string;
  nameBn: string | null;
  accountType: 'asset' | 'liability' | 'equity' | 'revenue' | 'expense';
  parentGroupId: number | null;
  displayOrder: number;
  isSystem: boolean;
  isActive: boolean;
}

export interface PaymentAccountRecord {
  id: number;
  accountCode: string;
  accountName: string;
  accountNameBn?: string | null;
  channelType: 'cash' | 'bank' | 'bkash' | 'nagad' | 'rocket' | 'upay' | 'sslcommerz' | 'cheque_clearing' | 'other';
  bankName?: string | null;
  branchName?: string | null;
  accountNumber?: string | null;
  routingNumber?: string | null;
  walletNumber?: string | null;
  walletMode?: string | null;
  glAccountId: number | null;
  glAccountCode?: string | null;
  glAccountName?: string | null;
  currentBalance: number;
  isDefault: boolean;
  isActive: boolean;
  showOnCheckout: boolean;
  instructionsEn?: string | null;
  instructionsBn?: string | null;
}

export interface PaymentGatewayConfigRecord {
  id: number;
  providerCode: string;
  displayName: string;
  environmentMode: 'sandbox' | 'live';
  credentialsStatus: 'unconfigured' | 'configured';
  isEnabled: boolean;
  settlementPaymentAccountId: number | null;
  feeExpenseAccountId: number | null;
  feePercentage: number;
  fixedFeeBdt: number;
  notes: string | null;
  envSecretConfigured?: boolean;
}

export interface AccountingOverviewPayload {
  cashAndBankBalance: number;
  accountsReceivableTotal: number;
  accountsPayableTotal: number;
  pendingVerificationsCount: number;
  pendingJournalsCount: number;
  pendingRefundsCount: number;
  pendingExpensesCount: number;
  failedAccountingEventsCount: number;
  unmappedAccountingEventsCount: number;
  monthlyRevenue: number;
  monthlyExpenses: number;
  inventoryValuationMethod: string;
  paymentAccounts: Array<{
    id: number;
    accountCode: string;
    accountName: string;
    channelType: string;
    currentBalance: number;
  }>;
  openPeriodsCount: number;
  recentJournals: Array<{
    id: number;
    entryNumber: string;
    voucherType: string;
    entryDate: string;
    description: string;
    totalDebit: number;
    status: string;
  }>;
}

export interface AdminPaymentRecord {
  id: number;
  paymentUuid: string;
  paymentNumber: string;
  receiptNumber: string | null;
  customerId: number;
  customerCode?: string | null;
  customerName: string;
  orderId: number | null;
  orderNumber: string | null;
  salesInvoiceId: number | null;
  invoiceNumber: string | null;
  paymentAccountId: number | null;
  paymentAccountName: string | null;
  paymentMethod: string;
  paymentChannel: string;
  amount: number;
  allocatedAmount: number;
  unallocatedAmount: number;
  transactionReference: string | null;
  senderAccountNumber: string | null;
  paymentDate: string;
  status: string;
  duplicateRefFlag: boolean;
  evidenceUuid: string | null;
  evidenceOriginalName: string | null;
  notes: string | null;
  rejectionReason: string | null;
  journalEntryId: number | null;
  verifiedAt: string | null;
  createdAt: string;
}

export interface PaymentRefundRecord {
  id: number;
  refundNumber: string;
  paymentId: number;
  paymentNumber: string;
  customerId: number;
  customerName: string;
  orderId: number | null;
  salesInvoiceId: number | null;
  paymentAccountId: number | null;
  amount: number;
  refundMethod: string;
  reason: string;
  status: string;
  requestedByName?: string | null;
  approvedByName?: string | null;
  journalEntryId: number | null;
  createdAt: string;
}

export interface CashRegisterSessionRecord {
  id: number;
  sessionNumber: string;
  paymentAccountId: number;
  paymentAccountName: string;
  openedByName: string;
  openedAt: string;
  openingBalance: number;
  closedAt: string | null;
  expectedClosingBalance: number | null;
  countedClosingBalance: number | null;
  varianceAmount: number | null;
  status: 'open' | 'closed';
  notes: string | null;
}

export interface SalesInvoiceRecord {
  id: number;
  invoiceNumber: string;
  invoiceType: 'proforma' | 'sales';
  orderId: number | null;
  orderNumber: string | null;
  customerId: number;
  customerName: string;
  customerCode?: string | null;
  invoiceDate: string;
  dueDate: string | null;
  subtotalAmount: number;
  discountAmount: number;
  taxAmount: number;
  deliveryCharge: number;
  totalAmount: number;
  paidAmount: number;
  dueAmount: number;
  status: string;
  journalEntryId: number | null;
  createdAt: string;
}

export interface CreditDebitNoteRecord {
  id: number;
  noteNumber: string;
  noteType: 'credit' | 'debit';
  partyName: string;
  referenceNumber: string | null;
  noteDate: string;
  subtotalAmount: number;
  taxAmount: number;
  totalAmount: number;
  reason: string;
  status: string;
  journalEntryId: number | null;
}

export interface ExpenseRecord {
  id: number;
  expenseNumber: string;
  categoryId: number;
  categoryName: string;
  paymentAccountId: number | null;
  paymentAccountName: string | null;
  vendorName: string | null;
  expenseDate: string;
  amount: number;
  taxAmount: number;
  totalAmount: number;
  paymentStatus: 'paid' | 'unpaid';
  approvalStatus: 'pending' | 'approved' | 'rejected';
  description: string;
  journalEntryId: number | null;
}

export interface IncomeRecord {
  id: number;
  incomeNumber: string;
  categoryId: number;
  categoryName: string;
  paymentAccountId: number | null;
  paymentAccountName: string | null;
  payerName: string | null;
  incomeDate: string;
  amount: number;
  taxAmount: number;
  totalAmount: number;
  description: string;
  journalEntryId: number | null;
}

export interface FinancialPeriodRecord {
  id: number;
  periodCode: string;
  name: string;
  fiscalYear: string;
  startDate: string;
  endDate: string;
  status: 'open' | 'closed' | 'locked';
  closingJournalId: number | null;
  closedAt: string | null;
}

export interface JournalEntrySummary {
  id: number;
  entryNumber: string;
  voucherType: string;
  entryDate: string;
  sourceModule: string;
  sourceType: string;
  referenceNumber: string | null;
  description: string;
  totalDebit: number;
  totalCredit: number;
  status: string;
  isAutoGenerated: boolean;
  createdByName: string | null;
  approvedByName: string | null;
}

export interface JournalEntryDetail extends JournalEntrySummary {
  lines: Array<{
    id: number;
    accountId: number;
    accountCode: string;
    accountName: string;
    debitAmount: number;
    creditAmount: number;
    memo: string | null;
    partyType: string;
    partyId: number | null;
  }>;
}

export interface SupplierPayablesPayload {
  supplierInvoices: Array<{
    id: number;
    invoiceNumber: string;
    supplierId: number;
    supplierName: string;
    supplierCode: string;
    invoiceDate: string;
    dueDate: string | null;
    totalAmount: number;
    paidAmount: number;
    dueAmount: number;
    status: string;
    approvalStatus: string;
    accountingPostingStatus: string;
    journalEntryId: number | null;
  }>;
  supplierPayments: Array<{
    id: number;
    paymentNumber: string;
    supplierId: number;
    supplierName: string;
    paymentDate: string;
    paymentMethod: string;
    amount: number;
    allocatedAmount: number;
    unallocatedAmount: number;
    referenceNumber: string | null;
    status: string;
    journalEntryId: number | null;
  }>;
}

export interface AccountingEventMappingRecord {
  id: number;
  eventKey: string;
  moduleKey: string;
  descriptionEn: string;
  debitAccountId: number | null;
  debitAccountCode: string | null;
  debitAccountName: string | null;
  creditAccountId: number | null;
  creditAccountCode: string | null;
  creditAccountName: string | null;
  taxAccountId: number | null;
  clearingAccountId: number | null;
  isAutoPostEnabled: boolean;
  requiresPolicyConfig: boolean;
  policySettingKey: string | null;
}

export interface ChequeRecord {
  id: number;
  chequeNumber: string;
  direction: 'received' | 'issued';
  partyName: string;
  bankName: string;
  chequeDate: string;
  amount: number;
  status: string;
  depositPaymentAccountId: number | null;
  notes: string | null;
}

export interface AccountTransferRecord {
  id: number;
  transferNumber: string;
  fromAccountName: string;
  toAccountName: string;
  transferDate: string;
  amount: number;
  referenceNumber: string | null;
  notes: string | null;
  journalEntryId: number | null;
}

export interface BankReconciliationRecord {
  id: number;
  reconciliationNumber: string;
  paymentAccountId: number;
  paymentAccountName: string;
  statementStartDate: string;
  statementEndDate: string;
  statementEndingBalance: number;
  bookEndingBalance: number;
  differenceAmount: number;
  status: 'in_progress' | 'completed';
}

export interface CustomerPortalPaymentsPayload {
  payments: Array<{
    id: number;
    paymentNumber: string;
    receiptNumber: string | null;
    orderId: number | null;
    orderNumber: string | null;
    invoiceNumber: string | null;
    paymentMethod: string;
    amount: number;
    allocatedAmount: number;
    unallocatedAmount: number;
    transactionReference: string | null;
    paymentDate: string;
    status: string;
    rejectionReason: string | null;
    evidenceUuid: string | null;
    evidenceOriginalName: string | null;
  }>;
  refunds: Array<{
    id: number;
    refundNumber: string;
    paymentNumber: string;
    amount: number;
    refundMethod: string;
    reason: string;
    status: string;
    createdAt: string;
  }>;
  ordersForPayment: Array<{
    id: number;
    orderNumber: string;
    totalAmount: number;
    paidAmount: number;
    dueAmount: number;
    paymentStatus: string;
  }>;
}

export interface CustomerPortalInvoicesPayload {
  invoices: Array<{
    id: number;
    invoiceNumber: string;
    invoiceType: 'proforma' | 'sales';
    orderNumber: string | null;
    invoiceDate: string;
    dueDate: string | null;
    totalAmount: number;
    paidAmount: number;
    dueAmount: number;
    status: string;
  }>;
  statement: {
    closingBalance: number;
    totalDebit: number;
    totalCredit: number;
    entries: Array<{
      id: number;
      entryDate: string;
      referenceType: string;
      referenceNumber: string | null;
      description: string;
      debitAmount: number;
      creditAmount: number;
      runningBalance: number;
    }>;
  };
}
