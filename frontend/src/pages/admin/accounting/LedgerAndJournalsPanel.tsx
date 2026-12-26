import { useState } from 'react';
import {
  ArrowLeftRight,
  Calendar,
  CheckCircle2,
  Lock,
  Plus,
  Printer,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  ErpEmptyState,
  ErpModal,
  ErpStatusBadge,
  formatBdt,
} from '../../../components/admin/ErpPrimitives';
import { accountingApi } from '../../../services/accountingApi';
import type {
  AccountingEventMappingRecord,
  AccountTransferRecord,
  BankReconciliationRecord,
  ChequeRecord,
  FinanceAccountGroup,
  FinanceAccountSummary,
  FinancialPeriodRecord,
  JournalEntrySummary,
  PaymentAccountRecord,
} from '../../../types/accounting';

interface Props {
  isBn: boolean;
  mode: 'coa_periods' | 'journals' | 'banking_cheques' | 'mappings_audit';
  groups: FinanceAccountGroup[];
  accounts: FinanceAccountSummary[];
  periods: FinancialPeriodRecord[];
  journals: JournalEntrySummary[];
  transfers: AccountTransferRecord[];
  cheques: ChequeRecord[];
  reconciliations: BankReconciliationRecord[];
  paymentAccounts: PaymentAccountRecord[];
  mappings: AccountingEventMappingRecord[];
  policies: Record<string, string | null>;
  accountingEvents: Array<Record<string, unknown>>;
  auditLogs: Array<Record<string, unknown>>;
  canManageCoa: boolean;
  canManagePeriods: boolean;
  canCreateJournal: boolean;
  canApproveJournal: boolean;
  canReverseJournal: boolean;
  canManageBanking: boolean;
  onRefresh: () => Promise<void>;
  onPrintHtml: (html: string, title: string) => void;
  onFeedback: (notice: string | null, error: string | null) => void;
}

export function LedgerAndJournalsPanel({
  isBn,
  mode,
  accounts,
  periods,
  journals,
  transfers,
  cheques,
  reconciliations,
  paymentAccounts,
  mappings,
  accountingEvents,
  auditLogs,
  canManageCoa,
  canManagePeriods,
  canCreateJournal,
  canApproveJournal,
  canReverseJournal,
  canManageBanking,
  onRefresh,
  onPrintHtml,
  onFeedback,
}: Props) {
  const [busy, setBusy] = useState(false);
  const [acctModal, setAcctModal] = useState(false);
  const [periodModal, setPeriodModal] = useState(false);
  const [journalModal, setJournalModal] = useState(false);
  const [transferModal, setTransferModal] = useState(false);
  const [chequeModal, setChequeModal] = useState(false);
  const [reverseId, setReverseId] = useState<number | null>(null);
  const [reverseReason, setReverseReason] = useState('');

  const [acctForm, setAcctForm] = useState({
    accountCode: '',
    accountName: '',
    accountType: 'expense' as FinanceAccountSummary['accountType'],
    accountSubtype: 'operating_expense',
    normalBalance: 'debit' as 'debit' | 'credit',
    description: '',
  });

  const [periodForm, setPeriodForm] = useState({
    periodCode: '',
    name: '',
    fiscalYear: `${new Date().getFullYear()}-${new Date().getFullYear() + 1}`,
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date(new Date().getFullYear(), 11, 31).toISOString().slice(0, 10),
  });

  const [jForm, setJForm] = useState({
    voucherType: 'journal',
    entryDate: new Date().toISOString().slice(0, 10),
    referenceNumber: '',
    description: '',
    submitForApproval: false,
    lines: [
      { accountId: '', debitAmount: '', creditAmount: '', memo: '' },
      { accountId: '', debitAmount: '', creditAmount: '', memo: '' },
    ],
  });

  const [tForm, setTForm] = useState({
    fromPaymentAccountId: '',
    toPaymentAccountId: '',
    transferDate: new Date().toISOString().slice(0, 10),
    amount: '',
    referenceNumber: '',
    notes: '',
  });

  const [cForm, setCForm] = useState({
    chequeNumber: '',
    direction: 'received' as 'received' | 'issued',
    partyName: '',
    bankName: '',
    chequeDate: new Date().toISOString().slice(0, 10),
    amount: '',
    notes: '',
  });

  const runAction = async (fn: () => Promise<void>, okMsg: string) => {
    setBusy(true);
    onFeedback(null, null);
    try {
      await fn();
      onFeedback(okMsg, null);
      await onRefresh();
    } catch (err) {
      onFeedback(null, err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  };

  const postingAccounts = accounts.filter((a) => a.isActive && a.isPostingAllowed);

  if (mode === 'coa_periods') {
    return (
      <div className="space-y-6">
        {/* Financial Periods */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[#142B4A]">
                {isBn ? 'আর্থিক পিরিয়ড ও ক্লোজিং লক' : 'Financial Periods & Period-Close Locks'}
              </h3>
              <p className="text-xs text-slate-500">
                {isBn
                  ? 'বন্ধ বা লক করা পিরিয়ডে কোনো জার্নাল বা ভাউচার ব্যাকডেট পোস্ট করা যায় না।'
                  : 'Closed and locked periods block all backdated journal postings; closing transfers net income to Retained Earnings.'}
              </p>
            </div>
            {canManagePeriods ? (
              <button
                type="button"
                onClick={() => setPeriodModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#142B4A] text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isBn ? 'নতুন পিরিয়ড' : 'New Period'}</span>
              </button>
            ) : null}
          </div>

          {periods.length === 0 ? (
            <p className="text-xs text-slate-500">
              {isBn
                ? 'কোনো আর্থিক পিরিয়ড এখনো কনফিগার করা হয়নি।'
                : 'No financial periods configured yet.'}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-3 py-2.5">{isBn ? 'কোড ও নাম' : 'Period'}</th>
                    <th className="px-3 py-2.5">{isBn ? 'অর্থবছর' : 'Fiscal Year'}</th>
                    <th className="px-3 py-2.5">{isBn ? 'সময়কাল' : 'Date Range'}</th>
                    <th className="px-3 py-2.5">{isBn ? 'অবস্থা' : 'Status'}</th>
                    <th className="px-3 py-2.5 text-right">{isBn ? 'অ্যাকশন' : 'Actions'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {periods.map((p) => (
                    <tr key={p.id}>
                      <td className="px-3 py-2.5 font-semibold text-[#142B4A]">
                        {p.periodCode} — {p.name}
                      </td>
                      <td className="px-3 py-2.5">{p.fiscalYear}</td>
                      <td className="px-3 py-2.5 tabular-nums">
                        {p.startDate} → {p.endDate}
                      </td>
                      <td className="px-3 py-2.5">
                        <ErpStatusBadge status={p.status === 'open' ? 'active' : p.status} />
                      </td>
                      <td className="px-3 py-2.5 text-right space-x-1.5">
                        {p.status === 'open' && canManagePeriods ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void runAction(async () => {
                                await accountingApi.closePeriod(p.id, {});
                              }, isBn ? 'পিরিয়ড বন্ধ করা হয়েছে।' : 'Financial period closed.')
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-600 text-white font-semibold cursor-pointer"
                          >
                            <Calendar className="w-3 h-3" />
                            <span>{isBn ? 'ক্লোজ' : 'Close'}</span>
                          </button>
                        ) : null}
                        {p.status === 'closed' && canManagePeriods ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void runAction(async () => {
                                await accountingApi.lockPeriod(p.id);
                              }, isBn ? 'পিরিয়ড স্থায়ীভাবে লক করা হয়েছে।' : 'Financial period locked.')
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#142B4A] text-white font-semibold cursor-pointer"
                          >
                            <Lock className="w-3 h-3" />
                            <span>{isBn ? 'লক' : 'Lock'}</span>
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Chart of Accounts */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[#142B4A]">
                {isBn ? `চার্ট অব অ্যাকাউন্টস (${accounts.length})` : `Chart of Accounts (${accounts.length})`}
              </h3>
              <p className="text-xs text-slate-500">
                {isBn
                  ? 'প্রিন্টিং প্রেস উপযোগী সম্পদ, দায়, মূলধন, আয়, COGS এবং অপারেটিং ব্যয়ের পূর্ণ কাঠামো।'
                  : 'Complete commercial printing COA covering Assets, Liabilities, Equity, Revenue, Direct COGS, and Operating Expenses.'}
              </p>
            </div>
            {canManageCoa ? (
              <button
                type="button"
                onClick={() => setAcctModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F28C28] text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isBn ? 'নতুন জিএল অ্যাকাউন্ট' : 'Add GL Account'}</span>
              </button>
            ) : null}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-3 py-2.5">{isBn ? 'কোড' : 'Code'}</th>
                  <th className="px-3 py-2.5">{isBn ? 'অ্যাকাউন্টের নাম' : 'Account Name'}</th>
                  <th className="px-3 py-2.5">{isBn ? 'ধরন' : 'Type'}</th>
                  <th className="px-3 py-2.5">{isBn ? 'নরমাল ব্যালেন্স' : 'Normal'}</th>
                  <th className="px-3 py-2.5 text-right">{isBn ? 'ব্যালেন্স' : 'Balance'}</th>
                  <th className="px-3 py-2.5">{isBn ? 'স্ট্যাটাস' : 'Status'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {accounts.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50/70">
                    <td className="px-3 py-2 font-mono font-semibold text-[#142B4A]">{a.accountCode}</td>
                    <td className="px-3 py-2">
                      <div className="font-medium text-[#142B4A]">{a.accountName}</div>
                      {a.isControlAccount ? (
                        <span className="text-[10px] font-semibold text-indigo-700">
                          {isBn ? 'কন্ট্রোল অ্যাকাউন্ট' : 'Control Account'}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2 capitalize">{a.accountType}</td>
                    <td className="px-3 py-2 capitalize text-slate-500">{a.normalBalance}</td>
                    <td className="px-3 py-2 text-right font-bold tabular-nums">{formatBdt(a.currentBalance)}</td>
                    <td className="px-3 py-2">
                      <ErpStatusBadge status={a.isActive ? 'active' : 'inactive'} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Modals */}
        <ErpModal open={acctModal} onClose={() => setAcctModal(false)} title={isBn ? 'নতুন জিএল অ্যাকাউন্ট' : 'Create GL Account'}>
          <form
            className="space-y-3 text-xs"
            onSubmit={(e) => {
              e.preventDefault();
              void runAction(async () => {
                await accountingApi.createAccount(acctForm);
                setAcctModal(false);
              }, isBn ? 'নতুন জিএল অ্যাকাউন্ট যুক্ত হয়েছে।' : 'GL Account created.');
            }}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-semibold">{isBn ? 'অ্যাকাউন্ট কোড *' : 'Account Code *'}</span>
                <input
                  required
                  value={acctForm.accountCode}
                  onChange={(e) => setAcctForm((f) => ({ ...f, accountCode: e.target.value }))}
                  placeholder="6250"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">{isBn ? 'নাম *' : 'Account Name *'}</span>
                <input
                  required
                  value={acctForm.accountName}
                  onChange={(e) => setAcctForm((f) => ({ ...f, accountName: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">{isBn ? 'ক্যাটাগরি' : 'Account Type'}</span>
                <select
                  value={acctForm.accountType}
                  onChange={(e) => {
                    const t = e.target.value as FinanceAccountSummary['accountType'];
                    setAcctForm((f) => ({
                      ...f,
                      accountType: t,
                      normalBalance: t === 'asset' || t === 'expense' ? 'debit' : 'credit',
                    }));
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                >
                  <option value="asset">Asset</option>
                  <option value="liability">Liability</option>
                  <option value="equity">Equity</option>
                  <option value="revenue">Revenue</option>
                  <option value="expense">Expense</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold">{isBn ? 'সাবটাইপ' : 'Subtype'}</span>
                <input
                  required
                  value={acctForm.accountSubtype}
                  onChange={(e) => setAcctForm((f) => ({ ...f, accountSubtype: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAcctModal(false)} className="px-4 py-2 rounded-lg border border-slate-300 cursor-pointer">
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
              <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer">
                {isBn ? 'তৈরি করুন' : 'Create'}
              </button>
            </div>
          </form>
        </ErpModal>

        <ErpModal open={periodModal} onClose={() => setPeriodModal(false)} title={isBn ? 'নতুন আর্থিক পিরিয়ড' : 'Create Financial Period'}>
          <form
            className="space-y-3 text-xs"
            onSubmit={(e) => {
              e.preventDefault();
              void runAction(async () => {
                await accountingApi.createPeriod(periodForm);
                setPeriodModal(false);
              }, isBn ? 'নতুন আর্থিক পিরিয়ড তৈরি হয়েছে।' : 'Financial period created.');
            }}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-semibold">{isBn ? 'কোড *' : 'Period Code *'}</span>
                <input
                  required
                  value={periodForm.periodCode}
                  onChange={(e) => setPeriodForm((f) => ({ ...f, periodCode: e.target.value }))}
                  placeholder="FY2026-27"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">{isBn ? 'নাম *' : 'Name *'}</span>
                <input
                  required
                  value={periodForm.name}
                  onChange={(e) => setPeriodForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="Fiscal Year 2026-2027"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">{isBn ? 'শুরুর তারিখ *' : 'Start Date *'}</span>
                <input
                  required
                  type="date"
                  value={periodForm.startDate}
                  onChange={(e) => setPeriodForm((f) => ({ ...f, startDate: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">{isBn ? 'শেষের তারিখ *' : 'End Date *'}</span>
                <input
                  required
                  type="date"
                  value={periodForm.endDate}
                  onChange={(e) => setPeriodForm((f) => ({ ...f, endDate: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPeriodModal(false)} className="px-4 py-2 rounded-lg border border-slate-300 cursor-pointer">
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
              <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer">
                {isBn ? 'তৈরি করুন' : 'Create Period'}
              </button>
            </div>
          </form>
        </ErpModal>
      </div>
    );
  }

  if (mode === 'journals') {
    const totalDr = jForm.lines.reduce((s, l) => s + (Number(l.debitAmount) || 0), 0);
    const totalCr = jForm.lines.reduce((s, l) => s + (Number(l.creditAmount) || 0), 0);
    const isBalanced = totalDr > 0 && Math.abs(totalDr - totalCr) < 0.005;

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#142B4A]">
              {isBn ? 'জার্নাল এন্ট্রি ও ভাউচার রেজিস্টার' : 'Double-Entry Journal & Voucher Register'}
            </h3>
            <p className="text-xs text-slate-500">
              {isBn
                ? 'পোস্ট করা জার্নাল অপরিবর্তনীয়—সংশোধনের জন্য রিভার্সাল এন্ট্রি ব্যবহার করুন।'
                : 'Posted journals are immutable—use reversal entries to correct errors. Unbalanced journals are always blocked.'}
            </p>
          </div>
          {canCreateJournal ? (
            <button
              type="button"
              onClick={() => setJournalModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#F28C28] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{isBn ? 'নতুন ম্যানুয়াল জার্নাল' : 'New Manual Journal'}</span>
            </button>
          ) : null}
        </div>

        {journals.length === 0 ? (
          <ErpEmptyState
            title={isBn ? 'কোনো জার্নাল এন্ট্রি নেই' : 'No Journal Entries Recorded'}
            description={
              isBn
                ? 'ইনভয়েস, পেমেন্ট, ব্যয় বা ম্যানুয়াল ভাউচার পোস্ট করলে ডাবল-এন্ট্রি জার্নাল এখানে দেখা যাবে।'
                : 'Automated journals from payments/invoices and manual vouchers will appear here.'
            }
          />
        ) : (
          <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-3">{isBn ? 'ভাউচার নম্বর' : 'Entry No.'}</th>
                  <th className="px-4 py-3">{isBn ? 'তারিখ ও ধরন' : 'Date / Type'}</th>
                  <th className="px-4 py-3">{isBn ? 'বিবরণ' : 'Description'}</th>
                  <th className="px-4 py-3 text-right">{isBn ? 'ডেবিট / ক্রেডিট' : 'Debit / Credit'}</th>
                  <th className="px-4 py-3">{isBn ? 'অবস্থা' : 'Status'}</th>
                  <th className="px-4 py-3 text-right">{isBn ? 'অ্যাকশন' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {journals.map((j) => (
                  <tr key={j.id}>
                    <td className="px-4 py-3 font-mono font-semibold text-[#142B4A]">{j.entryNumber}</td>
                    <td className="px-4 py-3">
                      <div>{j.entryDate}</div>
                      <div className="text-[11px] uppercase text-slate-500">{j.voucherType}</div>
                    </td>
                    <td className="px-4 py-3 max-w-md truncate">{j.description}</td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums">{formatBdt(j.totalDebit)}</td>
                    <td className="px-4 py-3">
                      <ErpStatusBadge status={j.status} />
                    </td>
                    <td className="px-4 py-3 text-right space-x-1.5">
                      {j.status === 'pending_approval' && canApproveJournal ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void runAction(async () => {
                              await accountingApi.approveJournal(j.id);
                            }, isBn ? 'জার্নাল অনুমোদিত ও পোস্ট হয়েছে।' : 'Journal approved and posted.')
                          }
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-600 text-white font-semibold cursor-pointer"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          <span>{isBn ? 'অনুমোদন' : 'Approve'}</span>
                        </button>
                      ) : null}
                      {j.status === 'posted' && canReverseJournal ? (
                        <button
                          type="button"
                          onClick={() => {
                            setReverseId(j.id);
                            setReverseReason('');
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-amber-300 text-amber-800 hover:bg-amber-50 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>{isBn ? 'রিভার্স' : 'Reverse'}</span>
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const html = await accountingApi.getJournalPrintHtml(
                              j.id,
                              isBn ? 'bn' : 'en',
                            );
                            onPrintHtml(html, j.entryNumber);
                          } catch (err) {
                            onFeedback(null, err instanceof Error ? err.message : 'Failed to print voucher.');
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 text-[#142B4A] hover:bg-slate-100 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* New Manual Journal Modal */}
        <ErpModal
          open={journalModal}
          onClose={() => setJournalModal(false)}
          title={isBn ? 'নতুন ডাবল-এন্ট্রি জার্নাল ভাউচার' : 'Create Manual Double-Entry Journal'}
        >
          <form
            className="space-y-3 text-xs"
            onSubmit={(e) => {
              e.preventDefault();
              if (!isBalanced) return;
              void runAction(async () => {
                await accountingApi.createJournal({
                  voucherType: jForm.voucherType,
                  entryDate: jForm.entryDate,
                  referenceNumber: jForm.referenceNumber || undefined,
                  description: jForm.description,
                  submitForApproval: jForm.submitForApproval,
                  lines: jForm.lines.map((l) => ({
                    accountId: Number(l.accountId),
                    debitAmount: Number(l.debitAmount || 0),
                    creditAmount: Number(l.creditAmount || 0),
                    memo: l.memo || undefined,
                  })),
                });
                setJournalModal(false);
              }, isBn ? 'জার্নাল এন্ট্রি সংরক্ষিত হয়েছে।' : 'Journal entry recorded.');
            }}
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select
                value={jForm.voucherType}
                onChange={(e) => setJForm((f) => ({ ...f, voucherType: e.target.value }))}
                className="px-2.5 py-2 rounded-lg border border-slate-300"
              >
                <option value="journal">Journal Voucher (JV)</option>
                <option value="receipt">Receipt Voucher (RV)</option>
                <option value="payment">Payment Voucher (PV)</option>
                <option value="contra">Contra Voucher (CV)</option>
                <option value="adjustment">Adjustment</option>
              </select>
              <input
                type="date"
                required
                value={jForm.entryDate}
                onChange={(e) => setJForm((f) => ({ ...f, entryDate: e.target.value }))}
                className="px-2.5 py-2 rounded-lg border border-slate-300"
              />
              <input
                placeholder={isBn ? 'রেফারেন্স নম্বর' : 'Ref No.'}
                value={jForm.referenceNumber}
                onChange={(e) => setJForm((f) => ({ ...f, referenceNumber: e.target.value }))}
                className="px-2.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <input
              required
              placeholder={isBn ? 'জার্নালের বিবরণ *' : 'Journal Description *'}
              value={jForm.description}
              onChange={(e) => setJForm((f) => ({ ...f, description: e.target.value }))}
              className="w-full px-3 py-2 rounded-lg border border-slate-300"
            />

            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {jForm.lines.map((line, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                  <select
                    required
                    value={line.accountId}
                    onChange={(e) => {
                      const next = [...jForm.lines];
                      next[idx] = { ...next[idx], accountId: e.target.value };
                      setJForm((f) => ({ ...f, lines: next }));
                    }}
                    className="col-span-5 px-2 py-1.5 rounded border border-slate-300"
                  >
                    <option value="">Account...</option>
                    {postingAccounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.accountCode} {a.accountName}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="Debit"
                    value={line.debitAmount}
                    onChange={(e) => {
                      const next = [...jForm.lines];
                      next[idx] = { ...next[idx], debitAmount: e.target.value, creditAmount: e.target.value ? '' : next[idx].creditAmount };
                      setJForm((f) => ({ ...f, lines: next }));
                    }}
                    className="col-span-3 px-2 py-1.5 rounded border border-slate-300 tabular-nums"
                  />
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="Credit"
                    value={line.creditAmount}
                    onChange={(e) => {
                      const next = [...jForm.lines];
                      next[idx] = { ...next[idx], creditAmount: e.target.value, debitAmount: e.target.value ? '' : next[idx].debitAmount };
                      setJForm((f) => ({ ...f, lines: next }));
                    }}
                    className="col-span-3 px-2 py-1.5 rounded border border-slate-300 tabular-nums"
                  />
                  <button
                    type="button"
                    disabled={jForm.lines.length <= 2}
                    onClick={() =>
                      setJForm((f) => ({ ...f, lines: f.lines.filter((_, i) => i !== idx) }))
                    }
                    className="col-span-1 p-1 text-slate-400 hover:text-rose-600 disabled:opacity-30 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() =>
                  setJForm((f) => ({
                    ...f,
                    lines: [...f.lines, { accountId: '', debitAmount: '', creditAmount: '', memo: '' }],
                  }))
                }
                className="text-xs font-semibold text-[#F28C28] hover:underline cursor-pointer"
              >
                + {isBn ? 'আরও লাইন যোগ করুন' : 'Add Line'}
              </button>
              <div
                className={`text-xs font-bold tabular-nums px-2.5 py-1 rounded ${
                  isBalanced
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-rose-50 text-rose-700'
                }`}
              >
                Dr {formatBdt(totalDr)} | Cr {formatBdt(totalCr)} ({isBalanced ? 'Balanced' : 'Unbalanced'})
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setJournalModal(false)} className="px-4 py-2 rounded-lg border border-slate-300 cursor-pointer">
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={busy || !isBalanced}
                className="px-4 py-2 rounded-lg bg-[#142B4A] text-white font-semibold disabled:opacity-40 cursor-pointer"
              >
                {isBn ? 'জার্নাল পোস্ট করুন' : 'Post Journal'}
              </button>
            </div>
          </form>
        </ErpModal>

        {/* Reverse Modal */}
        <ErpModal open={reverseId !== null} onClose={() => setReverseId(null)} title={isBn ? 'জার্নাল রিভার্স করুন' : 'Reverse Posted Journal'}>
          <div className="space-y-3 text-xs">
            <label className="block space-y-1">
              <span className="font-semibold">{isBn ? 'রিভার্সালের কারণ *' : 'Reversal Reason *'}</span>
              <textarea
                rows={3}
                value={reverseReason}
                onChange={(e) => setReverseReason(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReverseId(null)} className="px-4 py-2 rounded-lg border border-slate-300 cursor-pointer">
                {isBn ? 'বন্ধ করুন' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={busy || reverseReason.trim().length < 3}
                onClick={() => {
                  if (reverseId === null) return;
                  void runAction(async () => {
                    await accountingApi.reverseJournal(reverseId, reverseReason.trim());
                    setReverseId(null);
                  }, isBn ? 'রিভার্সাল জার্নাল পোস্ট হয়েছে।' : 'Reversal journal posted.');
                }}
                className="px-4 py-2 rounded-lg bg-amber-600 text-white font-semibold cursor-pointer"
              >
                {isBn ? 'রিভার্সাল পোস্ট করুন' : 'Post Reversal'}
              </button>
            </div>
          </div>
        </ErpModal>
      </div>
    );
  }

  if (mode === 'banking_cheques') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-bold text-[#142B4A]">
            {isBn ? 'কন্ট্রা ট্রান্সফার, চেক ও ব্যাংক রিকনসিলিয়েশন' : 'Contra Transfers, Cheques & Bank Reconciliation'}
          </h3>
          {canManageBanking ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setTransferModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#142B4A] text-white text-xs font-semibold cursor-pointer"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>{isBn ? 'কন্ট্রা ট্রান্সফার' : 'Record Transfer'}</span>
              </button>
              <button
                type="button"
                onClick={() => setChequeModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F28C28] text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isBn ? 'চেক রেজিস্টার' : 'Register Cheque'}</span>
              </button>
            </div>
          ) : null}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <h4 className="text-xs font-bold text-[#142B4A] uppercase tracking-wider">
              {isBn ? `কন্ট্রা ট্রান্সফার (${transfers.length})` : `Account Transfers (${transfers.length})`}
            </h4>
            {transfers.length === 0 ? (
              <p className="text-xs text-slate-500">
                {isBn ? 'কোনো ইন্টারনাল ট্রান্সফার নেই।' : 'No internal account transfers recorded yet.'}
              </p>
            ) : (
              transfers.map((t) => (
                <div key={t.id} className="flex items-center justify-between text-xs py-2 border-t border-slate-100">
                  <div>
                    <div className="font-semibold text-[#142B4A]">{t.transferNumber}</div>
                    <div className="text-[11px] text-slate-500">
                      {t.fromAccountName} → {t.toAccountName} ({t.transferDate})
                    </div>
                  </div>
                  <span className="font-bold tabular-nums">{formatBdt(t.amount)}</span>
                </div>
              ))
            )}
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <h4 className="text-xs font-bold text-[#142B4A] uppercase tracking-wider">
              {isBn ? `চেক রেজিস্টার (${cheques.length})` : `Cheque Register (${cheques.length})`}
            </h4>
            {cheques.length === 0 ? (
              <p className="text-xs text-slate-500">
                {isBn ? 'কোনো চেক নিবন্ধিত নেই।' : 'No received or issued cheques registered yet.'}
              </p>
            ) : (
              cheques.map((c) => (
                <div key={c.id} className="flex items-center justify-between text-xs py-2 border-t border-slate-100 gap-2">
                  <div>
                    <div className="font-semibold text-[#142B4A]">
                      {c.chequeNumber} ({c.direction})
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {c.partyName} · {c.bankName} · {c.chequeDate}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-bold tabular-nums">{formatBdt(c.amount)}</span>
                    <ErpStatusBadge status={c.status} />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
          <h4 className="text-xs font-bold text-[#142B4A] uppercase tracking-wider">
            {isBn ? `ব্যাংক রিকনসিলিয়েশন সেশন (${reconciliations.length})` : `Bank Reconciliation Sessions (${reconciliations.length})`}
          </h4>
          {reconciliations.length === 0 ? (
            <p className="text-xs text-slate-500">
              {isBn
                ? 'কোনো ব্যাংক রিকনসিলিয়েশন সেশন এখনো শুরু করা হয়নি।'
                : 'No bank reconciliation sessions started yet.'}
            </p>
          ) : (
            reconciliations.map((r) => (
              <div key={r.id} className="flex items-center justify-between text-xs py-2 border-t border-slate-100">
                <div>
                  <span className="font-semibold text-[#142B4A]">{r.reconciliationNumber}</span> · {r.paymentAccountName} ({r.statementStartDate} → {r.statementEndDate})
                </div>
                <div className="flex items-center gap-3">
                  <span className="tabular-nums">Diff: {formatBdt(r.differenceAmount)}</span>
                  <ErpStatusBadge status={r.status} />
                </div>
              </div>
            ))
          )}
        </div>

        <ErpModal open={transferModal} onClose={() => setTransferModal(false)} title={isBn ? 'অ্যাকাউন্ট ট্রান্সফার (কন্ট্রা)' : 'Record Account Transfer (Contra)'}>
          <form
            className="space-y-3 text-xs"
            onSubmit={(e) => {
              e.preventDefault();
              void runAction(async () => {
                await accountingApi.createTransfer({
                  fromPaymentAccountId: Number(tForm.fromPaymentAccountId),
                  toPaymentAccountId: Number(tForm.toPaymentAccountId),
                  transferDate: tForm.transferDate,
                  amount: Number(tForm.amount),
                  referenceNumber: tForm.referenceNumber || undefined,
                  notes: tForm.notes || undefined,
                });
                setTransferModal(false);
              }, isBn ? 'কন্ট্রা ট্রান্সফার পোস্ট হয়েছে।' : 'Contra transfer posted.');
            }}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-semibold">{isBn ? 'প্রেরক অ্যাকাউন্ট *' : 'From Account *'}</span>
                <select
                  required
                  value={tForm.fromPaymentAccountId}
                  onChange={(e) => setTForm((f) => ({ ...f, fromPaymentAccountId: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                >
                  <option value="">Select...</option>
                  {paymentAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.accountName}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold">{isBn ? 'প্রাপক অ্যাকাউন্ট *' : 'To Account *'}</span>
                <select
                  required
                  value={tForm.toPaymentAccountId}
                  onChange={(e) => setTForm((f) => ({ ...f, toPaymentAccountId: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                >
                  <option value="">Select...</option>
                  {paymentAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.accountName}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold">{isBn ? 'পরিমাণ (৳) *' : 'Amount (BDT) *'}</span>
                <input
                  required
                  type="number"
                  step="0.01"
                  value={tForm.amount}
                  onChange={(e) => setTForm((f) => ({ ...f, amount: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">{isBn ? 'তারিখ *' : 'Transfer Date *'}</span>
                <input
                  required
                  type="date"
                  value={tForm.transferDate}
                  onChange={(e) => setTForm((f) => ({ ...f, transferDate: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setTransferModal(false)} className="px-4 py-2 rounded-lg border border-slate-300 cursor-pointer">
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
              <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer">
                {isBn ? 'পোস্ট করুন' : 'Post Transfer'}
              </button>
            </div>
          </form>
        </ErpModal>

        <ErpModal open={chequeModal} onClose={() => setChequeModal(false)} title={isBn ? 'চেক নিবন্ধন' : 'Register Cheque'}>
          <form
            className="space-y-3 text-xs"
            onSubmit={(e) => {
              e.preventDefault();
              void runAction(async () => {
                await accountingApi.createCheque({
                  ...cForm,
                  amount: Number(cForm.amount),
                });
                setChequeModal(false);
              }, isBn ? 'চেক নিবন্ধিত হয়েছে।' : 'Cheque registered.');
            }}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                required
                placeholder="Cheque No. *"
                value={cForm.chequeNumber}
                onChange={(e) => setCForm((f) => ({ ...f, chequeNumber: e.target.value }))}
                className="px-3 py-2 rounded-lg border border-slate-300"
              />
              <select
                value={cForm.direction}
                onChange={(e) =>
                  setCForm((f) => ({ ...f, direction: e.target.value as 'received' | 'issued' }))
                }
                className="px-3 py-2 rounded-lg border border-slate-300"
              >
                <option value="received">Received from Customer</option>
                <option value="issued">Issued to Supplier</option>
              </select>
              <input
                required
                placeholder="Party Name *"
                value={cForm.partyName}
                onChange={(e) => setCForm((f) => ({ ...f, partyName: e.target.value }))}
                className="px-3 py-2 rounded-lg border border-slate-300"
              />
              <input
                required
                placeholder="Bank Name *"
                value={cForm.bankName}
                onChange={(e) => setCForm((f) => ({ ...f, bankName: e.target.value }))}
                className="px-3 py-2 rounded-lg border border-slate-300"
              />
              <input
                required
                type="date"
                value={cForm.chequeDate}
                onChange={(e) => setCForm((f) => ({ ...f, chequeDate: e.target.value }))}
                className="px-3 py-2 rounded-lg border border-slate-300"
              />
              <input
                required
                type="number"
                step="0.01"
                placeholder="Amount (BDT) *"
                value={cForm.amount}
                onChange={(e) => setCForm((f) => ({ ...f, amount: e.target.value }))}
                className="px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setChequeModal(false)} className="px-4 py-2 rounded-lg border border-slate-300 cursor-pointer">
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
              <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer">
                {isBn ? 'সংরক্ষণ করুন' : 'Save Cheque'}
              </button>
            </div>
          </form>
        </ErpModal>
      </div>
    );
  }

  // mode === 'mappings_audit'
  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
        <h3 className="text-sm font-bold text-[#142B4A]">
          {isBn ? `অটোমেটিক অ্যাকাউন্টিং ইভেন্ট ম্যাপিং (${mappings.length})` : `Automated Accounting Event Mappings (${mappings.length})`}
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="px-3 py-2.5">{isBn ? 'ইভেন্ট কী' : 'Event Key'}</th>
                <th className="px-3 py-2.5">{isBn ? 'মডিউল' : 'Module'}</th>
                <th className="px-3 py-2.5">{isBn ? 'ডেবিট অ্যাকাউন্ট' : 'Debit GL'}</th>
                <th className="px-3 py-2.5">{isBn ? 'ক্রেডিট অ্যাকাউন্ট' : 'Credit GL'}</th>
                <th className="px-3 py-2.5">{isBn ? 'পোস্টিং' : 'Auto-Post'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {mappings.map((m) => (
                <tr key={m.id}>
                  <td className="px-3 py-2 font-mono font-semibold text-[#142B4A]">{m.eventKey}</td>
                  <td className="px-3 py-2 text-slate-500">{m.moduleKey}</td>
                  <td className="px-3 py-2">
                    {m.debitAccountCode ? `${m.debitAccountCode} ${m.debitAccountName}` : 'Dynamic / Account-Driven'}
                  </td>
                  <td className="px-3 py-2">
                    {m.creditAccountCode ? `${m.creditAccountCode} ${m.creditAccountName}` : 'Dynamic / Account-Driven'}
                  </td>
                  <td className="px-3 py-2">
                    <ErpStatusBadge status={m.isAutoPostEnabled ? 'active' : 'inactive'} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
          <h4 className="text-xs font-bold text-[#142B4A] uppercase tracking-wider">
            {isBn ? `ক্রস-মডিউল ইভেন্ট লগ (${accountingEvents.length})` : `Cross-Module Accounting Events (${accountingEvents.length})`}
          </h4>
          {accountingEvents.length === 0 ? (
            <p className="text-xs text-slate-500">
              {isBn ? 'কোনো অ্যাকাউন্টিং ইভেন্ট লগ নেই।' : 'No cross-module accounting events recorded yet.'}
            </p>
          ) : (
            accountingEvents.slice(0, 15).map((ev, idx) => (
              <div key={idx} className="flex items-center justify-between text-xs py-1.5 border-t border-slate-100">
                <div>
                  <div className="font-mono font-semibold text-[#142B4A]">{String(ev.eventKey || ev.event_key)}</div>
                  <div className="text-[11px] text-slate-500">{String(ev.errorMessage || ev.sourceModule || '')}</div>
                </div>
                <ErpStatusBadge status={String(ev.status || 'pending')} />
              </div>
            ))
          )}
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
          <h4 className="text-xs font-bold text-[#142B4A] uppercase tracking-wider">
            {isBn ? `অ্যাকাউন্টিং অডিট লগ (${auditLogs.length})` : `Financial Audit Trail (${auditLogs.length})`}
          </h4>
          {auditLogs.length === 0 ? (
            <p className="text-xs text-slate-500">
              {isBn ? 'কোনো আর্থিক অডিট লগ নেই।' : 'No financial audit entries recorded yet.'}
            </p>
          ) : (
            auditLogs.slice(0, 15).map((al, idx) => (
              <div key={idx} className="text-xs py-1.5 border-t border-slate-100">
                <div className="font-semibold text-[#142B4A]">{String(al.actionType || al.action_type)}</div>
                <div className="text-[11px] text-slate-500 truncate">{String(al.details || '')}</div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
