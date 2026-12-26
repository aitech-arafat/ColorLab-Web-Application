import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  Printer,
  RefreshCw,
  Upload,
} from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { useLanguage } from '../../app/LanguageContext';
import { ErpEmptyState, ErpStatusBadge, formatBdt } from '../../components/admin/ErpPrimitives';
import { PrintableDocumentModal } from '../../components/commerce/PrintableDocumentModal';
import { accountingApi } from '../../services/accountingApi';
import type {
  CustomerPortalPaymentsPayload,
  PaymentAccountRecord,
} from '../../types/accounting';

export function CustomerPaymentsView() {
  const { language } = useLanguage();
  const isBn = language === 'bn';
  const { databaseStatus } = useAuth();

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [data, setData] = useState<CustomerPortalPaymentsPayload | null>(null);
  const [methods, setMethods] = useState<PaymentAccountRecord[]>([]);

  const [orderId, setOrderId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('bkash');
  const [paymentAccountId, setPaymentAccountId] = useState('');
  const [amount, setAmount] = useState('');
  const [transactionReference, setTransactionReference] = useState('');
  const [senderAccountNumber, setSenderAccountNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [evidenceFile, setEvidenceFile] = useState<File | null>(null);

  const [printOpen, setPrintOpen] = useState(false);
  const [printHtml, setPrintHtml] = useState<string | null>(null);
  const [printTitle, setPrintTitle] = useState('');

  const loadData = useCallback(async () => {
    if (databaseStatus !== 'ready') {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [payRes, methodRes] = await Promise.all([
        accountingApi.listCustomerPayments(),
        accountingApi.listPublicPaymentMethods().catch(() => ({ methods: [] })),
      ]);
      setData(payRes);
      setMethods(methodRes.methods);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load payment history.');
    } finally {
      setLoading(false);
    }
  }, [databaseStatus]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const formData = new FormData();
      if (orderId) formData.append('orderId', orderId);
      if (paymentAccountId) formData.append('paymentAccountId', paymentAccountId);
      formData.append('paymentMethod', paymentMethod);
      formData.append('amount', amount);
      if (transactionReference.trim()) formData.append('transactionReference', transactionReference.trim());
      if (senderAccountNumber.trim()) formData.append('senderAccountNumber', senderAccountNumber.trim());
      if (notes.trim()) formData.append('notes', notes.trim());
      if (evidenceFile) formData.append('evidence', evidenceFile);

      const res = await accountingApi.submitCustomerPaymentProof(formData);
      setNotice(
        isBn
          ? `পেমেন্ট প্রুফ (${res.paymentNumber}) সফলভাবে জমা হয়েছে। আমাদের অ্যাকাউন্টস টিম যাচাই করার পর রসিদ ইস্যু হবে।`
          : `Payment proof (${res.paymentNumber}) submitted successfully. Your official receipt will issue once verified by Accounts.`,
      );
      setAmount('');
      setTransactionReference('');
      setSenderAccountNumber('');
      setNotes('');
      setEvidenceFile(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit payment proof.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#142B4A]">
            {isBn ? 'পেমেন্ট ইতিহাস ও প্রুফ জমা' : 'Payments, Receipts & Proof Submission'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            {isBn
              ? 'বিকাশ, নগদ, রকেট, ব্যাংক ট্রান্সফার বা ক্যাশ পেমেন্টের তথ্য জমা দিন এবং যাচাইকৃত রসিদ প্রিন্ট করুন।'
              : 'Submit bKash, Nagad, Rocket, Bank Transfer, or counter payment proofs and print official verified receipts.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#142B4A] cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{isBn ? 'রিফ্রেশ' : 'Refresh'}</span>
        </button>
      </div>

      {databaseStatus !== 'ready' ? (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-xs text-amber-900 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span>
            {isBn
              ? 'লাইভ MySQL ডাটাবেজ সংযুক্ত না থাকায় পেমেন্ট ইতিহাস ও প্রুফ সাবমিশন বর্তমানে অকার্যকর।'
              : 'Live MySQL connectivity is required for customer payment history and proof submission.'}
          </span>
        </div>
      ) : null}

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

      {/* Payment Instructions + Proof Submission Form */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-5 space-y-3">
          <div className="flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-[#F28C28]" />
            <h2 className="text-sm font-bold text-[#142B4A]">
              {isBn ? 'অফিসিয়াল পেমেন্ট অ্যাকাউন্ট' : 'Official Payment Accounts'}
            </h2>
          </div>
          {methods.length === 0 ? (
            <p className="text-xs text-slate-500">
              {isBn
                ? 'পেমেন্ট নির্দেশনার জন্য কল করুন: 01575820538 (লাকসাম বাইপাস, কুমিল্লা)।'
                : 'Contact ColorLab Printers (01575820538, Laksam Bypass, Cumilla) for counter or transfer details.'}
            </p>
          ) : (
            <div className="space-y-2.5">
              {methods.map((m) => (
                <div key={m.id} className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs space-y-1">
                  <div className="font-bold text-[#142B4A]">
                    {isBn && m.accountNameBn ? m.accountNameBn : m.accountName}
                  </div>
                  <div className="text-[11px] text-slate-600">
                    {[
                      m.walletNumber ? `Wallet: ${m.walletNumber}` : null,
                      m.accountNumber ? `A/C: ${m.accountNumber}` : null,
                      m.bankName || null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                  {m.instructionsEn || m.instructionsBn ? (
                    <p className="text-[11px] text-slate-500">
                      {isBn ? m.instructionsBn || m.instructionsEn : m.instructionsEn}
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="lg:col-span-3 bg-white rounded-xl border border-slate-200 p-5 space-y-3 text-xs"
        >
          <h2 className="text-sm font-bold text-[#142B4A]">
            {isBn ? 'পেমেন্ট প্রুফ জমা দিন' : 'Submit Payment Proof for Verification'}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="font-semibold">{isBn ? 'অর্ডার নির্বাচন (ঐচ্ছিক)' : 'Order (optional)'}</span>
              <select
                value={orderId}
                onChange={(e) => setOrderId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              >
                <option value="">{isBn ? 'অগ্রিম / সাধারণ পেমেন্ট' : 'Advance / General Account Payment'}</option>
                {(data?.ordersForPayment ?? []).map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.orderNumber} (Due: {formatBdt(o.dueAmount)})
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-semibold">{isBn ? 'পরিমাণ (৳) *' : 'Amount Paid (BDT) *'}</span>
              <input
                required
                type="number"
                step="0.01"
                min="1"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold">{isBn ? 'পেমেন্ট মাধ্যম *' : 'Payment Method *'}</span>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              >
                <option value="bkash">bKash</option>
                <option value="nagad">Nagad</option>
                <option value="rocket">Rocket</option>
                <option value="upay">Upay</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="cheque">Cheque</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-semibold">{isBn ? 'প্রাপক অ্যাকাউন্ট' : 'Deposited To'}</span>
              <select
                value={paymentAccountId}
                onChange={(e) => setPaymentAccountId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              >
                <option value="">Select account...</option>
                {methods.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.accountName}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-semibold">{isBn ? 'ট্রানজেকশন আইডি / রেফ' : 'Transaction ID / Ref'}</span>
              <input
                type="text"
                value={transactionReference}
                onChange={(e) => setTransactionReference(e.target.value)}
                placeholder="TrxID / Deposit Slip No."
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold">{isBn ? 'প্রেরক নম্বর' : 'Sender Phone / A/C'}</span>
              <input
                type="text"
                value={senderAccountNumber}
                onChange={(e) => setSenderAccountNumber(e.target.value)}
                placeholder="01XXXXXXXXX"
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </label>
          </div>
          <label className="block space-y-1">
            <span className="font-semibold">
              {isBn ? 'পেমেন্ট স্লিপ / স্ক্রিনশট (PDF/PNG/JPG, সর্বোচ্চ ৫ এমবি)' : 'Payment Slip / Screenshot (PDF/PNG/JPG, max 5MB)'}
            </span>
            <input
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp"
              onChange={(e) => setEvidenceFile(e.target.files?.[0] ?? null)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-slate-50"
            />
          </label>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting || databaseStatus !== 'ready'}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#142B4A] text-white font-semibold hover:bg-[#0f223b] disabled:opacity-50 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{isBn ? 'প্রুফ জমা দিন' : 'Submit Payment Proof'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Payment History Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        <div className="px-4 py-3 border-b border-slate-200 font-bold text-sm text-[#142B4A]">
          {isBn ? 'আমার পেমেন্ট ইতিহাস' : 'My Payment History'}
        </div>
        {!data || data.payments.length === 0 ? (
          <div className="p-6">
            <ErpEmptyState
              title={isBn ? 'কোনো পেমেন্ট রেকর্ড নেই' : 'No Payments Submitted Yet'}
              description={
                isBn
                  ? 'আপনার পেমেন্ট প্রুফ বা কাউন্টার পেমেন্ট রেকর্ড এখানে প্রদর্শিত হবে।'
                  : 'Submitted payment proofs and verified counter receipts will appear here.'
              }
            />
          </div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="px-4 py-3">{isBn ? 'পেমেন্ট / রসিদ' : 'Payment / Receipt'}</th>
                <th className="px-4 py-3">{isBn ? 'অর্ডার / মাধ্যম' : 'Order / Method'}</th>
                <th className="px-4 py-3 text-right">{isBn ? 'পরিমাণ' : 'Amount'}</th>
                <th className="px-4 py-3">{isBn ? 'অবস্থা' : 'Status'}</th>
                <th className="px-4 py-3 text-right">{isBn ? 'রসিদ' : 'Receipt'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.payments.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-[#142B4A]">{p.paymentNumber}</div>
                    <div className="text-[11px] text-slate-500">{p.receiptNumber || p.paymentDate}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div>{p.orderNumber || (isBn ? 'অগ্রিম পেমেন্ট' : 'Account Advance')}</div>
                    <div className="text-[11px] uppercase text-slate-500">
                      {p.paymentMethod} {p.transactionReference ? `· ${p.transactionReference}` : ''}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right font-bold tabular-nums">{formatBdt(p.amount)}</td>
                  <td className="px-4 py-3">
                    <ErpStatusBadge status={p.status} />
                    {p.rejectionReason ? (
                      <div className="text-[11px] text-rose-600 mt-1">{p.rejectionReason}</div>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {p.status === 'verified' || p.status === 'completed' ? (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const html = await accountingApi.getCustomerReceiptPrintHtml(
                              p.id,
                              isBn ? 'bn' : 'en',
                            );
                            setPrintHtml(html);
                            setPrintTitle(p.receiptNumber || p.paymentNumber);
                            setPrintOpen(true);
                          } catch (err) {
                            setError(err instanceof Error ? err.message : 'Unable to print receipt.');
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 text-[#142B4A] hover:bg-slate-100 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>{isBn ? 'প্রিন্ট' : 'Print'}</span>
                      </button>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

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
