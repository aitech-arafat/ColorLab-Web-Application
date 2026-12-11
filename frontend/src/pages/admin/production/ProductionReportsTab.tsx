import { ErpBarChart, ErpEmptyState } from '../../../components/admin/ErpPrimitives';
import type { ProductionOperationalReports } from '../../../types/erp';

interface ProductionReportsTabProps {
  isBn: boolean;
  reports: ProductionOperationalReports | null;
}

export function ProductionReportsTab({ isBn, reports }: ProductionReportsTabProps) {
  if (!reports) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8">
        <ErpEmptyState
          title={isBn ? 'রিপোর্ট ডাটা লোড হয়নি' : 'Operational Reports Unavailable'}
          description="Live production operational statistics will appear here once jobs, schedules, wastage, or QC records are logged."
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ErpBarChart
          title={isBn ? '১০ ধাপে চলমান জব কার্ড' : 'Job Cards Across 10 Production Stages'}
          subtitle={isBn ? 'ধাপ অনুযায়ী সক্রিয় জব কার্ডের সংখ্যা' : 'Live stage counts across the shop floor'}
          data={reports.stageDistribution.map((s) => ({
            label: isBn ? s.name_bn : s.name_en,
            value: Number(s.active_cards || 0),
          }))}
          emptyLabel="No job cards recorded yet."
          color="#142B4A"
        />

        <ErpBarChart
          title={isBn ? 'মেশিন লোড (মিনিট)' : 'Machine Scheduled Workload (Minutes)'}
          subtitle={isBn ? 'শিডিউলকৃত সময়ের মোট পরিমাণ' : 'Total active & completed scheduled duration'}
          data={reports.machineWorkload.map((m) => ({
            label: m.name,
            value: Number(m.scheduled_minutes || 0),
            secondaryLabel: `${m.scheduled_minutes}m (${m.scheduled_slots} slots)`,
          }))}
          emptyLabel="No machine schedule allocations yet."
          color="#F28C28"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 text-xs">
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
          <h3 className="text-sm font-bold text-[#142B4A]">
            {isBn ? 'স্ট্যাটাস ও সময়ানুবর্তিতা' : 'Status & On-Time Delivery Summary'}
          </h3>
          {reports.statusSummary.length === 0 ? (
            <p className="text-slate-500">No production jobs logged yet.</p>
          ) : (
            <div className="space-y-2">
              {reports.statusSummary.map((st) => (
                <div key={st.status} className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                  <span className="font-semibold uppercase text-slate-700">
                    {st.status.replace(/_/g, ' ')}
                  </span>
                  <span className="font-bold tabular-nums text-[#142B4A]">
                    {st.cnt}
                    {st.status === 'completed'
                      ? ` (On-time: ${st.completed_on_time} / Late: ${st.completed_late})`
                      : ''}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
          <h3 className="text-sm font-bold text-[#142B4A]">
            {isBn ? 'ওয়েস্টেজ বিশ্লেষণ' : 'Wastage Breakdown'}
          </h3>
          {reports.wastageSummary.length === 0 ? (
            <p className="text-slate-500">No wastage events recorded.</p>
          ) : (
            <div className="space-y-2">
              {reports.wastageSummary.map((w, idx) => (
                <div key={idx} className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                  <span className="text-slate-700 capitalize">
                    {w.wastage_type.replace(/_/g, ' ')} ({w.is_planned ? 'Planned' : 'Unplanned'})
                  </span>
                  <span className="font-bold tabular-nums text-[#142B4A]">
                    {w.total_qty} ({w.entry_count} logs)
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
          <h3 className="text-sm font-bold text-[#142B4A]">
            {isBn ? 'কিউসি ত্রুটি ও রিওয়ার্ক' : 'Quality Defects & Rework Summary'}
          </h3>
          {reports.defectSummary.length === 0 && reports.reworkSummary.length === 0 ? (
            <p className="text-slate-500">No QC defects or rework records logged.</p>
          ) : (
            <div className="space-y-2">
              {reports.defectSummary.map((d, idx) => (
                <div key={idx} className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                  <span className="text-slate-700">
                    {d.defect_category} · <span className="uppercase font-semibold">{d.severity}</span> ({d.status})
                  </span>
                  <span className="font-bold tabular-nums text-[#142B4A]">
                    {d.defect_count} ({d.affected_qty} qty)
                  </span>
                </div>
              ))}
              {reports.reworkSummary.map((rw, idx) => (
                <div key={`rw-${idx}`} className="flex items-center justify-between text-amber-800 pt-1">
                  <span>Rework ({rw.status})</span>
                  <span className="font-bold tabular-nums">
                    {rw.cnt} ({rw.total_qty} qty)
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
