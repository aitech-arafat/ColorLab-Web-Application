import React, { useState } from 'react';
import { AlertTriangle, Calendar, Clock, Plus } from 'lucide-react';
import { ErpEmptyState } from '../../../components/admin/ErpPrimitives';
import { erpApi } from '../../../services/erpApi';
import type { ManagedUserView } from '../../../types/auth';
import type { ProductionCalendarPayload, ProductionMachineItem } from '../../../types/erp';
import { PRODUCTION_STAGE_META, getPriorityBadgeClass } from './ProductionHelpers';

interface ProductionCalendarTabProps {
  isBn: boolean;
  canManageSchedules: boolean;
  calendar: ProductionCalendarPayload;
  machines: ProductionMachineItem[];
  staffUsers: ManagedUserView[];
  startDate: string;
  endDate: string;
  machineFilterId: string;
  staffFilterId: string;
  onStartDateChange: (val: string) => void;
  onEndDateChange: (val: string) => void;
  onMachineFilterChange: (val: string) => void;
  onStaffFilterChange: (val: string) => void;
  onOpenJobDetail: (jobId: number) => void;
  onRefresh: () => Promise<void>;
}

export function ProductionCalendarTab({
  isBn,
  canManageSchedules,
  calendar,
  machines,
  staffUsers,
  startDate,
  endDate,
  machineFilterId,
  staffFilterId,
  onStartDateChange,
  onEndDateChange,
  onMachineFilterChange,
  onStaffFilterChange,
  onOpenJobDetail,
  onRefresh,
}: ProductionCalendarTabProps) {
  const [jobCardId, setJobCardId] = useState('');
  const [machineId, setMachineId] = useState('');
  const [assignedStaffId, setAssignedStaffId] = useState('');
  const [scheduledStart, setScheduledStart] = useState('');
  const [scheduledEnd, setScheduledEnd] = useState('');
  const [priority, setPriority] = useState('normal');
  const [notes, setNotes] = useState('');
  const [allowOverride, setAllowOverride] = useState(false);
  const [overrideReason, setOverrideReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleCreateSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!jobCardId || !scheduledStart || !scheduledEnd) {
      setError('Select a Job Card, start time, and end time.');
      return;
    }
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await erpApi.createProductionSchedule({
        jobCardId: Number(jobCardId),
        machineId: machineId ? Number(machineId) : null,
        assignedStaffId: assignedStaffId ? Number(assignedStaffId) : null,
        scheduledStart: new Date(scheduledStart).toISOString(),
        scheduledEnd: new Date(scheduledEnd).toISOString(),
        priority,
        notes: notes.trim() || null,
        allowSoftConflictOverride: allowOverride,
        overrideReason: allowOverride ? overrideReason.trim() || null : null,
      });
      setNotice(
        res.conflicts && res.conflicts.length > 0
          ? `Schedule created with ${res.conflicts.length} soft conflict warning(s) logged.`
          : 'Production schedule allocated cleanly.',
      );
      setJobCardId('');
      setNotes('');
      setAllowOverride(false);
      setOverrideReason('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create schedule slot.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Filter Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div>
          <label className="block font-semibold text-slate-600 mb-1">
            {isBn ? 'শুরুর তারিখ' : 'From Date'}
          </label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => onStartDateChange(e.target.value)}
            className="w-full h-9 px-2.5 rounded-lg border border-slate-300"
          />
        </div>
        <div>
          <label className="block font-semibold text-slate-600 mb-1">
            {isBn ? 'শেষ তারিখ' : 'To Date'}
          </label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => onEndDateChange(e.target.value)}
            className="w-full h-9 px-2.5 rounded-lg border border-slate-300"
          />
        </div>
        <div>
          <label className="block font-semibold text-slate-600 mb-1">
            {isBn ? 'মেশিন ফিল্টার' : 'Filter by Machine'}
          </label>
          <select
            value={machineFilterId}
            onChange={(e) => onMachineFilterChange(e.target.value)}
            className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white"
          >
            <option value="">All Machines</option>
            {machines.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({m.machineCode})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block font-semibold text-slate-600 mb-1">
            {isBn ? 'অপারেটর / স্টাফ' : 'Filter by Staff'}
          </label>
          <select
            value={staffFilterId}
            onChange={(e) => onStaffFilterChange(e.target.value)}
            className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white"
          >
            <option value="">All Staff</option>
            {staffUsers.map((u) => (
              <option key={u.id} value={u.id}>
                {u.fullName}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Scheduled Slots Timeline */}
        <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-[#F7F8FA] flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#142B4A] flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#F28C28]" />
              <span>
                {isBn
                  ? `নির্ধারিত প্রোডাকশন স্লট (${calendar.schedules.length})`
                  : `Scheduled Machine & Staff Slots (${calendar.schedules.length})`}
              </span>
            </h3>
            <span className="text-[11px] text-slate-500">Asia/Dhaka (UTC+6)</span>
          </div>

          {calendar.schedules.length === 0 ? (
            <div className="p-8">
              <ErpEmptyState
                title={isBn ? 'কোনো শিডিউল স্লট পাওয়া যায়নি' : 'No Scheduled Production Slots'}
                description={
                  isBn
                    ? 'ডানপাশের ফর্ম ব্যবহার করে মেশিন ও অপারেটরের জন্য সময় নির্ধারণ করুন।'
                    : 'Use the allocation form or select an item from the unscheduled queue to assign machine & staff capacity.'
                }
              />
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {calendar.schedules.map((slot) => {
                const stMeta = PRODUCTION_STAGE_META[slot.currentStageKey];
                return (
                  <div key={slot.id} className="p-4 text-xs space-y-1.5 hover:bg-slate-50">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenJobDetail(slot.productionJobId)}
                        className="font-mono font-bold text-sm text-[#142B4A] hover:text-[#F28C28] cursor-pointer"
                      >
                        {slot.jobCardNumber} · {slot.orderNumber}
                      </button>
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded border text-[10px] font-bold uppercase ${getPriorityBadgeClass(slot.priority)}`}
                        >
                          {slot.priority}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold uppercase text-[10px]">
                          {slot.scheduleStatus}
                        </span>
                      </div>
                    </div>

                    <div className="font-medium text-slate-800">{slot.productNameEn}</div>

                    <div className="flex flex-wrap gap-3 text-[11px] text-slate-600">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-[#F28C28]" />
                        {new Date(slot.scheduledStart).toLocaleString()} →{' '}
                        {new Date(slot.scheduledEnd).toLocaleString()}
                      </span>
                      <span>
                        Machine: <strong>{slot.machineName || 'Unassigned'}</strong>
                      </span>
                      <span>
                        Staff: <strong>{slot.assignedStaffName || 'Unassigned'}</strong>
                      </span>
                      <span className={`px-1.5 rounded border ${stMeta.badgeClass}`}>
                        {isBn ? stMeta.bn : stMeta.en}
                      </span>
                    </div>

                    {slot.conflictOverrideReason && (
                      <div className="flex items-center gap-1 text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>Override logged: {slot.conflictOverrideReason}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Column: Allocation Form + Unscheduled Queue */}
        <div className="lg:col-span-5 space-y-6">
          {canManageSchedules && (
            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
              <h3 className="text-sm font-bold text-[#142B4A] flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-[#F28C28]" />
                <span>{isBn ? 'শিডিউল স্লট বরাদ্দ' : 'Allocate Schedule Slot'}</span>
              </h3>

              {error && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs">
                  {error}
                </div>
              )}
              {notice && (
                <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs">
                  {notice}
                </div>
              )}

              <form onSubmit={(e) => void handleCreateSchedule(e)} className="space-y-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Job Card * (from unscheduled queue or ID)
                  </label>
                  <select
                    value={jobCardId}
                    onChange={(e) => setJobCardId(e.target.value)}
                    required
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="">Select Job Card...</option>
                    {calendar.unscheduledQueue.map((u) => (
                      <option key={u.jobCardId} value={u.jobCardId}>
                        {u.jobCardNumber} — {u.productNameEn} ({u.quantityTarget} pcs)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Machine</label>
                    <select
                      value={machineId}
                      onChange={(e) => setMachineId(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white"
                    >
                      <option value="">Manual / No Machine</option>
                      {machines.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} ({m.operatingStatus})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Operator</label>
                    <select
                      value={assignedStaffId}
                      onChange={(e) => setAssignedStaffId(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white"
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

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Start *</label>
                    <input
                      type="datetime-local"
                      required
                      value={scheduledStart}
                      onChange={(e) => setScheduledStart(e.target.value)}
                      className="w-full h-9 px-2 rounded-lg border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">End *</label>
                    <input
                      type="datetime-local"
                      required
                      value={scheduledEnd}
                      onChange={(e) => setScheduledEnd(e.target.value)}
                      className="w-full h-9 px-2 rounded-lg border border-slate-300"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Priority</label>
                    <select
                      value={priority}
                      onChange={(e) => setPriority(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white"
                    >
                      <option value="normal">Normal</option>
                      <option value="high">High</option>
                      <option value="urgent">Urgent</option>
                      <option value="scheduled">Scheduled</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Notes</label>
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Shift or batch notes"
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-300"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 cursor-pointer text-amber-800">
                  <input
                    type="checkbox"
                    checked={allowOverride}
                    onChange={(e) => setAllowOverride(e.target.checked)}
                  />
                  <span>Override soft conflict (e.g. outside regular shop hours)</span>
                </label>

                {allowOverride && (
                  <input
                    type="text"
                    required
                    value={overrideReason}
                    onChange={(e) => setOverrideReason(e.target.value)}
                    placeholder="Reason for soft conflict override..."
                    className="w-full h-9 px-2.5 rounded-lg border border-amber-300"
                  />
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2 rounded-lg bg-[#142B4A] hover:bg-[#1E3B63] text-white font-semibold cursor-pointer"
                >
                  {submitting ? 'Allocating...' : 'Validate Conflicts & Save Slot'}
                </button>
              </form>
            </div>
          )}

          {/* Unscheduled Queue */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-[#F7F8FA]">
              <h3 className="text-sm font-bold text-[#142B4A]">
                {isBn
                  ? `শিডিউলহীন জব কিউ (${calendar.unscheduledQueue.length})`
                  : `Unscheduled Jobs Queue (${calendar.unscheduledQueue.length})`}
              </h3>
            </div>
            {calendar.unscheduledQueue.length === 0 ? (
              <div className="p-4 text-xs text-slate-500">
                All active jobs have scheduled slots.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 max-h-64 overflow-y-auto">
                {calendar.unscheduledQueue.map((u) => (
                  <div
                    key={u.jobCardId}
                    className="p-3 text-xs flex items-center justify-between gap-2"
                  >
                    <div>
                      <button
                        type="button"
                        onClick={() => onOpenJobDetail(u.productionJobId)}
                        className="font-mono font-bold text-[#142B4A] hover:text-[#F28C28] cursor-pointer"
                      >
                        {u.jobCardNumber}
                      </button>
                      <div className="text-slate-600">{u.productNameEn}</div>
                      <div className="text-[11px] text-slate-400">
                        {u.orderNumber} · {u.quantityTarget} pcs · {u.status}
                      </div>
                    </div>
                    {canManageSchedules && (
                      <button
                        type="button"
                        onClick={() => setJobCardId(String(u.jobCardId))}
                        className="px-2.5 py-1 rounded border border-slate-300 text-[#142B4A] font-semibold hover:bg-slate-50 cursor-pointer shrink-0"
                      >
                        Select
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
