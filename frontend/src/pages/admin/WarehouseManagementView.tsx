import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  MapPin,
  Plus,
  RefreshCw,
  Shield,
  Trash2,
  Warehouse,
} from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { useLanguage } from '../../app/LanguageContext';
import {
  ErpEmptyState,
  ErpModal,
  ErpStatusBadge,
  formatBdt,
} from '../../components/admin/ErpPrimitives';
import { authApi } from '../../services/authApi';
import { inventoryPurchaseApi } from '../../services/inventoryPurchaseApi';
import type { ManagedUserView } from '../../types/auth';
import type { WarehouseDetailPayload, WarehouseSummary } from '../../types/erp';

export function WarehouseManagementView() {
  const { language } = useLanguage();
  const isBn = language === 'bn';
  const { hasAnyPermission } = useAuth();
  const canManageWarehouses = hasAnyPermission('inventory.manage_warehouses', 'inventory.manage');

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [warehouses, setWarehouses] = useState<WarehouseSummary[]>([]);
  const [selectedDetail, setSelectedDetail] = useState<WarehouseDetailPayload | null>(null);
  const [staffUsers, setStaffUsers] = useState<ManagedUserView[]>([]);
  const [assignments, setAssignments] = useState<Array<Record<string, any>>>([]);

  const [whModalOpen, setWhModalOpen] = useState(false);
  const [whForm, setWhForm] = useState({
    code: '',
    name: '',
    warehouseType: 'main_store',
    location: '',
    phone: '',
    address: '',
    storageInstructions: '',
    isDefault: false,
  });

  const [locForm, setLocForm] = useState({
    locationCode: '',
    zoneName: '',
    rackCode: '',
    shelfCode: '',
    binCode: '',
    storageRestriction: '',
  });

  const [assignForm, setAssignForm] = useState({
    userId: '',
    warehouseId: '',
    canView: true,
    canTransact: true,
    canApprove: false,
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [whRes, staffRes, assignRes] = await Promise.all([
        inventoryPurchaseApi.listWarehouses(),
        canManageWarehouses ? authApi.listUsers({ limit: 100 }).catch(() => ({ users: [] })) : Promise.resolve({ users: [] }),
        canManageWarehouses
          ? inventoryPurchaseApi.listWarehouseStaffAssignments().catch(() => ({ items: [] }))
          : Promise.resolve({ items: [] }),
      ]);
      setWarehouses(whRes.items);
      setStaffUsers((staffRes.users ?? []).filter((u) => !u.roles.includes('customer')));
      setAssignments(assignRes.items ?? []);
      if (whRes.items[0] && !selectedDetail) {
        const d = await inventoryPurchaseApi.getWarehouseDetail(whRes.items[0].id);
        setSelectedDetail(d);
      }
      if (whRes.items[0]) {
        setAssignForm((p) => ({ ...p, warehouseId: p.warehouseId || String(whRes.items[0].id) }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load warehouses.');
    } finally {
      setLoading(false);
    }
  }, [canManageWarehouses, selectedDetail]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openWarehouse = async (id: number) => {
    setBusy(true);
    try {
      const d = await inventoryPurchaseApi.getWarehouseDetail(id);
      setSelectedDetail(d);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load warehouse details.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateWarehouse = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const d = await inventoryPurchaseApi.createWarehouse({
        ...whForm,
        location: whForm.location || null,
        phone: whForm.phone || null,
        address: whForm.address || null,
        storageInstructions: whForm.storageInstructions || null,
      });
      setSelectedDetail(d);
      setWhModalOpen(false);
      setWhForm({
        code: '',
        name: '',
        warehouseType: 'main_store',
        location: '',
        phone: '',
        address: '',
        storageInstructions: '',
        isDefault: false,
      });
      await loadAll();
      setNotice(isBn ? 'নতুন ওয়্যারহাউস তৈরি হয়েছে।' : 'Warehouse created.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Warehouse creation failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDetail) return;
    setBusy(true);
    try {
      await inventoryPurchaseApi.createWarehouseLocation({
        warehouseId: selectedDetail.warehouse.id,
        locationCode: locForm.locationCode.trim(),
        zoneName: locForm.zoneName.trim() || null,
        rackCode: locForm.rackCode.trim() || null,
        shelfCode: locForm.shelfCode.trim() || null,
        binCode: locForm.binCode.trim() || null,
        storageRestriction: locForm.storageRestriction.trim() || null,
      });
      setLocForm({
        locationCode: '',
        zoneName: '',
        rackCode: '',
        shelfCode: '',
        binCode: '',
        storageRestriction: '',
      });
      await openWarehouse(selectedDetail.warehouse.id);
      setNotice('Warehouse bin/rack location added.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create bin location.');
    } finally {
      setBusy(false);
    }
  };

  const handleAssignStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignForm.userId || !assignForm.warehouseId) return;
    setBusy(true);
    try {
      await inventoryPurchaseApi.upsertWarehouseStaffAssignment({
        userId: Number(assignForm.userId),
        warehouseId: Number(assignForm.warehouseId),
        canView: assignForm.canView,
        canTransact: assignForm.canTransact,
        canApprove: assignForm.canApprove,
      });
      const res = await inventoryPurchaseApi.listWarehouseStaffAssignments();
      setAssignments(res.items);
      if (selectedDetail) await openWarehouse(selectedDetail.warehouse.id);
      setNotice('Staff warehouse access saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Assignment failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white rounded-xl border border-slate-200 p-5">
        <div>
          <h2 className="text-xl font-bold text-[#142B4A]">
            {isBn ? 'ওয়্যারহাউস, র‍্যাক ও বিন ব্যবস্থাপনা' : 'Warehouses, Bin Locations & Staff Access'}
          </h2>
          <p className="text-xs text-slate-500">
            {isBn
              ? 'একাধিক স্টোর, প্রেস ফ্লোর, ফিনিশড গুডস ও কোয়ারেন্টিন লোকেশন এবং স্টাফ এক্সেস নিয়ন্ত্রণ।'
              : 'Configure multi-location stores, press-floor holding zones, rack/bin locations, and per-warehouse staff scoping.'}
          </p>
        </div>
        <div className="flex gap-2">
          {canManageWarehouses && (
            <button
              type="button"
              onClick={() => setWhModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#F28C28] hover:bg-[#D97718] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{isBn ? 'নতুন ওয়্যারহাউস' : 'New Warehouse'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadAll()}
            className="p-2 rounded-lg border border-slate-200 text-slate-600 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs text-emerald-800">
          <CheckCircle2 className="w-4 h-4" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="rounded-lg bg-rose-50 border border-rose-200 px-4 py-3 text-xs text-rose-800">
          {error}
        </div>
      )}

      {warehouses.length === 0 ? (
        <ErpEmptyState
          title="No Warehouses Visible"
          description="Create your physical warehouses (Main Store, Ink Vault, Dispatch Store) to begin stocking items."
        />
      ) : (
        <div className="grid lg:grid-cols-12 gap-6 text-xs">
          <div className="lg:col-span-4 space-y-2.5">
            {warehouses.map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => void openWarehouse(w.id)}
                className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer space-y-1.5 ${
                  selectedDetail?.warehouse.id === w.id
                    ? 'bg-[#142B4A] text-white border-[#142B4A]'
                    : 'bg-white border-slate-200 hover:border-[#F28C28]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold flex items-center gap-1.5">
                    <Warehouse className="w-3.5 h-3.5 text-[#F28C28]" />
                    {w.code}
                  </span>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${selectedDetail?.warehouse.id === w.id ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'}`}>
                    {w.warehouseType.replace(/_/g, ' ')}
                  </span>
                </div>
                <div className="font-bold text-sm">{w.name}</div>
                <div className={`tabular-nums ${selectedDetail?.warehouse.id === w.id ? 'text-slate-200' : 'text-slate-500'}`}>
                  Bins: {w.locationCount} · SKUs: {w.stockedSkus} · On Hand: {w.totalOnHand}
                  {w.totalValuation !== null ? ` · ${formatBdt(w.totalValuation)}` : ''}
                </div>
              </button>
            ))}
          </div>

          <div className="lg:col-span-8 space-y-6">
            {selectedDetail && (
              <>
                <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-base font-bold text-[#142B4A]">
                        {selectedDetail.warehouse.code} — {selectedDetail.warehouse.name}
                      </h3>
                      <p className="text-slate-500">
                        {selectedDetail.warehouse.address || selectedDetail.warehouse.location || 'Cumilla, Bangladesh'}
                      </p>
                    </div>
                    <ErpStatusBadge status={selectedDetail.warehouse.isActive ? 'active' : 'inactive'} />
                  </div>

                  <div className="space-y-3">
                    <h4 className="font-bold text-[#142B4A] flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#F28C28]" />
                      <span>Bin & Rack Locations ({selectedDetail.locations.length})</span>
                    </h4>
                    {canManageWarehouses && (
                      <form onSubmit={(e) => void handleAddLocation(e)} className="grid sm:grid-cols-6 gap-2 p-3 rounded-lg bg-slate-50 border border-slate-200">
                        <input required placeholder="Bin Code *" value={locForm.locationCode} onChange={(e) => setLocForm({ ...locForm, locationCode: e.target.value })} className="h-8 px-2 rounded border border-slate-300 bg-white" />
                        <input placeholder="Zone" value={locForm.zoneName} onChange={(e) => setLocForm({ ...locForm, zoneName: e.target.value })} className="h-8 px-2 rounded border border-slate-300 bg-white" />
                        <input placeholder="Rack" value={locForm.rackCode} onChange={(e) => setLocForm({ ...locForm, rackCode: e.target.value })} className="h-8 px-2 rounded border border-slate-300 bg-white" />
                        <input placeholder="Shelf" value={locForm.shelfCode} onChange={(e) => setLocForm({ ...locForm, shelfCode: e.target.value })} className="h-8 px-2 rounded border border-slate-300 bg-white" />
                        <input placeholder="Restriction" value={locForm.storageRestriction} onChange={(e) => setLocForm({ ...locForm, storageRestriction: e.target.value })} className="h-8 px-2 rounded border border-slate-300 bg-white" />
                        <button type="submit" disabled={busy} className="h-8 px-3 rounded bg-[#142B4A] text-white font-semibold cursor-pointer">
                          Add Bin
                        </button>
                      </form>
                    )}

                    {selectedDetail.locations.length === 0 ? (
                      <p className="text-slate-500">No bin locations defined for this warehouse yet.</p>
                    ) : (
                      <table className="w-full text-left">
                        <thead className="bg-slate-50 text-slate-600">
                          <tr><th className="p-2">Code</th><th className="p-2">Zone</th><th className="p-2">Rack / Shelf</th><th className="p-2">Restriction</th></tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {selectedDetail.locations.map((l) => (
                            <tr key={l.id}>
                              <td className="p-2 font-mono font-semibold">{l.locationCode}</td>
                              <td className="p-2">{l.zoneName || '—'}</td>
                              <td className="p-2">{[l.rackCode, l.shelfCode].filter(Boolean).join(' / ') || '—'}</td>
                              <td className="p-2">{l.storageRestriction || 'General'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>

                {canManageWarehouses && (
                  <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
                    <h4 className="font-bold text-[#142B4A] flex items-center gap-1.5">
                      <Shield className="w-3.5 h-3.5 text-[#F28C28]" />
                      <span>Warehouse Staff Scoping Assignments ({assignments.length})</span>
                    </h4>
                    <form onSubmit={(e) => void handleAssignStaff(e)} className="flex flex-wrap items-center gap-2 p-3 rounded-lg bg-slate-50 border border-slate-200">
                      <select required value={assignForm.userId} onChange={(e) => setAssignForm({ ...assignForm, userId: e.target.value })} className="h-8 px-2 rounded border border-slate-300 bg-white">
                        <option value="">Select Staff...</option>
                        {staffUsers.map((u) => <option key={u.id} value={u.id}>{u.fullName}</option>)}
                      </select>
                      <select required value={assignForm.warehouseId} onChange={(e) => setAssignForm({ ...assignForm, warehouseId: e.target.value })} className="h-8 px-2 rounded border border-slate-300 bg-white">
                        {warehouses.map((w) => <option key={w.id} value={w.id}>{w.code} · {w.name}</option>)}
                      </select>
                      <label className="inline-flex items-center gap-1"><input type="checkbox" checked={assignForm.canView} onChange={(e) => setAssignForm({ ...assignForm, canView: e.target.checked })} />View</label>
                      <label className="inline-flex items-center gap-1"><input type="checkbox" checked={assignForm.canTransact} onChange={(e) => setAssignForm({ ...assignForm, canTransact: e.target.checked })} />Transact</label>
                      <label className="inline-flex items-center gap-1"><input type="checkbox" checked={assignForm.canApprove} onChange={(e) => setAssignForm({ ...assignForm, canApprove: e.target.checked })} />Approve</label>
                      <button type="submit" disabled={busy} className="h-8 px-3 rounded bg-[#142B4A] text-white font-semibold cursor-pointer">
                        Assign Access
                      </button>
                    </form>
                    {assignments.length > 0 && (
                      <div className="divide-y divide-slate-100">
                        {assignments.map((a) => (
                          <div key={a.id} className="py-2 flex items-center justify-between">
                            <div>
                              <strong>{a.fullName}</strong> → <span className="font-mono">{a.warehouseCode}</span> ·{' '}
                              {[a.canView && 'View', a.canTransact && 'Transact', a.canApprove && 'Approve'].filter(Boolean).join(', ')}
                            </div>
                            <button
                              type="button"
                              onClick={async () => {
                                await inventoryPurchaseApi.removeWarehouseStaffAssignment(a.id);
                                const res = await inventoryPurchaseApi.listWarehouseStaffAssignments();
                                setAssignments(res.items);
                              }}
                              className="text-rose-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Remove
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      <ErpModal
        open={whModalOpen}
        title={isBn ? 'নতুন ওয়্যারহাউস তৈরি করুন' : 'Create Warehouse'}
        onClose={() => setWhModalOpen(false)}
      >
        <form onSubmit={(e) => void handleCreateWarehouse(e)} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Code *</label>
              <input required value={whForm.code} onChange={(e) => setWhForm({ ...whForm, code: e.target.value })} placeholder="e.g. WH-MAIN" className="w-full h-9 px-2.5 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Type</label>
              <select value={whForm.warehouseType} onChange={(e) => setWhForm({ ...whForm, warehouseType: e.target.value })} className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white">
                <option value="main_store">Main Store</option>
                <option value="production_floor">Production Floor</option>
                <option value="finished_goods">Finished Goods</option>
                <option value="quarantine">Quarantine Hold</option>
                <option value="ink_chemical">Ink & Chemical Vault</option>
                <option value="branch">Branch Store</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Warehouse Name *</label>
            <input required value={whForm.name} onChange={(e) => setWhForm({ ...whForm, name: e.target.value })} placeholder="Cumilla Main Paper & Press Store" className="w-full h-9 px-2.5 rounded-lg border border-slate-300" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input placeholder="Location / Floor" value={whForm.location} onChange={(e) => setWhForm({ ...whForm, location: e.target.value })} className="h-9 px-2.5 rounded-lg border border-slate-300" />
            <input placeholder="Phone" value={whForm.phone} onChange={(e) => setWhForm({ ...whForm, phone: e.target.value })} className="h-9 px-2.5 rounded-lg border border-slate-300" />
          </div>
          <input placeholder="Full Address" value={whForm.address} onChange={(e) => setWhForm({ ...whForm, address: e.target.value })} className="w-full h-9 px-2.5 rounded-lg border border-slate-300" />
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={whForm.isDefault} onChange={(e) => setWhForm({ ...whForm, isDefault: e.target.checked })} />
            <span>Set as Default Warehouse</span>
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setWhModalOpen(false)} className="px-4 py-2 rounded-lg border border-slate-300 cursor-pointer">Cancel</button>
            <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer">Create Warehouse</button>
          </div>
        </form>
      </ErpModal>
    </div>
  );
}
