import type { Request, Response } from 'express';
import type { RowDataPacket } from 'mysql2/promise';
import { queryRows } from '../../config/database.js';
import { AppError } from '../../errors/AppError.js';
import { accountingReportsService, buildSafeCsv } from './accounting.reports.js';
import { accountingService, type FinanceActorMeta } from './accounting.service.js';
import {
  closePeriodSchema,
  createAccountGroupSchema,
  createAccountSchema,
  createAccountTransferSchema,
  createBankReconSessionSchema,
  createChequeSchema,
  createCreditNoteSchema,
  createDebitNoteSchema,
  createEquityTxSchema,
  createExpenseCategorySchema,
  createExpenseSchema,
  createFinancialPeriodSchema,
  createFixedAssetSchema,
  createIncomeSchema,
  createJournalEntrySchema,
  createLoanAccountSchema,
  createOpeningBalanceBatchSchema,
  createSalesInvoiceSchema,
  createSupplierPaymentSchema,
  dateRangeQuerySchema,
  idParamSchema,
  matchBankStatementLineSchema,
  rejectReasonSchema,
  reopenPeriodSchema,
  reverseJournalSchema,
  updateAccountSchema,
  updateAccountingPoliciesSchema,
  updateChequeStatusSchema,
  updateEventMappingSchema,
} from './accounting.validator.js';

function getActorMeta(req: Request): FinanceActorMeta {
  if (!req.auth) throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  return {
    actor: req.auth,
    ipAddress: req.ip || '0.0.0.0',
    userAgent: String(req.headers['user-agent'] || ''),
  };
}

async function resolveCustomerIdForUser(userId: number): Promise<number> {
  const rows = await queryRows<RowDataPacket[]>(
    `SELECT id FROM customers WHERE user_id = ? LIMIT 1`,
    [userId],
  );
  if (rows.length === 0) {
    throw new AppError('Customer profile not found for this account.', 404, 'CUSTOMER_PROFILE_NOT_FOUND');
  }
  return Number(rows[0].id);
}

export const accountingController = {
  async getOverview(_req: Request, res: Response) {
    const data = await accountingService.getOverview();
    res.json({ success: true, data });
  },

  async getCoa(_req: Request, res: Response) {
    const data = await accountingService.getChartOfAccounts();
    res.json({ success: true, data });
  },

  async createAccountGroup(req: Request, res: Response) {
    const body = createAccountGroupSchema.parse(req.body);
    const data = await accountingService.createAccountGroup(getActorMeta(req), body);
    res.status(201).json({ success: true, data });
  },

  async createAccount(req: Request, res: Response) {
    const body = createAccountSchema.parse(req.body);
    const data = await accountingService.createAccount(getActorMeta(req), body);
    res.status(201).json({ success: true, data });
  },

  async updateAccount(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const body = updateAccountSchema.parse(req.body);
    const data = await accountingService.updateAccount(getActorMeta(req), id, body);
    res.json({ success: true, data });
  },

  async listPeriods(_req: Request, res: Response) {
    const data = await accountingService.listFinancialPeriods();
    res.json({ success: true, data });
  },

  async createPeriod(req: Request, res: Response) {
    const body = createFinancialPeriodSchema.parse(req.body);
    const data = await accountingService.createFinancialPeriod(getActorMeta(req), body);
    res.status(201).json({ success: true, data });
  },

  async closePeriod(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const body = closePeriodSchema.parse(req.body ?? {});
    const data = await accountingService.closeFinancialPeriod(getActorMeta(req), id, body);
    res.json({ success: true, data });
  },

  async lockPeriod(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const data = await accountingService.lockFinancialPeriod(getActorMeta(req), id);
    res.json({ success: true, data });
  },

  async reopenPeriod(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const body = reopenPeriodSchema.parse(req.body);
    const data = await accountingService.reopenFinancialPeriod(getActorMeta(req), id, body.reason);
    res.json({ success: true, data });
  },

  async listJournals(req: Request, res: Response) {
    const data = await accountingService.listJournalEntries({
      status: req.query.status ? String(req.query.status) : undefined,
      voucherType: req.query.voucherType ? String(req.query.voucherType) : undefined,
      fromDate: req.query.fromDate ? String(req.query.fromDate) : undefined,
      toDate: req.query.toDate ? String(req.query.toDate) : undefined,
    });
    res.json({ success: true, data });
  },

  async getJournalDetail(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const data = await accountingService.getJournalEntryDetail(id);
    res.json({ success: true, data });
  },

  async printJournalVoucher(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const html = await accountingService.getPrintableVoucherHtml(id);
    res.type('text/html; charset=utf-8').send(html);
  },

  async createJournal(req: Request, res: Response) {
    const body = createJournalEntrySchema.parse(req.body);
    const data = await accountingService.createManualJournalEntry(getActorMeta(req), body);
    res.status(201).json({ success: true, data });
  },

  async approveJournal(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const data = await accountingService.approveAndPostJournal(getActorMeta(req), id);
    res.json({ success: true, data });
  },

  async rejectJournal(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const body = rejectReasonSchema.parse(req.body);
    const data = await accountingService.rejectJournal(getActorMeta(req), id, body.reason);
    res.json({ success: true, data });
  },

  async reverseJournal(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const body = reverseJournalSchema.parse(req.body);
    const data = await accountingService.reverseJournal(getActorMeta(req), id, body);
    res.json({ success: true, data });
  },

  async getEventMappingsAndPolicies(_req: Request, res: Response) {
    const data = await accountingService.getEventMappingsAndPolicies();
    res.json({ success: true, data });
  },

  async updateEventMapping(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const body = updateEventMappingSchema.parse(req.body);
    const data = await accountingService.updateEventMapping(getActorMeta(req), id, body);
    res.json({ success: true, data });
  },

  async updatePolicies(req: Request, res: Response) {
    const body = updateAccountingPoliciesSchema.parse(req.body);
    const data = await accountingService.updateAccountingPolicies(getActorMeta(req), body);
    res.json({ success: true, data });
  },

  // Invoices
  async listSalesInvoices(req: Request, res: Response) {
    const data = await accountingService.listSalesInvoices({
      customerId: req.query.customerId ? Number(req.query.customerId) : undefined,
      orderId: req.query.orderId ? Number(req.query.orderId) : undefined,
      invoiceType: req.query.invoiceType ? String(req.query.invoiceType) : undefined,
      invoiceStatus: req.query.invoiceStatus ? String(req.query.invoiceStatus) : undefined,
    });
    res.json({ success: true, data });
  },

  async getSalesInvoiceDetail(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const data = await accountingService.getSalesInvoiceDetail(id);
    res.json({ success: true, data });
  },

  async printSalesInvoice(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const html = await accountingService.getPrintableSalesInvoiceHtml(id);
    res.type('text/html; charset=utf-8').send(html);
  },

  async createSalesInvoice(req: Request, res: Response) {
    const body = createSalesInvoiceSchema.parse(req.body);
    const data = await accountingService.createSalesInvoice(getActorMeta(req), body);
    res.status(201).json({ success: true, data });
  },

  async issueSalesInvoice(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const data = await accountingService.issueDraftSalesInvoice(getActorMeta(req), id);
    res.json({ success: true, data });
  },

  async cancelSalesInvoice(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const body = rejectReasonSchema.parse(req.body);
    const data = await accountingService.cancelSalesInvoice(getActorMeta(req), id, body.reason);
    res.json({ success: true, data });
  },

  // Customer Portal Invoices & Statement (strict ownership enforced)
  async listCustomerOwnInvoices(req: Request, res: Response) {
    const customerId = await resolveCustomerIdForUser(req.auth!.user.id);
    const invoices = await accountingService.listSalesInvoices({ customerId });
    const statement = await accountingReportsService.getCustomerLedger(customerId, {
      fromDate: req.query.fromDate ? String(req.query.fromDate) : undefined,
      toDate: req.query.toDate ? String(req.query.toDate) : undefined,
    });
    res.json({ success: true, data: { invoices, statement } });
  },

  async getCustomerOwnInvoiceDetail(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const customerId = await resolveCustomerIdForUser(req.auth!.user.id);
    const data = await accountingService.getSalesInvoiceDetail(id, customerId);
    res.json({ success: true, data });
  },

  async printCustomerOwnInvoice(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const customerId = await resolveCustomerIdForUser(req.auth!.user.id);
    const html = await accountingService.getPrintableSalesInvoiceHtml(id, customerId);
    res.type('text/html; charset=utf-8').send(html);
  },

  // Credit / Debit Notes
  async listNotes(_req: Request, res: Response) {
    const data = await accountingService.listCreditAndDebitNotes();
    res.json({ success: true, data });
  },

  async createCreditNote(req: Request, res: Response) {
    const body = createCreditNoteSchema.parse(req.body);
    const data = await accountingService.createCreditNote(getActorMeta(req), body);
    res.status(201).json({ success: true, data });
  },

  async createDebitNote(req: Request, res: Response) {
    const body = createDebitNoteSchema.parse(req.body);
    const data = await accountingService.createDebitNote(getActorMeta(req), body);
    res.status(201).json({ success: true, data });
  },

  // Expenses & Income
  async listExpenses(_req: Request, res: Response) {
    const data = await accountingService.listExpensesAndCategories();
    res.json({ success: true, data });
  },

  async createExpenseCategory(req: Request, res: Response) {
    const body = createExpenseCategorySchema.parse(req.body);
    const data = await accountingService.createExpenseCategory(getActorMeta(req), body);
    res.status(201).json({ success: true, data });
  },

  async createExpense(req: Request, res: Response) {
    const body = createExpenseSchema.parse(req.body);
    const data = await accountingService.createExpense(getActorMeta(req), body);
    res.status(201).json({ success: true, data });
  },

  async approveExpense(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const data = await accountingService.approveExpense(getActorMeta(req), id);
    res.json({ success: true, data });
  },

  async listIncome(_req: Request, res: Response) {
    const data = await accountingService.listIncomeEntries();
    res.json({ success: true, data });
  },

  async createIncome(req: Request, res: Response) {
    const body = createIncomeSchema.parse(req.body);
    const data = await accountingService.createIncomeEntry(getActorMeta(req), body);
    res.status(201).json({ success: true, data });
  },

  // Supplier Payables & Payments
  async listSupplierPayables(_req: Request, res: Response) {
    const data = await accountingService.listSupplierPayablesAndPayments();
    res.json({ success: true, data });
  },

  async postSupplierInvoiceToGl(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const data = await accountingService.postSupplierInvoiceToGl(getActorMeta(req), id);
    res.json({ success: true, data });
  },

  async createSupplierPayment(req: Request, res: Response) {
    const body = createSupplierPaymentSchema.parse(req.body);
    const data = await accountingService.createSupplierPayment(getActorMeta(req), body);
    res.status(201).json({ success: true, data });
  },

  // Transfers & Cheques
  async listTransfers(_req: Request, res: Response) {
    const data = await accountingService.listAccountTransfers();
    res.json({ success: true, data });
  },

  async createTransfer(req: Request, res: Response) {
    const body = createAccountTransferSchema.parse(req.body);
    const data = await accountingService.createAccountTransfer(getActorMeta(req), body);
    res.status(201).json({ success: true, data });
  },

  async listCheques(_req: Request, res: Response) {
    const data = await accountingService.listCheques();
    res.json({ success: true, data });
  },

  async createCheque(req: Request, res: Response) {
    const body = createChequeSchema.parse(req.body);
    const data = await accountingService.createCheque(getActorMeta(req), body);
    res.status(201).json({ success: true, data });
  },

  async updateChequeStatus(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const body = updateChequeStatusSchema.parse(req.body);
    const data = await accountingService.updateChequeStatus(getActorMeta(req), id, body);
    res.json({ success: true, data });
  },

  // Bank Reconciliation
  async listBankReconciliations(_req: Request, res: Response) {
    const data = await accountingService.listBankReconciliationSessions();
    res.json({ success: true, data });
  },

  async getBankReconciliationDetail(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const data = await accountingService.getBankReconciliationDetail(id);
    res.json({ success: true, data });
  },

  async createBankReconciliation(req: Request, res: Response) {
    const body = createBankReconSessionSchema.parse(req.body);
    const data = await accountingService.createBankReconciliationSession(getActorMeta(req), body);
    res.status(201).json({ success: true, data });
  },

  async matchBankStatementLine(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const body = matchBankStatementLineSchema.parse(req.body);
    const data = await accountingService.matchBankStatementLine(getActorMeta(req), id, body);
    res.json({ success: true, data });
  },

  async completeBankReconciliation(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const data = await accountingService.completeBankReconciliation(getActorMeta(req), id);
    res.json({ success: true, data });
  },

  // Opening Balances, Capital, Loans, Fixed Assets
  async listOpeningBalances(_req: Request, res: Response) {
    const data = await accountingService.listOpeningBalanceBatches();
    res.json({ success: true, data });
  },

  async createOpeningBalanceBatch(req: Request, res: Response) {
    const body = createOpeningBalanceBatchSchema.parse(req.body);
    const data = await accountingService.createOpeningBalanceBatch(getActorMeta(req), body);
    res.status(201).json({ success: true, data });
  },

  async listCapitalLoansAssets(_req: Request, res: Response) {
    const data = await accountingService.listCapitalLoansAndAssets();
    res.json({ success: true, data });
  },

  async createEquityTx(req: Request, res: Response) {
    const body = createEquityTxSchema.parse(req.body);
    const data = await accountingService.createEquityTransaction(getActorMeta(req), body);
    res.status(201).json({ success: true, data });
  },

  async createLoanAccount(req: Request, res: Response) {
    const body = createLoanAccountSchema.parse(req.body);
    const data = await accountingService.createLoanAccount(getActorMeta(req), body);
    res.status(201).json({ success: true, data });
  },

  async createFixedAsset(req: Request, res: Response) {
    const body = createFixedAssetSchema.parse(req.body);
    const data = await accountingService.createFixedAsset(getActorMeta(req), body);
    res.status(201).json({ success: true, data });
  },

  // Events & Audit
  async listEventsAndAudit(_req: Request, res: Response) {
    const data = await accountingService.listAccountingEventsAndAuditLogs();
    res.json({ success: true, data });
  },

  // Financial Statements & Reports (with safe neutralized CSV export)
  async getTrialBalance(req: Request, res: Response) {
    const q = dateRangeQuerySchema.parse(req.query);
    const data = await accountingReportsService.getTrialBalance(q);
    if (q.format === 'csv') {
      const csv = buildSafeCsv(
        ['Account Code', 'Account Name', 'Type', 'Opening', 'Period Debit', 'Period Credit', 'Closing Debit', 'Closing Credit'],
        data.rows.map((r) => [
          r.accountCode,
          r.nameEn,
          r.typeKey,
          r.openingBalance,
          r.periodDebit,
          r.periodCredit,
          r.closingDebit,
          r.closingCredit,
        ]),
      );
      res.setHeader('Content-Disposition', 'attachment; filename="colorlab-trial-balance.csv"');
      res.type('text/csv; charset=utf-8').send(csv);
      return;
    }
    res.json({ success: true, data });
  },

  async getProfitAndLoss(req: Request, res: Response) {
    const q = dateRangeQuerySchema.parse(req.query);
    const data = await accountingReportsService.getProfitAndLoss(q);
    if (q.format === 'csv') {
      const csv = buildSafeCsv(
        ['Section', 'Account Code', 'Account Name', 'Net Amount (BDT)'],
        [
          ...data.incomeRows.map((r) => ['Revenue', r.accountCode, r.nameEn, r.netSignedBalance]),
          ...data.cogsRows.map((r) => ['Direct Cost / COGS', r.accountCode, r.nameEn, r.netSignedBalance]),
          ...data.operatingExpenseRows.map((r) => ['Operating Expense', r.accountCode, r.nameEn, r.netSignedBalance]),
          ['SUMMARY', '', 'Gross Profit', data.grossProfit],
          ['SUMMARY', '', 'Net Profit', data.netProfit],
        ],
      );
      res.setHeader('Content-Disposition', 'attachment; filename="colorlab-profit-and-loss.csv"');
      res.type('text/csv; charset=utf-8').send(csv);
      return;
    }
    res.json({ success: true, data });
  },

  async getBalanceSheet(req: Request, res: Response) {
    const q = dateRangeQuerySchema.parse(req.query);
    const data = await accountingReportsService.getBalanceSheet(q);
    res.json({ success: true, data });
  },

  async getCashFlow(req: Request, res: Response) {
    const q = dateRangeQuerySchema.parse(req.query);
    const data = await accountingReportsService.getCashFlowStatement(q);
    res.json({ success: true, data });
  },

  async getAccountLedger(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const q = dateRangeQuerySchema.parse(req.query);
    const data = await accountingReportsService.getAccountLedger(id, q);
    if (!data) throw new AppError('Account not found.', 404, 'ACCOUNT_NOT_FOUND');
    res.json({ success: true, data });
  },

  async getCustomerLedger(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const q = dateRangeQuerySchema.parse(req.query);
    const data = await accountingReportsService.getCustomerLedger(id, q);
    if (!data) throw new AppError('Customer not found.', 404, 'CUSTOMER_NOT_FOUND');
    res.json({ success: true, data });
  },

  async getSupplierLedger(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const q = dateRangeQuerySchema.parse(req.query);
    const data = await accountingReportsService.getSupplierLedger(id, q);
    if (!data) throw new AppError('Supplier not found.', 404, 'SUPPLIER_NOT_FOUND');
    res.json({ success: true, data });
  },

  async getReceivablesAging(req: Request, res: Response) {
    const q = dateRangeQuerySchema.parse(req.query);
    const data = await accountingReportsService.getReceivablesAging(q.asOfDate);
    res.json({ success: true, data });
  },

  async getPayablesAging(req: Request, res: Response) {
    const q = dateRangeQuerySchema.parse(req.query);
    const data = await accountingReportsService.getPayablesAging(q.asOfDate);
    res.json({ success: true, data });
  },

  async getOrderProfitability(req: Request, res: Response) {
    const q = dateRangeQuerySchema.parse(req.query);
    const data = await accountingReportsService.getOrderAndJobProfitability(q);
    res.json({ success: true, data });
  },

  async getWipValuation(_req: Request, res: Response) {
    const data = await accountingReportsService.getWipAndInventoryValuation();
    res.json({ success: true, data });
  },
};
