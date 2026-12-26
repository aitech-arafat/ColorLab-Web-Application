import { Router } from 'express';
import {
  authenticateOptional,
  requireActiveAccount,
  requireAnyPermission,
  requireAuth,
  requirePermission,
} from '../../middleware/auth.js';
import { csrfProtection } from '../../middleware/csrf.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { accountingController } from './accounting.controller.js';

const VIEW_ACCOUNTING_PERMS = [
  'accounting.view',
  'accounting.post',
  'accounting.manage_coa',
  'accounting.manage_invoices',
  'accounting.view_ledgers',
  'reports.view_financial',
] as const;

export const adminAccountingRouter = Router();
adminAccountingRouter.use(authenticateOptional, requireAuth, requireActiveAccount);

// Overview
adminAccountingRouter.get(
  '/overview',
  requireAnyPermission(...VIEW_ACCOUNTING_PERMS),
  asyncHandler(accountingController.getOverview),
);

// Chart of Accounts
adminAccountingRouter.get(
  '/coa',
  requireAnyPermission(...VIEW_ACCOUNTING_PERMS),
  asyncHandler(accountingController.getCoa),
);
adminAccountingRouter.post(
  '/coa/groups',
  csrfProtection,
  requirePermission('accounting.manage_coa'),
  asyncHandler(accountingController.createAccountGroup),
);
adminAccountingRouter.post(
  '/coa/accounts',
  csrfProtection,
  requirePermission('accounting.manage_coa'),
  asyncHandler(accountingController.createAccount),
);
adminAccountingRouter.patch(
  '/coa/accounts/:id',
  csrfProtection,
  requirePermission('accounting.manage_coa'),
  asyncHandler(accountingController.updateAccount),
);

// Financial Periods
adminAccountingRouter.get(
  '/periods',
  requireAnyPermission(...VIEW_ACCOUNTING_PERMS),
  asyncHandler(accountingController.listPeriods),
);
adminAccountingRouter.post(
  '/periods',
  csrfProtection,
  requirePermission('accounting.manage_periods'),
  asyncHandler(accountingController.createPeriod),
);
adminAccountingRouter.post(
  '/periods/:id/close',
  csrfProtection,
  requirePermission('accounting.manage_periods'),
  asyncHandler(accountingController.closePeriod),
);
adminAccountingRouter.post(
  '/periods/:id/lock',
  csrfProtection,
  requirePermission('accounting.manage_periods'),
  asyncHandler(accountingController.lockPeriod),
);
adminAccountingRouter.post(
  '/periods/:id/reopen',
  csrfProtection,
  requirePermission('accounting.manage_periods'),
  asyncHandler(accountingController.reopenPeriod),
);

// Journal Entries & Vouchers
adminAccountingRouter.get(
  '/journals',
  requireAnyPermission(...VIEW_ACCOUNTING_PERMS),
  asyncHandler(accountingController.listJournals),
);
adminAccountingRouter.get(
  '/journals/:id',
  requireAnyPermission(...VIEW_ACCOUNTING_PERMS),
  asyncHandler(accountingController.getJournalDetail),
);
adminAccountingRouter.get(
  '/journals/:id/print',
  requireAnyPermission(...VIEW_ACCOUNTING_PERMS),
  asyncHandler(accountingController.printJournalVoucher),
);
adminAccountingRouter.post(
  '/journals',
  csrfProtection,
  requireAnyPermission('accounting.create_journal', 'accounting.post'),
  asyncHandler(accountingController.createJournal),
);
adminAccountingRouter.post(
  '/journals/:id/approve',
  csrfProtection,
  requireAnyPermission('accounting.approve_journal', 'accounting.post'),
  asyncHandler(accountingController.approveJournal),
);
adminAccountingRouter.post(
  '/journals/:id/reject',
  csrfProtection,
  requireAnyPermission('accounting.approve_journal', 'accounting.post'),
  asyncHandler(accountingController.rejectJournal),
);
adminAccountingRouter.post(
  '/journals/:id/reverse',
  csrfProtection,
  requirePermission('accounting.reverse'),
  asyncHandler(accountingController.reverseJournal),
);

// Event Mappings & Policies
adminAccountingRouter.get(
  '/mappings',
  requireAnyPermission(...VIEW_ACCOUNTING_PERMS),
  asyncHandler(accountingController.getEventMappingsAndPolicies),
);
adminAccountingRouter.patch(
  '/mappings/:id',
  csrfProtection,
  requirePermission('accounting.manage_mappings'),
  asyncHandler(accountingController.updateEventMapping),
);
adminAccountingRouter.patch(
  '/policies',
  csrfProtection,
  requirePermission('accounting.manage_mappings'),
  asyncHandler(accountingController.updatePolicies),
);

// Sales & Proforma Invoices
adminAccountingRouter.get(
  '/invoices',
  requireAnyPermission(...VIEW_ACCOUNTING_PERMS, 'payments.view_all'),
  asyncHandler(accountingController.listSalesInvoices),
);
adminAccountingRouter.get(
  '/invoices/:id',
  requireAnyPermission(...VIEW_ACCOUNTING_PERMS, 'payments.view_all'),
  asyncHandler(accountingController.getSalesInvoiceDetail),
);
adminAccountingRouter.get(
  '/invoices/:id/print',
  requireAnyPermission(...VIEW_ACCOUNTING_PERMS, 'payments.view_all'),
  asyncHandler(accountingController.printSalesInvoice),
);
adminAccountingRouter.post(
  '/invoices',
  csrfProtection,
  requirePermission('accounting.manage_invoices'),
  asyncHandler(accountingController.createSalesInvoice),
);
adminAccountingRouter.post(
  '/invoices/:id/issue',
  csrfProtection,
  requirePermission('accounting.manage_invoices'),
  asyncHandler(accountingController.issueSalesInvoice),
);
adminAccountingRouter.post(
  '/invoices/:id/cancel',
  csrfProtection,
  requirePermission('accounting.manage_invoices'),
  asyncHandler(accountingController.cancelSalesInvoice),
);

// Credit Notes & Debit Notes
adminAccountingRouter.get(
  '/notes',
  requireAnyPermission(...VIEW_ACCOUNTING_PERMS),
  asyncHandler(accountingController.listNotes),
);
adminAccountingRouter.post(
  '/credit-notes',
  csrfProtection,
  requirePermission('accounting.manage_notes'),
  asyncHandler(accountingController.createCreditNote),
);
adminAccountingRouter.post(
  '/debit-notes',
  csrfProtection,
  requirePermission('accounting.manage_notes'),
  asyncHandler(accountingController.createDebitNote),
);

// Expenses & Income
adminAccountingRouter.get(
  '/expenses',
  requireAnyPermission(...VIEW_ACCOUNTING_PERMS, 'accounting.manage_expenses'),
  asyncHandler(accountingController.listExpenses),
);
adminAccountingRouter.post(
  '/expense-categories',
  csrfProtection,
  requirePermission('accounting.manage_expenses'),
  asyncHandler(accountingController.createExpenseCategory),
);
adminAccountingRouter.post(
  '/expenses',
  csrfProtection,
  requirePermission('accounting.manage_expenses'),
  asyncHandler(accountingController.createExpense),
);
adminAccountingRouter.post(
  '/expenses/:id/approve',
  csrfProtection,
  requireAnyPermission('accounting.approve_journal', 'accounting.manage_expenses'),
  asyncHandler(accountingController.approveExpense),
);

adminAccountingRouter.get(
  '/income',
  requireAnyPermission(...VIEW_ACCOUNTING_PERMS, 'accounting.manage_income'),
  asyncHandler(accountingController.listIncome),
);
adminAccountingRouter.post(
  '/income',
  csrfProtection,
  requirePermission('accounting.manage_income'),
  asyncHandler(accountingController.createIncome),
);

// Supplier Payables & Payments
adminAccountingRouter.get(
  '/supplier-payables',
  requireAnyPermission('accounting.view', 'accounting.manage_supplier_payments', 'accounting.view_ledgers', 'purchases.view_costs'),
  asyncHandler(accountingController.listSupplierPayables),
);
adminAccountingRouter.post(
  '/supplier-invoices/:id/post-gl',
  csrfProtection,
  requireAnyPermission('accounting.post', 'accounting.manage_supplier_payments'),
  asyncHandler(accountingController.postSupplierInvoiceToGl),
);
adminAccountingRouter.post(
  '/supplier-payments',
  csrfProtection,
  requirePermission('accounting.manage_supplier_payments'),
  asyncHandler(accountingController.createSupplierPayment),
);

// Transfers & Cheques
adminAccountingRouter.get(
  '/transfers',
  requireAnyPermission(...VIEW_ACCOUNTING_PERMS, 'payments.manage_accounts'),
  asyncHandler(accountingController.listTransfers),
);
adminAccountingRouter.post(
  '/transfers',
  csrfProtection,
  requireAnyPermission('payments.manage_accounts', 'accounting.post'),
  asyncHandler(accountingController.createTransfer),
);
adminAccountingRouter.get(
  '/cheques',
  requireAnyPermission(...VIEW_ACCOUNTING_PERMS, 'payments.manage_cheques', 'payments.view_all'),
  asyncHandler(accountingController.listCheques),
);
adminAccountingRouter.post(
  '/cheques',
  csrfProtection,
  requirePermission('payments.manage_cheques'),
  asyncHandler(accountingController.createCheque),
);
adminAccountingRouter.patch(
  '/cheques/:id/status',
  csrfProtection,
  requirePermission('payments.manage_cheques'),
  asyncHandler(accountingController.updateChequeStatus),
);

// Bank Reconciliation
adminAccountingRouter.get(
  '/bank-reconciliations',
  requireAnyPermission('accounting.reconcile_bank', 'accounting.view'),
  asyncHandler(accountingController.listBankReconciliations),
);
adminAccountingRouter.get(
  '/bank-reconciliations/:id',
  requireAnyPermission('accounting.reconcile_bank', 'accounting.view'),
  asyncHandler(accountingController.getBankReconciliationDetail),
);
adminAccountingRouter.post(
  '/bank-reconciliations',
  csrfProtection,
  requirePermission('accounting.reconcile_bank'),
  asyncHandler(accountingController.createBankReconciliation),
);
adminAccountingRouter.patch(
  '/bank-reconciliations/lines/:id',
  csrfProtection,
  requirePermission('accounting.reconcile_bank'),
  asyncHandler(accountingController.matchBankStatementLine),
);
adminAccountingRouter.post(
  '/bank-reconciliations/:id/complete',
  csrfProtection,
  requirePermission('accounting.reconcile_bank'),
  asyncHandler(accountingController.completeBankReconciliation),
);

// Opening Balances, Capital, Loans & Fixed Assets
adminAccountingRouter.get(
  '/opening-balances',
  requireAnyPermission('accounting.manage_opening_balances', 'accounting.view'),
  asyncHandler(accountingController.listOpeningBalances),
);
adminAccountingRouter.post(
  '/opening-balances',
  csrfProtection,
  requirePermission('accounting.manage_opening_balances'),
  asyncHandler(accountingController.createOpeningBalanceBatch),
);
adminAccountingRouter.get(
  '/capital-loans-assets',
  requireAnyPermission('accounting.view', 'reports.view_financial'),
  asyncHandler(accountingController.listCapitalLoansAssets),
);
adminAccountingRouter.post(
  '/equity-transactions',
  csrfProtection,
  requirePermission('accounting.post'),
  asyncHandler(accountingController.createEquityTx),
);
adminAccountingRouter.post(
  '/loan-accounts',
  csrfProtection,
  requirePermission('accounting.post'),
  asyncHandler(accountingController.createLoanAccount),
);
adminAccountingRouter.post(
  '/fixed-assets',
  csrfProtection,
  requirePermission('accounting.post'),
  asyncHandler(accountingController.createFixedAsset),
);

// Events & Audit
adminAccountingRouter.get(
  '/events-audit',
  requireAnyPermission('accounting.view', 'reports.view_financial'),
  asyncHandler(accountingController.listEventsAndAudit),
);

// Financial Statements, Ledgers & Profitability Reports
adminAccountingRouter.get(
  '/reports/trial-balance',
  requireAnyPermission('reports.view_financial', 'accounting.view'),
  asyncHandler(accountingController.getTrialBalance),
);
adminAccountingRouter.get(
  '/reports/profit-and-loss',
  requireAnyPermission('reports.view_financial', 'accounting.view'),
  asyncHandler(accountingController.getProfitAndLoss),
);
adminAccountingRouter.get(
  '/reports/balance-sheet',
  requireAnyPermission('reports.view_financial', 'accounting.view'),
  asyncHandler(accountingController.getBalanceSheet),
);
adminAccountingRouter.get(
  '/reports/cash-flow',
  requireAnyPermission('reports.view_financial', 'accounting.view'),
  asyncHandler(accountingController.getCashFlow),
);
adminAccountingRouter.get(
  '/ledgers/accounts/:id',
  requireAnyPermission('accounting.view_ledgers', 'accounting.view'),
  asyncHandler(accountingController.getAccountLedger),
);
adminAccountingRouter.get(
  '/ledgers/customers/:id',
  requireAnyPermission('accounting.view_ledgers', 'customers.view_financial', 'accounting.view'),
  asyncHandler(accountingController.getCustomerLedger),
);
adminAccountingRouter.get(
  '/ledgers/suppliers/:id',
  requireAnyPermission('accounting.view_ledgers', 'accounting.view', 'purchases.view_costs'),
  asyncHandler(accountingController.getSupplierLedger),
);
adminAccountingRouter.get(
  '/reports/aging/receivables',
  requireAnyPermission('reports.view_financial', 'accounting.view_ledgers', 'accounting.view'),
  asyncHandler(accountingController.getReceivablesAging),
);
adminAccountingRouter.get(
  '/reports/aging/payables',
  requireAnyPermission('reports.view_financial', 'accounting.view_ledgers', 'accounting.view'),
  asyncHandler(accountingController.getPayablesAging),
);
adminAccountingRouter.get(
  '/reports/profitability',
  requireAnyPermission('accounting.view_profitability', 'reports.view_financial'),
  asyncHandler(accountingController.getOrderProfitability),
);
adminAccountingRouter.get(
  '/reports/wip-valuation',
  requireAnyPermission('accounting.view_profitability', 'reports.view_financial', 'accounting.view'),
  asyncHandler(accountingController.getWipValuation),
);

// Customer Portal Invoices & Statement Router
export const customerInvoicesRouter = Router();
customerInvoicesRouter.use(authenticateOptional, requireAuth, requireActiveAccount);
customerInvoicesRouter.get('/', asyncHandler(accountingController.listCustomerOwnInvoices));
customerInvoicesRouter.get('/:id', asyncHandler(accountingController.getCustomerOwnInvoiceDetail));
customerInvoicesRouter.get('/:id/print', asyncHandler(accountingController.printCustomerOwnInvoice));
