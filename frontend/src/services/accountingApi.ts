import { ApiClientError, apiRequest, ensureCsrfToken } from './authApi';
import type {
  AccountingEventMappingRecord,
  AccountingOverviewPayload,
  AccountTransferRecord,
  AdminPaymentRecord,
  BankReconciliationRecord,
  CashRegisterSessionRecord,
  ChequeRecord,
  CreditDebitNoteRecord,
  CustomerPortalInvoicesPayload,
  CustomerPortalPaymentsPayload,
  ExpenseRecord,
  FinanceAccountGroup,
  FinanceAccountSummary,
  FinancialPeriodRecord,
  IncomeRecord,
  JournalEntryDetail,
  JournalEntrySummary,
  PaymentAccountRecord,
  PaymentGatewayConfigRecord,
  PaymentRefundRecord,
  SalesInvoiceRecord,
  SupplierPayablesPayload,
} from '../types/accounting';

function qs(params: Record<string, string | number | boolean | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') {
      sp.set(k, String(v));
    }
  }
  const str = sp.toString();
  return str ? `?${str}` : '';
}

async function fetchTextDocument(path: string): Promise<string> {
  const res = await fetch(`/api/v1${path}`, {
    method: 'GET',
    credentials: 'include',
    headers: { Accept: 'text/html, text/csv, */*' },
  });
  if (!res.ok) {
    const payload = await res.json().catch(() => null);
    throw new ApiClientError(
      payload?.error?.message || `Document request failed (HTTP ${res.status}).`,
      res.status,
      payload?.error?.code || 'DOCUMENT_FETCH_FAILED',
    );
  }
  return res.text();
}

export const accountingApi = {
  // Public / Checkout payment methods
  listPublicPaymentMethods() {
    return apiRequest<{ methods: PaymentAccountRecord[] }>('/payments/methods');
  },

  // Customer Portal Payments & Invoices
  listCustomerPayments() {
    return apiRequest<CustomerPortalPaymentsPayload>('/customer/payments');
  },
  async submitCustomerPaymentProof(formData: FormData) {
    const csrf = await ensureCsrfToken();
    const res = await fetch('/api/v1/customer/payments', {
      method: 'POST',
      credentials: 'include',
      headers: { 'X-CSRF-Token': csrf },
      body: formData,
    });
    const payload = await res.json().catch(() => null);
    if (!res.ok || !payload?.success) {
      throw new ApiClientError(
        payload?.error?.message || `Payment submission failed (HTTP ${res.status}).`,
        res.status,
        payload?.error?.code || 'PAYMENT_SUBMIT_FAILED',
      );
    }
    return payload.data as { paymentId: number; paymentNumber: string; status: string };
  },
  getCustomerReceiptPrintHtml(paymentId: number, lang: 'en' | 'bn') {
    return fetchTextDocument(`/customer/payments/${paymentId}/receipt/print?lang=${lang}`);
  },
  listCustomerInvoices() {
    return apiRequest<CustomerPortalInvoicesPayload>('/customer/invoices');
  },
  getCustomerInvoicePrintHtml(invoiceId: number, lang: 'en' | 'bn') {
    return fetchTextDocument(`/customer/invoices/${invoiceId}/print?lang=${lang}`);
  },

  // Admin Overview
  getOverview() {
    return apiRequest<AccountingOverviewPayload>('/admin/accounting/overview');
  },

  // Admin Payments, Accounts, Gateways, Registers, Refunds
  listPayments(params: { status?: string; method?: string; q?: string } = {}) {
    return apiRequest<{ items: AdminPaymentRecord[]; total: number }>(
      `/admin/payments${qs(params)}`,
    );
  },
  createAdminPayment(body: Record<string, unknown>) {
    return apiRequest<{ paymentId: number; paymentNumber: string; receiptNumber: string | null }>(
      '/admin/payments',
      { method: 'POST', body },
    );
  },
  verifyPayment(paymentId: number, body: Record<string, unknown> = {}) {
    return apiRequest<{ paymentId: number; receiptNumber: string; status: string }>(
      `/admin/payments/${paymentId}/verify`,
      { method: 'POST', body },
    );
  },
  rejectPayment(paymentId: number, reason: string) {
    return apiRequest<{ paymentId: number; status: string }>(
      `/admin/payments/${paymentId}/reject`,
      { method: 'POST', body: { reason } },
    );
  },
  allocatePayment(paymentId: number, body: Record<string, unknown>) {
    return apiRequest<{ allocated: number }>(`/admin/payments/${paymentId}/allocate`, {
      method: 'POST',
      body,
    });
  },
  getAdminReceiptPrintHtml(paymentId: number, lang: 'en' | 'bn') {
    return fetchTextDocument(`/admin/payments/${paymentId}/receipt/print?lang=${lang}`);
  },
  listPaymentAccounts() {
    return apiRequest<{ items: PaymentAccountRecord[] }>('/admin/payments/accounts');
  },
  createPaymentAccount(body: Record<string, unknown>) {
    return apiRequest<{ id: number }>('/admin/payments/accounts', { method: 'POST', body });
  },
  updatePaymentAccount(id: number, body: Record<string, unknown>) {
    return apiRequest<{ id: number }>(`/admin/payments/accounts/${id}`, { method: 'PATCH', body });
  },
  listGatewayConfigs() {
    return apiRequest<{ items: PaymentGatewayConfigRecord[] }>('/admin/payments/gateways');
  },
  updateGatewayConfig(id: number, body: Record<string, unknown>) {
    return apiRequest<{ id: number }>(`/admin/payments/gateways/${id}`, { method: 'PATCH', body });
  },
  listCashRegisters() {
    return apiRequest<{ items: CashRegisterSessionRecord[] }>('/admin/payments/cash-registers');
  },
  openCashRegister(body: Record<string, unknown>) {
    return apiRequest<{ id: number; sessionNumber: string }>('/admin/payments/cash-registers/open', {
      method: 'POST',
      body,
    });
  },
  closeCashRegister(id: number, body: Record<string, unknown>) {
    return apiRequest<{ id: number; varianceAmount: number }>(
      `/admin/payments/cash-registers/${id}/close`,
      { method: 'POST', body },
    );
  },
  listRefunds() {
    return apiRequest<{ items: PaymentRefundRecord[] }>('/admin/payments/refunds');
  },
  createRefund(body: Record<string, unknown>) {
    return apiRequest<{ id: number; refundNumber: string }>('/admin/payments/refunds', {
      method: 'POST',
      body,
    });
  },
  approveRefund(id: number) {
    return apiRequest<{ id: number; status: string }>(`/admin/payments/refunds/${id}/approve`, {
      method: 'POST',
      body: {},
    });
  },
  completeRefund(id: number, body: Record<string, unknown> = {}) {
    return apiRequest<{ id: number; status: string }>(`/admin/payments/refunds/${id}/complete`, {
      method: 'POST',
      body,
    });
  },
  rejectRefund(id: number, reason: string) {
    return apiRequest<{ id: number; status: string }>(`/admin/payments/refunds/${id}/reject`, {
      method: 'POST',
      body: { reason },
    });
  },

  // Chart of Accounts & Financial Periods
  getCoa() {
    return apiRequest<{ groups: FinanceAccountGroup[]; accounts: FinanceAccountSummary[] }>(
      '/admin/accounting/coa',
    );
  },
  createAccountGroup(body: Record<string, unknown>) {
    return apiRequest<{ id: number }>('/admin/accounting/coa/groups', { method: 'POST', body });
  },
  createAccount(body: Record<string, unknown>) {
    return apiRequest<{ id: number }>('/admin/accounting/coa/accounts', { method: 'POST', body });
  },
  updateAccount(id: number, body: Record<string, unknown>) {
    return apiRequest<{ id: number }>(`/admin/accounting/coa/accounts/${id}`, {
      method: 'PATCH',
      body,
    });
  },
  listPeriods() {
    return apiRequest<{ items: FinancialPeriodRecord[] }>('/admin/accounting/periods');
  },
  createPeriod(body: Record<string, unknown>) {
    return apiRequest<{ id: number }>('/admin/accounting/periods', { method: 'POST', body });
  },
  closePeriod(id: number, body: Record<string, unknown> = {}) {
    return apiRequest<{ id: number; status: string }>(`/admin/accounting/periods/${id}/close`, {
      method: 'POST',
      body,
    });
  },
  lockPeriod(id: number) {
    return apiRequest<{ id: number; status: string }>(`/admin/accounting/periods/${id}/lock`, {
      method: 'POST',
      body: {},
    });
  },
  reopenPeriod(id: number, reason: string) {
    return apiRequest<{ id: number; status: string }>(`/admin/accounting/periods/${id}/reopen`, {
      method: 'POST',
      body: { reason },
    });
  },

  // Journal Entries & Vouchers
  listJournals(params: { status?: string; voucherType?: string; q?: string } = {}) {
    return apiRequest<{ items: JournalEntrySummary[]; total: number }>(
      `/admin/accounting/journals${qs(params)}`,
    );
  },
  getJournalDetail(id: number) {
    return apiRequest<JournalEntryDetail>(`/admin/accounting/journals/${id}`);
  },
  getJournalPrintHtml(id: number, lang: 'en' | 'bn') {
    return fetchTextDocument(`/admin/accounting/journals/${id}/print?lang=${lang}`);
  },
  createJournal(body: Record<string, unknown>) {
    return apiRequest<{ journalEntryId: number; entryNumber: string; status: string }>(
      '/admin/accounting/journals',
      { method: 'POST', body },
    );
  },
  approveJournal(id: number) {
    return apiRequest<{ id: number; status: string }>(`/admin/accounting/journals/${id}/approve`, {
      method: 'POST',
      body: {},
    });
  },
  rejectJournal(id: number, reason: string) {
    return apiRequest<{ id: number; status: string }>(`/admin/accounting/journals/${id}/reject`, {
      method: 'POST',
      body: { reason },
    });
  },
  reverseJournal(id: number, reason: string, reversalDate?: string) {
    return apiRequest<{ reversalJournalEntryId: number; reversalEntryNumber: string }>(
      `/admin/accounting/journals/${id}/reverse`,
      { method: 'POST', body: { reason, reversalDate } },
    );
  },

  // Sales Invoices & Credit/Debit Notes
  listInvoices(params: { status?: string; invoiceType?: string; q?: string } = {}) {
    return apiRequest<{ items: SalesInvoiceRecord[]; total: number }>(
      `/admin/accounting/invoices${qs(params)}`,
    );
  },
  createInvoice(body: Record<string, unknown>) {
    return apiRequest<{ invoiceId: number; invoiceNumber: string }>('/admin/accounting/invoices', {
      method: 'POST',
      body,
    });
  },
  issueInvoice(id: number) {
    return apiRequest<{ id: number; status: string }>(`/admin/accounting/invoices/${id}/issue`, {
      method: 'POST',
      body: {},
    });
  },
  cancelInvoice(id: number, reason: string) {
    return apiRequest<{ id: number; status: string }>(`/admin/accounting/invoices/${id}/cancel`, {
      method: 'POST',
      body: { reason },
    });
  },
  getAdminInvoicePrintHtml(id: number, lang: 'en' | 'bn') {
    return fetchTextDocument(`/admin/accounting/invoices/${id}/print?lang=${lang}`);
  },
  listNotes() {
    return apiRequest<{ creditNotes: CreditDebitNoteRecord[]; debitNotes: CreditDebitNoteRecord[] }>(
      '/admin/accounting/notes',
    );
  },
  createCreditNote(body: Record<string, unknown>) {
    return apiRequest<{ id: number; creditNoteNumber: string }>('/admin/accounting/credit-notes', {
      method: 'POST',
      body,
    });
  },
  createDebitNote(body: Record<string, unknown>) {
    return apiRequest<{ id: number; debitNoteNumber: string }>('/admin/accounting/debit-notes', {
      method: 'POST',
      body,
    });
  },

  // Expenses, Income, Supplier Payables
  listExpenses() {
    return apiRequest<{
      categories: Array<{ id: number; name: string; defaultAccountId: number | null }>;
      items: ExpenseRecord[];
    }>('/admin/accounting/expenses');
  },
  createExpenseCategory(body: Record<string, unknown>) {
    return apiRequest<{ id: number }>('/admin/accounting/expense-categories', {
      method: 'POST',
      body,
    });
  },
  createExpense(body: Record<string, unknown>) {
    return apiRequest<{ id: number; expenseNumber: string }>('/admin/accounting/expenses', {
      method: 'POST',
      body,
    });
  },
  approveExpense(id: number) {
    return apiRequest<{ id: number; approvalStatus: string }>(
      `/admin/accounting/expenses/${id}/approve`,
      { method: 'POST', body: {} },
    );
  },
  listIncome() {
    return apiRequest<{
      categories: Array<{ id: number; name: string; defaultAccountId: number | null }>;
      items: IncomeRecord[];
    }>('/admin/accounting/income');
  },
  createIncome(body: Record<string, unknown>) {
    return apiRequest<{ id: number; incomeNumber: string }>('/admin/accounting/income', {
      method: 'POST',
      body,
    });
  },
  listSupplierPayables() {
    return apiRequest<SupplierPayablesPayload>('/admin/accounting/supplier-payables');
  },
  postSupplierInvoiceToGl(supplierInvoiceId: number) {
    return apiRequest<{ journalEntryId: number | null; status: string }>(
      `/admin/accounting/supplier-invoices/${supplierInvoiceId}/post-gl`,
      { method: 'POST', body: {} },
    );
  },
  createSupplierPayment(body: Record<string, unknown>) {
    return apiRequest<{ id: number; paymentNumber: string }>('/admin/accounting/supplier-payments', {
      method: 'POST',
      body,
    });
  },

  // Transfers, Cheques, Bank Reconciliation, Opening Balances, Policies, Audit
  listTransfers() {
    return apiRequest<{ items: AccountTransferRecord[] }>('/admin/accounting/transfers');
  },
  createTransfer(body: Record<string, unknown>) {
    return apiRequest<{ id: number; transferNumber: string }>('/admin/accounting/transfers', {
      method: 'POST',
      body,
    });
  },
  listCheques() {
    return apiRequest<{ items: ChequeRecord[] }>('/admin/accounting/cheques');
  },
  createCheque(body: Record<string, unknown>) {
    return apiRequest<{ id: number }>('/admin/accounting/cheques', { method: 'POST', body });
  },
  updateChequeStatus(id: number, body: Record<string, unknown>) {
    return apiRequest<{ id: number; status: string }>(`/admin/accounting/cheques/${id}/status`, {
      method: 'PATCH',
      body,
    });
  },
  listBankReconciliations() {
    return apiRequest<{ items: BankReconciliationRecord[] }>(
      '/admin/accounting/bank-reconciliations',
    );
  },
  createBankReconciliation(body: Record<string, unknown>) {
    return apiRequest<{ id: number; reconciliationNumber: string }>(
      '/admin/accounting/bank-reconciliations',
      { method: 'POST', body },
    );
  },
  completeBankReconciliation(id: number) {
    return apiRequest<{ id: number; status: string }>(
      `/admin/accounting/bank-reconciliations/${id}/complete`,
      { method: 'POST', body: {} },
    );
  },
  listOpeningBalances() {
    return apiRequest<{ items: Array<Record<string, unknown>> }>(
      '/admin/accounting/opening-balances',
    );
  },
  createOpeningBalanceBatch(body: Record<string, unknown>) {
    return apiRequest<{ batchId: number; batchNumber: string; journalEntryId: number }>(
      '/admin/accounting/opening-balances',
      { method: 'POST', body },
    );
  },
  listCapitalLoansAssets() {
    return apiRequest<{
      equityTransactions: Array<Record<string, unknown>>;
      loanAccounts: Array<Record<string, unknown>>;
      fixedAssets: Array<Record<string, unknown>>;
    }>('/admin/accounting/capital-loans-assets');
  },
  getEventMappingsAndPolicies() {
    return apiRequest<{
      mappings: AccountingEventMappingRecord[];
      policies: Record<string, string | null>;
    }>('/admin/accounting/mappings');
  },
  updateEventMapping(id: number, body: Record<string, unknown>) {
    return apiRequest<{ id: number }>(`/admin/accounting/mappings/${id}`, { method: 'PATCH', body });
  },
  updatePolicies(body: Record<string, unknown>) {
    return apiRequest<{ updated: boolean }>('/admin/accounting/policies', { method: 'PATCH', body });
  },
  listEventsAndAudit() {
    return apiRequest<{
      events: Array<Record<string, unknown>>;
      auditLogs: Array<Record<string, unknown>>;
    }>('/admin/accounting/events-audit');
  },

  // Financial Statements & Ledgers
  getTrialBalance(params: { startDate?: string; endDate?: string } = {}) {
    return apiRequest<Record<string, unknown>>(
      `/admin/accounting/reports/trial-balance${qs(params)}`,
    );
  },
  getProfitAndLoss(params: { startDate?: string; endDate?: string } = {}) {
    return apiRequest<Record<string, unknown>>(
      `/admin/accounting/reports/profit-and-loss${qs(params)}`,
    );
  },
  getBalanceSheet(params: { asOfDate?: string } = {}) {
    return apiRequest<Record<string, unknown>>(
      `/admin/accounting/reports/balance-sheet${qs(params)}`,
    );
  },
  getCashFlow(params: { startDate?: string; endDate?: string } = {}) {
    return apiRequest<Record<string, unknown>>(
      `/admin/accounting/reports/cash-flow${qs(params)}`,
    );
  },
  getReceivablesAging(params: { asOfDate?: string } = {}) {
    return apiRequest<Record<string, unknown>>(
      `/admin/accounting/reports/aging/receivables${qs(params)}`,
    );
  },
  getPayablesAging(params: { asOfDate?: string } = {}) {
    return apiRequest<Record<string, unknown>>(
      `/admin/accounting/reports/aging/payables${qs(params)}`,
    );
  },
  getOrderProfitability(params: { startDate?: string; endDate?: string } = {}) {
    return apiRequest<Record<string, unknown>>(
      `/admin/accounting/reports/profitability${qs(params)}`,
    );
  },
  getWipValuation() {
    return apiRequest<Record<string, unknown>>('/admin/accounting/reports/wip-valuation');
  },
  getAccountLedger(accountId: number, params: { startDate?: string; endDate?: string } = {}) {
    return apiRequest<Record<string, unknown>>(
      `/admin/accounting/ledgers/accounts/${accountId}${qs(params)}`,
    );
  },
  getCustomerLedger(customerId: number, params: { startDate?: string; endDate?: string } = {}) {
    return apiRequest<Record<string, unknown>>(
      `/admin/accounting/ledgers/customers/${customerId}${qs(params)}`,
    );
  },
  getSupplierLedger(supplierId: number, params: { startDate?: string; endDate?: string } = {}) {
    return apiRequest<Record<string, unknown>>(
      `/admin/accounting/ledgers/suppliers/${supplierId}${qs(params)}`,
    );
  },
  downloadCsvReport(endpoint: string, params: Record<string, string | undefined> = {}) {
    return fetchTextDocument(`/admin/accounting/reports/${endpoint}${qs({ ...params, format: 'csv' })}`);
  },
};
