import { useEffect, useState } from 'react';
import { AlertOctagon, BarChart3, Download, RotateCcw } from 'lucide-react';
import { useLanguage } from '../../../app/LanguageContext';
import { KpiMetricCard, formatBdt } from '../../../components/admin/ErpPrimitives';
import { deliveryApi } from '../../../services/deliveryApi';
import type {
  DeliveryReportsPayload,
  IncidentRecord,
  ReturnRecord,
} from '../../../types/delivery';

export function DeliveryReturnsReportsPanel() {
  const { language } = useLanguage();
  const isBn = language === 'bn';

  const [returns, setReturns] = useState<ReturnRecord[]>([]);
  const [incidents, setIncidents] = useState<IncidentRecord[]>([]);
  const [reports, setReports] = useState<DeliveryReportsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [ret, inc, rep] = await Promise.all([
        deliveryApi.listReturns().catch(() => ({ items: [] })),
        deliveryApi.listIncidents().catch(() => ({ items: [] })),
        deliveryApi.getReports().catch(() => null),
      ]);
      setReturns(ret.items);
      setIncidents(inc.items);
      setReports(rep);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load reports and returns.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleExportCsv = async () => {
    try {
      const csv = await deliveryApi.exportCsv();
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'colorlab-shipments.csv';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'CSV export failed.');
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-xs text-slate-500">
        {isBn ? 'রিপোর্ট ও রিটার্ন লোড হচ্ছে...' : 'Loading returns and analytics...'}
      </div>
    );
  }

  const m = reports?.metrics;

  return (
    <div className="space-y-6 text-xs">
      {error ? (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-rose-800">
          {error}
        </div>
      ) : null}

      {/* Performance Metrics with explicit denominators */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-bold text-sm text-[#142B4A]">
            <BarChart3 className="w-4 h-4 text-[#F28C28]" />
            <span>{isBn ? 'ডেলিভারি পারফরম্যান্স রিপোর্ট' : 'Delivery Performance Metrics'}</span>
          </div>
          <button
            type="button"
            onClick={() => void handleExportCsv()}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isBn ? 'CSV এক্সপোর্ট' : 'Export Safe CSV'}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <KpiMetricCard
            label={isBn ? 'অন-টাইম ডেলিভারি রেট' : 'On-Time Delivery Rate'}
            value={
              m?.onTimeRatePercent !== null && m?.onTimeRatePercent !== undefined
                ? `${m.onTimeRatePercent.toFixed(1)}%`
                : 'N/A'
            }
            sublabel={`${m?.onTimeDeliveredCount ?? 0} / ${m?.onTimeEligibleCount ?? 0} eligible`}
          />
          <KpiMetricCard
            label={isBn ? 'প্রথম চেষ্টায় সফলতা' : 'First-Attempt Success'}
            value={
              m?.firstAttemptSuccessRatePercent !== null &&
              m?.firstAttemptSuccessRatePercent !== undefined
                ? `${m.firstAttemptSuccessRatePercent.toFixed(1)}%`
                : 'N/A'
            }
            sublabel={`${m?.firstAttemptSuccessCount ?? 0} / ${m?.deliveredCount ?? 0} delivered`}
          />
          <KpiMetricCard
            label={isBn ? 'রিটার্ন / RTO হার' : 'Return / RTO Rate'}
            value={
              m?.returnRatePercent !== null && m?.returnRatePercent !== undefined
                ? `${m.returnRatePercent.toFixed(1)}%`
                : 'N/A'
            }
            sublabel={`${m?.returnedCount ?? 0} / ${m?.totalShipments ?? 0} shipments`}
          />
          <KpiMetricCard
            label={isBn ? 'মোট সম্পন্ন ডেলিভারি' : 'Completed Shipments'}
            value={m?.deliveredCount ?? 0}
            sublabel={`${m?.failedCount ?? 0} failed`}
          />
        </div>

        {reports?.financialSummary ? (
          <div className="bg-white rounded-xl border border-slate-200 p-4 grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div>
              <div className="text-slate-500">Charged to Customers</div>
              <div className="font-bold text-[#142B4A] tabular-nums">
                {formatBdt(reports.financialSummary.totalChargedToCustomers)}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Actual Courier Cost</div>
              <div className="font-bold text-[#142B4A] tabular-nums">
                {formatBdt(reports.financialSummary.totalActualCourierCost)}
              </div>
            </div>
            <div>
              <div className="text-slate-500">COD Collected</div>
              <div className="font-bold text-[#142B4A] tabular-nums">
                {formatBdt(reports.financialSummary.totalCodCollected)}
              </div>
            </div>
            <div>
              <div className="text-slate-500">COD Settled</div>
              <div className="font-bold text-emerald-700 tabular-nums">
                {formatBdt(reports.financialSummary.totalCodSettled)}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Outstanding COD</div>
              <div className="font-bold text-amber-800 tabular-nums">
                {formatBdt(reports.financialSummary.outstandingCod)}
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {/* Returns & Incidents */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center gap-2 font-bold text-sm text-[#142B4A] bg-[#F7F8FA]">
            <RotateCcw className="w-4 h-4 text-[#F28C28]" />
            <span>{isBn ? 'রিটার্ন / RTO তালিকা' : 'Returns & RTO'}</span>
          </div>
          {returns.length === 0 ? (
            <div className="p-8 text-center text-slate-500">
              {isBn ? 'কোনো রিটার্ন রেকর্ড নেই।' : 'No return records.'}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {returns.map((r) => (
                <div key={r.id} className="px-5 py-3 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#142B4A] tabular-nums">
                      {r.return_number}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-[11px] font-semibold">
                      {r.status}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600">{r.reason_description}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center gap-2 font-bold text-sm text-[#142B4A] bg-[#F7F8FA]">
            <AlertOctagon className="w-4 h-4 text-[#F28C28]" />
            <span>{isBn ? 'ক্ষতি ও ডেলিভারি ইনসিডেন্ট' : 'Shipment Incidents'}</span>
          </div>
          {incidents.length === 0 ? (
            <div className="p-8 text-center text-slate-500">
              {isBn ? 'কোনো ইনসিডেন্ট রিপোর্ট নেই।' : 'No incidents reported.'}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {incidents.map((inc) => (
                <div key={inc.id} className="px-5 py-3 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#142B4A] tabular-nums">
                      {inc.incident_number}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-800 border border-rose-200 text-[11px] font-semibold">
                      {inc.investigation_status}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600">{inc.description}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
