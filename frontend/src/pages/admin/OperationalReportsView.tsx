import { useCallback, useEffect, useState } from 'react';
import { BarChart3, Download, Info, RefreshCw } from 'lucide-react';
import { useLanguage } from '../../app/LanguageContext';
import { ErpBarChart, ErpStatusBadge, formatBdt } from '../../components/admin/ErpPrimitives';
import { erpApi } from '../../services/erpApi';
import type { DashboardDatePreset, OperationalReportsData } from '../../types/erp';

export function OperationalReportsView() {
  const { language } = useLanguage();
  const isBn = language === 'bn';

  const [preset, setPreset] = useState<DashboardDatePreset>('last_30_days');
  const [data, setData] = useState<OperationalReportsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await erpApi.getOperationalReports({ preset });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load operational reports.');
    } finally {
      setLoading(false);
    }
  }, [preset]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <BarChart3 className="w-5 h-5 text-[#F28C28]" />
          <div>
            <h2 className="text-lg font-bold text-[#142B4A]">
              {isBn ? 'অপারেশনাল রিপোর্ট ও কাস্টমার বিশ্লেষণ' : 'Operational Reports & Analytics'}
            </h2>
            <p className="text-xs text-slate-500">
              {data ? `${data.range.startDateDhaka} → ${data.range.endDateDhaka} (Asia/Dhaka)` : 'Asia/Dhaka'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(['last_7_days', 'last_30_days', 'this_month', 'this_year'] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPreset(p)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                preset === p ? 'bg-[#142B4A] text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              {p.replace(/_/g, ' ')}
            </button>
          ))}
          <a
            href="/api/v1/admin/customers/export"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F28C28] text-white text-xs font-semibold"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isBn ? 'কাস্টমার CSV এক্সপোর্ট' : 'Export Customers CSV'}</span>
          </a>
          <button
            type="button"
            onClick={() => void load()}
            className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer"
            aria-label="Refresh reports"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error ? (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-4 py-3 text-sm">
          {error}
        </div>
      ) : null}

      {data ? (
        <>
          <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
            <Info className="w-4 h-4 text-[#F28C28] shrink-0 mt-0.5" />
            <p className="text-xs text-slate-700 leading-relaxed">
              {data.reservedFinancialStatementsNoteEn}
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <ErpBarChart
              title={isBn ? 'স্ট্যাটাস অনুযায়ী অর্ডার বণ্টন' : 'Orders by Status'}
              data={data.orderStatusSummary.map((o) => ({
                label: isBn ? o.nameBn : o.nameEn,
                value: o.count,
                secondaryLabel: String(o.count),
              }))}
              emptyLabel={isBn ? 'কোনো অর্ডার ডাটা নেই।' : 'No orders recorded in this period.'}
            />
            <ErpBarChart
              title={isBn ? 'গ্রুপ অনুযায়ী কাস্টমার সংখ্যা' : 'Customer Group Performance'}
              data={data.customerGroupPerformance.map((g) => ({
                label: isBn ? g.nameBn : g.nameEn,
                value: g.customerCount,
                secondaryLabel:
                  g.orderValue !== null
                    ? `${g.customerCount} (${g.orderCount} orders · ${formatBdt(g.orderValue)})`
                    : `${g.customerCount} (${g.orderCount} orders)`,
              }))}
              emptyLabel={isBn ? 'কোনো গ্রুপ ডাটা নেই।' : 'No customer groups with activity yet.'}
              color="#F28C28"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#142B4A]">
                {isBn ? 'কাস্টমার অর্ডার ফ্রিকোয়েন্সি' : 'Customer Order Frequency'}
              </h3>
              <div className="space-y-2 text-xs">
                {data.customerOrderFrequency.map((f) => (
                  <div key={f.bucket} className="flex items-center justify-between">
                    <span className="text-slate-600">{isBn ? f.labelBn : f.labelEn}</span>
                    <span className="font-bold tabular-nums text-[#142B4A]">{f.count}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#142B4A]">
                {isBn ? 'কোটেশন অবস্থা' : 'Quotations by Status'}
              </h3>
              <div className="space-y-2">
                {data.quotationStatusSummary.map((q) => (
                  <div key={q.status} className="flex items-center justify-between text-xs">
                    <ErpStatusBadge status={q.status} />
                    <span className="font-bold tabular-nums text-[#142B4A]">{q.count}</span>
                  </div>
                ))}
                {data.quotationStatusSummary.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    {isBn ? 'এই সময়ে কোনো কোটেশন নেই।' : 'No quotations in range.'}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#142B4A]">
                {isBn ? 'সিআরএম ফলো-আপ ও ডিজাইনার ওয়ার্কলোড' : 'CRM Follow-ups & Workload'}
              </h3>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isBn ? 'অপেক্ষমাণ ফলো-আপ' : 'Pending Follow-ups'}</span>
                  <span className="font-bold tabular-nums">{data.followUpSummary.pending}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">{isBn ? 'সম্পন্ন ফলো-আপ' : 'Completed in Range'}</span>
                  <span className="font-bold tabular-nums text-emerald-700">
                    {data.followUpSummary.completedInRange}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">{isBn ? 'বিলম্বিত ফলো-আপ' : 'Overdue Follow-ups'}</span>
                  <span className="font-bold tabular-nums text-rose-700">
                    {data.followUpSummary.overdueCurrent}
                  </span>
                </div>
              </div>
              {data.artworkWorkloadSummary.length > 0 ? (
                <div className="pt-2 border-t border-slate-100 space-y-1.5">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase">
                    {isBn ? 'ডিজাইনার সক্রিয় কাজ' : 'Active Designer Queue'}
                  </div>
                  {data.artworkWorkloadSummary.slice(0, 4).map((w, idx) => (
                    <div key={`${w.designerId ?? 'unassigned'}-${idx}`} className="flex justify-between text-xs">
                      <span className="text-slate-700 truncate">{w.designerName}</span>
                      <span className="font-semibold tabular-nums">{w.activeCount}</span>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          </div>

          {data.productOrderSummary.length > 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#142B4A]">
                {isBn ? 'জনপ্রিয় প্রিন্টিং পণ্য' : 'Top Printing Products in Period'}
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="text-left py-2 font-medium">{isBn ? 'পণ্য' : 'Product'}</th>
                      <th className="text-right py-2 font-medium">{isBn ? 'অর্ডার' : 'Orders'}</th>
                      <th className="text-right py-2 font-medium">{isBn ? 'মোট ইউনিট' : 'Units'}</th>
                      {data.canFinancial ? (
                        <th className="text-right py-2 font-medium">{isBn ? 'অর্ডার মূল্য' : 'Order Value'}</th>
                      ) : null}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.productOrderSummary.map((p, idx) => (
                      <tr key={`${p.productId ?? 'custom'}-${idx}`}>
                        <td className="py-2 font-medium text-[#142B4A]">
                          {isBn ? p.nameBn : p.nameEn}
                        </td>
                        <td className="py-2 text-right tabular-nums">{p.orderCount}</td>
                        <td className="py-2 text-right tabular-nums">{p.totalUnits}</td>
                        {data.canFinancial ? (
                          <td className="py-2 text-right font-semibold tabular-nums">
                            {formatBdt(p.orderValue)}
                          </td>
                        ) : null}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
