import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, BookOpen, FileText, Printer, RefreshCw } from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { useLanguage } from '../../app/LanguageContext';
import { ErpEmptyState, ErpStatusBadge, formatBdt } from '../../components/admin/ErpPrimitives';
import { PrintableDocumentModal } from '../../components/commerce/PrintableDocumentModal';
import { accountingApi } from '../../services/accountingApi';
import type { CustomerPortalInvoicesPayload } from '../../types/accounting';

export function CustomerInvoicesView() {
  const { language } = useLanguage();
  const isBn = language === 'bn';
  const { databaseStatus } = useAuth();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<CustomerPortalInvoicesPayload | null>(null);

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
      const res = await accountingApi.listCustomerInvoices();
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load invoices & statement.');
    } finally {
      setLoading(false);
    }
  }, [databaseStatus]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#142B4A]">
            {isBn ? 'ইনভয়েস ও অ্যাকাউন্ট স্টেটমেন্ট' : 'Commercial Invoices & Account Statement'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            {isBn
              ? 'আপনার সেলস ও প্রোফর্মা ইনভয়েস প্রিন্ট করুন এবং ডেবিট/ক্রেডিট লেজার স্টেটমেন্ট দেখুন।'
              : 'Print bilingual A4 Sales & Proforma invoices and review your running customer ledger statement.'}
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
              ? 'লাইভ MySQL সংযোগ স্থাপন হলে আপনার ইনভয়েস ও অ্যাকাউন্ট স্টেটমেন্ট এখানে প্রদর্শিত হবে।'
              : 'Live MySQL connectivity is required to view customer invoices and ledger statements.'}
          </span>
        </div>
      ) : null}

      {error ? (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-4 py-3 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      {/* Invoices List */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center gap-2 font-bold text-sm text-[#142B4A]">
          <FileText className="w-4 h-4 text-[#F28C28]" />
          <span>{isBn ? 'আমার ইনভয়েস তালিকা' : 'My Invoices'}</span>
        </div>
        {!data || data.invoices.length === 0 ? (
          <div className="p-6">
            <ErpEmptyState
              title={isBn ? 'কোনো ইনভয়েস পাওয়া যায়নি' : 'No Invoices Issued Yet'}
              description={
                isBn
                  ? 'আপনার অর্ডারের বিপরীতে ইস্যুকৃত সেলস বা প্রোফর্মা ইনভয়েস এখানে দেখা যাবে।'
                  : 'Proforma and commercial invoices issued for your orders will appear here.'
              }
            />
          </div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="px-4 py-3">{isBn ? 'ইনভয়েস নম্বর' : 'Invoice No.'}</th>
                <th className="px-4 py-3">{isBn ? 'অর্ডার / তারিখ' : 'Order / Date'}</th>
                <th className="px-4 py-3 text-right">{isBn ? 'মোট' : 'Total'}</th>
                <th className="px-4 py-3 text-right">{isBn ? 'বকেয়া' : 'Due'}</th>
                <th className="px-4 py-3">{isBn ? 'অবস্থা' : 'Status'}</th>
                <th className="px-4 py-3 text-right">{isBn ? 'প্রিন্ট' : 'Print'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.invoices.map((inv) => (
                <tr key={inv.id}>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-[#142B4A]">{inv.invoiceNumber}</div>
                    <div className="text-[11px] uppercase text-slate-500">{inv.invoiceType}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div>{inv.orderNumber || '—'}</div>
                    <div className="text-[11px] text-slate-500">{inv.invoiceDate}</div>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{formatBdt(inv.totalAmount)}</td>
                  <td className="px-4 py-3 text-right font-bold tabular-nums">{formatBdt(inv.dueAmount)}</td>
                  <td className="px-4 py-3">
                    <ErpStatusBadge status={inv.status} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const html = await accountingApi.getCustomerInvoicePrintHtml(
                            inv.id,
                            isBn ? 'bn' : 'en',
                          );
                          setPrintHtml(html);
                          setPrintTitle(inv.invoiceNumber);
                          setPrintOpen(true);
                        } catch (err) {
                          setError(err instanceof Error ? err.message : 'Unable to print invoice.');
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
        )}
      </div>

      {/* Account Statement Ledger */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-bold text-sm text-[#142B4A]">
            <BookOpen className="w-4 h-4 text-[#F28C28]" />
            <span>{isBn ? 'আমার লেজার স্টেটমেন্ট' : 'My Account Ledger Statement'}</span>
          </div>
          {data ? (
            <div className="text-xs font-bold text-[#142B4A] tabular-nums">
              {isBn ? 'বর্তমান ব্যালেন্স:' : 'Closing Balance:'} {formatBdt(data.statement.closingBalance)}
            </div>
          ) : null}
        </div>
        {!data || data.statement.entries.length === 0 ? (
          <div className="p-6 text-xs text-slate-500 text-center">
            {isBn ? 'কোনো লেজার লেনদেন এখনো পোস্ট হয়নি।' : 'No posted ledger transactions yet.'}
          </div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="px-4 py-2.5">{isBn ? 'তারিখ' : 'Date'}</th>
                <th className="px-4 py-2.5">{isBn ? 'রেফারেন্স ও বিবরণ' : 'Reference & Description'}</th>
                <th className="px-4 py-2.5 text-right">{isBn ? 'ডেবিট' : 'Debit'}</th>
                <th className="px-4 py-2.5 text-right">{isBn ? 'ক্রেডিট' : 'Credit'}</th>
                <th className="px-4 py-2.5 text-right">{isBn ? 'ব্যালেন্স' : 'Balance'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.statement.entries.map((e) => (
                <tr key={e.id}>
                  <td className="px-4 py-2.5 tabular-nums">{e.entryDate}</td>
                  <td className="px-4 py-2.5">
                    <div className="font-medium text-[#142B4A]">{e.description}</div>
                    <div className="text-[11px] text-slate-500">{e.referenceNumber || e.referenceType}</div>
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{formatBdt(e.debitAmount)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{formatBdt(e.creditAmount)}</td>
                  <td className="px-4 py-2.5 text-right font-bold tabular-nums">{formatBdt(e.runningBalance)}</td>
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
