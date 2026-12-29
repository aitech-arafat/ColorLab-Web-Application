import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  Package,
  PauseCircle,
  Play,
  Printer,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import { formatBdt } from '../../../components/admin/ErpPrimitives';
import { PrintableDocumentModal } from '../../../components/commerce/PrintableDocumentModal';
import { erpApi } from '../../../services/erpApi';
import type { ManagedUserView } from '../../../types/auth';
import type { ProductionJobDetailData, ProductionStageKey } from '../../../types/erp';
import {
  ORDERED_STAGE_KEYS,
  PRODUCTION_STAGE_META,
  getJobStatusBadgeClass,
  getPriorityBadgeClass,
} from './ProductionHelpers';
import { resolveAdminUrl } from '../../../applications/shared/adminPath';

type DetailSubTab =
  | 'tasks'
  | 'specs_artwork'
  | 'materials_wastage'
  | 'qc_defects'
  | 'rework_reprint'
  | 'packaging_handover'
  | 'costs'
  | 'history';

interface ProductionJobDetailDrawerProps {
  isBn: boolean;
  detail: ProductionJobDetailData;
  staffUsers: ManagedUserView[];
  permissions: {
    canManageCards: boolean;
    canExecuteTasks: boolean;
    canHold: boolean;
    canManageMaterials: boolean;
    canRecordWastage: boolean;
    canInspectQc: boolean;
    canManageRework: boolean;
    canViewCosts: boolean;
    canComplete: boolean;
    canApproveCorrections: boolean;
  };
  onBack: () => void;
  onUpdated: (nextDetail: ProductionJobDetailData) => void;
  onOpenOtherJob?: (jobId: number) => void;
}

export function ProductionJobDetailDrawer({
  isBn,
  detail,
  staffUsers,
  permissions,
  onBack,
  onUpdated,
  onOpenOtherJob,
}: ProductionJobDetailDrawerProps) {
  const { job } = detail;
  const card = detail.jobCards[0] ?? null;

  const [subTab, setSubTab] = useState<DetailSubTab>('tasks');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Printable modal
  const [printOpen, setPrintOpen] = useState(false);
  const [printLoading, setPrintLoading] = useState(false);
  const [printHtml, setPrintHtml] = useState<string | null>(null);

  // Stage transition & Hold
  const [nextStage, setNextStage] = useState<ProductionStageKey>(
    (card?.current_stage_key as ProductionStageKey) || 'pre_press',
  );
  const [stageNote, setStageNote] = useState('');
  const [holdOpen, setHoldOpen] = useState(false);
  const [holdCode, setHoldCode] = useState('machine_breakdown');
  const [holdReason, setHoldReason] = useState('');
  const [resumeNote, setResumeNote] = useState('');

  // Edit Job Card
  const [editCardOpen, setEditCardOpen] = useState(false);
  const [assignedTo, setAssignedTo] = useState(card?.assigned_to ? String(card.assigned_to) : '');
  const [assignedQc, setAssignedQc] = useState(
    card?.assigned_qc_staff_id ? String(card.assigned_qc_staff_id) : '',
  );
  const [assignedPkg, setAssignedPkg] = useState(
    card?.assigned_packaging_staff_id ? String(card.assigned_packaging_staff_id) : '',
  );
  const [specialInst, setSpecialInst] = useState(String(card?.special_instructions || ''));
  const [changeReason, setChangeReason] = useState('');

  // Task Action input
  const [activeTaskId, setActiveTaskId] = useState<number | null>(null);
  const [taskProcessed, setTaskProcessed] = useState('0');
  const [taskAccepted, setTaskAccepted] = useState('0');
  const [taskRejected, setTaskRejected] = useState('0');
  const [taskWasted, setTaskWasted] = useState('0');
  const [taskNotes, setTaskNotes] = useState('');

  // Wastage
  const [wastageType, setWastageType] = useState('printing');
  const [wastagePlanned, setWastagePlanned] = useState(false);
  const [wastageQty, setWastageQty] = useState('');
  const [wastageUnit, setWastageUnit] = useState('sheet');
  const [wastageReason, setWastageReason] = useState('');

  // Material request
  const [matReqId, setMatReqId] = useState<number | null>(null);
  const [matReqType, setMatReqType] = useState('reserve');
  const [matReqQty, setMatReqQty] = useState('');
  const [matReqNotes, setMatReqNotes] = useState('');

  // QC Inspection
  const [qcType, setQcType] = useState('final_quality');
  const [qcResult, setQcResult] = useState('passed');
  const [qcInspectedQty, setQcInspectedQty] = useState(String(card?.quantity_target ?? 0));
  const [qcAcceptedQty, setQcAcceptedQty] = useState(String(card?.quantity_target ?? 0));
  const [qcRejectedQty, setQcRejectedQty] = useState('0');
  const [qcDefectNotes, setQcDefectNotes] = useState('');
  const [qcCorrectiveAction, setQcCorrectiveAction] = useState('');
  const [qcFinalize, setQcFinalize] = useState(true);
  const [checklistState, setChecklistState] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    detail.qcChecklistCatalog.forEach((c) => {
      init[c.key] = true;
    });
    return init;
  });

  // QC Evidence upload
  const [uploadQcRecordId, setUploadQcRecordId] = useState<number | null>(null);
  const [evidenceFiles, setEvidenceFiles] = useState<File[]>([]);
  const [evidenceNotes, setEvidenceNotes] = useState('');

  // Rework & Reprint
  const [reworkReason, setReworkReason] = useState('');
  const [reworkQty, setReworkQty] = useState('');
  const [reprintCat, setReprintCat] = useState('internal_correction');
  const [reprintQty, setReprintQty] = useState('');
  const [reprintReason, setReprintReason] = useState('');
  const [reprintChargeable, setReprintChargeable] = useState(false);
  const [reprintEstCost, setReprintEstCost] = useState('');

  // Packaging & Completion
  const [pkgType, setPkgType] = useState('carton');
  const [pkgUnitsPer, setPkgUnitsPer] = useState('500');
  const [pkgCount, setPkgCount] = useState('1');
  const [pkgTotalQty, setPkgTotalQty] = useState(String(card?.quantity_target ?? 500));
  const [pkgWeight, setPkgWeight] = useState('');
  const [pkgNotes, setPkgNotes] = useState('');
  const [completionNotes, setCompletionNotes] = useState('');

  // Cost recording
  const [costStage, setCostStage] = useState('recorded_operational');
  const [costCat, setCostCat] = useState('printing');
  const [costDesc, setCostDesc] = useState('');
  const [costAmt, setCostAmt] = useState('');

  const runMutation = async (fn: () => Promise<ProductionJobDetailData>, msg: string) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const next = await fn();
      onUpdated(next);
      setNotice(msg);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  };

  const handlePrintCard = async () => {
    setPrintOpen(true);
    setPrintLoading(true);
    setPrintHtml(null);
    try {
      const html = await erpApi.fetchPrintableJobCardHtml(job.id);
      setPrintHtml(html);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate A4 printable job card.');
      setPrintOpen(false);
    } finally {
      setPrintLoading(false);
    }
  };

  const handleUploadEvidence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadQcRecordId || evidenceFiles.length === 0) {
      setError('Select a QC inspection and at least one evidence image or PDF.');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await erpApi.uploadProductionQcEvidence(uploadQcRecordId, evidenceFiles, {
        evidenceType: 'inspection_photo',
        notes: evidenceNotes.trim(),
      });
      const refreshed = await erpApi.getProductionJobDetail(job.id);
      onUpdated(refreshed);
      setEvidenceFiles([]);
      setEvidenceNotes('');
      setNotice('Private QC inspection evidence uploaded and linked.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Evidence upload failed.');
    } finally {
      setBusy(false);
    }
  };

  const currentStageKey = (card?.current_stage_key as ProductionStageKey) || 'pre_press';
  const stageMeta = PRODUCTION_STAGE_META[currentStageKey];

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#142B4A] cursor-pointer mb-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{isBn ? 'তালিকায় ফিরুন' : 'Back to Production Queue'}</span>
            </button>

            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-bold font-mono text-[#142B4A]">
                {card?.job_card_number || job.job_number}
              </h2>
              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-xs font-semibold">
                {job.job_number} {card ? `· v${card.active_version_number}` : ''}
              </span>
              <span className={`px-2 py-0.5 rounded border text-xs font-semibold ${stageMeta.badgeClass}`}>
                {isBn ? stageMeta.bn : stageMeta.en}
              </span>
              <span
                className={`px-2 py-0.5 rounded border text-xs font-bold uppercase ${getJobStatusBadgeClass(String(job.status))}`}
              >
                {String(job.status).replace(/_/g, ' ')}
              </span>
              <span
                className={`px-2 py-0.5 rounded border text-xs font-bold uppercase ${getPriorityBadgeClass(String(job.priority))}`}
              >
                {String(job.priority)}
              </span>
            </div>

            <div className="text-xs text-slate-600">
              {job.product_name_en_snapshot} · Order{' '}
              <strong className="font-mono">{job.order_number}</strong> · Customer:{' '}
              <strong>{job.customer_name_snapshot}</strong> · Target Qty:{' '}
              <strong className="tabular-nums">{card?.quantity_target ?? job.planned_quantity}</strong>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handlePrintCard()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#142B4A] cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>{isBn ? 'A4 জব কার্ড প্রিন্ট' : 'Print A4 Job Card'}</span>
            </button>

            {permissions.canManageCards && card && (
              <button
                type="button"
                onClick={() => setEditCardOpen((p) => !p)}
                className="px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#142B4A] cursor-pointer"
              >
                {isBn ? 'কার্ড ও স্টাফ সম্পাদনা' : 'Assign / Edit Card'}
              </button>
            )}

            {permissions.canHold && card && (
              card.is_on_hold ? (
                <button
                  type="button"
                  onClick={() => setHoldOpen((p) => !p)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Resume Job</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setHoldOpen((p) => !p)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                >
                  <PauseCircle className="w-3.5 h-3.5" />
                  <span>Place Hold</span>
                </button>
              )
            )}
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs">
            {error}
          </div>
        )}
        {notice && (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs">
            {notice}
          </div>
        )}

        {/* Quick Hold / Resume Panel */}
        {holdOpen && card && (
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
            {card.is_on_hold ? (
              <div className="flex flex-wrap items-end gap-3">
                <div className="flex-1 min-w-[220px]">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Resolution Notes *
                  </label>
                  <input
                    type="text"
                    value={resumeNote}
                    onChange={(e) => setResumeNote(e.target.value)}
                    placeholder="Explain how the hold blocker was resolved..."
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white"
                  />
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void runMutation(
                      () =>
                        erpApi.resumeProductionJob(card.id, {
                          resolutionNotes: resumeNote.trim() || 'Resolved and resumed',
                        }),
                      'Production job resumed cleanly.',
                    ).then(() => setHoldOpen(false))
                  }
                  className="px-4 h-9 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                >
                  Confirm Resume
                </button>
              </div>
            ) : (
              <div className="grid sm:grid-cols-3 gap-3 items-end">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Hold Reason Code</label>
                  <select
                    value={holdCode}
                    onChange={(e) => setHoldCode(e.target.value)}
                    className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="machine_breakdown">Machine Breakdown</option>
                    <option value="material_shortage">Material Shortage</option>
                    <option value="power_interruption">Power Interruption</option>
                    <option value="artwork_correction">Artwork Correction</option>
                    <option value="staff_unavailability">Staff Unavailability</option>
                    <option value="quality_issue">Quality Issue</option>
                    <option value="customer_request">Customer Request</option>
                    <option value="payment_hold">Payment Hold</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Reason Details *</label>
                  <input
                    type="text"
                    value={holdReason}
                    onChange={(e) => setHoldReason(e.target.value)}
                    placeholder="Min 5 characters explaining hold..."
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white"
                  />
                </div>
                <button
                  type="button"
                  disabled={busy || holdReason.trim().length < 5}
                  onClick={() =>
                    void runMutation(
                      () =>
                        erpApi.holdProductionJob(card.id, {
                          reasonCode: holdCode,
                          reason: holdReason.trim(),
                        }),
                      'Production job placed on hold.',
                    ).then(() => setHoldOpen(false))
                  }
                  className="px-4 h-9 rounded-lg bg-rose-600 text-white font-semibold cursor-pointer"
                >
                  Confirm Hold
                </button>
              </div>
            )}
          </div>
        )}

        {/* Quick Edit / Assignment Form (Bumps Job Card Version) */}
        {editCardOpen && card && (
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Lead Operator</label>
                <select
                  value={assignedTo}
                  onChange={(e) => setAssignedTo(e.target.value)}
                  className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white"
                >
                  <option value="">Unassigned</option>
                  {staffUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.fullName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">QC Inspector</label>
                <select
                  value={assignedQc}
                  onChange={(e) => setAssignedQc(e.target.value)}
                  className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white"
                >
                  <option value="">Unassigned</option>
                  {staffUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.fullName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Packaging Staff</label>
                <select
                  value={assignedPkg}
                  onChange={(e) => setAssignedPkg(e.target.value)}
                  className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white"
                >
                  <option value="">Unassigned</option>
                  {staffUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.fullName}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Special Floor Instructions
                </label>
                <input
                  type="text"
                  value={specialInst}
                  onChange={(e) => setSpecialInst(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Change Reason (Creates new Job Card version) *
                </label>
                <input
                  type="text"
                  value={changeReason}
                  onChange={(e) => setChangeReason(e.target.value)}
                  placeholder="e.g. Assigned shift lead and QC inspector"
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditCardOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy || changeReason.trim().length < 3}
                onClick={() =>
                  void runMutation(
                    () =>
                      erpApi.updateProductionJobCard(card.id, {
                        assignedTo: assignedTo ? Number(assignedTo) : null,
                        assignedQcStaffId: assignedQc ? Number(assignedQc) : null,
                        assignedPackagingStaffId: assignedPkg ? Number(assignedPkg) : null,
                        specialInstructions: specialInst.trim() || null,
                        changeType: 'instruction_update',
                        changeReason: changeReason.trim(),
                      }),
                    'Job card updated and new immutable version snapshot recorded.',
                  ).then(() => {
                    setEditCardOpen(false);
                    setChangeReason('');
                  })
                }
                className="px-4 py-1.5 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer"
              >
                Save & Version Job Card
              </button>
            </div>
          </div>
        )}

        {/* Stage Progression Control */}
        {permissions.canManageCards && card && !card.is_on_hold && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200 text-xs">
            <span className="font-semibold text-slate-700">Stage Transition:</span>
            <select
              value={nextStage}
              onChange={(e) => setNextStage(e.target.value as ProductionStageKey)}
              className="h-8 px-2 rounded-lg border border-slate-300 bg-white"
            >
              {ORDERED_STAGE_KEYS.map((sk) => (
                <option key={sk} value={sk}>
                  {PRODUCTION_STAGE_META[sk].en}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={stageNote}
              onChange={(e) => setStageNote(e.target.value)}
              placeholder="Transition note..."
              className="h-8 px-2.5 rounded-lg border border-slate-300 flex-1 min-w-[180px]"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void runMutation(
                  () =>
                    erpApi.transitionProductionStage(card.id, {
                      toStageKey: nextStage,
                      notes: stageNote.trim() || null,
                      isCustomerVisible: true,
                    }),
                  `Job transitioned to ${PRODUCTION_STAGE_META[nextStage].en}.`,
                )
              }
              className="h-8 px-3 rounded-lg bg-[#F28C28] hover:bg-[#D97718] text-white font-semibold cursor-pointer"
            >
              Move Stage
            </button>
          </div>
        )}
      </div>

      {/* Sub-Navigation */}
      <div className="flex flex-wrap gap-2 bg-white rounded-xl border border-slate-200 p-2 text-xs">
        {(
          [
            { key: 'tasks', label: `Routing & Tasks (${detail.tasks.length})` },
            { key: 'specs_artwork', label: 'Specs & Artwork' },
            {
              key: 'materials_wastage',
              label: `Materials (${detail.materials.length}) & Wastage (${detail.wastages.length})`,
            },
            {
              key: 'qc_defects',
              label: `QC (${detail.qcInspections.length}) & Defects (${detail.defects.length})`,
            },
            {
              key: 'rework_reprint',
              label: `Rework (${detail.reworks.length}) & Reprint (${detail.reprints.length})`,
            },
            { key: 'packaging_handover', label: `Packaging (${detail.packages.length}) & Complete` },
            ...(permissions.canViewCosts ? [{ key: 'costs' as const, label: 'Cost Tracking' }] : []),
            { key: 'history', label: `Versions (${detail.versions.length}) & Audit` },
          ] as Array<{ key: DetailSubTab; label: string }>
        ).map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setSubTab(t.key)}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
              subTab === t.key
                ? 'bg-[#142B4A] text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Sub-tab 1: Routing & Tasks */}
      {subTab === 'tasks' && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-2.5"># & Task</th>
                  <th className="px-4 py-2.5">Stage</th>
                  <th className="px-4 py-2.5">Machine / Staff</th>
                  <th className="px-4 py-2.5">Quantities</th>
                  <th className="px-4 py-2.5">Status</th>
                  {permissions.canExecuteTasks && <th className="px-4 py-2.5 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {detail.tasks.map((t) => (
                  <React.Fragment key={t.id}>
                    <tr className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <div className="font-bold text-[#142B4A]">
                          {t.sequence_order}. {t.task_name_en}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {t.operation_type} {t.is_mandatory ? '· Mandatory' : '· Optional'}
                          {t.depends_on_task_id ? ` · Depends on Task #${t.depends_on_task_id}` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-700">{t.stage_name_en || t.stage_key}</td>
                      <td className="px-4 py-3 text-slate-600">
                        <div>{t.machine_name || 'No machine'}</div>
                        <div className="text-[11px]">{t.assigned_staff_name || 'Any assigned staff'}</div>
                      </td>
                      <td className="px-4 py-3 tabular-nums">
                        <div>Target: {t.planned_quantity}</div>
                        <div className="text-[11px] text-slate-500">
                          OK: {t.accepted_quantity} · Rej: {t.rejected_quantity} · Waste: {t.wasted_quantity}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-semibold uppercase text-[10px]">
                          {String(t.status)}
                        </span>
                      </td>
                      {permissions.canExecuteTasks && (
                        <td className="px-4 py-3 text-right space-x-1">
                          {['pending', 'ready'].includes(String(t.status)) && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void runMutation(
                                  () => erpApi.performProductionTaskAction(t.id, { action: 'start' }),
                                  `Started ${t.task_name_en}.`,
                                )
                              }
                              className="px-2.5 py-1 rounded bg-[#142B4A] text-white font-semibold cursor-pointer"
                            >
                              Start
                            </button>
                          )}
                          {t.status === 'paused' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void runMutation(
                                  () => erpApi.performProductionTaskAction(t.id, { action: 'resume' }),
                                  `Resumed ${t.task_name_en}.`,
                                )
                              }
                              className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold cursor-pointer"
                            >
                              Resume
                            </button>
                          )}
                          {t.status === 'in_progress' && (
                            <>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void runMutation(
                                    () => erpApi.performProductionTaskAction(t.id, { action: 'pause' }),
                                    `Paused ${t.task_name_en}.`,
                                  )
                                }
                                className="px-2 py-1 rounded border border-slate-300 text-slate-700 font-semibold cursor-pointer"
                              >
                                Pause
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveTaskId(activeTaskId === t.id ? null : t.id);
                                  setTaskProcessed(String(t.planned_quantity || 0));
                                  setTaskAccepted(String(t.planned_quantity || 0));
                                  setTaskRejected('0');
                                  setTaskWasted('0');
                                }}
                                className="px-2.5 py-1 rounded bg-[#F28C28] text-white font-semibold cursor-pointer"
                              >
                                Log / Complete
                              </button>
                            </>
                          )}
                        </td>
                      )}
                    </tr>
                    {activeTaskId === t.id && (
                      <tr className="bg-amber-50/60">
                        <td colSpan={6} className="p-4">
                          <div className="grid sm:grid-cols-6 gap-2.5 text-xs items-end">
                            <div>
                              <label className="block font-semibold text-slate-700 mb-1">Processed Qty</label>
                              <input
                                type="number"
                                min={0}
                                value={taskProcessed}
                                onChange={(e) => setTaskProcessed(e.target.value)}
                                className="w-full h-8 px-2 rounded border border-slate-300 bg-white"
                              />
                            </div>
                            <div>
                              <label className="block font-semibold text-slate-700 mb-1">Accepted Qty</label>
                              <input
                                type="number"
                                min={0}
                                value={taskAccepted}
                                onChange={(e) => setTaskAccepted(e.target.value)}
                                className="w-full h-8 px-2 rounded border border-slate-300 bg-white"
                              />
                            </div>
                            <div>
                              <label className="block font-semibold text-slate-700 mb-1">Rejected Qty</label>
                              <input
                                type="number"
                                min={0}
                                value={taskRejected}
                                onChange={(e) => setTaskRejected(e.target.value)}
                                className="w-full h-8 px-2 rounded border border-slate-300 bg-white"
                              />
                            </div>
                            <div>
                              <label className="block font-semibold text-slate-700 mb-1">Wasted Qty</label>
                              <input
                                type="number"
                                min={0}
                                value={taskWasted}
                                onChange={(e) => setTaskWasted(e.target.value)}
                                className="w-full h-8 px-2 rounded border border-slate-300 bg-white"
                              />
                            </div>
                            <div>
                              <label className="block font-semibold text-slate-700 mb-1">Notes</label>
                              <input
                                type="text"
                                value={taskNotes}
                                onChange={(e) => setTaskNotes(e.target.value)}
                                placeholder="Machine / shift note"
                                className="w-full h-8 px-2 rounded border border-slate-300 bg-white"
                              />
                            </div>
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void runMutation(
                                    () =>
                                      erpApi.performProductionTaskAction(t.id, {
                                        action: 'log_progress',
                                        processedQuantity: Number(taskProcessed) || 0,
                                        acceptedQuantity: Number(taskAccepted) || 0,
                                        rejectedQuantity: Number(taskRejected) || 0,
                                        wastedQuantity: Number(taskWasted) || 0,
                                        notes: taskNotes.trim() || null,
                                      }),
                                    'Task progress quantities recorded.',
                                  ).then(() => setActiveTaskId(null))
                                }
                                className="px-2.5 h-8 rounded border border-slate-300 bg-white font-semibold cursor-pointer"
                              >
                                Log
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void runMutation(
                                    () =>
                                      erpApi.performProductionTaskAction(t.id, {
                                        action: 'complete',
                                        processedQuantity: Number(taskProcessed) || 0,
                                        acceptedQuantity: Number(taskAccepted) || 0,
                                        rejectedQuantity: Number(taskRejected) || 0,
                                        wastedQuantity: Number(taskWasted) || 0,
                                        notes: taskNotes.trim() || null,
                                      }),
                                    `Completed ${t.task_name_en}.`,
                                  ).then(() => setActiveTaskId(null))
                                }
                                className="px-2.5 h-8 rounded bg-emerald-600 text-white font-semibold cursor-pointer"
                              >
                                Complete
                              </button>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Sub-tab 2: Specs & Approved Artwork */}
      {subTab === 'specs_artwork' && card && (
        <div className="grid lg:grid-cols-2 gap-6 text-xs">
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#142B4A]">Job Card Technical Specifications</h3>
            <dl className="grid grid-cols-2 gap-2.5">
              <div>
                <dt className="text-slate-500">Finished Dimensions</dt>
                <dd className="font-semibold text-[#142B4A]">{card.finished_dimensions || 'Custom'}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Paper Spec</dt>
                <dd className="font-semibold text-[#142B4A]">
                  {card.paper_spec_summary} {card.paper_gsm ? `(${card.paper_gsm} GSM)` : ''}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Printing Technology / Colors</dt>
                <dd className="font-semibold text-[#142B4A]">
                  {card.printing_technology} · {card.printing_colors} · {card.printing_sides}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Plates Required & Bleed</dt>
                <dd className="font-semibold text-[#142B4A]">
                  {card.plate_count_required ?? 0} plates · {card.bleed_mm} mm bleed
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-slate-500">Finishing Instructions</dt>
                <dd className="font-medium text-slate-800">{card.finishing_instructions}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-slate-500">QC Requirements</dt>
                <dd className="font-medium text-slate-800">{card.qc_requirements}</dd>
              </div>
              {card.special_instructions && (
                <div className="col-span-2 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
                  <strong>Special Floor Instructions:</strong> {card.special_instructions}
                </div>
              )}
            </dl>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#142B4A] flex items-center gap-2">
              <FileCheck2 className="w-4 h-4 text-[#F28C28]" />
              <span>Phase 08 Approved Artwork & Production Files</span>
            </h3>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              All Artwork Items Ready:{' '}
              <strong className={detail.artworkContract.allArtworkItemsReady ? 'text-emerald-700' : 'text-rose-700'}>
                {detail.artworkContract.allArtworkItemsReady ? 'YES (Verified)' : 'PENDING APPROVAL'}
              </strong>
            </div>
            {detail.artworkContract.items.length === 0 ? (
              <p className="text-slate-500">No artwork request linked to this order.</p>
            ) : (
              <div className="space-y-3">
                {detail.artworkContract.items.map((ai) => (
                  <div key={ai.requestNumber} className="p-3 rounded-lg border border-slate-200 space-y-1.5">
                    <div className="font-mono font-bold text-[#142B4A]">
                      {ai.requestNumber} · Stage: {ai.currentStageKey}
                    </div>
                    {ai.productionFiles.map((pf) => (
                      <div key={pf.fileUuid} className="flex items-center justify-between text-[11px] bg-slate-50 p-2 rounded">
                        <span className="truncate font-medium">{pf.originalFilename}</span>
                        <a
                          href={`/api/v1/artwork/files/${encodeURIComponent(pf.fileUuid)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[#F28C28] font-semibold hover:underline shrink-0 ml-2"
                        >
                          Download File
                        </a>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Sub-tab 3: Materials & Wastage */}
      {subTab === 'materials_wastage' && card && (
        <div className="grid lg:grid-cols-12 gap-6 text-xs">
          <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#142B4A]">
                  {isBn
                    ? 'উপকরণ চাহিদা ও ইনভেন্টরি ইস্যু কিউ'
                    : 'Material Requirements & Live Inventory Allocation'}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {isBn
                    ? 'লাইভ ওয়্যারহাউস স্টক থেকে রিজার্ভেশন, ইস্যু ও অবশিষ্ট ফেরত সরাসরি ইনভেন্টরি মডিউলে সমন্বিত হয়।'
                    : 'Live usable stock is synced from Phase 11 warehouses; issue and return transactions post directly to Stock Ledger.'}
                </p>
              </div>
              <a
                href={resolveAdminUrl('/inventory?tab=production')}
                className="px-3 py-1.5 rounded-lg bg-[#142B4A] hover:bg-[#F28C28] text-white font-semibold transition-colors"
              >
                {isBn ? 'ইনভেন্টরিতে ইস্যু করুন' : 'Open Inventory Issue Queue'}
              </a>
            </div>
            <div className="space-y-2.5">
              {detail.materials.map((m) => (
                <div key={m.id} className="p-3 rounded-lg border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-[#142B4A]">
                        {m.material_name} ({m.material_category})
                      </div>
                      {m.inventory_sku && (
                        <div className="text-[11px] text-slate-500 font-mono">
                          SKU: {m.inventory_sku} · {m.inventory_item_name_en} · Usable Stock:{' '}
                          <strong className="text-emerald-700">{m.usable_available ?? 0}</strong>{' '}
                          {m.measurement_unit_code} · Issues: {m.material_issue_count ?? 0}
                        </div>
                      )}
                    </div>
                    <span className="px-2 py-0.5 rounded bg-slate-100 font-semibold uppercase text-[10px]">
                      {m.availability_status}
                    </span>
                  </div>
                  <div className="text-slate-600 tabular-nums">
                    Net: {m.net_required_quantity} + Wastage: {m.planned_wastage_quantity} + Setup:{' '}
                    {m.setup_wastage_quantity} ={' '}
                    <strong>
                      {m.planned_quantity} {m.measurement_unit_code}
                    </strong>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Reserved: {m.reserved_quantity ?? 0} · Issued: {m.issued_quantity ?? 0} ·
                      Consumed: {m.consumed_quantity ?? 0} · Returned: {m.returned_quantity ?? 0} ·
                      Wasted: {m.wasted_quantity ?? 0}
                    </div>
                  </div>
                  {permissions.canManageMaterials && (
                    <button
                      type="button"
                      onClick={() => {
                        setMatReqId(matReqId === m.id ? null : m.id);
                        setMatReqQty(String(m.planned_quantity));
                      }}
                      className="text-[#F28C28] font-semibold hover:underline cursor-pointer"
                    >
                      Submit Material Request (Inventory Sync)
                    </button>
                  )}
                  {matReqId === m.id && (
                    <div className="pt-2 flex flex-wrap gap-2 items-center">
                      <select
                        value={matReqType}
                        onChange={(e) => setMatReqType(e.target.value)}
                        className="h-8 px-2 rounded border border-slate-300 bg-white"
                      >
                        <option value="reserve">Reserve Stock</option>
                        <option value="issue">Issue Material</option>
                        <option value="additional_issue">Additional Issue</option>
                        <option value="return">Return Remainder</option>
                      </select>
                      <input
                        type="number"
                        step="0.01"
                        value={matReqQty}
                        onChange={(e) => setMatReqQty(e.target.value)}
                        className="w-24 h-8 px-2 rounded border border-slate-300"
                      />
                      <input
                        type="text"
                        value={matReqNotes}
                        onChange={(e) => setMatReqNotes(e.target.value)}
                        placeholder="Request note..."
                        className="flex-1 h-8 px-2 rounded border border-slate-300"
                      />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void runMutation(
                            () =>
                              erpApi.createProductionMaterialRequest(m.id, {
                                requestType: matReqType,
                                requestedQuantity: Number(matReqQty) || 1,
                                measurementUnitCode: m.measurement_unit_code,
                                notes: matReqNotes.trim() || null,
                              }),
                            'Phase 11 material request recorded.',
                          ).then(() => setMatReqId(null))
                        }
                        className="h-8 px-3 rounded bg-[#142B4A] text-white font-semibold cursor-pointer"
                      >
                        Submit
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            <h3 className="text-sm font-bold text-[#142B4A]">Wastage & Spoilage Log</h3>
            {permissions.canRecordWastage && (
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={wastageType}
                    onChange={(e) => setWastageType(e.target.value)}
                    className="h-8 px-2 rounded border border-slate-300 bg-white"
                  >
                    <option value="setup">Setup Spoilage</option>
                    <option value="printing">Printing Spoilage</option>
                    <option value="material_defect">Material Defect</option>
                    <option value="cutting">Cutting Error</option>
                    <option value="finishing">Finishing Spoilage</option>
                    <option value="rejected_production">Rejected Production</option>
                  </select>
                  <div className="flex gap-1">
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={wastageQty}
                      onChange={(e) => setWastageQty(e.target.value)}
                      placeholder="Qty"
                      className="w-20 h-8 px-2 rounded border border-slate-300 bg-white"
                    />
                    <input
                      type="text"
                      value={wastageUnit}
                      onChange={(e) => setWastageUnit(e.target.value)}
                      placeholder="Unit"
                      className="flex-1 h-8 px-2 rounded border border-slate-300 bg-white"
                    />
                  </div>
                </div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={wastagePlanned}
                    onChange={(e) => setWastagePlanned(e.target.checked)}
                  />
                  <span>Planned make-ready / setup allowance</span>
                </label>
                <input
                  type="text"
                  value={wastageReason}
                  onChange={(e) => setWastageReason(e.target.value)}
                  placeholder="Reason for wastage..."
                  className="w-full h-8 px-2.5 rounded border border-slate-300 bg-white"
                />
                <button
                  type="button"
                  disabled={busy || !wastageQty || wastageReason.trim().length < 3}
                  onClick={() =>
                    void runMutation(
                      () =>
                        erpApi.recordProductionWastage(card.id, {
                          wastageType,
                          isPlanned: wastagePlanned,
                          wastageQuantity: Number(wastageQty),
                          measurementUnitCode: wastageUnit.trim() || 'sheet',
                          reason: wastageReason.trim(),
                        }),
                      'Wastage record logged.',
                    ).then(() => {
                      setWastageQty('');
                      setWastageReason('');
                    })
                  }
                  className="w-full py-1.5 rounded bg-[#142B4A] text-white font-semibold cursor-pointer"
                >
                  Log Wastage
                </button>
              </div>
            )}
            <div className="divide-y divide-slate-200 max-h-60 overflow-y-auto">
              {detail.wastages.map((w) => (
                <div key={w.id} className="py-2 space-y-0.5">
                  <div className="font-semibold text-[#142B4A]">
                    {w.wastage_quantity} {w.measurement_unit_code} ({w.wastage_type})
                  </div>
                  <div className="text-slate-600">{w.reason}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Sub-tab 4: Quality Control & Defects */}
      {subTab === 'qc_defects' && card && (
        <div className="grid lg:grid-cols-12 gap-6 text-xs">
          <div className="lg:col-span-6 bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            <h3 className="text-sm font-bold text-[#142B4A] flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-[#F28C28]" />
              <span>Quality Control Inspection & 15-Point Checklist</span>
            </h3>

            {permissions.canInspectQc && (
              <div className="space-y-3 p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                <div className="grid grid-cols-2 gap-2.5">
                  <select
                    value={qcType}
                    onChange={(e) => setQcType(e.target.value)}
                    className="h-8 px-2 rounded border border-slate-300 bg-white"
                  >
                    <option value="in_process">In-Process Check</option>
                    <option value="post_printing">Post-Printing Check</option>
                    <option value="post_finishing">Post-Finishing Check</option>
                    <option value="final_quality">Final Quality Inspection</option>
                    <option value="rework">Rework Verification</option>
                  </select>
                  <select
                    value={qcResult}
                    onChange={(e) => setQcResult(e.target.value)}
                    className="h-8 px-2 rounded border border-slate-300 bg-white"
                  >
                    <option value="passed">Passed</option>
                    <option value="conditional_pass">Conditional Pass</option>
                    <option value="rework_required">Rework Required</option>
                    <option value="rejected">Rejected</option>
                  </select>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600">Inspected</label>
                    <input
                      type="number"
                      min={0}
                      value={qcInspectedQty}
                      onChange={(e) => setQcInspectedQty(e.target.value)}
                      className="w-full h-8 px-2 rounded border border-slate-300 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600">Accepted</label>
                    <input
                      type="number"
                      min={0}
                      value={qcAcceptedQty}
                      onChange={(e) => setQcAcceptedQty(e.target.value)}
                      className="w-full h-8 px-2 rounded border border-slate-300 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600">Rejected</label>
                    <input
                      type="number"
                      min={0}
                      value={qcRejectedQty}
                      onChange={(e) => setQcRejectedQty(e.target.value)}
                      className="w-full h-8 px-2 rounded border border-slate-300 bg-white"
                    />
                  </div>
                </div>
                <div className="max-h-40 overflow-y-auto grid sm:grid-cols-2 gap-1.5 bg-white p-2 rounded border border-slate-200">
                  {detail.qcChecklistCatalog.map((item) => (
                    <label key={item.key} className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checklistState[item.key] !== false}
                        onChange={(e) =>
                          setChecklistState((prev) => ({ ...prev, [item.key]: e.target.checked }))
                        }
                      />
                      <span className="text-[11px]">{isBn ? item.labelBn : item.labelEn}</span>
                    </label>
                  ))}
                </div>
                <input
                  type="text"
                  value={qcDefectNotes}
                  onChange={(e) => setQcDefectNotes(e.target.value)}
                  placeholder="Inspection observations / defect notes..."
                  className="w-full h-8 px-2.5 rounded border border-slate-300 bg-white"
                />
                <input
                  type="text"
                  value={qcCorrectiveAction}
                  onChange={(e) => setQcCorrectiveAction(e.target.value)}
                  placeholder="Corrective action (if any)..."
                  className="w-full h-8 px-2.5 rounded border border-slate-300 bg-white"
                />
                <label className="flex items-center gap-2 cursor-pointer font-semibold">
                  <input
                    type="checkbox"
                    checked={qcFinalize}
                    onChange={(e) => setQcFinalize(e.target.checked)}
                  />
                  <span>Finalize & Lock QC Inspection Immediately</span>
                </label>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void runMutation(
                      () =>
                        erpApi.createProductionQcInspection(card.id, {
                          inspectionType: qcType,
                          result: qcResult,
                          inspectedQuantity: Number(qcInspectedQty) || 0,
                          acceptedQuantity: Number(qcAcceptedQty) || 0,
                          rejectedQuantity: Number(qcRejectedQty) || 0,
                          checklistResults: detail.qcChecklistCatalog.map((c) => ({
                            itemKey: c.key,
                            labelEn: c.labelEn,
                            labelBn: c.labelBn,
                            passed: checklistState[c.key] !== false,
                          })),
                          defectNotes: qcDefectNotes.trim() || null,
                          correctiveAction: qcCorrectiveAction.trim() || null,
                          finalizeNow: qcFinalize,
                        }),
                      'QC Inspection recorded.',
                    )
                  }
                  className="w-full py-2 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer"
                >
                  Save QC Inspection
                </button>
              </div>
            )}
          </div>

          <div className="lg:col-span-6 bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            <h3 className="text-sm font-bold text-[#142B4A]">
              Inspection Records & Private QC Evidence ({detail.qcEvidence.length})
            </h3>
            <div className="space-y-3">
              {detail.qcInspections.map((q) => (
                <div key={q.id} className="p-3 rounded-lg border border-slate-200 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-[#142B4A]">
                      {q.inspection_number} · {String(q.inspection_type).replace(/_/g, ' ')}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-100 font-bold uppercase text-[10px]">
                      {q.result} ({q.status})
                    </span>
                  </div>
                  <div className="text-slate-600 tabular-nums">
                    Inspected: {q.inspected_quantity} · Accepted: {q.accepted_quantity} · Rejected:{' '}
                    {q.rejected_quantity}
                  </div>
                  {permissions.canInspectQc && (
                    <button
                      type="button"
                      onClick={() => setUploadQcRecordId(uploadQcRecordId === q.id ? null : q.id)}
                      className="inline-flex items-center gap-1 text-[#F28C28] font-semibold hover:underline cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Attach Private QC Evidence Photo / PDF</span>
                    </button>
                  )}
                </div>
              ))}
            </div>

            {uploadQcRecordId && (
              <form
                onSubmit={(e) => void handleUploadEvidence(e)}
                className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 space-y-2.5"
              >
                <div className="font-bold text-[#142B4A]">
                  Upload Evidence for QC #{uploadQcRecordId}
                </div>
                <input
                  type="file"
                  multiple
                  accept="image/png,image/jpeg,image/webp,application/pdf"
                  onChange={(e) => setEvidenceFiles(Array.from(e.target.files ?? []))}
                  className="block w-full text-xs"
                />
                <input
                  type="text"
                  value={evidenceNotes}
                  onChange={(e) => setEvidenceNotes(e.target.value)}
                  placeholder="Optional note about inspection photo..."
                  className="w-full h-8 px-2.5 rounded border border-slate-300 bg-white"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="px-3 py-1.5 rounded bg-[#142B4A] text-white font-semibold cursor-pointer"
                >
                  Upload Private Evidence
                </button>
              </form>
            )}

            {detail.qcEvidence.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-slate-200">
                <div className="font-semibold text-slate-700">Authenticated Evidence Files</div>
                {detail.qcEvidence.map((ev) => (
                  <div
                    key={ev.evidence_uuid}
                    className="flex items-center justify-between p-2 rounded bg-slate-50 border border-slate-200"
                  >
                    <span className="truncate">{ev.original_filename}</span>
                    <a
                      href={erpApi.getQcEvidenceDownloadUrl(ev.evidence_uuid, 'download')}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[#142B4A] font-semibold hover:text-[#F28C28] shrink-0 ml-2"
                    >
                      Download
                    </a>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Sub-tab 5: Rework & Reprint */}
      {subTab === 'rework_reprint' && card && (
        <div className="grid lg:grid-cols-2 gap-6 text-xs">
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            <h3 className="text-sm font-bold text-[#142B4A] flex items-center gap-2">
              <RefreshCw className="w-4 h-4 text-[#F28C28]" />
              <span>Rework Queue ({detail.reworks.length})</span>
            </h3>
            {permissions.canManageRework && (
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2.5">
                <input
                  type="text"
                  value={reworkReason}
                  onChange={(e) => setReworkReason(e.target.value)}
                  placeholder="Rework reason (min 5 chars)..."
                  className="w-full h-8 px-2.5 rounded border border-slate-300 bg-white"
                />
                <div className="flex gap-2">
                  <input
                    type="number"
                    min={1}
                    value={reworkQty}
                    onChange={(e) => setReworkQty(e.target.value)}
                    placeholder="Affected qty"
                    className="w-32 h-8 px-2.5 rounded border border-slate-300 bg-white"
                  />
                  <button
                    type="button"
                    disabled={busy || reworkReason.trim().length < 5 || !reworkQty}
                    onClick={() =>
                      void runMutation(
                        () =>
                          erpApi.createProductionRework(card.id, {
                            reason: reworkReason.trim(),
                            affectedQuantity: Number(reworkQty),
                          }),
                        'Rework record created.',
                      ).then(() => {
                        setReworkReason('');
                        setReworkQty('');
                      })
                    }
                    className="flex-1 h-8 rounded bg-rose-600 text-white font-semibold cursor-pointer"
                  >
                    Create Rework Order
                  </button>
                </div>
              </div>
            )}
            <div className="space-y-2">
              {detail.reworks.map((rw) => (
                <div key={rw.id} className="p-3 rounded-lg border border-slate-200 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-mono font-bold text-[#142B4A]">
                      {rw.rework_number} · {rw.affected_quantity} units ({rw.status})
                    </div>
                    <div className="text-slate-600">{rw.reason}</div>
                  </div>
                  {(rw.status === 'pending' || rw.status === 'in_progress') && permissions.canManageRework && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void runMutation(
                          () =>
                            erpApi.resolveProductionRework(rw.id, {
                              status: 'completed',
                              resolutionNotes: 'Rework completed and verified.',
                            }),
                          'Rework resolved.',
                        )
                      }
                      className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold cursor-pointer shrink-0"
                    >
                      Mark Completed
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            <h3 className="text-sm font-bold text-[#142B4A] flex items-center gap-2">
              <RotateCcw className="w-4 h-4 text-[#F28C28]" />
              <span>Reprint Requests ({detail.reprints.length})</span>
            </h3>
            {permissions.canManageRework && (
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={reprintCat}
                    onChange={(e) => setReprintCat(e.target.value)}
                    className="h-8 px-2 rounded border border-slate-300 bg-white"
                  >
                    <option value="internal_correction">Internal Error Correction</option>
                    <option value="quality_reprint">Quality Failure Reprint</option>
                    <option value="customer_additional">Customer Additional Print</option>
                    <option value="customer_spec_change">Customer Spec Change</option>
                  </select>
                  <input
                    type="number"
                    min={1}
                    value={reprintQty}
                    onChange={(e) => setReprintQty(e.target.value)}
                    placeholder="Reprint qty"
                    className="h-8 px-2.5 rounded border border-slate-300 bg-white"
                  />
                </div>
                <input
                  type="text"
                  value={reprintReason}
                  onChange={(e) => setReprintReason(e.target.value)}
                  placeholder="Reprint reason..."
                  className="w-full h-8 px-2.5 rounded border border-slate-300 bg-white"
                />
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={reprintChargeable}
                      onChange={(e) => setReprintChargeable(e.target.checked)}
                    />
                    <span>Customer Chargeable (Posts to Order Adjustments)</span>
                  </label>
                  {reprintChargeable && (
                    <input
                      type="number"
                      step="0.01"
                      value={reprintEstCost}
                      onChange={(e) => setReprintEstCost(e.target.value)}
                      placeholder="Charge BDT"
                      className="w-28 h-8 px-2 rounded border border-slate-300 bg-white"
                    />
                  )}
                </div>
                <button
                  type="button"
                  disabled={busy || !reprintQty || reprintReason.trim().length < 5}
                  onClick={() =>
                    void runMutation(
                      () =>
                        erpApi.createProductionReprint(card.id, {
                          reprintCategory: reprintCat,
                          reprintQuantity: Number(reprintQty),
                          reason: reprintReason.trim(),
                          customerChargeable: reprintChargeable,
                          estimatedCost: reprintEstCost ? Number(reprintEstCost) : null,
                          autoCreateJob: true,
                        }),
                      'Reprint request logged and linked.',
                    ).then(() => {
                      setReprintQty('');
                      setReprintReason('');
                    })
                  }
                  className="w-full py-1.5 rounded bg-[#142B4A] text-white font-semibold cursor-pointer"
                >
                  Create Reprint Request & Child Job
                </button>
              </div>
            )}
            <div className="space-y-2">
              {detail.reprints.map((rp) => (
                <div key={rp.id} className="p-3 rounded-lg border border-slate-200 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-[#142B4A]">
                      {rp.reprint_number} · {rp.reprint_quantity} pcs
                    </span>
                    <span className="text-[11px] font-semibold uppercase text-slate-600">
                      {rp.reprint_category.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <div className="text-slate-600">{rp.reason}</div>
                  {rp.reprint_production_job_id && onOpenOtherJob && (
                    <button
                      type="button"
                      onClick={() => onOpenOtherJob(Number(rp.reprint_production_job_id))}
                      className="text-[#F28C28] font-semibold hover:underline cursor-pointer"
                    >
                      Open Linked Reprint Job →
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Sub-tab 6: Packaging & Delivery Handover */}
      {subTab === 'packaging_handover' && card && (
        <div className="grid lg:grid-cols-2 gap-6 text-xs">
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            <h3 className="text-sm font-bold text-[#142B4A] flex items-center gap-2">
              <Package className="w-4 h-4 text-[#F28C28]" />
              <span>Packaging Records ({detail.packages.length})</span>
            </h3>
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={pkgType}
                  onChange={(e) => setPkgType(e.target.value)}
                  className="h-8 px-2 rounded border border-slate-300 bg-white"
                >
                  <option value="carton">Corrugated Carton</option>
                  <option value="shrink_wrap">Shrink-Wrapped Bundle</option>
                  <option value="kraft_parcel">Kraft Paper Parcel</option>
                  <option value="pallet">Export / Bulk Pallet</option>
                </select>
                <input
                  type="number"
                  step="0.01"
                  value={pkgWeight}
                  onChange={(e) => setPkgWeight(e.target.value)}
                  placeholder="Weight (kg)"
                  className="h-8 px-2.5 rounded border border-slate-300 bg-white"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600">Units / Pkg</label>
                  <input
                    type="number"
                    min={1}
                    value={pkgUnitsPer}
                    onChange={(e) => setPkgUnitsPer(e.target.value)}
                    className="w-full h-8 px-2 rounded border border-slate-300 bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600">Packages</label>
                  <input
                    type="number"
                    min={1}
                    value={pkgCount}
                    onChange={(e) => setPkgCount(e.target.value)}
                    className="w-full h-8 px-2 rounded border border-slate-300 bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600">Total Packed</label>
                  <input
                    type="number"
                    min={1}
                    value={pkgTotalQty}
                    onChange={(e) => setPkgTotalQty(e.target.value)}
                    className="w-full h-8 px-2 rounded border border-slate-300 bg-white"
                  />
                </div>
              </div>
              <input
                type="text"
                value={pkgNotes}
                onChange={(e) => setPkgNotes(e.target.value)}
                placeholder="Carton labels / corner protection notes..."
                className="w-full h-8 px-2.5 rounded border border-slate-300 bg-white"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void runMutation(
                    () =>
                      erpApi.createProductionPackage(card.id, {
                        packagingType: pkgType,
                        unitsPerPackage: Number(pkgUnitsPer) || 1,
                        packageCount: Number(pkgCount) || 1,
                        totalPackagedQuantity: Number(pkgTotalQty) || 1,
                        weightKg: pkgWeight ? Number(pkgWeight) : null,
                        packagingMaterialNotes: pkgNotes.trim() || null,
                        markHandoverReady: true,
                      }),
                    'Production package logged.',
                  )
                }
                className="w-full py-1.5 rounded bg-[#142B4A] text-white font-semibold cursor-pointer"
              >
                Save Package & Update Packed Qty
              </button>
            </div>

            <div className="space-y-2">
              {detail.packages.map((p) => (
                <div key={p.id} className="p-2.5 rounded border border-slate-200 flex justify-between">
                  <span>
                    <strong className="font-mono">{p.package_code}</strong> · {p.package_count} x{' '}
                    {p.packaging_type}
                  </span>
                  <span className="font-bold tabular-nums">{p.total_packaged_quantity} pcs</span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            <h3 className="text-sm font-bold text-[#142B4A]">
              Quality Release Gate & Delivery Handover (Phase 13 Boundary)
            </h3>

            {detail.qualityGate && (
              <div
                className={`p-3.5 rounded-lg border space-y-2 ${
                  detail.qualityGate.canComplete
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                <div className="font-bold flex items-center gap-1.5">
                  {detail.qualityGate.canComplete ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                  )}
                  <span>
                    {detail.qualityGate.canComplete
                      ? 'Quality & Packaging Gates Cleared — Ready to Complete'
                      : 'Completion Gate Blockers Active'}
                  </span>
                </div>
                {detail.qualityGate.blockers.length > 0 && (
                  <ul className="list-disc pl-5 space-y-1">
                    {detail.qualityGate.blockers.map((b, i) => (
                      <li key={i}>{isBn ? b.messageBn : b.messageEn}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {permissions.canComplete && job.status !== 'completed' && (
              <div className="space-y-3 pt-2">
                <textarea
                  rows={2}
                  value={completionNotes}
                  onChange={(e) => setCompletionNotes(e.target.value)}
                  placeholder="Handover / final count notes for Delivery Desk..."
                  className="w-full rounded-lg border border-slate-300 p-2.5"
                />
                <button
                  type="button"
                  disabled={busy || !detail.qualityGate?.canComplete}
                  onClick={() =>
                    void runMutation(
                      () =>
                        erpApi.completeProductionJob(card.id, {
                          completionNotes: completionNotes.trim() || null,
                          confirmDeliveryHandover: true,
                        }),
                      'Production marked complete and ready_for_dispatch for Delivery!',
                    )
                  }
                  className="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-500 text-white font-bold cursor-pointer"
                >
                  Complete Production & Mark Delivery Handover Ready
                </button>
              </div>
            )}

            {job.status === 'completed' && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 font-semibold">
                Job marked completed & handover-ready. Courier shipment records will be dispatched via Phase 13 Delivery Management.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Sub-tab 7: Cost Tracking (Strictly Restricted to production.view_costs) */}
      {subTab === 'costs' && permissions.canViewCosts && card && (
        <div className="space-y-4 text-xs">
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>
              {isBn ? detail.costSummary.limitationNoteBn : detail.costSummary.limitationNoteEn}
            </span>
          </div>

          <div className="grid sm:grid-cols-4 gap-4">
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="text-slate-500">Quoted / Estimated Cost</div>
              <div className="text-lg font-bold text-[#142B4A] tabular-nums">
                {formatBdt(detail.costSummary.quotedEstimatedTotal)}
              </div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="text-slate-500">Planned Operational Cost</div>
              <div className="text-lg font-bold text-[#142B4A] tabular-nums">
                {formatBdt(detail.costSummary.plannedTotal)}
              </div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="text-slate-500">Recorded Operational Cost</div>
              <div className="text-lg font-bold text-[#142B4A] tabular-nums">
                {formatBdt(detail.costSummary.recordedOperationalTotal)}
              </div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="text-slate-500">Cost Variance</div>
              <div className="text-lg font-bold text-[#F28C28] tabular-nums">
                {formatBdt(detail.costSummary.varianceAmount)}{' '}
                {detail.costSummary.variancePercent !== null
                  ? `(${detail.costSummary.variancePercent}%)`
                  : ''}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#142B4A]">Record Operational Cost Item</h3>
            <div className="grid sm:grid-cols-5 gap-2.5">
              <select
                value={costStage}
                onChange={(e) => setCostStage(e.target.value)}
                className="h-9 px-2 rounded-lg border border-slate-300 bg-white"
              >
                <option value="planned">Planned</option>
                <option value="recorded_operational">Recorded Operational</option>
              </select>
              <select
                value={costCat}
                onChange={(e) => setCostCat(e.target.value)}
                className="h-9 px-2 rounded-lg border border-slate-300 bg-white"
              >
                <option value="material">Material</option>
                <option value="printing">Printing</option>
                <option value="machine_setup">Machine Setup</option>
                <option value="labor">Labor</option>
                <option value="finishing">Finishing</option>
                <option value="outsourced">Outsourced</option>
                <option value="packaging">Packaging</option>
                <option value="wastage">Wastage</option>
                <option value="rework">Rework</option>
              </select>
              <input
                type="text"
                value={costDesc}
                onChange={(e) => setCostDesc(e.target.value)}
                placeholder="Description..."
                className="sm:col-span-2 h-9 px-2.5 rounded-lg border border-slate-300"
              />
              <div className="flex gap-2">
                <input
                  type="number"
                  step="0.01"
                  value={costAmt}
                  onChange={(e) => setCostAmt(e.target.value)}
                  placeholder="BDT"
                  className="w-24 h-9 px-2 rounded-lg border border-slate-300"
                />
                <button
                  type="button"
                  disabled={busy || costDesc.trim().length < 3}
                  onClick={() =>
                    void runMutation(
                      () =>
                        erpApi.recordProductionCost(card.id, {
                          costStage,
                          costCategory: costCat,
                          description: costDesc.trim(),
                          amount: costAmt ? Number(costAmt) : null,
                          valuationStatus: costAmt ? 'manual_estimate' : 'unavailable_pending_phase11',
                        }),
                      'Operational cost record added.',
                    ).then(() => {
                      setCostDesc('');
                      setCostAmt('');
                    })
                  }
                  className="flex-1 h-9 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer"
                >
                  Save
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Sub-tab 8: Versions & History */}
      {subTab === 'history' && (
        <div className="grid lg:grid-cols-2 gap-6 text-xs">
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#142B4A]">
              Immutable Job Card Versions ({detail.versions.length})
            </h3>
            <div className="space-y-2">
              {detail.versions.map((v) => (
                <div key={v.id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="font-bold text-[#142B4A]">
                    v{v.version_number} · {v.change_type}
                  </div>
                  <div className="text-slate-600">{v.change_reason}</div>
                  <div className="text-[11px] text-slate-400">
                    {v.changed_by_name || 'System'} · {new Date(v.created_at).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#142B4A]">Stage History & Audit Trail</h3>
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {detail.statusHistory.map((h) => (
                <div key={h.id} className="p-2.5 rounded-lg border border-slate-200">
                  <div className="font-semibold text-[#142B4A] uppercase">
                    {h.from_stage_key || 'START'} → {h.to_stage_key}
                  </div>
                  <div className="text-slate-600">{h.notes}</div>
                  <div className="text-[11px] text-slate-400">
                    {h.changed_by_name || 'System'} · {new Date(h.created_at).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <PrintableDocumentModal
        open={printOpen}
        title={`${card?.job_card_number || job.job_number} — Printable A4 Job Card`}
        htmlContent={printHtml}
        loading={printLoading}
        onClose={() => setPrintOpen(false)}
      />
    </div>
  );
}
