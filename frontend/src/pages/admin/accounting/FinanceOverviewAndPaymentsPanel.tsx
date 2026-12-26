import { useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  CreditCard,
  FileText,
  Landmark,
  Plus,
  Printer,
  RotateCcw,
  ShieldCheck,
  Wallet,
  XCircle,
} from 'lucide-react';
import {
  ErpEmptyState,
  ErpModal,
  ErpStatusBadge,
  KpiMetricCard,
  formatBdt,
} from '../../../components/admin/ErpPrimitives';
import { accountingApi } from '../../../services/accountingApi';
import type {
  AccountingOverviewPayload,
  AdminPaymentRecord,
  CashRegisterSessionRecord,
  PaymentAccountRecord,
  PaymentGatewayConfigRecord,
  PaymentRefundRecord,
} from '../../../types/accounting';

interface Props {
  isBn: boolean;
  mode: 'overview' | 'payments' | 'accounts_registers' | 'refunds';
  overview: AccountingOverviewPayload | null;
  payments: AdminPaymentRecord[];
  paymentAccounts: PaymentAccountRecord[];
  gateways: PaymentGatewayConfigRecord[];
  cashRegisters: CashRegisterSessionRecord[];
  refunds: PaymentRefundRecord[];
  canCreatePayment: boolean;
  canVerifyPayment: boolean;
  canManageAccounts: boolean;
  canManageRegisters: boolean;
  canManageRefunds: boolean;
  onRefresh: () => Promise<void>;
  onPrintHtml: (html: string, title: string) => void;
  onFeedback: (notice: string | null, error: string | null) => void;
}

export function FinanceOverviewAndPaymentsPanel({
  isBn,
  mode,
  overview,
  payments,
  paymentAccounts,
  gateways,
  cashRegisters,
  refunds,
  canCreatePayment,
  canVerifyPayment,
  canManageAccounts,
  canManageRegisters,
  canManageRefunds,
  onRefresh,
  onPrintHtml,
  onFeedback,
}: Props) {
  const [busy, setBusy] = useState(false);
  const [statusFilter, setStatusFilter] = useState('all');
  const [counterModal, setCounterModal] = useState(false);
  const [rejectModalId, setRejectModalId] = useState<number | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [openRegModal, setOpenRegModal] = useState(false);
  const [closeRegId, setCloseRegId] = useState<number | null>(null);
  const [refundModal, setRefundModal] = useState(false);
  const [accountModal, setAccountModal] = useState(false);

  const [payForm, setPayForm] = useState({
    customerId: '',
    orderId: '',
    salesInvoiceId: '',
    paymentAccountId: '',
    paymentMethod: 'cash',
    amount: '',
    transactionReference: '',
    paymentDate: new Date().toISOString().slice(0, 10),
    notes: '',
  });

  const [regForm, setRegForm] = useState({ paymentAccountId: '', openingBalance: '0', notes: '' });
  const [closeCounted, setCloseCounted] = useState('');
  const [closeNotes, setCloseNotes] = useState('');

  const [refundForm, setRefundForm] = useState({
    paymentId: '',
    paymentAccountId: '',
    amount: '',
    refundMethod: 'cash',
    reason: '',
  });

  const [acctForm, setAcctForm] = useState({
    accountCode: '',
    accountName: '',
    channelType: 'bank',
    bankName: '',
    accountNumber: '',
    walletNumber: '',
    showOnCheckout: true,
    instructionsEn: '',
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

  if (mode === 'overview') {
    if (!overview) {
      return (
        <ErpEmptyState
          title={isBn ? 'আর্থিক সারসংক্ষেপ এখনো লোড হয়নি' : 'Financial Overview Unavailable'}
          description={
            isBn
              ? 'লাইভ MySQL ডাটাবেজ সংযুক্ত না থাকায় বা অনুমতি সীমিত থাকায় হিসাবের সারসংক্ষেপ প্রদর্শিত হচ্ছে না।'
              : 'Live MySQL balances will appear here once database connectivity is active. Zero synthetic figures are shown.'
          }
        />
      );
    }

    return (
      <div className="space-y-6">
        {overview.inventoryValuationMethod === 'unconfigured' ? (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-900 space-y-1">
              <div className="font-bold">
                {isBn
                  ? 'ইনভেন্টরি ভ্যালুয়েশন মেথড এখনো কনফিগার করা হয়নি'
                  : 'Inventory Valuation Policy Is Unconfigured'}
              </div>
              <p>
                {isBn
                  ? 'ইনভেন্টরি থেকে প্রোডাকশন WIP ও COGS স্বয়ংক্রিয় জিএল পোস্টিং সক্রিয় করতে ইনভেন্টরি পলিসিতে Weighted Average অথবা FIFO নির্ধারণ করুন।'
                  : 'Configure Weighted Average or FIFO in Inventory Policy before automated WIP and COGS journal events can post.'}
              </p>
            </div>
          </div>
        ) : null}

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <KpiMetricCard
            label={isBn ? 'ক্যাশ, ব্যাংক ও এমএফএস ব্যালেন্স' : 'Cash, Bank & MFS Balance'}
            value={formatBdt(overview.cashAndBankBalance)}
            sublabel={
              isBn
                ? `${overview.paymentAccounts.length}টি সক্রিয় পেমেন্ট অ্যাকাউন্ট`
                : `${overview.paymentAccounts.length} active payment accounts`
            }
            icon={Wallet}
          />
          <KpiMetricCard
            label={isBn ? 'কাস্টমার প্রাপ্য (AR)' : 'Accounts Receivable (AR)'}
            value={formatBdt(overview.accountsReceivableTotal)}
            sublabel={
              isBn
                ? `${overview.pendingVerificationsCount}টি পেমেন্ট যাচাইয়ের অপেক্ষায়`
                : `${overview.pendingVerificationsCount} payments awaiting verification`
            }
            icon={CreditCard}
          />
          <KpiMetricCard
            label={isBn ? 'সাপ্লায়ার প্রদেয় (AP)' : 'Accounts Payable (AP)'}
            value={formatBdt(overview.accountsPayableTotal)}
            sublabel={
              isBn
                ? `${overview.pendingExpensesCount}টি ব্যয় অনুমোদনের অপেক্ষায়`
                : `${overview.pendingExpensesCount} expenses pending approval`
            }
            icon={Building2}
          />
          <KpiMetricCard
            label={isBn ? 'মাসিক আয় বনাম ব্যয়' : 'Monthly Revenue vs Expenses'}
            value={formatBdt(overview.monthlyRevenue)}
            sublabel={
              isBn
                ? `ব্যয়: ${formatBdt(overview.monthlyExpenses)} • ${overview.openPeriodsCount}টি খোলা পিরিয়ড`
                : `Expenses: ${formatBdt(overview.monthlyExpenses)} · ${overview.openPeriodsCount} open period(s)`
            }
            icon={Landmark}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#142B4A]">
                {isBn ? 'পেমেন্ট অ্যাকাউন্ট ব্যালেন্স' : 'Payment Account Balances'}
              </h3>
              <span className="text-xs text-slate-500">{isBn ? 'লাইভ লেজার' : 'Live Ledger'}</span>
            </div>
            {overview.paymentAccounts.length === 0 ? (
              <p className="text-xs text-slate-500">
                {isBn ? 'কোনো পেমেন্ট অ্যাকাউন্ট পাওয়া যায়নি।' : 'No payment accounts configured.'}
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {overview.paymentAccounts.map((acc) => (
                  <div key={acc.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-semibold text-[#142B4A]">{acc.accountName}</div>
                      <div className="text-[11px] text-slate-500">
                        {acc.accountCode} · {acc.channelType.toUpperCase()}
                      </div>
                    </div>
                    <div className="font-bold text-[#142B4A] tabular-nums">
                      {formatBdt(acc.currentBalance)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#142B4A]">
                {isBn ? 'সাম্প্রতিক জার্নাল ভাউচার' : 'Recent Journal Vouchers'}
              </h3>
              <span className="text-xs text-slate-500">
                {overview.pendingJournalsCount > 0
                  ? `${overview.pendingJournalsCount} ${isBn ? 'অপেক্ষমান' : 'pending'}`
                  : isBn
                    ? 'ডাবল-এন্ট্রি'
                    : 'Double-Entry'}
              </span>
            </div>
            {overview.recentJournals.length === 0 ? (
              <p className="text-xs text-slate-500">
                {isBn
                  ? 'এখনো কোনো জার্নাল এন্ট্রি পোস্ট করা হয়নি।'
                  : 'No journal entries posted yet.'}
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {overview.recentJournals.map((j) => (
                  <div key={j.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold text-[#142B4A] truncate">
                        {j.entryNumber} — {j.description}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {j.entryDate} · {j.voucherType}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-bold tabular-nums">{formatBdt(j.totalDebit)}</span>
                      <ErpStatusBadge status={j.status} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'payments') {
    const filtered = payments.filter((p) =>
      statusFilter === 'all' ? true : p.status === statusFilter,
    );
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {['all', 'pending_verification', 'verified', 'rejected'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                  statusFilter === st
                    ? 'bg-[#142B4A] text-white border-[#142B4A]'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {st === 'all' ? (isBn ? 'সব পেমেন্ট' : 'All Payments') : st.replace(/_/g, ' ')}
              </button>
            ))}
          </div>
          {canCreatePayment ? (
            <button
              type="button"
              onClick={() => setCounterModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#F28C28] text-white text-xs font-semibold hover:bg-[#d97719] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{isBn ? 'কাউন্টার পেমেন্ট এন্ট্রি' : 'Record Counter Payment'}</span>
            </button>
          ) : null}
        </div>

        {filtered.length === 0 ? (
          <ErpEmptyState
            title={isBn ? 'কোনো পেমেন্ট রেকর্ড পাওয়া যায়নি' : 'No Payment Records Found'}
            description={
              isBn
                ? 'কাস্টমার পেমেন্ট প্রুফ জমা দিলে বা কাউন্টার থেকে পেমেন্ট গ্রহণ করলে এখানে তালিকাভুক্ত হবে।'
                : 'Customer payment submissions and counter collections will appear here once recorded.'
            }
          />
        ) : (
          <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">{isBn ? 'পেমেন্ট ও রসিদ' : 'Payment / Receipt'}</th>
                  <th className="px-4 py-3 font-semibold">{isBn ? 'কাস্টমার ও অর্ডার' : 'Customer / Order'}</th>
                  <th className="px-4 py-3 font-semibold">{isBn ? 'মাধ্যম ও রেফারেন্স' : 'Method & Ref'}</th>
                  <th className="px-4 py-3 font-semibold text-right">{isBn ? 'পরিমাণ' : 'Amount'}</th>
                  <th className="px-4 py-3 font-semibold">{isBn ? 'অবস্থা' : 'Status'}</th>
                  <th className="px-4 py-3 font-semibold text-right">{isBn ? 'অ্যাকশন' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#142B4A]">{p.paymentNumber}</div>
                      <div className="text-[11px] text-slate-500">
                        {p.receiptNumber || p.paymentDate}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-[#142B4A]">{p.customerName}</div>
                      <div className="text-[11px] text-slate-500">
                        {p.orderNumber || p.invoiceNumber || (isBn ? 'অগ্রিম / অন-অ্যাকাউন্ট' : 'Advance / On-Account')}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="uppercase font-medium">{p.paymentMethod}</div>
                      <div className="text-[11px] text-slate-500">
                        {p.transactionReference || '—'}
                        {p.duplicateRefFlag ? (
                          <span className="ml-1.5 text-rose-700 font-bold">
                            [{isBn ? 'ডুপ্লিকেট রেফ!' : 'DUPLICATE REF'}]
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      <div className="font-bold text-[#142B4A]">{formatBdt(p.amount)}</div>
                      {p.unallocatedAmount > 0 ? (
                        <div className="text-[11px] text-amber-700">
                          {isBn ? 'অবণ্টনকৃত:' : 'Unalloc:'} {formatBdt(p.unallocatedAmount)}
                        </div>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      <ErpStatusBadge status={p.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {p.evidenceUuid ? (
                          <a
                            href={`/api/v1/payments/evidence/${p.evidenceUuid}`}
                            target="_blank"
                            rel="noreferrer"
                            className="p-1.5 rounded border border-slate-200 hover:bg-slate-100 text-slate-700"
                            title={isBn ? 'প্রমাণ দেখুন' : 'View Evidence'}
                          >
                            <FileText className="w-3.5 h-3.5" />
                          </a>
                        ) : null}
                        {canVerifyPayment && p.status === 'pending_verification' ? (
                          <>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void runAction(
                                  async () => {
                                    await accountingApi.verifyPayment(p.id, {});
                                  },
                                  isBn ? 'পেমেন্ট যাচাই ও জিএল পোস্ট সম্পন্ন হয়েছে।' : 'Payment verified and posted to GL.',
                                )
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold hover:bg-emerald-700 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>{isBn ? 'যাচাই' : 'Verify'}</span>
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                setRejectModalId(p.id);
                                setRejectReason('');
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-rose-200 text-rose-700 hover:bg-rose-50 cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>{isBn ? 'বাতিল' : 'Reject'}</span>
                            </button>
                          </>
                        ) : null}
                        {p.status === 'verified' || p.status === 'completed' ? (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const html = await accountingApi.getAdminReceiptPrintHtml(
                                  p.id,
                                  isBn ? 'bn' : 'en',
                                );
                                onPrintHtml(html, p.receiptNumber || p.paymentNumber);
                              } catch (err) {
                                onFeedback(null, err instanceof Error ? err.message : 'Failed to load receipt.');
                              }
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 text-[#142B4A] hover:bg-slate-100 cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>{isBn ? 'রসিদ' : 'Receipt'}</span>
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Record Counter Payment Modal */}
        <ErpModal
          open={counterModal}
          onClose={() => setCounterModal(false)}
          title={isBn ? 'কাউন্টার / ডাইরেক্ট পেমেন্ট রেকর্ড' : 'Record Counter / Direct Payment'}
        >
          <form
            className="space-y-3 text-xs"
            onSubmit={(e) => {
              e.preventDefault();
              void runAction(async () => {
                await accountingApi.createAdminPayment({
                  customerId: Number(payForm.customerId),
                  orderId: payForm.orderId ? Number(payForm.orderId) : undefined,
                  salesInvoiceId: payForm.salesInvoiceId ? Number(payForm.salesInvoiceId) : undefined,
                  paymentAccountId: payForm.paymentAccountId ? Number(payForm.paymentAccountId) : undefined,
                  paymentMethod: payForm.paymentMethod,
                  amount: Number(payForm.amount),
                  transactionReference: payForm.transactionReference || undefined,
                  paymentDate: payForm.paymentDate,
                  notes: payForm.notes || undefined,
                  autoVerify: true,
                });
                setCounterModal(false);
              }, isBn ? 'কাউন্টার পেমেন্ট রেকর্ড ও জিএল পোস্ট হয়েছে।' : 'Counter payment recorded and posted to GL.');
            }}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-semibold">{isBn ? 'কাস্টমার আইডি *' : 'Customer ID *'}</span>
                <input
                  required
                  type="number"
                  min={1}
                  value={payForm.customerId}
                  onChange={(e) => setPayForm((f) => ({ ...f, customerId: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">{isBn ? 'পরিমাণ (৳) *' : 'Amount (BDT) *'}</span>
                <input
                  required
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={payForm.amount}
                  onChange={(e) => setPayForm((f) => ({ ...f, amount: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">{isBn ? 'পেমেন্ট মাধ্যম' : 'Payment Method'}</span>
                <select
                  value={payForm.paymentMethod}
                  onChange={(e) => setPayForm((f) => ({ ...f, paymentMethod: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                >
                  <option value="cash">Cash</option>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="bkash">bKash</option>
                  <option value="nagad">Nagad</option>
                  <option value="rocket">Rocket</option>
                  <option value="upay">Upay</option>
                  <option value="cheque">Cheque</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold">{isBn ? 'পেমেন্ট অ্যাকাউন্ট' : 'Deposit Account'}</span>
                <select
                  value={payForm.paymentAccountId}
                  onChange={(e) => setPayForm((f) => ({ ...f, paymentAccountId: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                >
                  <option value="">{isBn ? 'ডিফল্ট নির্বাচন' : 'Default Account'}</option>
                  {paymentAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.accountName} ({a.channelType})
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold">{isBn ? 'অর্ডার আইডি (ঐচ্ছিক)' : 'Order ID (optional)'}</span>
                <input
                  type="number"
                  value={payForm.orderId}
                  onChange={(e) => setPayForm((f) => ({ ...f, orderId: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">{isBn ? 'রেফারেন্স / ট্রানজেকশন আইডি' : 'Transaction Reference'}</span>
                <input
                  type="text"
                  value={payForm.transactionReference}
                  onChange={(e) => setPayForm((f) => ({ ...f, transactionReference: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCounterModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 cursor-pointer"
              >
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer"
              >
                {isBn ? 'সংরক্ষণ ও যাচাই করুন' : 'Save & Verify'}
              </button>
            </div>
          </form>
        </ErpModal>

        {/* Reject Payment Modal */}
        <ErpModal
          open={rejectModalId !== null}
          onClose={() => setRejectModalId(null)}
          title={isBn ? 'পেমেন্ট বাতিল / প্রত্যাখ্যান' : 'Reject Payment Submission'}
        >
          <div className="space-y-3 text-xs">
            <label className="block space-y-1">
              <span className="font-semibold">{isBn ? 'প্রত্যাখ্যানের কারণ *' : 'Rejection Reason *'}</span>
              <textarea
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectModalId(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 cursor-pointer"
              >
                {isBn ? 'বন্ধ করুন' : 'Close'}
              </button>
              <button
                type="button"
                disabled={busy || rejectReason.trim().length < 3}
                onClick={() => {
                  if (rejectModalId === null) return;
                  void runAction(async () => {
                    await accountingApi.rejectPayment(rejectModalId, rejectReason.trim());
                    setRejectModalId(null);
                  }, isBn ? 'পেমেন্ট প্রত্যাখ্যান করা হয়েছে।' : 'Payment rejected.');
                }}
                className="px-4 py-2 rounded-lg bg-rose-600 text-white font-semibold cursor-pointer"
              >
                {isBn ? 'প্রত্যাখ্যান নিশ্চিত করুন' : 'Confirm Rejection'}
              </button>
            </div>
          </div>
        </ErpModal>
      </div>
    );
  }

  if (mode === 'accounts_registers') {
    return (
      <div className="space-y-6">
        {/* Payment Accounts */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[#142B4A]">
                {isBn ? 'ক্যাশ, ব্যাংক ও মোবাইল ব্যাংকিং অ্যাকাউন্ট' : 'Cash, Bank & Mobile Financial Accounts'}
              </h3>
              <p className="text-xs text-slate-500">
                {isBn
                  ? 'প্রতিটি পেমেন্ট অ্যাকাউন্ট চার্ট অব অ্যাকাউন্টসের জিএল অ্যাকাউন্টের সাথে যুক্ত।'
                  : 'Each operational payment account reconciles directly against its linked Chart of Accounts GL ledger.'}
              </p>
            </div>
            {canManageAccounts ? (
              <button
                type="button"
                onClick={() => setAccountModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#142B4A] text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isBn ? 'নতুন অ্যাকাউন্ট' : 'Add Account'}</span>
              </button>
            ) : null}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {paymentAccounts.map((acc) => (
              <div key={acc.id} className="rounded-lg border border-slate-200 p-3.5 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#142B4A]">{acc.accountName}</span>
                  <ErpStatusBadge status={acc.isActive ? 'active' : 'inactive'} />
                </div>
                <div className="text-[11px] text-slate-500">
                  {acc.accountCode} · {acc.channelType.toUpperCase()}
                  {acc.glAccountCode ? ` · GL ${acc.glAccountCode}` : ''}
                </div>
                <div className="text-base font-bold text-[#142B4A] tabular-nums">
                  {formatBdt(acc.currentBalance)}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Payment Gateways */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#F28C28]" />
            <h3 className="text-sm font-bold text-[#142B4A]">
              {isBn ? 'পেমেন্ট গেটওয়ে কনফিগারেশন (নিরাপদ এনভায়রনমেন্ট সিক্রেট)' : 'Payment Gateway Configuration (Env-Backed Secrets)'}
            </h3>
          </div>
          <p className="text-xs text-slate-500">
            {isBn
              ? 'গেটওয়ে ওয়েবহুক সিক্রেট কখনো ডাটাবেজে সংরক্ষণ করা হয় না—শুধুমাত্র সার্ভার এনভায়রনমেন্ট ভ্যারিয়েবল থেকে যাচাই হয়।'
              : 'Gateway webhook secrets are never stored in MySQL; HMAC-SHA256 verification reads strictly from server environment variables.'}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {gateways.map((gw) => (
              <div key={gw.id} className="rounded-lg border border-slate-200 p-3.5 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#142B4A]">{gw.displayName}</span>
                  <ErpStatusBadge
                    status={gw.credentialsStatus === 'configured' ? 'active' : 'pending'}
                    label={gw.credentialsStatus}
                  />
                </div>
                <div className="text-[11px] text-slate-500">
                  Mode: {gw.environmentMode} · Fee: {gw.feePercentage}% + {formatBdt(gw.fixedFeeBdt)}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Cash Registers */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-bold text-[#142B4A]">
              {isBn ? 'দৈনিক ক্যাশ রেজিস্টার সেশন' : 'Daily Cash Register Sessions'}
            </h3>
            {canManageRegisters ? (
              <button
                type="button"
                onClick={() => setOpenRegModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F28C28] text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isBn ? 'ক্যাশ রেজিস্টার খুলুন' : 'Open Register'}</span>
              </button>
            ) : null}
          </div>

          {cashRegisters.length === 0 ? (
            <p className="text-xs text-slate-500">
              {isBn ? 'কোনো ক্যাশ রেজিস্টার সেশন এখনো খোলা হয়নি।' : 'No cash register sessions recorded yet.'}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-3 py-2.5">{isBn ? 'সেশন' : 'Session'}</th>
                    <th className="px-3 py-2.5">{isBn ? 'অ্যাকাউন্ট' : 'Account'}</th>
                    <th className="px-3 py-2.5 text-right">{isBn ? 'ওপেনিং' : 'Opening'}</th>
                    <th className="px-3 py-2.5 text-right">{isBn ? 'কাউন্টেড ক্লোজিং' : 'Counted'}</th>
                    <th className="px-3 py-2.5 text-right">{isBn ? 'পার্থক্য' : 'Variance'}</th>
                    <th className="px-3 py-2.5">{isBn ? 'অবস্থা' : 'Status'}</th>
                    <th className="px-3 py-2.5 text-right">{isBn ? 'অ্যাকশন' : 'Action'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {cashRegisters.map((s) => (
                    <tr key={s.id}>
                      <td className="px-3 py-2.5 font-semibold text-[#142B4A]">{s.sessionNumber}</td>
                      <td className="px-3 py-2.5">{s.paymentAccountName}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{formatBdt(s.openingBalance)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{formatBdt(s.countedClosingBalance)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{formatBdt(s.varianceAmount)}</td>
                      <td className="px-3 py-2.5">
                        <ErpStatusBadge status={s.status === 'open' ? 'active' : 'completed'} />
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {s.status === 'open' && canManageRegisters ? (
                          <button
                            type="button"
                            onClick={() => {
                              setCloseRegId(s.id);
                              setCloseCounted('');
                              setCloseNotes('');
                            }}
                            className="px-2.5 py-1 rounded bg-[#142B4A] text-white text-[11px] font-semibold cursor-pointer"
                          >
                            {isBn ? 'বন্ধ করুন' : 'Close'}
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

        {/* Modals */}
        <ErpModal
          open={openRegModal}
          onClose={() => setOpenRegModal(false)}
          title={isBn ? 'ক্যাশ রেজিস্টার খুলুন' : 'Open Cash Register Session'}
        >
          <form
            className="space-y-3 text-xs"
            onSubmit={(e) => {
              e.preventDefault();
              void runAction(async () => {
                await accountingApi.openCashRegister({
                  paymentAccountId: Number(regForm.paymentAccountId),
                  openingBalance: Number(regForm.openingBalance || 0),
                  notes: regForm.notes || undefined,
                });
                setOpenRegModal(false);
              }, isBn ? 'ক্যাশ রেজিস্টার সেশন খোলা হয়েছে।' : 'Cash register session opened.');
            }}
          >
            <label className="block space-y-1">
              <span className="font-semibold">{isBn ? 'ক্যাশ অ্যাকাউন্ট *' : 'Cash Account *'}</span>
              <select
                required
                value={regForm.paymentAccountId}
                onChange={(e) => setRegForm((f) => ({ ...f, paymentAccountId: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              >
                <option value="">Select account...</option>
                {paymentAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.accountName}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="font-semibold">{isBn ? 'ওপেনিং ব্যালেন্স (৳)' : 'Opening Balance (BDT)'}</span>
              <input
                type="number"
                step="0.01"
                value={regForm.openingBalance}
                onChange={(e) => setRegForm((f) => ({ ...f, openingBalance: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setOpenRegModal(false)} className="px-4 py-2 rounded-lg border border-slate-300 cursor-pointer">
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
              <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer">
                {isBn ? 'সেশন শুরু করুন' : 'Open Session'}
              </button>
            </div>
          </form>
        </ErpModal>

        <ErpModal
          open={closeRegId !== null}
          onClose={() => setCloseRegId(null)}
          title={isBn ? 'ক্যাশ রেজিস্টার ক্লোজিং' : 'Close Cash Register Session'}
        >
          <div className="space-y-3 text-xs">
            <label className="block space-y-1">
              <span className="font-semibold">{isBn ? 'কাউন্টেড ক্যাশ (৳) *' : 'Counted Cash Balance (BDT) *'}</span>
              <input
                type="number"
                step="0.01"
                value={closeCounted}
                onChange={(e) => setCloseCounted(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-semibold">{isBn ? 'নোট' : 'Closing Notes'}</span>
              <input
                type="text"
                value={closeNotes}
                onChange={(e) => setCloseNotes(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCloseRegId(null)} className="px-4 py-2 rounded-lg border border-slate-300 cursor-pointer">
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={busy || !closeCounted}
                onClick={() => {
                  if (closeRegId === null) return;
                  void runAction(async () => {
                    await accountingApi.closeCashRegister(closeRegId, {
                      countedClosingBalance: Number(closeCounted),
                      notes: closeNotes || undefined,
                    });
                    setCloseRegId(null);
                  }, isBn ? 'ক্যাশ রেজিস্টার ক্লোজ হয়েছে।' : 'Cash register closed.');
                }}
                className="px-4 py-2 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer"
              >
                {isBn ? 'ক্লোজ নিশ্চিত করুন' : 'Confirm Close'}
              </button>
            </div>
          </div>
        </ErpModal>

        <ErpModal
          open={accountModal}
          onClose={() => setAccountModal(false)}
          title={isBn ? 'নতুন পেমেন্ট অ্যাকাউন্ট যোগ করুন' : 'Add Payment Account'}
        >
          <form
            className="space-y-3 text-xs"
            onSubmit={(e) => {
              e.preventDefault();
              void runAction(async () => {
                await accountingApi.createPaymentAccount(acctForm);
                setAccountModal(false);
              }, isBn ? 'পেমেন্ট অ্যাকাউন্ট তৈরি হয়েছে।' : 'Payment account created.');
            }}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-semibold">{isBn ? 'কোড *' : 'Account Code *'}</span>
                <input
                  required
                  value={acctForm.accountCode}
                  onChange={(e) => setAcctForm((f) => ({ ...f, accountCode: e.target.value }))}
                  placeholder="BANK-DBBL-01"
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
                <span className="font-semibold">{isBn ? 'চ্যানেল' : 'Channel'}</span>
                <select
                  value={acctForm.channelType}
                  onChange={(e) => setAcctForm((f) => ({ ...f, channelType: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                >
                  <option value="cash">Cash</option>
                  <option value="bank">Bank</option>
                  <option value="bkash">bKash</option>
                  <option value="nagad">Nagad</option>
                  <option value="rocket">Rocket</option>
                  <option value="upay">Upay</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold">{isBn ? 'অ্যাকাউন্ট / ওয়ালেট নম্বর' : 'Account / Wallet No.'}</span>
                <input
                  value={acctForm.accountNumber}
                  onChange={(e) => setAcctForm((f) => ({ ...f, accountNumber: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAccountModal(false)} className="px-4 py-2 rounded-lg border border-slate-300 cursor-pointer">
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
              <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer">
                {isBn ? 'তৈরি করুন' : 'Create Account'}
              </button>
            </div>
          </form>
        </ErpModal>
      </div>
    );
  }

  // mode === 'refunds'
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-[#142B4A]">
            {isBn ? 'কাস্টমার রিফান্ড ও অনুমোদন ওয়ার্কফ্লো' : 'Customer Refund Maker-Checker Queue'}
          </h3>
          <p className="text-xs text-slate-500">
            {isBn
              ? 'রিফান্ড অনুরোধ, পৃথক অনুমোদনকারী দ্বারা অনুমোদন এবং সম্পন্ন হলে স্বয়ংক্রিয় জিএল রিভার্সাল পোস্ট।'
              : 'Separate requester/approver controls prevent self-approval; completing a refund posts balanced reversal journals.'}
          </p>
        </div>
        {canManageRefunds ? (
          <button
            type="button"
            onClick={() => setRefundModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#142B4A] text-white text-xs font-semibold cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{isBn ? 'রিফান্ড অনুরোধ' : 'Request Refund'}</span>
          </button>
        ) : null}
      </div>

      {refunds.length === 0 ? (
        <ErpEmptyState
          title={isBn ? 'কোনো রিফান্ড রেকর্ড নেই' : 'No Refund Requests'}
          description={
            isBn
              ? 'কোনো যাচাইকৃত পেমেন্টের বিপরীতে রিফান্ড অনুরোধ তৈরি করলে তা এখানে দেখা যাবে।'
              : 'Refund requests against verified customer payments will appear here.'
          }
        />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="px-4 py-3">{isBn ? 'রিফান্ড নম্বর' : 'Refund No.'}</th>
                <th className="px-4 py-3">{isBn ? 'কাস্টমার ও পেমেন্ট' : 'Customer / Payment'}</th>
                <th className="px-4 py-3">{isBn ? 'কারণ' : 'Reason'}</th>
                <th className="px-4 py-3 text-right">{isBn ? 'পরিমাণ' : 'Amount'}</th>
                <th className="px-4 py-3">{isBn ? 'অবস্থা' : 'Status'}</th>
                <th className="px-4 py-3 text-right">{isBn ? 'অ্যাকশন' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {refunds.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 font-semibold text-[#142B4A]">{r.refundNumber}</td>
                  <td className="px-4 py-3">
                    <div>{r.customerName}</div>
                    <div className="text-[11px] text-slate-500">{r.paymentNumber}</div>
                  </td>
                  <td className="px-4 py-3 max-w-xs truncate">{r.reason}</td>
                  <td className="px-4 py-3 text-right font-bold tabular-nums">{formatBdt(r.amount)}</td>
                  <td className="px-4 py-3">
                    <ErpStatusBadge status={r.status} />
                  </td>
                  <td className="px-4 py-3 text-right space-x-1.5">
                    {r.status === 'requested' && canManageRefunds ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void runAction(async () => {
                            await accountingApi.approveRefund(r.id);
                          }, isBn ? 'রিফান্ড অনুমোদিত হয়েছে।' : 'Refund approved.')
                        }
                        className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold cursor-pointer"
                      >
                        {isBn ? 'অনুমোদন' : 'Approve'}
                      </button>
                    ) : null}
                    {r.status === 'approved' && canManageRefunds ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void runAction(async () => {
                            await accountingApi.completeRefund(r.id, {});
                          }, isBn ? 'রিফান্ড সম্পন্ন ও জিএল পোস্ট হয়েছে।' : 'Refund completed and posted to GL.')
                        }
                        className="px-2.5 py-1 rounded bg-[#142B4A] text-white font-semibold cursor-pointer"
                      >
                        {isBn ? 'সম্পন্ন ও পোস্ট' : 'Complete & Post'}
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ErpModal
        open={refundModal}
        onClose={() => setRefundModal(false)}
        title={isBn ? 'নতুন রিফান্ড অনুরোধ' : 'Create Refund Request'}
      >
        <form
          className="space-y-3 text-xs"
          onSubmit={(e) => {
            e.preventDefault();
            void runAction(async () => {
              await accountingApi.createRefund({
                paymentId: Number(refundForm.paymentId),
                paymentAccountId: refundForm.paymentAccountId ? Number(refundForm.paymentAccountId) : undefined,
                amount: Number(refundForm.amount),
                refundMethod: refundForm.refundMethod,
                reason: refundForm.reason,
              });
              setRefundModal(false);
            }, isBn ? 'রিফান্ড অনুরোধ জমা হয়েছে।' : 'Refund request submitted.');
          }}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="font-semibold">{isBn ? 'পেমেন্ট আইডি *' : 'Payment ID *'}</span>
              <input
                required
                type="number"
                value={refundForm.paymentId}
                onChange={(e) => setRefundForm((f) => ({ ...f, paymentId: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold">{isBn ? 'রিফান্ড পরিমাণ (৳) *' : 'Refund Amount (BDT) *'}</span>
              <input
                required
                type="number"
                step="0.01"
                value={refundForm.amount}
                onChange={(e) => setRefundForm((f) => ({ ...f, amount: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </label>
          </div>
          <label className="block space-y-1">
            <span className="font-semibold">{isBn ? 'রিফান্ডের কারণ *' : 'Reason *'}</span>
            <textarea
              required
              rows={2}
              value={refundForm.reason}
              onChange={(e) => setRefundForm((f) => ({ ...f, reason: e.target.value }))}
              className="w-full px-3 py-2 rounded-lg border border-slate-300"
            />
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setRefundModal(false)} className="px-4 py-2 rounded-lg border border-slate-300 cursor-pointer">
              {isBn ? 'বাতিল' : 'Cancel'}
            </button>
            <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer">
              {isBn ? 'জমা দিন' : 'Submit Request'}
            </button>
          </div>
        </form>
      </ErpModal>
    </div>
  );
}
