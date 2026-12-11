import { useState } from 'react';
import { ArrowRight, PauseCircle } from 'lucide-react';
import { erpApi } from '../../../services/erpApi';
import type { ProductionJobListItem, ProductionStageKey } from '../../../types/erp';
import {
  ORDERED_STAGE_KEYS,
  PRODUCTION_STAGE_META,
  getPriorityBadgeClass,
} from './ProductionHelpers';

interface ProductionKanbanTabProps {
  isBn: boolean;
  canTransition: boolean;
  jobs: ProductionJobListItem[];
  onOpenJobDetail: (jobId: number) => void;
  onRefresh: () => Promise<void>;
}

export function ProductionKanbanTab({
  isBn,
  canTransition,
  jobs,
  onOpenJobDetail,
  onRefresh,
}: ProductionKanbanTabProps) {
  const [busyCardId, setBusyCardId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleAdvance = async (job: ProductionJobListItem, toStageKey: ProductionStageKey) => {
    if (!job.primaryJobCard) return;
    setBusyCardId(job.primaryJobCard.id);
    setError(null);
    try {
      await erpApi.transitionProductionStage(job.primaryJobCard.id, {
        toStageKey,
        notes: `Moved to ${toStageKey} via Kanban board`,
        isCustomerVisible: true,
      });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to transition job stage.');
    } finally {
      setBusyCardId(null);
    }
  };

  return (
    <div className="space-y-4">
      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
          {error}
        </div>
      )}

      <div className="flex items-center justify-between text-xs text-slate-600">
        <span>
          {isBn
            ? '১০-ধাপের প্রোডাকশন ক্যানবান বোর্ড — কোনো কাল্পনিক কার্ড দেখানো হয়নি'
            : '10-Stage Commercial Printing Workflow Kanban — strictly backed by live job cards'}
        </span>
      </div>

      <div className="flex gap-4 overflow-x-auto pb-4">
        {ORDERED_STAGE_KEYS.map((stageKey, stageIdx) => {
          const meta = PRODUCTION_STAGE_META[stageKey];
          const stageJobs = jobs.filter(
            (j) => (j.primaryJobCard?.currentStageKey || 'pre_press') === stageKey && j.status !== 'cancelled',
          );
          const nextStageKey =
            stageIdx < ORDERED_STAGE_KEYS.length - 1 ? ORDERED_STAGE_KEYS[stageIdx + 1] : null;

          return (
            <div
              key={stageKey}
              className="w-72 shrink-0 bg-slate-50 rounded-xl border border-slate-200 flex flex-col max-h-[72vh]"
            >
              <div className="p-3 border-b border-slate-200 bg-white rounded-t-xl flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-[#142B4A]">
                    {stageIdx + 1}. {isBn ? meta.bn : meta.en}
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded bg-slate-100 text-[#142B4A] text-[11px] font-bold tabular-nums">
                  {stageJobs.length}
                </span>
              </div>

              <div className="p-2.5 space-y-2.5 overflow-y-auto flex-1">
                {stageJobs.length === 0 ? (
                  <div className="p-4 text-center text-[11px] text-slate-400">
                    {isBn ? 'কোনো জব কার্ড নেই' : 'No active cards'}
                  </div>
                ) : (
                  stageJobs.map((job) => {
                    const card = job.primaryJobCard;
                    return (
                      <div
                        key={job.id}
                        className="bg-white rounded-lg border border-slate-200 p-3 space-y-2 shadow-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => onOpenJobDetail(job.id)}
                            className="font-mono text-xs font-bold text-[#142B4A] hover:text-[#F28C28] cursor-pointer text-left"
                          >
                            {card?.jobCardNumber || job.jobNumber}
                          </button>
                          <span
                            className={`px-1.5 py-0.5 rounded border text-[10px] font-bold uppercase ${getPriorityBadgeClass(job.priority)}`}
                          >
                            {job.priority}
                          </span>
                        </div>

                        <div className="text-xs font-semibold text-slate-800 line-clamp-2">
                          {isBn ? job.productNameBn : job.productNameEn}
                        </div>

                        <div className="text-[11px] text-slate-500">
                          {job.orderNumber} · {job.customerName}
                        </div>

                        {card?.isOnHold && (
                          <div className="flex items-center gap-1 text-[11px] text-rose-700 font-semibold">
                            <PauseCircle className="w-3.5 h-3.5" />
                            <span>{job.holdReasonCode || 'On Hold'}</span>
                          </div>
                        )}

                        <div className="flex items-center justify-between text-[11px] text-slate-600 pt-1 border-t border-slate-100 tabular-nums">
                          <span>
                            {card?.quantityCompleted ?? 0} / {card?.quantityTarget ?? job.plannedQuantity}
                          </span>
                          <span>{card?.assignedStaffName || 'Unassigned'}</span>
                        </div>

                        {canTransition && nextStageKey && card && !card.isOnHold && (
                          <button
                            type="button"
                            disabled={busyCardId === card.id}
                            onClick={() => void handleAdvance(job, nextStageKey)}
                            className="w-full inline-flex items-center justify-center gap-1 py-1.5 rounded bg-[#142B4A]/5 hover:bg-[#142B4A] hover:text-white text-[#142B4A] text-[11px] font-semibold transition-colors cursor-pointer"
                          >
                            <span>
                              {busyCardId === card.id
                                ? '...'
                                : isBn
                                  ? `পরবর্তী: ${PRODUCTION_STAGE_META[nextStageKey].bn}`
                                  : `Advance → ${PRODUCTION_STAGE_META[nextStageKey].en}`}
                            </span>
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
