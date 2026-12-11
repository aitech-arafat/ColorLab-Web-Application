import React, { useCallback, useEffect, useState } from 'react';
import { Check, MapPin, Pencil, Plus, Trash2 } from 'lucide-react';
import { useLanguage } from '../../app/LanguageContext';
import { Button, StateNotice } from '../../components/ui/Primitives';
import { commerceApi } from '../../services/commerceApi';
import type { CustomerAddressView } from '../../types/commerce';

const DEFAULT_BD_DIVISIONS = [
  'Dhaka',
  'Chattogram',
  'Rajshahi',
  'Khulna',
  'Barishal',
  'Sylhet',
  'Rangpur',
  'Mymensingh',
];

const DEFAULT_BD_DISTRICTS = [
  'Cumilla',
  'Dhaka',
  'Chattogram',
  'Feni',
  'Noakhali',
  'Brahmanbaria',
  'Chandpur',
  'Gazipur',
  'Narayanganj',
  'Sylhet',
  'Rajshahi',
  'Khulna',
  'Barishal',
  'Rangpur',
  'Mymensingh',
];

interface AddressFormState {
  addressType: 'billing' | 'shipping' | 'both';
  label: string;
  recipientName: string;
  recipientPhone: string;
  alternativePhone: string;
  companyName: string;
  addressLine1: string;
  addressLine2: string;
  division: string;
  district: string;
  upazilaThana: string;
  postalCode: string;
  deliveryInstructions: string;
  isDefaultBilling: boolean;
  isDefaultDelivery: boolean;
}

const EMPTY_FORM: AddressFormState = {
  addressType: 'both',
  label: 'Office / Home',
  recipientName: '',
  recipientPhone: '',
  alternativePhone: '',
  companyName: '',
  addressLine1: '',
  addressLine2: '',
  division: 'Chattogram',
  district: 'Cumilla',
  upazilaThana: 'Cumilla Sadar',
  postalCode: '',
  deliveryInstructions: '',
  isDefaultBilling: false,
  isDefaultDelivery: true,
};

export function CustomerAddressesView() {
  const { language } = useLanguage();
  const isBn = language === 'bn';

  const [addresses, setAddresses] = useState<CustomerAddressView[]>([]);
  const [divisions, setDivisions] = useState<string[]>(DEFAULT_BD_DIVISIONS);
  const [districts, setDistricts] = useState<string[]>(DEFAULT_BD_DISTRICTS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<AddressFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [addrRes, optsRes] = await Promise.all([
        commerceApi.listAddresses(),
        commerceApi.getCheckoutOptions().catch(() => null),
      ]);
      setAddresses(addrRes.addresses);
      if (optsRes?.divisions?.length) setDivisions(optsRes.divisions);
      if (optsRes?.districts?.length) setDistricts(optsRes.districts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load addresses.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const startCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setShowForm(true);
    setNotice(null);
    setError(null);
  };

  const startEdit = (addr: CustomerAddressView) => {
    setEditingId(addr.id);
    setForm({
      addressType: addr.addressType,
      label: addr.label,
      recipientName: addr.recipientName,
      recipientPhone: addr.recipientPhone,
      alternativePhone: addr.alternativePhone || '',
      companyName: addr.companyName || '',
      addressLine1: addr.addressLine1,
      addressLine2: addr.addressLine2 || '',
      division: addr.division || 'Chattogram',
      district: addr.district,
      upazilaThana: addr.upazilaThana || addr.areaThana || '',
      postalCode: addr.postalCode || '',
      deliveryInstructions: addr.deliveryInstructions || '',
      isDefaultBilling: addr.isDefaultBilling,
      isDefaultDelivery: addr.isDefaultDelivery,
    });
    setShowForm(true);
    setNotice(null);
    setError(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const payload = {
        addressType: form.addressType,
        label: form.label.trim(),
        recipientName: form.recipientName.trim(),
        recipientPhone: form.recipientPhone.trim(),
        alternativePhone: form.alternativePhone.trim() || null,
        companyName: form.companyName.trim() || null,
        addressLine1: form.addressLine1.trim(),
        addressLine2: form.addressLine2.trim() || null,
        division: form.division,
        district: form.district,
        upazilaThana: form.upazilaThana.trim(),
        postalCode: form.postalCode.trim() || null,
        deliveryInstructions: form.deliveryInstructions.trim() || null,
        isDefaultBilling: form.isDefaultBilling,
        isDefaultDelivery: form.isDefaultDelivery,
      };
      if (editingId) {
        await commerceApi.updateAddress(editingId, payload);
        setNotice(isBn ? 'ঠিকানা হালনাগাদ হয়েছে।' : 'Address updated.');
      } else {
        await commerceApi.createAddress(payload);
        setNotice(isBn ? 'নতুন ঠিকানা সংরক্ষিত হয়েছে।' : 'Address added.');
      }
      setShowForm(false);
      setEditingId(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save address.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    setError(null);
    try {
      await commerceApi.deleteAddress(id);
      setConfirmDeleteId(null);
      setNotice(isBn ? 'ঠিকানা মুছে ফেলা হয়েছে।' : 'Address deleted.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete address.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#142B4A]">
            {isBn ? 'সংরক্ষিত বাংলাদেশ ঠিকানাসমূহ' : 'Saved Bangladesh Addresses'}
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            {isBn
              ? 'দ্রুত চেকআউটের জন্য আপনার বিলিং ও ডেলিভারি ঠিকানা সংরক্ষণ করুন।'
              : 'Manage saved delivery and billing addresses across all 8 divisions of Bangladesh.'}
          </p>
        </div>
        <Button variant="primary" onClick={startCreate}>
          <Plus className="w-4 h-4 mr-1.5" />
          {isBn ? 'নতুন ঠিকানা যোগ করুন' : 'Add Address'}
        </Button>
      </div>

      {error && <StateNotice tone="error" title={error} />}
      {notice && <StateNotice tone="success" title={notice} />}

      {showForm && (
        <form
          onSubmit={(e) => void handleSave(e)}
          className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 space-y-4"
        >
          <h3 className="text-base font-bold text-[#142B4A]">
            {editingId
              ? isBn
                ? 'ঠিকানা সম্পাদনা'
                : 'Edit Saved Address'
              : isBn
                ? 'নতুন ঠিকানা তৈরি করুন'
                : 'Add New Bangladesh Address'}
          </h3>

          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {isBn ? 'ঠিকানার ধরন' : 'Address Purpose'}
              </label>
              <select
                value={form.addressType}
                onChange={(e) =>
                  setForm({
                    ...form,
                    addressType: e.target.value as 'billing' | 'shipping' | 'both',
                  })
                }
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm"
              >
                <option value="both">{isBn ? 'বিলিং ও ডেলিভারি উভয়' : 'Billing & Delivery'}</option>
                <option value="shipping">{isBn ? 'শুধু ডেলিভারি' : 'Delivery Only'}</option>
                <option value="billing">{isBn ? 'শুধু বিলিং' : 'Billing Only'}</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {isBn ? 'লেবেল *' : 'Address Label *'}
              </label>
              <input
                type="text"
                required
                value={form.label}
                onChange={(e) => setForm({ ...form, label: e.target.value })}
                placeholder="Head Office / Press Desk"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {isBn ? 'প্রতিষ্ঠানের নাম' : 'Company / Organization'}
              </label>
              <input
                type="text"
                value={form.companyName}
                onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {isBn ? 'প্রাপকের নাম *' : 'Recipient Name *'}
              </label>
              <input
                type="text"
                required
                value={form.recipientName}
                onChange={(e) => setForm({ ...form, recipientName: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {isBn ? 'মোবাইল নম্বর *' : 'Mobile Number (BD) *'}
              </label>
              <input
                type="tel"
                required
                value={form.recipientPhone}
                onChange={(e) => setForm({ ...form, recipientPhone: e.target.value })}
                placeholder="01XXXXXXXXX"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {isBn ? 'বিকল্প ফোন' : 'Alternative Phone'}
              </label>
              <input
                type="tel"
                value={form.alternativePhone}
                onChange={(e) => setForm({ ...form, alternativePhone: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {isBn ? 'বাড়ি / রোড / এলাকা *' : 'Street Address / Holding / Area *'}
              </label>
              <input
                type="text"
                required
                value={form.addressLine1}
                onChange={(e) => setForm({ ...form, addressLine1: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {isBn ? 'ঠিকানা লাইন ২' : 'Apartment / Floor (Optional)'}
              </label>
              <input
                type="text"
                value={form.addressLine2}
                onChange={(e) => setForm({ ...form, addressLine2: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {isBn ? 'বিভাগ *' : 'Division *'}
              </label>
              <select
                value={form.division}
                onChange={(e) => setForm({ ...form, division: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm"
              >
                {divisions.map((div) => (
                  <option key={div} value={div}>
                    {div}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {isBn ? 'জেলা *' : 'District *'}
              </label>
              <input
                type="text"
                list="bd-districts-list"
                required
                value={form.district}
                onChange={(e) => setForm({ ...form, district: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
              />
              <datalist id="bd-districts-list">
                {districts.map((dist) => (
                  <option key={dist} value={dist} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {isBn ? 'উপজেলা / থানা *' : 'Upazila / Thana *'}
              </label>
              <input
                type="text"
                required
                value={form.upazilaThana}
                onChange={(e) => setForm({ ...form, upazilaThana: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {isBn ? 'পোস্ট কোড' : 'Postal Code'}
              </label>
              <input
                type="text"
                value={form.postalCode}
                onChange={(e) => setForm({ ...form, postalCode: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {isBn ? 'ডেলিভারি নির্দেশনা' : 'Delivery Instructions'}
              </label>
              <input
                type="text"
                value={form.deliveryInstructions}
                onChange={(e) => setForm({ ...form, deliveryInstructions: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-6 pt-1 text-xs">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.isDefaultDelivery}
                onChange={(e) => setForm({ ...form, isDefaultDelivery: e.target.checked })}
              />
              <span>{isBn ? 'ডিফল্ট ডেলিভারি ঠিকানা' : 'Default delivery address'}</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.isDefaultBilling}
                onChange={(e) => setForm({ ...form, isDefaultBilling: e.target.checked })}
              />
              <span>{isBn ? 'ডিফল্ট বিলিং ঠিকানা' : 'Default billing address'}</span>
            </label>
          </div>

          <div className="flex gap-3 pt-2">
            <Button type="submit" variant="primary" disabled={saving}>
              {saving
                ? isBn
                  ? 'সংরক্ষণ হচ্ছে...'
                  : 'Saving...'
                : isBn
                  ? 'ঠিকানা সংরক্ষণ করুন'
                  : 'Save Address'}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
              }}
            >
              {isBn ? 'বাতিল' : 'Cancel'}
            </Button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-600">
          {isBn ? 'ঠিকানা লোড হচ্ছে...' : 'Loading saved addresses...'}
        </div>
      ) : addresses.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center space-y-2">
          <MapPin className="w-10 h-10 text-slate-300 mx-auto" />
          <div className="font-bold text-[#142B4A]">
            {isBn ? 'কোনো সংরক্ষিত ঠিকানা নেই' : 'No Saved Addresses'}
          </div>
          <p className="text-sm text-slate-600">
            {isBn
              ? 'দ্রুত অর্ডার সম্পন্ন করতে একটি ঠিকানা যোগ করুন।'
              : 'Save an address once for faster repeat printing orders.'}
          </p>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {addresses.map((addr) => (
            <div
              key={addr.id}
              className="bg-white rounded-xl border border-slate-200 p-5 space-y-2.5 flex flex-col justify-between"
            >
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm text-[#142B4A]">{addr.label}</div>
                    <div className="text-xs text-slate-500 uppercase">{addr.addressType}</div>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {addr.isDefaultDelivery && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold">
                        <Check className="w-3 h-3" /> Delivery
                      </span>
                    )}
                    {addr.isDefaultBilling && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-50 border border-sky-200 text-sky-800 text-[11px] font-semibold">
                        Billing
                      </span>
                    )}
                  </div>
                </div>
                <div className="text-xs font-semibold text-slate-800">{addr.recipientName}</div>
                <div className="text-xs text-slate-600">{addr.recipientPhone}</div>
                <div className="text-xs text-slate-600">
                  {addr.addressLine1}
                  {addr.addressLine2 ? `, ${addr.addressLine2}` : ''}
                </div>
                <div className="text-xs text-slate-600">
                  {[addr.upazilaThana || addr.areaThana, addr.district, addr.division]
                    .filter(Boolean)
                    .join(', ')}
                  {addr.postalCode ? ` - ${addr.postalCode}` : ''}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => startEdit(addr)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#142B4A] hover:text-[#F28C28] cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>{isBn ? 'সম্পাদনা' : 'Edit'}</span>
                </button>
                {confirmDeleteId === addr.id ? (
                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => void handleDelete(addr.id)}
                      className="px-2.5 py-1 rounded bg-red-600 text-white font-semibold cursor-pointer"
                    >
                      {isBn ? 'নিশ্চিত মুছুন' : 'Confirm Delete'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="px-2 py-1 rounded border border-slate-300 text-slate-700 cursor-pointer"
                    >
                      {isBn ? 'না' : 'Keep'}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(addr.id)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 hover:text-red-800 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{isBn ? 'মুছুন' : 'Delete'}</span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
