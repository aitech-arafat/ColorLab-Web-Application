import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Download, FileSpreadsheet, RefreshCw } from 'lucide-react';
import { ErpEmptyState, formatBdt } from '../../../components/admin/ErpPrimitives';
import { accountingApi } from '../../../services/accountingApi';

type ReportKey =
  | 'trial-balance'
  | 'profit-and-loss'
  | 'balance-sheet'
  | 'cash-flow'
  | 'aging-receivables'
  | 'aging-payables'
  | 'profitability'
  | 'wip-valuation';

interface Props {
  isBn: boolean;
  onFeedback: (notice: string | null, error: string | null) => void;
}

export function FinancialReportsPanel({ isBn, onFeedback }: Props) {
  const [reportKey, setReportKey] = useState<ReportKey>('trial-balance');
  const [startDate, setStartDate] = useState(
    `${new Date().getFullYear()}-01-01`,
  );
  const [endDate, setEndDate] = useState(new Date().toISOString().slice(0, 10));
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<Record<string, unknown> | null>(null);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      let res: Record<string, unknown>;
      switch (reportKey) {
        case 'trial-balance':
          res = await accountingApi.getTrialBalance({ startDate, endDate });
          break;
        case 'profit-and-loss':
          res = await accountingApi.getProfitAndLoss({ startDate, endDate });
          break;
        case 'balance-sheet':
          res = await accountingApi.getBalanceSheet({ asOfDate: endDate });
          break;
        case 'cash-flow':
          res = await accountingApi.getCashFlow({ startDate, endDate });
          break;
        case 'aging-receivables':
          res = await accountingApi.getReceivablesAging({ asOfDate: endDate });
          break;
        case 'aging-payables':
          res = await accountingApi.getPayablesAging({ asOfDate: endDate });
          break;
        case 'profitability':
          res = await accountingApi.getOrderProfitability({ startDate, endDate });
          break;
        case 'wip-valuation':
          res = await accountingApi.getWipValuation();
          break;
      }
      setData(res);
    } catch (err) {
      setData(null);
      onFeedback(null, err instanceof Error ? err.message : 'Failed to load financial report.');
    } finally {
      setLoading(false);
    }
  }, [reportKey, startDate, endDate, onFeedback]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  const handleExportCsv = async () => {
    try {
      const endpointMap: Record<ReportKey, string> = {
        'trial-balance': 'trial-balance',
        'profit-and-loss': 'profit-and-loss',
        'balance-sheet': 'balance-sheet',
        'cash-flow': 'cash-flow',
        'aging-receivables': 'aging/receivables',
        'aging-payables': 'aging/payables',
        profitability: 'profitability',
        'wip-valuation': 'wip-valuation',
      };
      const csv = await accountingApi.downloadCsvReport(endpointMap[reportKey], {
        startDate,
        endDate,
        asOfDate: endDate,
      });
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `colorlab-${reportKey}-${endDate}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      onFeedback(isBn ? 'CSV রিপোর্ট ডাউনলোড হয়েছে।' : 'CSV report downloaded.', null);
    } catch (err) {
      onFeedback(null, err instanceof Error ? err.message : 'CSV export failed.');
    }
  };

  const tabs: Array<{ key: ReportKey; en: string; bn: string }> = [
    { key: 'trial-balance', en: 'Trial Balance', bn: 'রেওয়ামিল (Trial Balance)' },
    { key: 'profit-and-loss', en: 'Profit & Loss', bn: 'লাভ-ক্ষতি (P&L)' },
    { key: 'balance-sheet', en: 'Balance Sheet', bn: 'উদ্বৃত্তপত্র (Balance Sheet)' },
    { key: 'cash-flow', en: 'Cash Flow', bn: 'ক্যাশ ফ্লো' },
    { key: 'aging-receivables', en: 'AR Aging', bn: 'প্রাপ্য বকেয়া (AR)' },
    { key: 'aging-payables', en: 'AP Aging', bn: 'প্রদেয় বকেয়া (AP)' },
    { key: 'profitability', en: 'Order Profitability', bn: 'অর্ডার লাভজনকতা' },
    { key: 'wip-valuation', en: 'WIP & Inventory', bn: 'WIP ও ইনভেন্টরি' },
  ];

  const rows = Array.isArray(data?.rows)
    ? (data.rows as Array<Record<string, unknown>>)
    : Array.isArray(data?.items)
      ? (data.items as Array<Record<string, unknown>>)
      : Array.isArray(data?.parties)
        ? (data.parties as Array<Record<string, unknown>>)
        : [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-xl border border-slate-200 p-4">
        <div className="flex flex-wrap gap-1.5">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setReportKey(t.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                reportKey === t.key
                  ? 'bg-[#142B4A] text-white border-[#142B4A]'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {isBn ? t.bn : t.en}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300"
          />
          <span className="text-slate-400">→</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300"
          />
          <button
            type="button"
            onClick={() => void loadReport()}
            className="p-2 rounded-lg border border-slate-300 hover:bg-slate-50 cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => void handleExportCsv()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F28C28] text-white font-semibold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-xs text-slate-500">
          {isBn ? 'রিপোর্ট তৈরি হচ্ছে...' : 'Generating double-entry financial statement...'}
        </div>
      ) : !data ? (
        <ErpEmptyState
          title={isBn ? 'রিপোর্ট লোড করা যায়নি' : 'Report Unavailable'}
          description={
            isBn
              ? 'লাইভ MySQL ডাটাবেজ সংযোগ ছাড়া আর্থিক স্টেটমেন্ট প্রদর্শন করা সম্ভব নয়।'
              : 'Live MySQL data is required to generate audited financial statements.'
          }
        />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          {/* Summary Banner */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-[#F28C28]" />
              <h4 className="text-sm font-bold text-[#142B4A]">
                {tabs.find((t) => t.key === reportKey)?.[isBn ? 'bn' : 'en']}
              </h4>
            </div>
            {typeof data.isBalanced === 'boolean' ? (
              <span
                className={`inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded ${
                  data.isBalanced
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-rose-50 text-rose-700'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {data.isBalanced
                  ? isBn
                    ? 'ব্যালেন্সড (Dr = Cr)'
                    : 'Balanced (Dr = Cr)'
                  : isBn
                    ? 'অসামঞ্জস্য পাওয়া গেছে'
                    : 'Imbalance Detected'}
              </span>
            ) : null}
          </div>

          {/* Numeric KPI Totals extracted cleanly */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            {Object.entries(data)
              .filter(([, val]) => typeof val === 'number')
              .slice(0, 8)
              .map(([k, v]) => (
                <div key={k} className="rounded-lg bg-slate-50 border border-slate-200 p-3">
                  <div className="text-[11px] text-slate-500 capitalize">
                    {k.replace(/([A-Z])/g, ' $1')}
                  </div>
                  <div className="text-sm font-bold text-[#142B4A] tabular-nums mt-0.5">
                    {formatBdt(v as number)}
                  </div>
                </div>
              ))}
          </div>

          {/* Tabular breakdown if array rows exist */}
          {rows.length === 0 ? (
            <p className="text-xs text-slate-500">
              {isBn
                ? 'এই সময়কালে কোনো পোস্ট করা লেজার লাইন নেই (৳0.00)।'
                : 'No posted ledger lines in this period (৳0.00).'}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    {Object.keys(rows[0])
                      .slice(0, 7)
                      .map((col) => (
                        <th key={col} className="px-3 py-2 font-semibold capitalize">
                          {col.replace(/([A-Z])/g, ' $1')}
                        </th>
                      ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.slice(0, 100).map((r, i) => (
                    <tr key={i} className="hover:bg-slate-50/70">
                      {Object.keys(rows[0])
                        .slice(0, 7)
                        .map((col) => {
                          const val = r[col];
                          return (
                            <td key={col} className="px-3 py-2 tabular-nums">
                              {typeof val === 'number'
                                ? col.toLowerCase().includes('id') || col.toLowerCase().includes('count')
                                  ? val
                                  : formatBdt(val)
                                : String(val ?? '—')}
                            </td>
                          );
                        })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
