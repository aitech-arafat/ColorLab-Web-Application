import React, { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, RefreshCw, Search, Tag, X } from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { useLanguage } from '../../app/LanguageContext';
import { Button, StateNotice } from '../../components/ui/Primitives';
import { commerceApi } from '../../services/commerceApi';
import type { CouponView } from '../../types/commerce';
import { formatBdt, formatDisplayDate } from '../../utils/formatters';

interface CouponFormState {
  code: string;
  description: string;
  scope: 'all_orders' | 'product' | 'category' | 'customer_group';
  discountType: 'percentage' | 'fixed_amount';
  discountValue: string;
  minOrderAmount: string;
  maxDiscountAmount: string;
  usageLimit: string;
  perCustomerLimit: string;
  stackMode: 'stackable' | 'exclusive';
  startsAt: string;
  expiresAt: string;
  isActive: boolean;
  isArchived: boolean;
}

const EMPTY_COUPON: CouponFormState = {
  code: '',
  description: '',
  scope: 'all_orders',
  discountType: 'percentage',
  discountValue: '10',
  minOrderAmount: '0',
  maxDiscountAmount: '',
  usageLimit: '',
  perCustomerLimit: '1',
  stackMode: 'exclusive',
  startsAt: '',
  expiresAt: '',
  isActive: true,
  isArchived: false,
};

export function CouponManagementView() {
  const { language } = useLanguage();
  const isBn = language === 'bn';
  const { hasPermission } = useAuth();
  const canManage = hasPermission('coupons.manage');

  const [coupons, setCoupons] = useState<CouponView[]>([]);
  const [redemptions, setRedemptions] = useState<
    {
      id: number;
      couponId: number;
      couponCode: string;
      orderId: number;
      orderNumber: string;
      customerId: number | null;
      customerName: string | null;
      discountAmount: number;
      redeemedAt: string;
    }[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive' | 'archived'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [tab, setTab] = useState<'coupons' | 'redemptions'>('coupons');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<CouponView | null>(null);
  const [form, setForm] = useState<CouponFormState>(EMPTY_COUPON);
  const [saving, setSaving] = useState(false);

  const loadCoupons = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cRes, rRes] = await Promise.all([
        commerceApi.listAdminCoupons({ status: statusFilter, q: searchQuery.trim(), limit: 50 }),
        commerceApi.listAdminCouponRedemptions(),
      ]);
      setCoupons(cRes.items);
      setRedemptions(rRes.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load coupons.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, searchQuery]);

  useEffect(() => {
    void loadCoupons();
  }, [loadCoupons]);

  const openCreate = () => {
    setEditingCoupon(null);
    setForm(EMPTY_COUPON);
    setModalOpen(true);
    setError(null);
    setNotice(null);
  };

  const openEdit = (c: CouponView) => {
    setEditingCoupon(c);
    setForm({
      code: c.code,
      description: c.description || '',
      scope: c.scope,
      discountType: c.discountType,
      discountValue: String(c.discountValue),
      minOrderAmount: String(c.minOrderAmount),
      maxDiscountAmount: c.maxDiscountAmount !== null ? String(c.maxDiscountAmount) : '',
      usageLimit: c.usageLimit !== null ? String(c.usageLimit) : '',
      perCustomerLimit: c.perCustomerLimit !== null ? String(c.perCustomerLimit) : '',
      stackMode: c.stackMode,
      startsAt: c.startsAt ? c.startsAt.slice(0, 16) : '',
      expiresAt: c.expiresAt ? c.expiresAt.slice(0, 16) : '',
      isActive: c.isActive,
      isArchived: c.isArchived,
    });
    setModalOpen(true);
    setError(null);
    setNotice(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const payload: Record<string, unknown> = {
        description: form.description.trim() || null,
        scope: form.scope,
        discountType: form.discountType,
        discountValue: Number(form.discountValue),
        minOrderAmount: Number(form.minOrderAmount) || 0,
        maxDiscountAmount: form.maxDiscountAmount ? Number(form.maxDiscountAmount) : null,
        usageLimit: form.usageLimit ? Number(form.usageLimit) : null,
        perCustomerLimit: form.perCustomerLimit ? Number(form.perCustomerLimit) : null,
        stackMode: form.stackMode,
        startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : null,
        expiresAt: form.expiresAt ? new Date(form.expiresAt).toISOString() : null,
        isActive: form.isActive,
      };
      if (editingCoupon) {
        payload.isArchived = form.isArchived;
        await commerceApi.updateAdminCoupon(editingCoupon.id, payload);
        setNotice(`Coupon ${editingCoupon.code} updated.`);
      } else {
        payload.code = form.code.trim().toUpperCase();
        await commerceApi.createAdminCoupon(payload);
        setNotice(`Coupon ${String(payload.code)} created.`);
      }
      setModalOpen(false);
      await loadCoupons();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save coupon.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#142B4A]">
            {isBn ? 'কুপন ও প্রোমো কোড ব্যবস্থাপনা' : 'Coupons & Promo Codes'}
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Create percentage or fixed BDT discount codes with cart minimum, usage limits, and redemption tracking.
          </p>
        </div>
        <div className="flex gap-2">
          {canManage && (
            <Button variant="primary" onClick={openCreate}>
              <Plus className="w-4 h-4 mr-1.5" />
              Create Coupon
            </Button>
          )}
          <button
            type="button"
            onClick={() => void loadCoupons()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-[#142B4A] cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setTab('coupons')}
          className={`px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
            tab === 'coupons'
              ? 'bg-[#142B4A] text-white'
              : 'bg-white border border-slate-200 text-slate-700'
          }`}
        >
          Coupons ({coupons.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('redemptions')}
          className={`px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
            tab === 'redemptions'
              ? 'bg-[#142B4A] text-white'
              : 'bg-white border border-slate-200 text-slate-700'
          }`}
        >
          Redemption History ({redemptions.length})
        </button>
      </div>

      {error && <StateNotice tone="error" title={error} />}
      {notice && <StateNotice tone="success" title={notice} />}

      {tab === 'coupons' ? (
        <>
          <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search coupon code or description..."
                className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-300 text-xs"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="archived">Archived</option>
            </select>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
            {loading ? (
              <div className="p-8 text-center text-sm text-slate-600">Loading coupons...</div>
            ) : coupons.length === 0 ? (
              <div className="p-8 text-center space-y-2 text-sm text-slate-600">
                <Tag className="w-8 h-8 text-slate-300 mx-auto" />
                <div>No coupons configured yet.</div>
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F7F8FA] border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Code</th>
                    <th className="py-3 px-4 font-semibold">Discount</th>
                    <th className="py-3 px-4 font-semibold">Min Order</th>
                    <th className="py-3 px-4 font-semibold">Usage</th>
                    <th className="py-3 px-4 font-semibold">Validity</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    {canManage && <th className="py-3 px-4 font-semibold text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {coupons.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4">
                        <div className="font-mono font-bold text-[#142B4A]">{c.code}</div>
                        {c.description && <div className="text-slate-500">{c.description}</div>}
                      </td>
                      <td className="py-3 px-4 font-semibold tabular-nums">
                        {c.discountType === 'percentage'
                          ? `${c.discountValue}%${
                              c.maxDiscountAmount ? ` (Max ${formatBdt(c.maxDiscountAmount)})` : ''
                            }`
                          : formatBdt(c.discountValue)}
                      </td>
                      <td className="py-3 px-4 tabular-nums">{formatBdt(c.minOrderAmount)}</td>
                      <td className="py-3 px-4 tabular-nums">
                        {c.usageCount} / {c.usageLimit ?? '∞'}
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {c.expiresAt ? `Until ${formatDisplayDate(c.expiresAt)}` : 'No expiry'}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                            c.isArchived
                              ? 'bg-slate-200 text-slate-700'
                              : c.isActive
                                ? 'bg-emerald-50 text-emerald-800'
                                : 'bg-amber-50 text-amber-800'
                          }`}
                        >
                          {c.isArchived ? 'Archived' : c.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      {canManage && (
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => openEdit(c)}
                            className="inline-flex items-center gap-1 text-[#142B4A] hover:text-[#F28C28] font-semibold cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
          {redemptions.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">No coupon redemptions yet.</div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F7F8FA] border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-semibold">Coupon Code</th>
                  <th className="py-3 px-4 font-semibold">Order #</th>
                  <th className="py-3 px-4 font-semibold">Customer</th>
                  <th className="py-3 px-4 font-semibold">Discount Applied</th>
                  <th className="py-3 px-4 font-semibold">Redeemed Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {redemptions.map((r) => (
                  <tr key={r.id}>
                    <td className="py-3 px-4 font-mono font-bold text-[#142B4A]">{r.couponCode}</td>
                    <td className="py-3 px-4 font-mono">{r.orderNumber}</td>
                    <td className="py-3 px-4">{r.customerName || 'Guest / Customer'}</td>
                    <td className="py-3 px-4 font-semibold tabular-nums">
                      {formatBdt(r.discountAmount)}
                    </td>
                    <td className="py-3 px-4 text-slate-500">{formatDisplayDate(r.redeemedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Coupon Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Coupon Editor"
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-[#F7F8FA]">
              <h3 className="font-bold text-base text-[#142B4A]">
                {editingCoupon ? `Edit Coupon: ${editingCoupon.code}` : 'Create New Coupon'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg border border-slate-300 bg-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleSave(e)} className="p-5 space-y-3 text-xs">
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Coupon Code *</label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editingCoupon)}
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                    placeholder="COLORLAB10"
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 font-mono uppercase disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Scope</label>
                  <select
                    value={form.scope}
                    onChange={(e) =>
                      setForm({ ...form, scope: e.target.value as CouponFormState['scope'] })
                    }
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="all_orders">All Orders</option>
                    <option value="product">Specific Products</option>
                    <option value="category">Specific Categories</option>
                    <option value="customer_group">Customer Groups</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Description</label>
                  <input
                    type="text"
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Discount Type</label>
                  <select
                    value={form.discountType}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        discountType: e.target.value as CouponFormState['discountType'],
                      })
                    }
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="percentage">Percentage (%)</option>
                    <option value="fixed_amount">Fixed Amount (BDT)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Value *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={form.discountValue}
                    onChange={(e) => setForm({ ...form, discountValue: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Min Order (BDT)</label>
                  <input
                    type="number"
                    min="0"
                    value={form.minOrderAmount}
                    onChange={(e) => setForm({ ...form, minOrderAmount: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Max Discount Cap (BDT)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={form.maxDiscountAmount}
                    onChange={(e) => setForm({ ...form, maxDiscountAmount: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Total Usage Limit</label>
                  <input
                    type="number"
                    min="1"
                    value={form.usageLimit}
                    onChange={(e) => setForm({ ...form, usageLimit: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Per Customer Limit</label>
                  <input
                    type="number"
                    min="1"
                    value={form.perCustomerLimit}
                    onChange={(e) => setForm({ ...form, perCustomerLimit: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Starts At</label>
                  <input
                    type="datetime-local"
                    value={form.startsAt}
                    onChange={(e) => setForm({ ...form, startsAt: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Expires At</label>
                  <input
                    type="datetime-local"
                    value={form.expiresAt}
                    onChange={(e) => setForm({ ...form, expiresAt: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-6 pt-1">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                  />
                  <span>Active coupon</span>
                </label>
                {editingCoupon && (
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.isArchived}
                      onChange={(e) => setForm({ ...form, isArchived: e.target.checked })}
                    />
                    <span>Archived</span>
                  </label>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={saving}>
                  {saving ? 'Saving...' : 'Save Coupon'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
