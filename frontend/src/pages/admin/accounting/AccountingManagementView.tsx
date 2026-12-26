import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Building2,
  CheckCircle2,
  CreditCard,
  FileSpreadsheet,
  FileText,
  Landmark,
  RefreshCw,
  RotateCcw,
  Settings2,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../../../app/AuthContext';
import { useLanguage } from '../../../app/LanguageContext';
import { PrintableDocumentModal } from '../../../components/commerce/PrintableDocumentModal';
import { accountingApi } from '../../../services/accountingApi';
import type {
  AccountingEventMappingRecord,
  AccountingOverviewPayload,
  AccountTransferRecord,
  AdminPaymentRecord,
  BankReconciliationRecord,
  CashRegisterSessionRecord,
  ChequeRecord,
  CreditDebitNoteRecord,
  ExpenseRecord,
  FinanceAccountGroup,
  FinanceAccountSummary,
  FinancialPeriodRecord,
  IncomeRecord,
  JournalEntrySummary,
  PaymentAccountRecord,
  PaymentGatewayConfigRecord,
  PaymentRefundRecord,
  SalesInvoiceRecord,
  SupplierPayablesPayload,
} from '../../../types/accounting';
import { FinanceOverviewAndPaymentsPanel } from './FinanceOverviewAndPaymentsPanel';
import { FinancialReportsPanel } from './FinancialReportsPanel';
import { InvoicesAndPayablesPanel } from './InvoicesAndPayablesPanel';
import { LedgerAndJournalsPanel } from './LedgerAndJournalsPanel';

type FinanceTab =
  | 'overview'
  | 'payments'
  | 'invoices'
  | 'payables'
  | 'expenses_income'
  | 'journals'
  | 'coa_periods'
  | 'accounts_registers'
  | 'banking_cheques'
  | 'refunds'
  | 'reports'
  | 'mappings_audit';

export function AccountingManagementView() {
  const { language } = useLanguage();
  const isBn = language === 'bn';
  const { hasAnyPermission, databaseStatus } = useAuth();

  const [activeTab, setActiveTab] = useState<FinanceTab>('overview');
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [printOpen, setPrintOpen] = useState(false);
  const [printHtml, setPrintHtml] = useState<string | null>(null);
  const [printTitle, setPrintTitle] = useState('');

  // State slices
  const [overview, setOverview] = useState<AccountingOverviewPayload | null>(null);
  const [payments, setPayments] = useState<AdminPaymentRecord[]>([]);
  const [paymentAccounts, setPaymentAccounts] = useState<PaymentAccountRecord[]>([]);
  const [gateways, setGateways] = useState<PaymentGatewayConfigRecord[]>([]);
  const [cashRegisters, setCashRegisters] = useState<CashRegisterSessionRecord[]>([]);
  const [refunds, setRefunds] = useState<PaymentRefundRecord[]>([]);
  const [invoices, setInvoices] = useState<SalesInvoiceRecord[]>([]);
  const [creditNotes, setCreditNotes] = useState<CreditDebitNoteRecord[]>([]);
  const [debitNotes, setDebitNotes] = useState<CreditDebitNoteRecord[]>([]);
  const [supplierPayables, setSupplierPayables] = useState<SupplierPayablesPayload | null>(null);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [expenseCategories, setExpenseCategories] = useState<
    Array<{ id: number; name: string; defaultAccountId: number | null }>
  >([]);
  const [incomes, setIncomes] = useState<IncomeRecord[]>([]);
  const [incomeCategories, setIncomeCategories] = useState<
    Array<{ id: number; name: string; defaultAccountId: number | null }>
  >([]);
  const [groups, setGroups] = useState<FinanceAccountGroup[]>([]);
  const [accounts, setAccounts] = useState<FinanceAccountSummary[]>([]);
  const [periods, setPeriods] = useState<FinancialPeriodRecord[]>([]);
  const [journals, setJournals] = useState<JournalEntrySummary[]>([]);
  const [transfers, setTransfers] = useState<AccountTransferRecord[]>([]);
  const [cheques, setCheques] = useState<ChequeRecord[]>([]);
  const [reconciliations, setReconciliations] = useState<BankReconciliationRecord[]>([]);
  const [mappings, setMappings] = useState<AccountingEventMappingRecord[]>([]);
  const [policies, setPolicies] = useState<Record<string, string | null>>({});
  const [accountingEvents, setAccountingEvents] = useState<Array<Record<string, unknown>>>([]);
  const [auditLogs, setAuditLogs] = useState<Array<Record<string, unknown>>>([]);

  const handleFeedback = useCallback((n: string | null, e: string | null) => {
    setNotice(n);
    setError(e);
  }, []);

  const handlePrintHtml = useCallback((html: string, title: string) => {
    setPrintHtml(html);
    setPrintTitle(title);
    setPrintOpen(true);
  }, []);

  const loadWorkspace = useCallback(async () => {
    if (databaseStatus !== 'ready') {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [ov, accs] = await Promise.all([
        accountingApi.getOverview().catch(() => null),
        accountingApi.listPaymentAccounts().catch(() => ({ items: [] })),
      ]);
      setOverview(ov);
      setPaymentAccounts(accs.items);

      if (activeTab === 'payments') {
        const res = await accountingApi.listPayments();
        setPayments(res.items);
      } else if (activeTab === 'accounts_registers') {
        const [gws, regs] = await Promise.all([
          accountingApi.listGatewayConfigs().catch(() => ({ items: [] })),
          accountingApi.listCashRegisters().catch(() => ({ items: [] })),
        ]);
        setGateways(gws.items);
        setCashRegisters(regs.items);
      } else if (activeTab === 'refunds') {
        const res = await accountingApi.listRefunds();
        setRefunds(res.items);
      } else if (activeTab === 'invoices') {
        const [invRes, noteRes] = await Promise.all([
          accountingApi.listInvoices(),
          accountingApi.listNotes().catch(() => ({ creditNotes: [], debitNotes: [] })),
        ]);
        setInvoices(invRes.items);
        setCreditNotes(noteRes.creditNotes);
        setDebitNotes(noteRes.debitNotes);
      } else if (activeTab === 'payables') {
        const res = await accountingApi.listSupplierPayables();
        setSupplierPayables(res);
      } else if (activeTab === 'expenses_income') {
        const [expRes, incRes] = await Promise.all([
          accountingApi.listExpenses().catch(() => ({ categories: [], items: [] })),
          accountingApi.listIncome().catch(() => ({ categories: [], items: [] })),
        ]);
        setExpenses(expRes.items);
        setExpenseCategories(expRes.categories);
        setIncomes(incRes.items);
        setIncomeCategories(incRes.categories);
      } else if (activeTab === 'coa_periods' || activeTab === 'journals') {
        const [coaRes, perRes, jRes] = await Promise.all([
          accountingApi.getCoa().catch(() => ({ groups: [], accounts: [] })),
          accountingApi.listPeriods().catch(() => ({ items: [] })),
          accountingApi.listJournals().catch(() => ({ items: [], total: 0 })),
        ]);
        setGroups(coaRes.groups);
        setAccounts(coaRes.accounts);
        setPeriods(perRes.items);
        setJournals(jRes.items);
      } else if (activeTab === 'banking_cheques') {
        const [trRes, chRes, recRes] = await Promise.all([
          accountingApi.listTransfers().catch(() => ({ items: [] })),
          accountingApi.listCheques().catch(() => ({ items: [] })),
          accountingApi.listBankReconciliations().catch(() => ({ items: [] })),
        ]);
        setTransfers(trRes.items);
        setCheques(chRes.items);
        setReconciliations(recRes.items);
      } else if (activeTab === 'mappings_audit') {
        const [mapRes, evRes] = await Promise.all([
          accountingApi.getEventMappingsAndPolicies().catch(() => ({ mappings: [], policies: {} })),
          accountingApi.listEventsAndAudit().catch(() => ({ events: [], auditLogs: [] })),
        ]);
        setMappings(mapRes.mappings);
        setPolicies(mapRes.policies);
        setAccountingEvents(evRes.events);
        setAuditLogs(evRes.auditLogs);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load finance module.');
    } finally {
      setLoading(false);
    }
  }, [activeTab, databaseStatus]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const TABS: Array<{ key: FinanceTab; en: string; bn: string; icon: typeof Wallet }> = [
    { key: 'overview', en: 'Overview', bn: 'ওভারভিউ', icon: Landmark },
    { key: 'payments', en: 'Payments & Receipts', bn: 'পেমেন্ট ও রসিদ', icon: CreditCard },
    { key: 'invoices', en: 'Invoices & Notes', bn: 'ইনভয়েস ও নোট', icon: FileText },
    { key: 'payables', en: 'Supplier Payables', bn: 'সাপ্লায়ার প্রদেয়', icon: Building2 },
    { key: 'expenses_income', en: 'Expenses & Income', bn: 'ব্যয় ও অন্যান্য আয়', icon: Wallet },
    { key: 'journals', en: 'Journals & Vouchers', bn: 'জার্নাল ও ভাউচার', icon: BookOpen },
    { key: 'coa_periods', en: 'COA & Periods', bn: 'সিওএ ও পিরিয়ড', icon: Settings2 },
    { key: 'accounts_registers', en: 'Accounts & Registers', bn: 'অ্যাকাউন্ট ও ক্যাশ', icon: Wallet },
    { key: 'banking_cheques', en: 'Contra & Cheques', bn: 'কন্ট্রা ও চেক', icon: Landmark },
    { key: 'refunds', en: 'Refunds', bn: 'রিফান্ড', icon: RotateCcw },
    { key: 'reports', en: 'Financial Statements', bn: 'আর্থিক রিপোর্ট', icon: FileSpreadsheet },
    { key: 'mappings_audit', en: 'Mappings & Audit', bn: 'ম্যাপিং ও অডিট', icon: Settings2 },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#142B4A] tracking-tight">
            {isBn ? 'পেমেন্ট ও ডাবল-এন্ট্রি অ্যাকাউন্টিং' : 'Payments & Double-Entry Accounting'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            {isBn
              ? 'ক্যাশ/ব্যাংক/এমএফএস পেমেন্ট যাচাই, ইনভয়েস, কাস্টমার ও সাপ্লায়ার লেজার এবং নিরীক্ষিত আর্থিক বিবরণী (৳ BDT)।'
              : 'Cash/Bank/MFS payment verification, commercial invoicing, customer & supplier ledgers, and double-entry financial statements (BDT).'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadWorkspace()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#142B4A] hover:bg-slate-50 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{isBn ? 'রিফ্রেশ' : 'Refresh'}</span>
        </button>
      </div>

      {/* Honest DB Unconfigured Banner */}
      {databaseStatus !== 'ready' ? (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3 text-xs text-amber-900">
          <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-bold">
              {isBn
                ? 'MySQL ডাটাবেজ এখনো সংযুক্ত নয় (কোনো ভুয়া আর্থিক তথ্য প্রদর্শিত হচ্ছে না)'
                : 'Live MySQL Database Not Connected (Zero Synthetic Financial Data Policy)'}
            </div>
            <p>
              {isBn
                ? 'সার্ভারের .env ফাইলে MySQL সংযোগ স্থাপন করে মাইগ্রেশন ও সিড রান করলে লাইভ অ্যাকাউন্ট ব্যালেন্স, ইনভয়েস এবং জার্নাল এন্ট্রি এখানে চালু হবে।'
                : 'Configure live MySQL credentials in .env and run migrations/seeds to activate live balances, invoices, receipts, and double-entry ledgers.'}
            </p>
          </div>
        </div>
      ) : null}

      {/* Feedback Alerts */}
      {notice ? (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-4 py-3 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      ) : null}
      {error ? (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-4 py-3 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      {/* Workspace Navigation Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-2 flex flex-wrap gap-1.5">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => {
                setNotice(null);
                setError(null);
                setActiveTab(t.key);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                active
                  ? 'bg-[#142B4A] text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-[#142B4A]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{isBn ? t.bn : t.en}</span>
            </button>
          );
        })}
      </div>

      {/* Active Panel */}
      {activeTab === 'overview' ||
      activeTab === 'payments' ||
      activeTab === 'accounts_registers' ||
      activeTab === 'refunds' ? (
        <FinanceOverviewAndPaymentsPanel
          isBn={isBn}
          mode={activeTab}
          overview={overview}
          payments={payments}
          paymentAccounts={paymentAccounts}
          gateways={gateways}
          cashRegisters={cashRegisters}
          refunds={refunds}
          canCreatePayment={hasAnyPermission('payments.create', 'payments.manage')}
          canVerifyPayment={hasAnyPermission('payments.verify', 'payments.manage')}
          canManageAccounts={hasAnyPermission('payments.manage_accounts', 'payments.manage')}
          canManageRegisters={hasAnyPermission('payments.manage_registers', 'payments.manage')}
          canManageRefunds={hasAnyPermission('payments.refund', 'payments.approve_refund', 'payments.execute_refund')}
          onRefresh={loadWorkspace}
          onPrintHtml={handlePrintHtml}
          onFeedback={handleFeedback}
        />
      ) : activeTab === 'invoices' ||
        activeTab === 'payables' ||
        activeTab === 'expenses_income' ? (
        <InvoicesAndPayablesPanel
          isBn={isBn}
          mode={activeTab}
          invoices={invoices}
          creditNotes={creditNotes}
          debitNotes={debitNotes}
          supplierPayables={supplierPayables}
          expenses={expenses}
          expenseCategories={expenseCategories}
          incomes={incomes}
          incomeCategories={incomeCategories}
          paymentAccounts={paymentAccounts}
          canManageInvoices={hasAnyPermission('accounting.manage_invoices', 'accounting.post')}
          canManageSupplierPayments={hasAnyPermission('accounting.manage_supplier_payments', 'accounting.post')}
          canManageExpenses={hasAnyPermission('accounting.manage_expenses', 'accounting.post')}
          canManageIncome={hasAnyPermission('accounting.manage_income', 'accounting.post')}
          onRefresh={loadWorkspace}
          onPrintHtml={handlePrintHtml}
          onFeedback={handleFeedback}
        />
      ) : activeTab === 'reports' ? (
        <FinancialReportsPanel isBn={isBn} onFeedback={handleFeedback} />
      ) : (
        <LedgerAndJournalsPanel
          isBn={isBn}
          mode={activeTab}
          groups={groups}
          accounts={accounts}
          periods={periods}
          journals={journals}
          transfers={transfers}
          cheques={cheques}
          reconciliations={reconciliations}
          paymentAccounts={paymentAccounts}
          mappings={mappings}
          policies={policies}
          accountingEvents={accountingEvents}
          auditLogs={auditLogs}
          canManageCoa={hasAnyPermission('accounting.manage_coa', 'accounting.post')}
          canManagePeriods={hasAnyPermission('accounting.manage_periods')}
          canCreateJournal={hasAnyPermission('accounting.create_journal', 'accounting.post')}
          canApproveJournal={hasAnyPermission('accounting.approve_journal', 'accounting.post')}
          canReverseJournal={hasAnyPermission('accounting.reverse')}
          canManageBanking={hasAnyPermission('payments.manage_accounts', 'payments.manage_cheques', 'accounting.reconcile_bank')}
          onRefresh={loadWorkspace}
          onPrintHtml={handlePrintHtml}
          onFeedback={handleFeedback}
        />
      )}

      <PrintableDocumentModal
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        title={printTitle}
        htmlContent={printHtml}
        loading={false}
      />
    </div>
  );
}
