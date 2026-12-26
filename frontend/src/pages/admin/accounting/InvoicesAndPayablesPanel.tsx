import { useState } from 'react';
import {
  CheckCircle2,
  FilePlus2,
  Plus,
  Printer,
  Receipt,
  Send,
  Wallet,
} from 'lucide-react';
import {
  ErpEmptyState,
  ErpModal,
  ErpStatusBadge,
  formatBdt,
} from '../../../components/admin/ErpPrimitives';
import { accountingApi } from '../../../services/accountingApi';
import type {
  CreditDebitNoteRecord,
  ExpenseRecord,
  IncomeRecord,
  PaymentAccountRecord,
  SalesInvoiceRecord,
  SupplierPayablesPayload,
} from '../../../types/accounting';

interface Props {
  isBn: boolean;
  mode: 'invoices' | 'payables' | 'expenses_income';
  invoices: SalesInvoiceRecord[];
  creditNotes: CreditDebitNoteRecord[];
  debitNotes: CreditDebitNoteRecord[];
  supplierPayables: SupplierPayablesPayload | null;
  expenses: ExpenseRecord[];
  expenseCategories: Array<{ id: number; name: string; defaultAccountId: number | null }>;
  incomes: IncomeRecord[];
  incomeCategories: Array<{ id: number; name: string; defaultAccountId: number | null }>;
  paymentAccounts: PaymentAccountRecord[];
  canManageInvoices: boolean;
  canManageSupplierPayments: boolean;
  canManageExpenses: boolean;
  canManageIncome: boolean;
  onRefresh: () => Promise<void>;
  onPrintHtml: (html: string, title: string) => void;
  onFeedback: (notice: string | null, error: string | null) => void;
}

export function InvoicesAndPayablesPanel({
  isBn,
  mode,
  invoices,
  creditNotes,
  debitNotes,
  supplierPayables,
  expenses,
  expenseCategories,
  incomes,
  incomeCategories,
  paymentAccounts,
  canManageInvoices,
  canManageSupplierPayments,
  canManageExpenses,
  canManageIncome,
  onRefresh,
  onPrintHtml,
  onFeedback,
}: Props) {
  const [busy, setBusy] = useState(false);
  const [invModal, setInvModal] = useState(false);
  const [supPayModal, setSupPayModal] = useState(false);
  const [expModal, setExpModal] = useState(false);
  const [incModal, setIncModal] = useState(false);

  const [invForm, setInvForm] = useState({
    orderId: '',
    invoiceType: 'sales' as 'sales' | 'proforma',
    dueDate: '',
    issueImmediately: true,
    notes: '',
  });

  const [supPayForm, setSupPayForm] = useState({
    supplierId: '',
    supplierInvoiceId: '',
    paymentAccountId: '',
    paymentMethod: 'bank_transfer',
    amount: '',
    paymentDate: new Date().toISOString().slice(0, 10),
    referenceNumber: '',
    notes: '',
  });

  const [expForm, setExpForm] = useState({
    categoryId: '',
    paymentAccountId: '',
    vendorName: '',
    expenseDate: new Date().toISOString().slice(0, 10),
    amount: '',
    taxAmount: '0',
    paymentStatus: 'paid' as 'paid' | 'unpaid',
    description: '',
  });

  const [incForm, setIncForm] = useState({
    categoryId: '',
    paymentAccountId: '',
    payerName: '',
    incomeDate: new Date().toISOString().slice(0, 10),
    amount: '',
    taxAmount: '0',
    description: '',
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

  if (mode === 'invoices') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#142B4A]">
              {isBn ? 'বিক্রয় ও প্রোফর্মা ইনভয়েস' : 'Commercial Sales & Proforma Invoices'}
            </h3>
            <p className="text-xs text-slate-500">
              {isBn
                ? 'প্রোফর্মা ইনভয়েস নন-পোস্টিং; সেলস ইনভয়েস ইস্যু করলে ডাবল-এন্ট্রি AR ও আয় লেজারে পোস্ট হয়।'
                : 'Proforma invoices are non-posting quotes; issuing a Sales Invoice posts AR & Revenue double-entry journals.'}
            </p>
          </div>
          {canManageInvoices ? (
            <button
              type="button"
              onClick={() => setInvModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#F28C28] text-white text-xs font-semibold cursor-pointer"
            >
              <FilePlus2 className="w-4 h-4" />
              <span>{isBn ? 'অর্ডার থেকে ইনভয়েস' : 'Generate Invoice from Order'}</span>
            </button>
          ) : null}
        </div>

        {invoices.length === 0 ? (
          <ErpEmptyState
            title={isBn ? 'কোনো ইনভয়েস তৈরি হয়নি' : 'No Sales or Proforma Invoices Yet'}
            description={
              isBn
                ? 'নিশ্চিত অর্ডার থেকে সেলস বা প্রোফর্মা ইনভয়েস তৈরি করলে এখানে দেখা যাবে।'
                : 'Generate commercial or proforma invoices from confirmed orders to track billing and print A4 PDFs.'
            }
          />
        ) : (
          <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-3">{isBn ? 'ইনভয়েস নম্বর' : 'Invoice No.'}</th>
                  <th className="px-4 py-3">{isBn ? 'কাস্টমার ও অর্ডার' : 'Customer / Order'}</th>
                  <th className="px-4 py-3">{isBn ? 'তারিখ' : 'Date'}</th>
                  <th className="px-4 py-3 text-right">{isBn ? 'মোট' : 'Total'}</th>
                  <th className="px-4 py-3 text-right">{isBn ? 'বকেয়া' : 'Due'}</th>
                  <th className="px-4 py-3">{isBn ? 'অবস্থা' : 'Status'}</th>
                  <th className="px-4 py-3 text-right">{isBn ? 'অ্যাকশন' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoices.map((inv) => (
                  <tr key={inv.id}>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#142B4A]">{inv.invoiceNumber}</div>
                      <div className="text-[11px] uppercase text-slate-500">{inv.invoiceType}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium">{inv.customerName}</div>
                      <div className="text-[11px] text-slate-500">{inv.orderNumber || '—'}</div>
                    </td>
                    <td className="px-4 py-3">{inv.invoiceDate}</td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums">{formatBdt(inv.totalAmount)}</td>
                    <td className="px-4 py-3 text-right font-bold text-[#142B4A] tabular-nums">
                      {formatBdt(inv.dueAmount)}
                    </td>
                    <td className="px-4 py-3">
                      <ErpStatusBadge status={inv.status} />
                    </td>
                    <td className="px-4 py-3 text-right space-x-1.5">
                      {inv.status === 'draft' && canManageInvoices ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void runAction(async () => {
                              await accountingApi.issueInvoice(inv.id);
                            }, isBn ? 'ইনভয়েস ইস্যু ও পোস্ট হয়েছে।' : 'Invoice issued and posted.')
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold cursor-pointer"
                        >
                          <Send className="w-3 h-3" />
                          <span>{isBn ? 'ইস্যু' : 'Issue'}</span>
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const html = await accountingApi.getAdminInvoicePrintHtml(
                              inv.id,
                              isBn ? 'bn' : 'en',
                            );
                            onPrintHtml(html, inv.invoiceNumber);
                          } catch (err) {
                            onFeedback(null, err instanceof Error ? err.message : 'Failed to load invoice print.');
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 text-[#142B4A] hover:bg-slate-100 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>{isBn ? 'প্রিন্ট' : 'Print'}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Credit & Debit Notes summary */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
            <h4 className="text-xs font-bold text-[#142B4A] uppercase tracking-wider">
              {isBn ? `ক্রেডিট নোট (${creditNotes.length})` : `Credit Notes (${creditNotes.length})`}
            </h4>
            {creditNotes.length === 0 ? (
              <p className="text-xs text-slate-500">
                {isBn ? 'কোনো ক্রেডিট নোট নেই।' : 'No customer credit notes issued.'}
              </p>
            ) : (
              creditNotes.map((n) => (
                <div key={n.id} className="flex items-center justify-between text-xs py-1.5 border-t border-slate-100">
                  <div>
                    <div className="font-semibold text-[#142B4A]">{n.noteNumber}</div>
                    <div className="text-[11px] text-slate-500">{n.partyName} · {n.reason}</div>
                  </div>
                  <span className="font-bold tabular-nums">{formatBdt(n.totalAmount)}</span>
                </div>
              ))
            )}
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
            <h4 className="text-xs font-bold text-[#142B4A] uppercase tracking-wider">
              {isBn ? `ডেবিট নোট (${debitNotes.length})` : `Debit Notes (${debitNotes.length})`}
            </h4>
            {debitNotes.length === 0 ? (
              <p className="text-xs text-slate-500">
                {isBn ? 'কোনো ডেবিট নোট নেই।' : 'No supplier debit notes issued.'}
              </p>
            ) : (
              debitNotes.map((n) => (
                <div key={n.id} className="flex items-center justify-between text-xs py-1.5 border-t border-slate-100">
                  <div>
                    <div className="font-semibold text-[#142B4A]">{n.noteNumber}</div>
                    <div className="text-[11px] text-slate-500">{n.partyName} · {n.reason}</div>
                  </div>
                  <span className="font-bold tabular-nums">{formatBdt(n.totalAmount)}</span>
                </div>
              ))
            )}
          </div>
        </div>

        <ErpModal
          open={invModal}
          onClose={() => setInvModal(false)}
          title={isBn ? 'অর্ডার থেকে ইনভয়েস তৈরি' : 'Generate Sales / Proforma Invoice'}
        >
          <form
            className="space-y-3 text-xs"
            onSubmit={(e) => {
              e.preventDefault();
              void runAction(async () => {
                await accountingApi.createInvoice({
                  orderId: Number(invForm.orderId),
                  invoiceType: invForm.invoiceType,
                  dueDate: invForm.dueDate || undefined,
                  issueImmediately: invForm.issueImmediately,
                  notes: invForm.notes || undefined,
                });
                setInvModal(false);
              }, isBn ? 'ইনভয়েস তৈরি হয়েছে।' : 'Invoice created.');
            }}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-semibold">{isBn ? 'অর্ডার আইডি *' : 'Order ID *'}</span>
                <input
                  required
                  type="number"
                  min={1}
                  value={invForm.orderId}
                  onChange={(e) => setInvForm((f) => ({ ...f, orderId: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">{isBn ? 'ইনভয়েস ধরন' : 'Invoice Type'}</span>
                <select
                  value={invForm.invoiceType}
                  onChange={(e) =>
                    setInvForm((f) => ({ ...f, invoiceType: e.target.value as 'sales' | 'proforma' }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                >
                  <option value="sales">Commercial Sales Invoice (GL Posting)</option>
                  <option value="proforma">Proforma Invoice (Non-Posting)</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold">{isBn ? 'ডিউ তারিখ' : 'Due Date'}</span>
                <input
                  type="date"
                  value={invForm.dueDate}
                  onChange={(e) => setInvForm((f) => ({ ...f, dueDate: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </label>
              <label className="flex items-center gap-2 pt-5">
                <input
                  type="checkbox"
                  checked={invForm.issueImmediately}
                  onChange={(e) => setInvForm((f) => ({ ...f, issueImmediately: e.target.checked }))}
                />
                <span>{isBn ? 'তাৎক্ষণিক ইস্যু ও জিএল পোস্ট' : 'Issue & Post to GL immediately'}</span>
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setInvModal(false)} className="px-4 py-2 rounded-lg border border-slate-300 cursor-pointer">
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
              <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer">
                {isBn ? 'ইনভয়েস তৈরি করুন' : 'Create Invoice'}
              </button>
            </div>
          </form>
        </ErpModal>
      </div>
    );
  }

  if (mode === 'payables') {
    const invList = supplierPayables?.supplierInvoices ?? [];
    const payList = supplierPayables?.supplierPayments ?? [];
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#142B4A]">
              {isBn ? 'সাপ্লায়ার প্রদেয় বিল ও পেমেন্ট (AP)' : 'Supplier Invoices & Accounts Payable Settlement'}
            </h3>
            <p className="text-xs text-slate-500">
              {isBn
                ? 'অনুমোদিত সাপ্লায়ার বিল জিএল-এ পোস্ট করুন এবং আংশিক বা সম্পূর্ণ পেমেন্ট বরাদ্দ করুন।'
                : 'Post approved supplier bills to AP and settle single or multiple bills with supplier payment vouchers.'}
            </p>
          </div>
          {canManageSupplierPayments ? (
            <button
              type="button"
              onClick={() => setSupPayModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#142B4A] text-white text-xs font-semibold cursor-pointer"
            >
              <Wallet className="w-4 h-4" />
              <span>{isBn ? 'সাপ্লায়ার পেমেন্ট করুন' : 'Record Supplier Payment'}</span>
            </button>
          ) : null}
        </div>

        {invList.length === 0 ? (
          <ErpEmptyState
            title={isBn ? 'কোনো সাপ্লায়ার বিল নেই' : 'No Supplier Bills Recorded'}
            description={
              isBn
                ? 'পারচেজ মডিউল থেকে সাপ্লায়ার ইনভয়েস অনুমোদন করলে তা স্বয়ংক্রিয়ভাবে এখানে প্রদর্শিত হবে।'
                : 'Supplier bills created and approved in Purchase Management appear here for GL posting and AP settlement.'
            }
          />
        ) : (
          <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-3">{isBn ? 'বিল নম্বর' : 'Bill No.'}</th>
                  <th className="px-4 py-3">{isBn ? 'সাপ্লায়ার' : 'Supplier'}</th>
                  <th className="px-4 py-3 text-right">{isBn ? 'মোট' : 'Total'}</th>
                  <th className="px-4 py-3 text-right">{isBn ? 'বকেয়া' : 'Due'}</th>
                  <th className="px-4 py-3">{isBn ? 'জিএল স্ট্যাটাস' : 'GL Status'}</th>
                  <th className="px-4 py-3 text-right">{isBn ? 'অ্যাকশন' : 'Action'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invList.map((si) => (
                  <tr key={si.id}>
                    <td className="px-4 py-3 font-semibold text-[#142B4A]">{si.invoiceNumber}</td>
                    <td className="px-4 py-3">
                      <div>{si.supplierName}</div>
                      <div className="text-[11px] text-slate-500">{si.supplierCode}</div>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{formatBdt(si.totalAmount)}</td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums">{formatBdt(si.dueAmount)}</td>
                    <td className="px-4 py-3">
                      <ErpStatusBadge status={si.accountingPostingStatus} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      {si.accountingPostingStatus !== 'posted' &&
                      si.approvalStatus === 'approved' &&
                      canManageSupplierPayments ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void runAction(async () => {
                              await accountingApi.postSupplierInvoiceToGl(si.id);
                            }, isBn ? 'সাপ্লায়ার বিল জিএল-এ পোস্ট হয়েছে।' : 'Supplier bill posted to GL.')
                          }
                          className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold cursor-pointer"
                        >
                          {isBn ? 'জিএল পোস্ট' : 'Post to GL'}
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {payList.length > 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
            <h4 className="text-xs font-bold text-[#142B4A] uppercase tracking-wider">
              {isBn ? 'সাম্প্রতিক সাপ্লায়ার পেমেন্ট' : 'Recent Supplier Payouts'}
            </h4>
            <div className="divide-y divide-slate-100">
              {payList.map((sp) => (
                <div key={sp.id} className="py-2 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-semibold text-[#142B4A]">{sp.paymentNumber}</span> · {sp.supplierName} ({sp.paymentDate})
                  </div>
                  <span className="font-bold tabular-nums">{formatBdt(sp.amount)}</span>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        <ErpModal
          open={supPayModal}
          onClose={() => setSupPayModal(false)}
          title={isBn ? 'সাপ্লায়ার পেমেন্ট ভাউচার' : 'Record Supplier Payment / Advance'}
        >
          <form
            className="space-y-3 text-xs"
            onSubmit={(e) => {
              e.preventDefault();
              void runAction(async () => {
                await accountingApi.createSupplierPayment({
                  supplierId: Number(supPayForm.supplierId),
                  paymentAccountId: Number(supPayForm.paymentAccountId),
                  paymentMethod: supPayForm.paymentMethod,
                  amount: Number(supPayForm.amount),
                  paymentDate: supPayForm.paymentDate,
                  referenceNumber: supPayForm.referenceNumber || undefined,
                  notes: supPayForm.notes || undefined,
                  allocations: supPayForm.supplierInvoiceId
                    ? [
                        {
                          supplierInvoiceId: Number(supPayForm.supplierInvoiceId),
                          allocatedAmount: Number(supPayForm.amount),
                        },
                      ]
                    : [],
                });
                setSupPayModal(false);
              }, isBn ? 'সাপ্লায়ার পেমেন্ট পোস্ট হয়েছে।' : 'Supplier payment posted to AP.');
            }}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-semibold">{isBn ? 'সাপ্লায়ার আইডি *' : 'Supplier ID *'}</span>
                <input
                  required
                  type="number"
                  value={supPayForm.supplierId}
                  onChange={(e) => setSupPayForm((f) => ({ ...f, supplierId: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">{isBn ? 'পরিমাণ (৳) *' : 'Amount (BDT) *'}</span>
                <input
                  required
                  type="number"
                  step="0.01"
                  value={supPayForm.amount}
                  onChange={(e) => setSupPayForm((f) => ({ ...f, amount: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">{isBn ? 'পেমেন্ট অ্যাকাউন্ট *' : 'Paid From Account *'}</span>
                <select
                  required
                  value={supPayForm.paymentAccountId}
                  onChange={(e) => setSupPayForm((f) => ({ ...f, paymentAccountId: e.target.value }))}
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
              <label className="space-y-1">
                <span className="font-semibold">{isBn ? 'বিল আইডি (ঐচ্ছিক)' : 'Supplier Bill ID (optional)'}</span>
                <input
                  type="number"
                  value={supPayForm.supplierInvoiceId}
                  onChange={(e) => setSupPayForm((f) => ({ ...f, supplierInvoiceId: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setSupPayModal(false)} className="px-4 py-2 rounded-lg border border-slate-300 cursor-pointer">
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
              <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer">
                {isBn ? 'পোস্ট করুন' : 'Post Payment'}
              </button>
            </div>
          </form>
        </ErpModal>
      </div>
    );
  }

  // mode === 'expenses_income'
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-sm font-bold text-[#142B4A]">
          {isBn ? 'অপারেটিং ব্যয় ও অন্যান্য আয়' : 'Operating Expenses & Non-Order Income'}
        </h3>
        <div className="flex items-center gap-2">
          {canManageExpenses ? (
            <button
              type="button"
              onClick={() => setExpModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#142B4A] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isBn ? 'ব্যয় এন্ট্রি' : 'Record Expense'}</span>
            </button>
          ) : null}
          {canManageIncome ? (
            <button
              type="button"
              onClick={() => setIncModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F28C28] text-white text-xs font-semibold cursor-pointer"
            >
              <Receipt className="w-3.5 h-3.5" />
              <span>{isBn ? 'অন্যান্য আয়' : 'Record Income'}</span>
            </button>
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
          <h4 className="text-xs font-bold text-[#142B4A] uppercase tracking-wider">
            {isBn ? `ব্যয় তালিকা (${expenses.length})` : `Operating Expenses (${expenses.length})`}
          </h4>
          {expenses.length === 0 ? (
            <p className="text-xs text-slate-500">
              {isBn ? 'কোনো ব্যয় এখনো এন্ট্রি করা হয়নি।' : 'No expenses recorded yet.'}
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {expenses.map((ex) => (
                <div key={ex.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-[#142B4A] truncate">
                      {ex.expenseNumber} — {ex.description}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {ex.categoryName} · {ex.expenseDate} · {ex.paymentStatus}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-bold tabular-nums">{formatBdt(ex.totalAmount)}</span>
                    <ErpStatusBadge status={ex.approvalStatus} />
                    {ex.approvalStatus === 'pending' && canManageExpenses ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void runAction(async () => {
                            await accountingApi.approveExpense(ex.id);
                          }, isBn ? 'ব্যয় অনুমোদিত ও পোস্ট হয়েছে।' : 'Expense approved and posted.')
                        }
                        className="p-1 rounded bg-emerald-600 text-white cursor-pointer"
                        title="Approve"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      </button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
          <h4 className="text-xs font-bold text-[#142B4A] uppercase tracking-wider">
            {isBn ? `অন্যান্য আয় (${incomes.length})` : `Other Income Entries (${incomes.length})`}
          </h4>
          {incomes.length === 0 ? (
            <p className="text-xs text-slate-500">
              {isBn ? 'কোনো অন্যান্য আয় এখনো এন্ট্রি করা হয়নি।' : 'No non-order income entries yet.'}
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {incomes.map((inc) => (
                <div key={inc.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-[#142B4A] truncate">
                      {inc.incomeNumber} — {inc.description}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {inc.categoryName} · {inc.incomeDate}
                    </div>
                  </div>
                  <span className="font-bold tabular-nums shrink-0">{formatBdt(inc.totalAmount)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Expense Modal */}
      <ErpModal
        open={expModal}
        onClose={() => setExpModal(false)}
        title={isBn ? 'অপারেটিং ব্যয় এন্ট্রি' : 'Record Operating Expense'}
      >
        <form
          className="space-y-3 text-xs"
          onSubmit={(e) => {
            e.preventDefault();
            void runAction(async () => {
              await accountingApi.createExpense({
                categoryId: Number(expForm.categoryId),
                paymentAccountId: expForm.paymentAccountId ? Number(expForm.paymentAccountId) : undefined,
                vendorName: expForm.vendorName || undefined,
                expenseDate: expForm.expenseDate,
                amount: Number(expForm.amount),
                taxAmount: Number(expForm.taxAmount || 0),
                paymentStatus: expForm.paymentStatus,
                description: expForm.description,
              });
              setExpModal(false);
            }, isBn ? 'ব্যয় রেকর্ড করা হয়েছে।' : 'Expense recorded.');
          }}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="font-semibold">{isBn ? 'ব্যয়ের খাত *' : 'Expense Category *'}</span>
              <select
                required
                value={expForm.categoryId}
                onChange={(e) => setExpForm((f) => ({ ...f, categoryId: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              >
                <option value="">Select category...</option>
                {expenseCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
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
                value={expForm.amount}
                onChange={(e) => setExpForm((f) => ({ ...f, amount: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold">{isBn ? 'পেমেন্ট অবস্থা' : 'Payment Status'}</span>
              <select
                value={expForm.paymentStatus}
                onChange={(e) =>
                  setExpForm((f) => ({ ...f, paymentStatus: e.target.value as 'paid' | 'unpaid' }))
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              >
                <option value="paid">Paid Immediately</option>
                <option value="unpaid">Accrued / Unpaid</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-semibold">{isBn ? 'পেমেন্ট অ্যাকাউন্ট' : 'Paid From Account'}</span>
              <select
                value={expForm.paymentAccountId}
                onChange={(e) => setExpForm((f) => ({ ...f, paymentAccountId: e.target.value }))}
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
          </div>
          <label className="block space-y-1">
            <span className="font-semibold">{isBn ? 'বিবরণ *' : 'Description *'}</span>
            <input
              required
              value={expForm.description}
              onChange={(e) => setExpForm((f) => ({ ...f, description: e.target.value }))}
              className="w-full px-3 py-2 rounded-lg border border-slate-300"
            />
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setExpModal(false)} className="px-4 py-2 rounded-lg border border-slate-300 cursor-pointer">
              {isBn ? 'বাতিল' : 'Cancel'}
            </button>
            <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer">
              {isBn ? 'সংরক্ষণ করুন' : 'Save Expense'}
            </button>
          </div>
        </form>
      </ErpModal>

      {/* Income Modal */}
      <ErpModal
        open={incModal}
        onClose={() => setIncModal(false)}
        title={isBn ? 'অন্যান্য আয় এন্ট্রি' : 'Record Other Income'}
      >
        <form
          className="space-y-3 text-xs"
          onSubmit={(e) => {
            e.preventDefault();
            void runAction(async () => {
              await accountingApi.createIncome({
                categoryId: Number(incForm.categoryId),
                paymentAccountId: Number(incForm.paymentAccountId),
                payerName: incForm.payerName || undefined,
                incomeDate: incForm.incomeDate,
                amount: Number(incForm.amount),
                taxAmount: Number(incForm.taxAmount || 0),
                description: incForm.description,
              });
              setIncModal(false);
            }, isBn ? 'অন্যান্য আয় পোস্ট হয়েছে।' : 'Income entry posted.');
          }}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="font-semibold">{isBn ? 'আয়ের খাত *' : 'Income Category *'}</span>
              <select
                required
                value={incForm.categoryId}
                onChange={(e) => setIncForm((f) => ({ ...f, categoryId: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              >
                <option value="">Select category...</option>
                {incomeCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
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
                value={incForm.amount}
                onChange={(e) => setIncForm((f) => ({ ...f, amount: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold">{isBn ? 'ডিপোজিট অ্যাকাউন্ট *' : 'Deposit Account *'}</span>
              <select
                required
                value={incForm.paymentAccountId}
                onChange={(e) => setIncForm((f) => ({ ...f, paymentAccountId: e.target.value }))}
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
            <label className="space-y-1">
              <span className="font-semibold">{isBn ? 'বিবরণ *' : 'Description *'}</span>
              <input
                required
                value={incForm.description}
                onChange={(e) => setIncForm((f) => ({ ...f, description: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setIncModal(false)} className="px-4 py-2 rounded-lg border border-slate-300 cursor-pointer">
              {isBn ? 'বাতিল' : 'Cancel'}
            </button>
            <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer">
              {isBn ? 'সংরক্ষণ করুন' : 'Save Income'}
            </button>
          </div>
        </form>
      </ErpModal>
    </div>
  );
}
