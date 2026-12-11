import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import { erpApi } from '../../../services/erpApi';
import type {
  ProductionAwaitingOrderItem,
  ProductionEligibilityResult,
  ProductionJobDetailData,
  ProductionJobType,
  ProductionPriority,
  ProductionRoutingTemplateItem,
  ProductionStageKey,
} from '../../../types/erp';

export const PRODUCTION_STAGE_META: Record<
  ProductionStageKey,
  { en: string; bn: string; badgeClass: string }
> = {
  pre_press: {
    en: 'Pre-Press',
    bn: 'প্রি-প্রেস',
    badgeClass: 'bg-slate-100 text-slate-800 border-slate-300',
  },
  design_approval: {
    en: 'Design Check',
    bn: 'ডিজাইন যাচাই',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  },
  plate_setup: {
    en: 'Plate / Setup',
    bn: 'প্লেট ও সেটআপ',
    badgeClass: 'bg-violet-50 text-violet-800 border-violet-200',
  },
  printing: {
    en: 'Printing',
    bn: 'প্রিন্টিং',
    badgeClass: 'bg-sky-50 text-[#142B4A] border-sky-200',
  },
  cutting: {
    en: 'Cutting',
    bn: 'কাটিং',
    badgeClass: 'bg-cyan-50 text-cyan-800 border-cyan-200',
  },
  lamination: {
    en: 'Lamination',
    bn: 'ল্যামিনেশন',
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
  },
  binding_finishing: {
    en: 'Binding & Finish',
    bn: 'বাইন্ডিং ও ফিনিশিং',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  quality_check: {
    en: 'Quality Check',
    bn: 'কোয়ালিটি চেক',
    badgeClass: 'bg-orange-50 text-orange-800 border-orange-200',
  },
  packaging: {
    en: 'Packaging',
    bn: 'প্যাকেজিং',
    badgeClass: 'bg-lime-50 text-lime-800 border-lime-200',
  },
  ready_for_dispatch: {
    en: 'Ready Dispatch',
    bn: 'ডেলিভারির জন্য প্রস্তুত',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
};

export const ORDERED_STAGE_KEYS: ProductionStageKey[] = [
  'pre_press',
  'design_approval',
  'plate_setup',
  'printing',
  'cutting',
  'lamination',
  'binding_finishing',
  'quality_check',
  'packaging',
  'ready_for_dispatch',
];

export function getJobStatusBadgeClass(status: string): string {
  switch (status) {
    case 'completed':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'in_progress':
    case 'released':
      return 'bg-sky-50 text-[#142B4A] border-sky-200';
    case 'on_hold':
    case 'rework_required':
    case 'cancelled':
      return 'bg-rose-50 text-rose-800 border-rose-200';
    case 'awaiting_qc':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}

export function getPriorityBadgeClass(priority: string): string {
  switch (priority) {
    case 'urgent':
      return 'bg-red-600 text-white border-red-700';
    case 'high':
      return 'bg-[#F28C28] text-white border-[#D97718]';
    case 'scheduled':
      return 'bg-indigo-50 text-indigo-800 border-indigo-200';
    case 'on_hold':
      return 'bg-slate-200 text-slate-800 border-slate-300';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}

export function ProductionEligibilityBanner({
  eligibility,
  isBn,
}: {
  eligibility: ProductionEligibilityResult;
  isBn: boolean;
}) {
  return (
    <div
      className={`rounded-lg border p-3 text-xs space-y-2 ${
        eligibility.canReleaseExecution
          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
          : eligibility.canPlanDraft
            ? 'bg-amber-50 border-amber-200 text-amber-900'
            : 'bg-rose-50 border-rose-200 text-rose-900'
      }`}
    >
      <div className="flex items-center justify-between gap-2 font-semibold">
        <span className="flex items-center gap-1.5">
          {eligibility.canReleaseExecution ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-amber-600" />
          )}
          <span>
            {eligibility.canReleaseExecution
              ? isBn
                ? 'প্রোডাকশন রিলিজের জন্য সম্পূর্ণ প্রস্তুত'
                : 'Cleared for Production Release'
              : eligibility.canPlanDraft
                ? isBn
                  ? 'শুধুমাত্র ড্রাফট প্ল্যানের জন্য অনুমোদিত'
                  : 'Eligible for Draft Planning Only (Blockers Pending)'
                : isBn
                  ? 'প্রোডাকশন অনুমোদন বন্ধ রয়েছে'
                  : 'Blocked from Production Planning & Release'}
          </span>
        </span>
      </div>
      {eligibility.blockers.length > 0 && (
        <ul className="list-disc pl-5 space-y-1">
          {eligibility.blockers.map((b, idx) => (
            <li key={`${b.code}-${idx}`}>{isBn ? b.messageBn : b.messageEn}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

interface CreateJobModalProps {
  open: boolean;
  isBn: boolean;
  canApproveCorrections: boolean;
  initialOrder: ProductionAwaitingOrderItem | null;
  templates: ProductionRoutingTemplateItem[];
  onClose: () => void;
  onCreated: (detail: ProductionJobDetailData) => void;
}

export function CreateProductionJobModal({
  open,
  isBn,
  canApproveCorrections,
  initialOrder,
  templates,
  onClose,
  onCreated,
}: CreateJobModalProps) {
  const [orderIdInput, setOrderIdInput] = useState(
    initialOrder ? String(initialOrder.orderId) : '',
  );
  const [jobType, setJobType] = useState<ProductionJobType>('standard');
  const [batchLabel, setBatchLabel] = useState('');
  const [plannedQuantity, setPlannedQuantity] = useState('');
  const [priority, setPriority] = useState<ProductionPriority>('normal');
  const [priorityReason, setPriorityReason] = useState('');
  const [routingTemplateId, setRoutingTemplateId] = useState('');
  const [dueAt, setDueAt] = useState(initialOrder?.expectedDeliveryDate || '');
  const [planOnly, setPlanOnly] = useState(
    initialOrder ? !initialOrder.eligibility.canReleaseExecution : false,
  );
  const [allowCreditRelease, setAllowCreditRelease] = useState(false);
  const [creditOverrideReason, setCreditOverrideReason] = useState('');
  const [specialInstructions, setSpecialInstructions] = useState('');
  const [eligibility, setEligibility] = useState<ProductionEligibilityResult | null>(
    initialOrder?.eligibility || null,
  );
  const [checkingElig, setCheckingElig] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleCheckEligibility = async () => {
    const oid = Number(orderIdInput);
    if (!Number.isInteger(oid) || oid <= 0) {
      setError('Enter a valid numeric Order ID.');
      return;
    }
    setCheckingElig(true);
    setError(null);
    try {
      const res = await erpApi.checkProductionOrderEligibility(oid);
      setEligibility(res);
      if (!res.canReleaseExecution && res.canPlanDraft) {
        setPlanOnly(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to check order eligibility.');
    } finally {
      setCheckingElig(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const oid = Number(orderIdInput);
    if (!Number.isInteger(oid) || oid <= 0) {
      setError('Valid Order ID is required.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const detail = await erpApi.createProductionJob({
        orderId: oid,
        jobType,
        batchLabel: batchLabel.trim() || undefined,
        plannedQuantity: plannedQuantity ? Number(plannedQuantity) : undefined,
        priority,
        priorityReason: priorityReason.trim() || undefined,
        routingTemplateId: routingTemplateId ? Number(routingTemplateId) : undefined,
        dueAt: dueAt ? `${dueAt}T18:00:00Z` : undefined,
        planOnly,
        allowCreditRelease,
        creditOverrideReason: allowCreditRelease ? creditOverrideReason.trim() || undefined : undefined,
        specialInstructions: specialInstructions.trim() || undefined,
        idempotencyKey: `job-${oid}-${jobType}-${Date.now()}`,
      });
      onCreated(detail);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create production job.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <div>
            <h3 className="text-lg font-bold text-[#142B4A]">
              {isBn ? 'নতুন প্রোডাকশন জব ও জব কার্ড তৈরি' : 'Plan / Release Production Job & Card'}
            </h3>
            <p className="text-xs text-slate-500">
              {initialOrder
                ? `Order ${initialOrder.orderNumber} · ${initialOrder.customerName}`
                : isBn
                  ? 'যোগ্য অর্ডার নির্বাচন করে জব কার্ড ও ১০ ধাপ তৈরি করুন'
                  : 'Verify order, artwork, and advance gates before generating routing tasks'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs">
            {error}
          </div>
        )}

        {eligibility && <ProductionEligibilityBanner eligibility={eligibility} isBn={isBn} />}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 text-xs">
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-[#142B4A] mb-1">
                {isBn ? 'অর্ডার আইডি *' : 'Order ID *'}
              </label>
              <div className="flex gap-2">
                <input
                  type="number"
                  required
                  value={orderIdInput}
                  onChange={(e) => setOrderIdInput(e.target.value)}
                  className="flex-1 h-9 px-3 rounded-lg border border-slate-300"
                />
                <button
                  type="button"
                  onClick={() => void handleCheckEligibility()}
                  disabled={checkingElig}
                  className="px-3 h-9 rounded-lg border border-slate-300 bg-slate-50 font-semibold text-[#142B4A] hover:bg-slate-100 cursor-pointer"
                >
                  {checkingElig ? '...' : isBn ? 'যাচাই' : 'Verify Gate'}
                </button>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-[#142B4A] mb-1">
                {isBn ? 'জব টাইপ' : 'Job Type'}
              </label>
              <select
                value={jobType}
                onChange={(e) => setJobType(e.target.value as ProductionJobType)}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white"
              >
                <option value="standard">Standard Order Production</option>
                <option value="partial_batch">Partial Batch Split</option>
                <option value="outsourced">Outsourced Production</option>
              </select>
            </div>

            {jobType === 'partial_batch' && (
              <>
                <div>
                  <label className="block font-semibold text-[#142B4A] mb-1">
                    Batch Label *
                  </label>
                  <input
                    type="text"
                    required
                    value={batchLabel}
                    onChange={(e) => setBatchLabel(e.target.value)}
                    placeholder="e.g. Batch A (First 2000 pcs)"
                    className="w-full h-9 px-3 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#142B4A] mb-1">
                    Batch Target Quantity
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={plannedQuantity}
                    onChange={(e) => setPlannedQuantity(e.target.value)}
                    placeholder="Leave blank for remaining qty"
                    className="w-full h-9 px-3 rounded-lg border border-slate-300"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block font-semibold text-[#142B4A] mb-1">
                {isBn ? 'অগ্রাধিকার' : 'Priority'}
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as ProductionPriority)}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white"
              >
                <option value="normal">Normal</option>
                <option value="high">High Priority</option>
                <option value="urgent">Urgent / Rush</option>
                <option value="scheduled">Scheduled Batch</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-[#142B4A] mb-1">
                {isBn ? 'রাউটিং টেমপ্লেট' : 'Routing Template (Optional)'}
              </label>
              <select
                value={routingTemplateId}
                onChange={(e) => setRoutingTemplateId(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white"
              >
                <option value="">Auto-detect from product & finishing specs</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {isBn ? t.nameBn : t.nameEn}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-[#142B4A] mb-1">
                {isBn ? 'সম্ভাব্য সমাপ্তির তারিখ' : 'Target Due Date'}
              </label>
              <input
                type="date"
                value={dueAt}
                onChange={(e) => setDueAt(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-slate-300"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#142B4A] mb-1">
                Priority / Planning Note
              </label>
              <input
                type="text"
                value={priorityReason}
                onChange={(e) => setPriorityReason(e.target.value)}
                placeholder="Optional urgency explanation..."
                className="w-full h-9 px-3 rounded-lg border border-slate-300"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-[#142B4A] mb-1">
              {isBn ? 'বিশেষ নির্দেশনা (ফ্লোর স্টাফদের জন্য)' : 'Special Shop-Floor Instructions'}
            </label>
            <textarea
              rows={2}
              value={specialInstructions}
              onChange={(e) => setSpecialInstructions(e.target.value)}
              placeholder="Color matching note, packaging care, delivery deadline note..."
              className="w-full rounded-lg border border-slate-300 p-2.5"
            />
          </div>

          <div className="space-y-2 border-t border-slate-200 pt-3">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={planOnly}
                onChange={(e) => setPlanOnly(e.target.checked)}
              />
              <span className="font-medium text-slate-700">
                {isBn
                  ? 'ড্রাফট প্ল্যান হিসেবে তৈরি করুন (টাস্ক 실행ের আগে অনুমোদন বাকি থাকবে)'
                  : 'Create as Draft Plan (prepares job card & material specs while awaiting artwork/payment release)'}
              </span>
            </label>

            {canApproveCorrections && !planOnly && (
              <div className="space-y-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowCreditRelease}
                    onChange={(e) => setAllowCreditRelease(e.target.checked)}
                  />
                  <span className="font-medium text-amber-800">
                    Authorize Credit Release Override (if advance payment is pending)
                  </span>
                </label>
                {allowCreditRelease && (
                  <input
                    type="text"
                    required
                    value={creditOverrideReason}
                    onChange={(e) => setCreditOverrideReason(e.target.value)}
                    placeholder="Required reason for credit release override..."
                    className="w-full h-9 px-3 rounded-lg border border-amber-300"
                  />
                )}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold cursor-pointer"
            >
              {isBn ? 'বাতিল' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-lg bg-[#142B4A] hover:bg-[#1E3B63] text-white font-semibold cursor-pointer"
            >
              {submitting
                ? isBn
                  ? 'তৈরি হচ্ছে...'
                  : 'Creating...'
                : planOnly
                  ? isBn
                    ? 'ড্রাফট প্ল্যান সংরক্ষণ'
                    : 'Create Draft Plan'
                  : isBn
                    ? 'প্রোডাকশন জব রিলিজ করুন'
                    : 'Release Production Job'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
