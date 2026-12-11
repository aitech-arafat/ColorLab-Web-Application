import React, { useState } from 'react';
import { CheckCircle2, Cpu, Wrench } from 'lucide-react';
import { ErpEmptyState } from '../../../components/admin/ErpPrimitives';
import { erpApi } from '../../../services/erpApi';
import type { MachineAvailabilityWindowItem, ProductionMachineItem } from '../../../types/erp';

interface ProductionMachinesTabProps {
  isBn: boolean;
  canManageMachines: boolean;
  machines: ProductionMachineItem[];
  windows: MachineAvailabilityWindowItem[];
  onRefresh: () => Promise<void>;
}

export function ProductionMachinesTab({
  isBn,
  canManageMachines,
  machines,
  windows,
  onRefresh,
}: ProductionMachinesTabProps) {
  const [editingMachineId, setEditingMachineId] = useState<number | null>(null);
  const [operatingStatus, setOperatingStatus] = useState('available');
  const [capacityPerHour, setCapacityPerHour] = useState('');
  const [setupDuration, setSetupDuration] = useState('15');
  const [maintenanceNotes, setMaintenanceNotes] = useState('');

  const [downtimeMachineId, setDowntimeMachineId] = useState('');
  const [windowType, setWindowType] = useState('maintenance');
  const [reasonCode, setReasonCode] = useState('maintenance');
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [notes, setNotes] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const openEditMachine = (m: ProductionMachineItem) => {
    setEditingMachineId(m.id);
    setOperatingStatus(m.operatingStatus);
    setCapacityPerHour(m.capacityPerHour ? String(m.capacityPerHour) : '');
    setSetupDuration(String(m.setupDurationMinutes));
    setMaintenanceNotes(m.maintenanceNotes || '');
  };

  const handleSaveMachine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMachineId) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await erpApi.updateProductionMachine(editingMachineId, {
        operatingStatus,
        capacityPerHour: capacityPerHour ? Number(capacityPerHour) : null,
        setupDurationMinutes: Number(setupDuration) || 0,
        maintenanceNotes: maintenanceNotes.trim() || null,
      });
      setEditingMachineId(null);
      setNotice('Machine capacity & status updated.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update machine.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateWindow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!downtimeMachineId || !startsAt || !notes.trim()) {
      setError('Select machine, start time, and notes for maintenance/downtime.');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await erpApi.createProductionMachineWindow(Number(downtimeMachineId), {
        windowType,
        reasonCode,
        startsAt: new Date(startsAt).toISOString(),
        endsAt: endsAt ? new Date(endsAt).toISOString() : null,
        notes: notes.trim(),
      });
      setNotice(
        `Window logged (${res.impactedSchedulesCount} active schedule slot(s) overlapping this window).`,
      );
      setNotes('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to record machine window.');
    } finally {
      setBusy(false);
    }
  };

  const handleResolveWindow = async (windowId: number) => {
    setBusy(true);
    setError(null);
    try {
      await erpApi.resolveProductionMachineWindow(windowId, {
        status: 'resolved',
        resolutionNotes: 'Machine checked and restored to operational service.',
      });
      setNotice('Machine availability window resolved.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to resolve window.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs">
          {notice}
        </div>
      )}

      {/* Machines Directory */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-[#F7F8FA] flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#142B4A] flex items-center gap-2">
            <Cpu className="w-4 h-4 text-[#F28C28]" />
            <span>
              {isBn
                ? `প্রিন্টিং মেশিন ও ক্যাপাসিটি (${machines.length})`
                : `Printing Machines & Equipment Capacity (${machines.length})`}
            </span>
          </h3>
        </div>

        {machines.length === 0 ? (
          <div className="p-8">
            <ErpEmptyState
              title={isBn ? 'কোনো মেশিন নিবন্ধিত নেই' : 'No Printing Machines Configured'}
              description={
                isBn
                  ? 'ColorLab Printers কোনো কাল্পনিক মেশিন বা ক্যাপাসিটি তৈরি করে না। Admin সেটআপ থেকে বাস্তব মেশিন যোগ করা হলে এখানে প্রদর্শিত হবে।'
                  : 'Zero synthetic equipment records are seeded. Machines added to printing_machines appear here with real capacity and maintenance state.'
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Code & Machine</th>
                  <th className="px-4 py-2.5 font-semibold">Category & Tech</th>
                  <th className="px-4 py-2.5 font-semibold">Capacity</th>
                  <th className="px-4 py-2.5 font-semibold">Operating Status</th>
                  <th className="px-4 py-2.5 font-semibold">Scheduled Slots</th>
                  {canManageMachines && <th className="px-4 py-2.5 font-semibold text-right">Edit</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {machines.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="font-bold text-[#142B4A]">{m.name}</div>
                      <div className="font-mono text-[11px] text-slate-500">{m.machineCode}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div>{m.machineCategory.replace(/_/g, ' ')}</div>
                      <div className="text-[11px] text-slate-500">{m.printingTechnology}</div>
                    </td>
                    <td className="px-4 py-3 tabular-nums">
                      {m.capacityPerHour ? (
                        <div>
                          <strong>{m.capacityPerHour}</strong> {m.capacityUnit}
                        </div>
                      ) : (
                        <span className="text-amber-700">Capacity unavailable</span>
                      )}
                      <div className="text-[11px] text-slate-500">
                        Setup: {m.setupDurationMinutes} min
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block px-2 py-0.5 rounded border text-[11px] font-semibold uppercase ${
                          ['available', 'scheduled', 'in_operation'].includes(m.operatingStatus)
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-rose-50 text-rose-800 border-rose-200'
                        }`}
                      >
                        {m.operatingStatus.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3 tabular-nums font-bold text-[#142B4A]">
                      {m.activeScheduleCount}
                    </td>
                    {canManageMachines && (
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => openEditMachine(m)}
                          className="px-2.5 py-1 rounded border border-slate-300 text-[#142B4A] font-semibold hover:bg-slate-50 cursor-pointer"
                        >
                          Configure
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {editingMachineId && canManageMachines && (
          <form
            onSubmit={(e) => void handleSaveMachine(e)}
            className="p-4 border-t border-slate-200 bg-slate-50 grid sm:grid-cols-4 gap-3 text-xs"
          >
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Operating Status</label>
              <select
                value={operatingStatus}
                onChange={(e) => setOperatingStatus(e.target.value)}
                className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white"
              >
                <option value="available">Available</option>
                <option value="scheduled">Scheduled</option>
                <option value="in_operation">In Operation</option>
                <option value="temporarily_unavailable">Temporarily Unavailable</option>
                <option value="under_maintenance">Under Maintenance</option>
                <option value="out_of_service">Out of Service</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Capacity / Hour</label>
              <input
                type="number"
                step="0.01"
                value={capacityPerHour}
                onChange={(e) => setCapacityPerHour(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Setup Minutes</label>
              <input
                type="number"
                min={0}
                value={setupDuration}
                onChange={(e) => setSetupDuration(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white"
              />
            </div>
            <div className="flex items-end gap-2">
              <button
                type="submit"
                disabled={busy}
                className="flex-1 h-9 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer"
              >
                Save Config
              </button>
              <button
                type="button"
                onClick={() => setEditingMachineId(null)}
                className="px-3 h-9 rounded-lg border border-slate-300 bg-white text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
            </div>
            <div className="sm:col-span-4">
              <input
                type="text"
                value={maintenanceNotes}
                onChange={(e) => setMaintenanceNotes(e.target.value)}
                placeholder="Maintenance / operating notes..."
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white"
              />
            </div>
          </form>
        )}
      </div>

      {/* Machine Availability / Downtime Windows */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-[#F7F8FA]">
            <h3 className="text-sm font-bold text-[#142B4A] flex items-center gap-2">
              <Wrench className="w-4 h-4 text-[#F28C28]" />
              <span>
                {isBn
                  ? `মেইনটেন্যান্স ও ডাউনটাইম উইন্ডো (${windows.length})`
                  : `Maintenance & Downtime Windows (${windows.length})`}
              </span>
            </h3>
          </div>
          {windows.length === 0 ? (
            <div className="p-6 text-xs text-slate-500">
              No downtime or maintenance windows recorded.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {windows.map((w) => (
                <div key={w.id} className="p-3.5 text-xs flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="font-bold text-[#142B4A]">
                      {w.machineName} ({w.machineCode}) ·{' '}
                      <span className="uppercase">{w.windowType}</span>
                    </div>
                    <div className="text-slate-600">{w.notes}</div>
                    <div className="text-[11px] text-slate-500">
                      {new Date(w.startsAt).toLocaleString()}
                      {w.endsAt ? ` → ${new Date(w.endsAt).toLocaleString()}` : ' → Ongoing'} ·{' '}
                      Status: <strong>{w.status}</strong>
                    </div>
                  </div>
                  {canManageMachines && (w.status === 'active' || w.status === 'scheduled') && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleResolveWindow(w.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold cursor-pointer shrink-0"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Resolve</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {canManageMachines && (
          <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#142B4A]">
              {isBn ? 'ডাউনটাইম / মেইনটেন্যান্স লগ করুন' : 'Log Maintenance / Breakdown'}
            </h3>
            <form onSubmit={(e) => void handleCreateWindow(e)} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Machine *</label>
                <select
                  required
                  value={downtimeMachineId}
                  onChange={(e) => setDowntimeMachineId(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white"
                >
                  <option value="">Select machine...</option>
                  {machines.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.machineCode})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Window Type</label>
                  <select
                    value={windowType}
                    onChange={(e) => setWindowType(e.target.value)}
                    className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="maintenance">Planned Maintenance</option>
                    <option value="downtime">Unplanned Downtime</option>
                    <option value="unavailable">Unavailable</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Reason Code</label>
                  <select
                    value={reasonCode}
                    onChange={(e) => setReasonCode(e.target.value)}
                    className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="maintenance">Maintenance</option>
                    <option value="machine_breakdown">Machine Breakdown</option>
                    <option value="power_interruption">Power Interruption</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Starts At *</label>
                  <input
                    type="datetime-local"
                    required
                    value={startsAt}
                    onChange={(e) => setStartsAt(e.target.value)}
                    className="w-full h-9 px-2 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Ends At</label>
                  <input
                    type="datetime-local"
                    value={endsAt}
                    onChange={(e) => setEndsAt(e.target.value)}
                    className="w-full h-9 px-2 rounded-lg border border-slate-300"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Notes *</label>
                <textarea
                  rows={2}
                  required
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Describe service issue or scheduled maintenance..."
                  className="w-full rounded-lg border border-slate-300 p-2"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer"
              >
                Log Machine Window
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
