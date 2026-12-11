import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, ClipboardCheck, PauseCircle, Play, RefreshCw } from 'lucide-react';
import { ErpEmptyState } from '../../../components/admin/ErpPrimitives';
import { erpApi } from '../../../services/erpApi';
import type { ProductionJobListItem, ProductionScheduleItem } from '../../../types/erp';
import { PRODUCTION_STAGE_META, getJobStatusBadgeClass, getPriorityBadgeClass } from './ProductionHelpers';

interface ProductionStaffTabProps {
  isBn: boolean;
  userId: number;
  onOpenJobDetail: (jobId: number) => void;
}

export function ProductionStaffTab({ isBn, userId, onOpenJobDetail }: ProductionStaffTabProps) {
  const [myJobs, setMyJobs] = useState<ProductionJobListItem[]>([]);
  const [mySchedules, setMySchedules] = useState<ProductionScheduleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAssignedWork = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [jobsRes, calRes] = await Promise.all([
        erpApi.listProductionJobs({ assignedOnly: true, limit: 50 }),
        erpApi.listProductionCalendar({ staffId: userId }).catch(() => ({
          schedules: [],
          unscheduledQueue: [],
        })),
      ]);
      setMyJobs(jobsRes.items);
      setMySchedules(calRes.schedules);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load assigned work queue.');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void loadAssignedWork();
  }, [loadAssignedWork]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between bg-white rounded-xl border border-slate-200 p-4">
        <div>
          <h3 className="text-sm font-bold text-[#142B4A]">
            {isBn ? 'আমার প্রোডাকশন কাজের তালিকা' : 'Production Staff Workspace — My Assigned Queue'}
          </h3>
          <p className="text-xs text-slate-500">
            {isBn
              ? 'শুধুমাত্র আপনার জন্য নির্ধারিত জব কার্ড ও শিডিউল (ব্যয় বা মূল্য তথ্য ছাড়া)'
              : 'Task execution, artwork refs, output & wastage logging for assigned cards (zero financial cost exposure)'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAssignedWork()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-[#142B4A] cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{isBn ? 'রিফ্রেশ' : 'Refresh'}</span>
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
          {error}
        </div>
      )}

      {/* Assigned Schedule Slots */}
      {mySchedules.length > 0 && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-[#F7F8FA]">
            <h4 className="text-xs font-bold text-[#142B4A] uppercase tracking-wider">
              {isBn ? 'আমার নির্ধারিত শিডিউল' : 'My Assigned Schedule Slots'}
            </h4>
          </div>
          <div className="divide-y divide-slate-200">
            {mySchedules.map((s) => (
              <div key={s.id} className="p-3.5 text-xs flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-mono font-bold text-[#142B4A]">{s.jobCardNumber}</span> ·{' '}
                  <span>{s.productNameEn}</span>
                  <div className="text-[11px] text-slate-500">
                    {new Date(s.scheduledStart).toLocaleString()} →{' '}
                    {new Date(s.scheduledEnd).toLocaleString()} · Machine:{' '}
                    {s.machineName || 'Unassigned'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenJobDetail(s.productionJobId)}
                  className="px-3 py-1 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer"
                >
                  Open Card
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Assigned Job Cards */}
      {myJobs.length === 0 && !loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8">
          <ErpEmptyState
            title={isBn ? 'কোনো নির্ধারিত কাজ নেই' : 'No Production Cards Assigned to You'}
            description={
              isBn
                ? 'প্রোডাকশন ম্যানেজার কোনো জব কার্ড বা টাস্ক বরাদ্দ করলে এখানে প্রদর্শিত হবে।'
                : 'When a Production Manager assigns job cards or routing operations to your account, they will appear here.'
            }
          />
        </div>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {myJobs.map((job) => {
            const card = job.primaryJobCard;
            const stMeta = PRODUCTION_STAGE_META[card?.currentStageKey || 'pre_press'];
            return (
              <div
                key={job.id}
                className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-sm text-[#142B4A]">
                      {card?.jobCardNumber || job.jobNumber}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded border text-[10px] font-bold uppercase ${getPriorityBadgeClass(job.priority)}`}
                    >
                      {job.priority}
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-slate-800">
                    {isBn ? job.productNameBn : job.productNameEn}
                  </div>
                  <div className="text-xs text-slate-500">
                    {job.orderNumber} · Qty Target: <strong>{card?.quantityTarget ?? job.plannedQuantity}</strong>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <span className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${stMeta.badgeClass}`}>
                      {isBn ? stMeta.bn : stMeta.en}
                    </span>
                    <span className={`px-2 py-0.5 rounded border text-[11px] font-semibold uppercase ${getJobStatusBadgeClass(job.status)}`}>
                      {job.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  {card?.isOnHold && (
                    <div className="flex items-center gap-1 text-xs text-rose-700 font-semibold">
                      <PauseCircle className="w-3.5 h-3.5" />
                      <span>Held: {job.holdReason || 'Paused by supervisor'}</span>
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                  <span className="text-slate-600 tabular-nums">
                    Done: <strong>{card?.quantityCompleted ?? 0}</strong> · Packed:{' '}
                    <strong>{card?.quantityPackaged ?? 0}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenJobDetail(job.id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#F28C28] hover:bg-[#D97718] text-white font-semibold cursor-pointer"
                  >
                    {job.status === 'awaiting_qc' ? (
                      <ClipboardCheck className="w-3.5 h-3.5" />
                    ) : job.status === 'completed' ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <Play className="w-3.5 h-3.5" />
                    )}
                    <span>{isBn ? 'কাজ শুরু / আপডেট' : 'Work & Log'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
