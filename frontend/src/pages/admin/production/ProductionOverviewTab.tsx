import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Cpu,
  Layers,
  PauseCircle,
  Plus,
  Search,
} from 'lucide-react';
import { ErpEmptyState, KpiMetricCard } from '../../../components/admin/ErpPrimitives';
import type {
  ProductionAwaitingOrderItem,
  ProductionDashboardPayload,
  ProductionJobListItem,
} from '../../../types/erp';
import {
  ORDERED_STAGE_KEYS,
  PRODUCTION_STAGE_META,
  getJobStatusBadgeClass,
  getPriorityBadgeClass,
} from './ProductionHelpers';

interface ProductionOverviewTabProps {
  isBn: boolean;
  canCreate: boolean;
  dashboard: ProductionDashboardPayload;
  jobs: ProductionJobListItem[];
  totalJobs: number;
  statusFilter: string;
  stageFilter: string;
  priorityFilter: string;
  searchQuery: string;
  onStatusFilterChange: (val: string) => void;
  onStageFilterChange: (val: string) => void;
  onPriorityFilterChange: (val: string) => void;
  onSearchQueryChange: (val: string) => void;
  onOpenCreateJob: (order: ProductionAwaitingOrderItem | null) => void;
  onOpenJobDetail: (jobId: number) => void;
}

export function ProductionOverviewTab({
  isBn,
  canCreate,
  dashboard,
  jobs,
  totalJobs,
  statusFilter,
  stageFilter,
  priorityFilter,
  searchQuery,
  onStatusFilterChange,
  onStageFilterChange,
  onPriorityFilterChange,
  onSearchQueryChange,
  onOpenCreateJob,
  onOpenJobDetail,
}: ProductionOverviewTabProps) {
  const { summary, eligibleOrders } = dashboard;

  return (
    <div className="space-y-6">
      {/* Live Operational KPIs (Zero Fake Totals & Zero Cost Exposure) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiMetricCard
          label={isBn ? 'চলমান প্রোডাকশন জব' : 'In Progress & Released'}
          value={summary.inProgressJobs + summary.queuedJobs}
          sublabel={
            isBn
              ? `মোট জব: ${summary.totalJobs} · ড্রাফট: ${summary.draftPlanJobs}`
              : `Total tracked: ${summary.totalJobs} · Draft plans: ${summary.draftPlanJobs}`
          }
          icon={Layers}
        />
        <KpiMetricCard
          label={isBn ? 'স্থগিত / রিওয়ার্ক / বিলম্বিত' : 'On Hold / Overdue / Rework'}
          value={summary.onHoldJobs + summary.reworkJobs}
          sublabel={
            isBn
              ? `নির্ধারিত সময় অতিক্রান্ত: ${summary.overdueJobs} · জরুরি: ${summary.urgentJobs}`
              : `Overdue: ${summary.overdueJobs} · Urgent active: ${summary.urgentJobs}`
          }
          icon={PauseCircle}
        />
        <KpiMetricCard
          label={isBn ? 'কিউসি ও ডেলিভারি প্রস্তুত' : 'Awaiting QC & Handover Ready'}
          value={summary.awaitingQcJobs}
          sublabel={
            isBn
              ? `সমাপ্ত: ${summary.completedJobs} · হ্যান্ডওভার রেডি: ${summary.handoverReadyJobs}`
              : `Completed: ${summary.completedJobs} · Handover ready: ${summary.handoverReadyJobs}`
          }
          icon={ClipboardCheck}
        />
        <KpiMetricCard
          label={isBn ? 'মেশিন অবস্থা ও ওয়েস্টেজ' : 'Machines & Wastage'}
          value={`${summary.machinesOperational}/${summary.machinesTotal}`}
          sublabel={
            isBn
              ? `অচল মেশিন: ${summary.machinesUnavailable} · অপচয় এন্ট্রি: ${summary.wastageEntries}`
              : `Down/Maint: ${summary.machinesUnavailable} · Wastage units: ${summary.totalWastedUnits}`
          }
          icon={Cpu}
        />
      </div>

      {/* Orders Awaiting Production Planning / Release */}
      {canCreate && eligibleOrders.length > 0 && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-[#F7F8FA]">
            <div>
              <h3 className="text-sm font-bold text-[#142B4A]">
                {isBn
                  ? `প্রোডাকশন জব কার্ডের অপেক্ষায় থাকা অর্ডার (${eligibleOrders.length})`
                  : `Orders Ready / Awaiting Production Job Creation (${eligibleOrders.length})`}
              </h3>
              <p className="text-xs text-slate-500">
                {isBn
                  ? 'আর্টওয়ার্ক ও অগ্রিম পেমেন্ট গেট যাচাই করে জব কার্ড তৈরি করুন'
                  : 'Verified against Order Confirmation, Phase 08 Artwork Readiness, and Advance Payment Policy'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenCreateJob(null)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#142B4A] hover:bg-[#1E3B63] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isBn ? 'কাস্টম অর্ডার থেকে জব' : 'Plan Custom Order ID'}</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Order #</th>
                  <th className="px-4 py-2.5 font-semibold">Customer</th>
                  <th className="px-4 py-2.5 font-semibold">Status & Artwork</th>
                  <th className="px-4 py-2.5 font-semibold">Eligibility Gate</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {eligibleOrders.slice(0, 10).map((ord) => (
                  <tr key={ord.orderId} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono font-bold text-[#142B4A]">
                      {ord.orderNumber}
                      {ord.existingJobCount > 0 && (
                        <span className="ml-1.5 px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-sans text-[10px]">
                          {ord.existingJobCount} job(s)
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      <div className="font-medium">{ord.customerName}</div>
                      <div className="text-[11px] text-slate-500">
                        {ord.itemCount} item(s) · Due: {ord.expectedDeliveryDate || 'TBD'}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-700 uppercase">
                        {ord.statusKey.replace(/_/g, ' ')}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Artwork: {ord.artworkStatusContract.replace(/_/g, ' ')} · Pay:{' '}
                        {ord.paymentStatus}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {ord.eligibility.canReleaseExecution ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border bg-emerald-50 text-emerald-800 border-emerald-200 font-semibold">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Release Ready
                        </span>
                      ) : ord.eligibility.canPlanDraft ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border bg-amber-50 text-amber-800 border-amber-200 font-semibold">
                          <Clock className="w-3.5 h-3.5" /> Draft Plan Only
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border bg-rose-50 text-rose-800 border-rose-200 font-semibold">
                          <AlertTriangle className="w-3.5 h-3.5" /> Blocked
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        disabled={!ord.eligibility.canPlanDraft}
                        onClick={() => onOpenCreateJob(ord)}
                        className="px-3 py-1.5 rounded-lg bg-[#F28C28] hover:bg-[#D97718] disabled:bg-slate-200 disabled:text-slate-500 text-white font-semibold cursor-pointer"
                      >
                        {ord.eligibility.canReleaseExecution
                          ? isBn
                            ? 'জব রিলিজ করুন'
                            : 'Create & Release'
                          : isBn
                            ? 'ড্রাফট জব কার্ড'
                            : 'Plan Draft Card'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Jobs Directory & Filter Bar */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-200 grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchQueryChange(e.target.value)}
              placeholder={
                isBn
                  ? 'জব নম্বর, জব কার্ড, অর্ডার বা পণ্য খুঁজুন...'
                  : 'Search job #, job card #, order #, product, customer...'
              }
              aria-label="Search production jobs"
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-300 text-xs"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => onStatusFilterChange(e.target.value)}
            aria-label="Filter by job status"
            className="h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
          >
            <option value="">All Job Statuses</option>
            <option value="draft_plan">Draft Plan</option>
            <option value="queued">Queued</option>
            <option value="released">Released</option>
            <option value="in_progress">In Progress</option>
            <option value="on_hold">On Hold</option>
            <option value="awaiting_qc">Awaiting QC</option>
            <option value="rework_required">Rework Required</option>
            <option value="completed">Completed</option>
          </select>
          <select
            value={stageFilter}
            onChange={(e) => onStageFilterChange(e.target.value)}
            aria-label="Filter by production stage"
            className="h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
          >
            <option value="">All 10 Stages</option>
            {ORDERED_STAGE_KEYS.map((sk) => (
              <option key={sk} value={sk}>
                {isBn ? PRODUCTION_STAGE_META[sk].bn : PRODUCTION_STAGE_META[sk].en}
              </option>
            ))}
          </select>
          <select
            value={priorityFilter}
            onChange={(e) => onPriorityFilterChange(e.target.value)}
            aria-label="Filter by priority"
            className="h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
          >
            <option value="">All Priorities</option>
            <option value="urgent">Urgent</option>
            <option value="high">High</option>
            <option value="scheduled">Scheduled</option>
            <option value="normal">Normal</option>
          </select>
        </div>

        {jobs.length === 0 ? (
          <div className="p-8">
            <ErpEmptyState
              title={isBn ? 'কোনো প্রোডাকশন জব পাওয়া যায়নি' : 'No Production Jobs Found'}
              description={
                isBn
                  ? 'উপরের যোগ্য অর্ডার তালিকা থেকে নতুন জব কার্ড তৈরি করুন বা ফিল্টার পরিবর্তন করুন।'
                  : 'No live production jobs match the current filters. Create a job card from an eligible confirmed order.'
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Job / Card #</th>
                  <th className="px-4 py-2.5 font-semibold">Order & Product</th>
                  <th className="px-4 py-2.5 font-semibold">Stage & Operator</th>
                  <th className="px-4 py-2.5 font-semibold">Progress Qty</th>
                  <th className="px-4 py-2.5 font-semibold">Priority & Status</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Workspace</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {jobs.map((job) => {
                  const card = job.primaryJobCard;
                  const stageKey = card?.currentStageKey || 'pre_press';
                  const stageMeta = PRODUCTION_STAGE_META[stageKey];
                  return (
                    <tr key={job.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <div className="font-mono font-bold text-[#142B4A]">
                          {card?.jobCardNumber || job.jobNumber}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {job.jobNumber} · {job.jobType.replace(/_/g, ' ')}
                          {card ? ` · v${card.activeVersionNumber}` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#142B4A]">
                          {isBn ? job.productNameBn : job.productNameEn}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {job.orderNumber} · {job.customerName}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block px-2 py-0.5 rounded border text-[11px] font-semibold ${stageMeta.badgeClass}`}
                        >
                          {isBn ? stageMeta.bn : stageMeta.en}
                        </span>
                        <div className="text-[11px] text-slate-500 mt-1">
                          {card?.assignedStaffName || 'Unassigned'}
                        </div>
                      </td>
                      <td className="px-4 py-3 tabular-nums">
                        <div className="font-bold text-[#142B4A]">
                          {card?.quantityCompleted ?? 0} / {card?.quantityTarget ?? job.plannedQuantity}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Packed: {card?.quantityPackaged ?? 0} · Wasted: {card?.quantityWasted ?? 0}
                        </div>
                      </td>
                      <td className="px-4 py-3 space-y-1">
                        <div>
                          <span
                            className={`inline-block px-2 py-0.5 rounded border text-[10px] font-bold uppercase ${getPriorityBadgeClass(job.priority)}`}
                          >
                            {job.priority}
                          </span>
                        </div>
                        <div>
                          <span
                            className={`inline-block px-2 py-0.5 rounded border text-[10px] font-semibold uppercase ${getJobStatusBadgeClass(job.status)}`}
                          >
                            {job.status.replace(/_/g, ' ')}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onOpenJobDetail(job.id)}
                          className="px-3 py-1.5 rounded-lg bg-[#142B4A] hover:bg-[#1E3B63] text-white font-semibold cursor-pointer"
                        >
                          {isBn ? 'জব কার্ড খুলুন' : 'Open Card'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="px-4 py-2.5 border-t border-slate-200 bg-slate-50 text-[11px] text-slate-500">
          {isBn
            ? `মোট প্রদর্শিত জব: ${jobs.length} (মোট ${totalJobs})`
            : `Showing ${jobs.length} of ${totalJobs} production job(s)`}
        </div>
      </div>
    </div>
  );
}
