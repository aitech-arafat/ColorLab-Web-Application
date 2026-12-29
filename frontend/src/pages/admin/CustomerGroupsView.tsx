import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Archive,
  Layers,
  Plus,
  RefreshCw,
  RotateCcw,
  Tag,
  UsersRound,
} from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { useLanguage } from '../../app/LanguageContext';
import { ErpEmptyState, ErpModal, ErpStatusBadge } from '../../components/admin/ErpPrimitives';
import { erpApi } from '../../services/erpApi';
import type {
  CustomerClassificationView,
  CustomerGroupView,
  CustomerSpecialPricingView,
} from '../../types/erp';
import { resolveAdminUrl } from '../../applications/shared/adminPath';

export function CustomerGroupsView() {
  const { language } = useLanguage();
  const isBn = language === 'bn';
  const navigate = useNavigate();
  const { hasPermission, databaseStatus } = useAuth();
  const canManage = hasPermission('customers.manage_groups');

  const [tab, setTab] = useState<'groups' | 'classifications'>('groups');
  const [groups, setGroups] = useState<CustomerGroupView[]>([]);
  const [classifications, setClassifications] = useState<CustomerClassificationView[]>([]);
  const [selectedGroup, setSelectedGroup] = useState<{
    group: CustomerGroupView;
    members: Array<Record<string, unknown>>;
    specialPricing: CustomerSpecialPricingView[];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Create/Edit Group Modal
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [editingGroupId, setEditingGroupId] = useState<number | null>(null);
  const [groupForm, setGroupForm] = useState({
    groupCode: '',
    nameEn: '',
    nameBn: '',
    description: '',
    defaultDiscountPercent: '0',
    pricingEligibility: true,
    discountEligibility: true,
    paymentTermType: 'advance_required',
    paymentDueDays: '0',
    isActive: true,
  });

  // Group Special Pricing Form
  const [spTitle, setSpTitle] = useState('');
  const [spDiscount, setSpDiscount] = useState('5');
  const [spTerms, setSpTerms] = useState('');

  // Create Classification Modal
  const [clsModalOpen, setClsModalOpen] = useState(false);
  const [clsForm, setClsForm] = useState({
    classificationKey: '',
    nameEn: '',
    nameBn: '',
    descriptionEn: '',
    baseType: 'business' as 'individual' | 'business',
    sortOrder: '50',
  });

  const loadData = useCallback(async () => {
    if (databaseStatus !== 'ready') {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [gRes, cRes] = await Promise.all([
        erpApi.listCustomerGroups(),
        erpApi.listClassifications(),
      ]);
      setGroups(gRes.groups);
      setClassifications(cRes.classifications);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load customer groups.');
    } finally {
      setLoading(false);
    }
  }, [databaseStatus]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openGroupDetail = async (id: number) => {
    try {
      const detail = await erpApi.getCustomerGroup(id);
      setSelectedGroup(detail);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load group details.');
    }
  };

  const openCreateGroup = () => {
    setEditingGroupId(null);
    setGroupForm({
      groupCode: '',
      nameEn: '',
      nameBn: '',
      description: '',
      defaultDiscountPercent: '0',
      pricingEligibility: true,
      discountEligibility: true,
      paymentTermType: 'advance_required',
      paymentDueDays: '0',
      isActive: true,
    });
    setGroupModalOpen(true);
  };

  const openEditGroup = (g: CustomerGroupView) => {
    setEditingGroupId(g.id);
    setGroupForm({
      groupCode: g.groupCode,
      nameEn: g.nameEn,
      nameBn: g.nameBn,
      description: g.description || '',
      defaultDiscountPercent: String(g.defaultDiscountPercent),
      pricingEligibility: g.pricingEligibility,
      discountEligibility: g.discountEligibility,
      paymentTermType: g.paymentTermType,
      paymentDueDays: String(g.paymentDueDays),
      isActive: g.isActive,
    });
    setGroupModalOpen(true);
  };

  const handleSaveGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const payload = {
        groupCode: groupForm.groupCode.trim(),
        nameEn: groupForm.nameEn.trim(),
        nameBn: groupForm.nameBn.trim(),
        description: groupForm.description.trim() || null,
        defaultDiscountPercent: Number(groupForm.defaultDiscountPercent) || 0,
        pricingEligibility: groupForm.pricingEligibility,
        discountEligibility: groupForm.discountEligibility,
        paymentTermType: groupForm.paymentTermType,
        paymentDueDays: Number(groupForm.paymentDueDays) || 0,
        isActive: groupForm.isActive,
      };
      if (editingGroupId) {
        await erpApi.updateCustomerGroup(editingGroupId, payload);
        setNotice('Customer group updated.');
        if (selectedGroup?.group.id === editingGroupId) {
          await openGroupDetail(editingGroupId);
        }
      } else {
        await erpApi.createCustomerGroup(payload);
        setNotice('Customer group created.');
      }
      setGroupModalOpen(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save customer group.');
    }
  };

  const handleArchiveToggle = async (g: CustomerGroupView) => {
    setError(null);
    try {
      if (g.isArchived) {
        await erpApi.restoreCustomerGroup(g.id);
        setNotice(`Restored group ${g.nameEn}.`);
      } else {
        await erpApi.archiveCustomerGroup(g.id);
        setNotice(`Archived group ${g.nameEn}.`);
      }
      await loadData();
      if (selectedGroup?.group.id === g.id) {
        await openGroupDetail(g.id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Operation failed.');
    }
  };

  const handleAddGroupPricing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGroup || !spTitle.trim()) return;
    setError(null);
    try {
      const res = await erpApi.createGroupSpecialPricing(selectedGroup.group.id, {
        arrangementType: 'group_pricing',
        title: spTitle.trim(),
        discountPercent: Number(spDiscount) || 0,
        specialTerms: spTerms.trim() || null,
      });
      setSelectedGroup((prev) => (prev ? { ...prev, specialPricing: res.items } : prev));
      setSpTitle('');
      setSpTerms('');
      setNotice('Added group special pricing rule.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save special pricing.');
    }
  };

  const handleCreateClassification = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await erpApi.createClassification({
        classificationKey: clsForm.classificationKey.trim(),
        nameEn: clsForm.nameEn.trim(),
        nameBn: clsForm.nameBn.trim(),
        descriptionEn: clsForm.descriptionEn.trim() || null,
        baseType: clsForm.baseType,
        sortOrder: Number(clsForm.sortOrder) || 50,
      });
      setClsModalOpen(false);
      setClsForm({
        classificationKey: '',
        nameEn: '',
        nameBn: '',
        descriptionEn: '',
        baseType: 'business',
        sortOrder: '50',
      });
      setNotice('Customer classification added.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create classification.');
    }
  };

  if (databaseStatus !== 'ready') {
    return (
      <ErpEmptyState
        title={isBn ? 'গ্রুপ ও শ্রেণীবিভাগের জন্য MySQL প্রয়োজন' : 'Live MySQL Required'}
        description="Customer groups and classifications are stored in MySQL."
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <UsersRound className="w-5 h-5 text-[#F28C28]" />
          <div>
            <h2 className="text-lg font-bold text-[#142B4A]">
              {isBn ? 'কাস্টমার গ্রুপ, টায়ার ও শ্রেণীবিভাগ' : 'Customer Groups, Pricing Tiers & Classifications'}
            </h2>
            <p className="text-xs text-slate-500">
              {isBn
                ? 'কর্পোরেট, প্রতিষ্ঠান ও নিয়মিত কাস্টমারদের গ্রুপ অনুযায়ী মূল্য ছাড় ও পেমেন্ট টার্মস পরিচালনা করুন।'
                : 'Manage commercial customer segments, default discount eligibility, and special pricing rules.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('groups')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              tab === 'groups' ? 'bg-[#142B4A] text-white' : 'bg-slate-100 text-slate-700'
            }`}
          >
            {isBn ? 'কাস্টমার গ্রুপ' : `Groups (${groups.length})`}
          </button>
          <button
            type="button"
            onClick={() => setTab('classifications')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              tab === 'classifications' ? 'bg-[#142B4A] text-white' : 'bg-slate-100 text-slate-700'
            }`}
          >
            {isBn ? 'শ্রেণীবিভাগ' : `Classifications (${classifications.length})`}
          </button>
          {canManage && tab === 'groups' ? (
            <button
              type="button"
              onClick={openCreateGroup}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#F28C28] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{isBn ? 'নতুন গ্রুপ' : 'New Group'}</span>
            </button>
          ) : null}
          {canManage && tab === 'classifications' ? (
            <button
              type="button"
              onClick={() => setClsModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#F28C28] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{isBn ? 'নতুন শ্রেণীবিভাগ' : 'New Classification'}</span>
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => void loadData()}
            className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer"
            aria-label="Refresh groups"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {notice ? (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-4 py-3 text-xs font-medium">
          {notice}
        </div>
      ) : null}
      {error ? (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-4 py-3 text-xs font-medium">
          {error}
        </div>
      ) : null}

      {tab === 'groups' ? (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <div className="xl:col-span-2 bg-white rounded-xl border border-slate-200 overflow-hidden">
            {groups.length === 0 ? (
              <div className="p-6">
                <ErpEmptyState
                  title={isBn ? 'কোনো কাস্টমার গ্রুপ নেই' : 'No Customer Groups Configured'}
                  description="Create commercial groups (Corporate, Madrasa, Reseller, NGO) to streamline bulk pricing and payment terms."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="px-4 py-3 text-left font-semibold">Group</th>
                      <th className="px-4 py-3 text-right font-semibold">Default Discount</th>
                      <th className="px-4 py-3 text-left font-semibold">Payment Terms</th>
                      <th className="px-4 py-3 text-right font-semibold">Members</th>
                      <th className="px-4 py-3 text-left font-semibold">Status</th>
                      <th className="px-4 py-3 text-right font-semibold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {groups.map((g) => (
                      <tr
                        key={g.id}
                        className={`hover:bg-slate-50/70 ${
                          selectedGroup?.group.id === g.id ? 'bg-amber-50/40' : ''
                        }`}
                      >
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => void openGroupDetail(g.id)}
                            className="text-left cursor-pointer group"
                          >
                            <div className="font-bold text-[#142B4A] group-hover:text-[#F28C28]">
                              {isBn ? g.nameBn : g.nameEn}
                            </div>
                            <div className="text-[11px] text-slate-500">{g.groupCode}</div>
                          </button>
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums font-semibold">
                          {g.defaultDiscountPercent}%
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          {g.paymentTermType.replace(/_/g, ' ')}
                          {g.paymentDueDays > 0 ? ` (${g.paymentDueDays}d)` : ''}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums font-semibold text-[#142B4A]">
                          {g.memberCount}
                        </td>
                        <td className="px-4 py-3">
                          <ErpStatusBadge
                            status={g.isArchived ? 'archived' : g.isActive ? 'active' : 'inactive'}
                          />
                        </td>
                        <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => void openGroupDetail(g.id)}
                            className="text-[#142B4A] font-semibold hover:underline cursor-pointer"
                          >
                            Inspect
                          </button>
                          {canManage ? (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditGroup(g)}
                                className="text-[#F28C28] font-semibold hover:underline cursor-pointer"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleArchiveToggle(g)}
                                className="text-slate-600 hover:underline cursor-pointer inline-flex items-center gap-0.5"
                              >
                                {g.isArchived ? (
                                  <>
                                    <RotateCcw className="w-3 h-3" /> Restore
                                  </>
                                ) : (
                                  <>
                                    <Archive className="w-3 h-3" /> Archive
                                  </>
                                )}
                              </button>
                            </>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Group Detail & Special Pricing Drawer */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            {!selectedGroup ? (
              <div className="text-center py-10 text-xs text-slate-500 space-y-2">
                <Layers className="w-6 h-6 text-slate-300 mx-auto" />
                <p>Select a customer group to inspect assigned members and group special pricing.</p>
              </div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-3">
                  <div>
                    <h3 className="font-bold text-[#142B4A] text-sm">
                      {isBn ? selectedGroup.group.nameBn : selectedGroup.group.nameEn}
                    </h3>
                    <div className="text-[11px] text-slate-500">
                      {selectedGroup.group.groupCode} · {selectedGroup.members.length} members
                    </div>
                  </div>
                  <ErpStatusBadge
                    status={
                      selectedGroup.group.isArchived
                        ? 'archived'
                        : selectedGroup.group.isActive
                          ? 'active'
                          : 'inactive'
                    }
                  />
                </div>

                {/* Members Preview */}
                <div className="space-y-2">
                  <div className="text-xs font-bold text-[#142B4A]">Members</div>
                  {selectedGroup.members.length === 0 ? (
                    <p className="text-xs text-slate-500">No customers assigned to this group yet.</p>
                  ) : (
                    <div className="max-h-40 overflow-y-auto space-y-1">
                      {selectedGroup.members.map((m) => (
                        <button
                          key={String(m.id)}
                          type="button"
                          onClick={() => navigate(resolveAdminUrl(`/customers/${String(m.id)}`))}
                          className="w-full text-left px-2.5 py-1.5 rounded bg-slate-50 hover:bg-slate-100 text-xs flex items-center justify-between cursor-pointer"
                        >
                          <span className="font-medium text-[#142B4A]">
                            {String(m.display_name || m.displayName || '')}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {String(m.customer_code || m.customerCode || '')}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Group Special Pricing */}
                <div className="space-y-2 pt-2 border-t border-slate-200">
                  <div className="text-xs font-bold text-[#142B4A] flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5 text-[#F28C28]" />
                    <span>Group Special Pricing Rules</span>
                  </div>
                  {selectedGroup.specialPricing.length === 0 ? (
                    <p className="text-xs text-slate-500">No custom rules recorded.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {selectedGroup.specialPricing.map((sp) => (
                        <div
                          key={sp.id}
                          className="p-2.5 rounded-lg border border-slate-200 text-xs space-y-0.5"
                        >
                          <div className="flex justify-between font-semibold text-[#142B4A]">
                            <span>{sp.title}</span>
                            <span className="tabular-nums text-[#F28C28]">{sp.discountPercent}%</span>
                          </div>
                          {sp.specialTerms ? (
                            <div className="text-[11px] text-slate-600">{sp.specialTerms}</div>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  )}

                  {canManage ? (
                    <form onSubmit={(e) => void handleAddGroupPricing(e)} className="pt-2 space-y-2">
                      <input
                        type="text"
                        required
                        value={spTitle}
                        onChange={(e) => setSpTitle(e.target.value)}
                        placeholder="Rule title (e.g., Annual Calendar Bulk Rate)"
                        className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs"
                      />
                      <div className="flex gap-2">
                        <input
                          type="number"
                          min="0"
                          max="50"
                          step="0.5"
                          value={spDiscount}
                          onChange={(e) => setSpDiscount(e.target.value)}
                          placeholder="Discount %"
                          className="w-24 px-2.5 py-1.5 rounded border border-slate-300 text-xs"
                        />
                        <input
                          type="text"
                          value={spTerms}
                          onChange={(e) => setSpTerms(e.target.value)}
                          placeholder="Conditions / terms..."
                          className="flex-1 px-2.5 py-1.5 rounded border border-slate-300 text-xs"
                        />
                      </div>
                      <button
                        type="submit"
                        className="w-full py-1.5 rounded bg-[#142B4A] text-white text-xs font-semibold cursor-pointer"
                      >
                        Add Group Pricing Rule
                      </button>
                    </form>
                  ) : null}
                </div>
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-3 text-left font-semibold">Key</th>
                  <th className="px-4 py-3 text-left font-semibold">Name (EN)</th>
                  <th className="px-4 py-3 text-left font-semibold">Name (BN)</th>
                  <th className="px-4 py-3 text-left font-semibold">Base Type</th>
                  <th className="px-4 py-3 text-left font-semibold">Origin</th>
                  <th className="px-4 py-3 text-left font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {classifications.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-700">
                      {c.classificationKey}
                    </td>
                    <td className="px-4 py-3 font-semibold text-[#142B4A]">{c.nameEn}</td>
                    <td className="px-4 py-3 text-slate-700">{c.nameBn}</td>
                    <td className="px-4 py-3 capitalize">{c.baseType}</td>
                    <td className="px-4 py-3">{c.isSystem ? 'System Baseline' : 'Custom'}</td>
                    <td className="px-4 py-3">
                      <ErpStatusBadge status={c.isActive ? 'active' : 'inactive'} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Group Modal */}
      <ErpModal
        open={groupModalOpen}
        onClose={() => setGroupModalOpen(false)}
        title={editingGroupId ? 'Edit Customer Group' : 'Create Customer Group'}
      >
        <form onSubmit={(e) => void handleSaveGroup(e)} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Group Code *</label>
              <input
                type="text"
                required
                disabled={Boolean(editingGroupId)}
                value={groupForm.groupCode}
                onChange={(e) => setGroupForm((f) => ({ ...f, groupCode: e.target.value }))}
                placeholder="e.g., CORP-VIP"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Default Discount (%)</label>
              <input
                type="number"
                min="0"
                max="50"
                step="0.5"
                value={groupForm.defaultDiscountPercent}
                onChange={(e) =>
                  setGroupForm((f) => ({ ...f, defaultDiscountPercent: e.target.value }))
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Name (English) *</label>
              <input
                type="text"
                required
                value={groupForm.nameEn}
                onChange={(e) => setGroupForm((f) => ({ ...f, nameEn: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Name (Bengali) *</label>
              <input
                type="text"
                required
                value={groupForm.nameBn}
                onChange={(e) => setGroupForm((f) => ({ ...f, nameBn: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Payment Terms</label>
              <select
                value={groupForm.paymentTermType}
                onChange={(e) => setGroupForm((f) => ({ ...f, paymentTermType: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              >
                <option value="advance_required">Advance Required</option>
                <option value="full_payment_required">Full Payment Required</option>
                <option value="partial_advance">Partial Advance</option>
                <option value="payment_on_delivery">Payment on Delivery</option>
                <option value="approved_credit">Approved Credit</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Payment Due Days</label>
              <input
                type="number"
                min="0"
                max="365"
                value={groupForm.paymentDueDays}
                onChange={(e) => setGroupForm((f) => ({ ...f, paymentDueDays: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1">Description</label>
            <textarea
              rows={2}
              value={groupForm.description}
              onChange={(e) => setGroupForm((f) => ({ ...f, description: e.target.value }))}
              className="w-full px-3 py-2 rounded-lg border border-slate-300"
            />
          </div>

          <div className="flex flex-wrap gap-4">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={groupForm.pricingEligibility}
                onChange={(e) =>
                  setGroupForm((f) => ({ ...f, pricingEligibility: e.target.checked }))
                }
              />
              <span>Special pricing eligible</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={groupForm.discountEligibility}
                onChange={(e) =>
                  setGroupForm((f) => ({ ...f, discountEligibility: e.target.checked }))
                }
              />
              <span>Discount eligible</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={groupForm.isActive}
                onChange={(e) => setGroupForm((f) => ({ ...f, isActive: e.target.checked }))}
              />
              <span>Active</span>
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setGroupModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer"
            >
              Save Group
            </button>
          </div>
        </form>
      </ErpModal>

      {/* Classification Modal */}
      <ErpModal
        open={clsModalOpen}
        onClose={() => setClsModalOpen(false)}
        title="Add Customer Classification"
      >
        <form onSubmit={(e) => void handleCreateClassification(e)} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Key (lowercase & underscores) *
              </label>
              <input
                type="text"
                required
                pattern="[a-z0-9_]+"
                value={clsForm.classificationKey}
                onChange={(e) =>
                  setClsForm((f) => ({ ...f, classificationKey: e.target.value }))
                }
                placeholder="e.g., medical_clinic"
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Base Type</label>
              <select
                value={clsForm.baseType}
                onChange={(e) =>
                  setClsForm((f) => ({
                    ...f,
                    baseType: e.target.value as 'individual' | 'business',
                  }))
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              >
                <option value="business">Business</option>
                <option value="individual">Individual</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Name (English) *</label>
              <input
                type="text"
                required
                value={clsForm.nameEn}
                onChange={(e) => setClsForm((f) => ({ ...f, nameEn: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Name (Bengali) *</label>
              <input
                type="text"
                required
                value={clsForm.nameBn}
                onChange={(e) => setClsForm((f) => ({ ...f, nameBn: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setClsModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer"
            >
              Create Classification
            </button>
          </div>
        </form>
      </ErpModal>
    </div>
  );
}
