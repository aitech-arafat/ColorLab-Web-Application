import { useEffect, useState, type FormEvent } from 'react';
import { Calculator, MapPin, ShieldAlert, Truck } from 'lucide-react';
import { useLanguage } from '../../../app/LanguageContext';
import { formatBdt } from '../../../components/admin/ErpPrimitives';
import { deliveryApi } from '../../../services/deliveryApi';
import type {
  CourierProviderRecord,
  DeliveryFailureReasonRecord,
  DeliveryMethodRecord,
  DeliveryQuoteResult,
  DeliveryZoneRecord,
} from '../../../types/delivery';

export function DeliveryCouriersAndConfigPanel() {
  const { language } = useLanguage();
  const isBn = language === 'bn';

  const [couriers, setCouriers] = useState<CourierProviderRecord[]>([]);
  const [methods, setMethods] = useState<DeliveryMethodRecord[]>([]);
  const [zones, setZones] = useState<DeliveryZoneRecord[]>([]);
  const [reasons, setReasons] = useState<DeliveryFailureReasonRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Add Zone quick form
  const [zoneCode, setZoneCode] = useState('');
  const [zoneNameEn, setZoneNameEn] = useState('');
  const [zoneNameBn, setZoneNameBn] = useState('');
  const [zoneDistrict, setZoneDistrict] = useState('');
  const [zoneBaseCharge, setZoneBaseCharge] = useState('0');
  const [zonePricingConfigured, setZonePricingConfigured] = useState(false);

  // Server-side Quote Calculator
  const [calcMethodId, setCalcMethodId] = useState('');
  const [calcZoneId, setCalcZoneId] = useState('');
  const [calcSubtotal, setCalcSubtotal] = useState('1500');
  const [calcWeight, setCalcWeight] = useState('1.5');
  const [calcResult, setCalcResult] = useState<DeliveryQuoteResult | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [c, m, z, r] = await Promise.all([
        deliveryApi.listCouriers(),
        deliveryApi.listMethods(),
        deliveryApi.listZones(),
        deliveryApi.listFailureReasons(),
      ]);
      setCouriers(c.items);
      setMethods(m.items);
      setZones(z.items);
      setReasons(r.items);
      if (m.items.length > 0 && !calcMethodId) setCalcMethodId(String(m.items[0].id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load delivery configuration.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleAddZone = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await deliveryApi.upsertZone({
        zoneCode: zoneCode.trim(),
        nameEn: zoneNameEn.trim(),
        nameBn: zoneNameBn.trim() || zoneNameEn.trim(),
        district: zoneDistrict.trim() || null,
        baseCharge: Number(zoneBaseCharge || 0),
        isPricingConfigured: zonePricingConfigured,
        isActive: true,
      });
      setZoneCode('');
      setZoneNameEn('');
      setZoneNameBn('');
      setZoneDistrict('');
      setToast(isBn ? 'ডেলিভারি জোন সংরক্ষণ হয়েছে।' : 'Delivery zone saved.');
      window.setTimeout(() => setToast(null), 3500);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save zone.');
    }
  };

  const handleQuote = async (e: FormEvent) => {
    e.preventDefault();
    if (!calcMethodId) return;
    setError(null);
    try {
      const res = await deliveryApi.publicQuote({
        deliveryMethodId: Number(calcMethodId),
        deliveryZoneId: calcZoneId ? Number(calcZoneId) : null,
        orderSubtotal: Number(calcSubtotal || 0),
        totalQuantity: 1,
        packageCount: 1,
        actualWeightKg: calcWeight ? Number(calcWeight) : null,
      });
      setCalcResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Quote calculation failed.');
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-xs text-slate-500">
        {isBn ? 'কনফিগারেশন লোড হচ্ছে...' : 'Loading delivery configuration...'}
      </div>
    );
  }

  return (
    <div className="space-y-6 text-xs">
      {toast ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-emerald-800 font-medium">
          {toast}
        </div>
      ) : null}
      {error ? (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-rose-800">
          {error}
        </div>
      ) : null}

      {/* Courier Providers (Honest unconfigured status) */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-[#F7F8FA]">
          <div className="flex items-center gap-2 font-bold text-sm text-[#142B4A]">
            <Truck className="w-4 h-4 text-[#F28C28]" />
            <span>{isBn ? 'বাংলাদেশের কুরিয়ার প্রোভাইডারসমূহ' : 'Bangladesh Courier Providers'}</span>
          </div>
          <span className="text-[11px] text-slate-500">
            {isBn ? 'সত্যিকারের ইন্টিগ্রেশন অবস্থা' : 'Honest integration status'}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-slate-600 bg-slate-50">
                <th className="py-2.5 px-4 font-semibold">{isBn ? 'প্রোভাইডার' : 'Provider'}</th>
                <th className="py-2.5 px-4 font-semibold">{isBn ? 'ইন্টিগ্রেশন মোড' : 'Mode'}</th>
                <th className="py-2.5 px-4 font-semibold">{isBn ? 'API স্ট্যাটাস' : 'Credentials'}</th>
                <th className="py-2.5 px-4 font-semibold">{isBn ? 'COD' : 'COD'}</th>
                <th className="py-2.5 px-4 font-semibold">{isBn ? 'ভলিউমেট্রিক ডিভাইজর' : 'Vol. Divisor'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {couriers.map((c) => (
                <tr key={c.id}>
                  <td className="py-2.5 px-4">
                    <div className="font-semibold text-[#142B4A]">
                      {isBn ? c.name_bn : c.name_en}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500">{c.provider_code}</div>
                  </td>
                  <td className="py-2.5 px-4 uppercase font-semibold text-slate-700">
                    {c.integration_mode}
                  </td>
                  <td className="py-2.5 px-4">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-semibold ${
                        c.credentials_status === 'verified'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}
                    >
                      {c.credentials_status !== 'verified' ? <ShieldAlert className="w-3 h-3" /> : null}
                      {c.credentials_status}
                    </span>
                  </td>
                  <td className="py-2.5 px-4">{c.cod_supported ? (isBn ? 'সমর্থিত' : 'Yes') : 'No'}</td>
                  <td className="py-2.5 px-4 tabular-nums">{c.volumetric_divisor ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Delivery Methods */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 font-bold text-sm text-[#142B4A] bg-[#F7F8FA]">
          {isBn ? 'ডেলিভারি পদ্ধতিসমূহ' : 'Configured Delivery Methods'} ({methods.length})
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-slate-600 bg-slate-50">
                <th className="py-2.5 px-4 font-semibold">{isBn ? 'পদ্ধতি' : 'Method'}</th>
                <th className="py-2.5 px-4 font-semibold">{isBn ? 'ধরন' : 'Type'}</th>
                <th className="py-2.5 px-4 font-semibold">{isBn ? 'প্রাইসিং মোড' : 'Pricing Mode'}</th>
                <th className="py-2.5 px-4 font-semibold text-right">{isBn ? 'নির্ধারিত চার্জ' : 'Fixed Charge'}</th>
                <th className="py-2.5 px-4 font-semibold">{isBn ? 'সক্রিয়' : 'Active'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {methods.map((m) => (
                <tr key={m.id}>
                  <td className="py-2.5 px-4 font-semibold text-[#142B4A]">
                    {isBn ? m.name_bn : m.name_en}
                  </td>
                  <td className="py-2.5 px-4 text-slate-600">{m.method_type}</td>
                  <td className="py-2.5 px-4 text-slate-700">{m.pricing_mode}</td>
                  <td className="py-2.5 px-4 text-right tabular-nums">
                    {m.fixed_charge !== null ? formatBdt(Number(m.fixed_charge)) : '—'}
                  </td>
                  <td className="py-2.5 px-4">{m.is_active ? 'Yes' : 'No'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Zones & Live Charge Calculator */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center gap-2 font-bold text-sm text-[#142B4A]">
            <MapPin className="w-4 h-4 text-[#F28C28]" />
            <span>{isBn ? 'বাংলাদেশ ডেলিভারি জোন যোগ করুন' : 'Add Delivery Zone'}</span>
          </div>
          <form onSubmit={(e) => void handleAddZone(e)} className="grid sm:grid-cols-2 gap-3">
            <input
              required
              value={zoneCode}
              onChange={(e) => setZoneCode(e.target.value)}
              placeholder="Zone code (e.g. cumilla_city)"
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              value={zoneDistrict}
              onChange={(e) => setZoneDistrict(e.target.value)}
              placeholder="District (e.g. Cumilla)"
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              required
              value={zoneNameEn}
              onChange={(e) => setZoneNameEn(e.target.value)}
              placeholder="Name (English)"
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              value={zoneNameBn}
              onChange={(e) => setZoneNameBn(e.target.value)}
              placeholder="নাম (বাংলা)"
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              type="number"
              min={0}
              step="0.01"
              value={zoneBaseCharge}
              onChange={(e) => setZoneBaseCharge(e.target.value)}
              placeholder="Base charge (৳)"
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
            <label className="inline-flex items-center gap-2 px-2 text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={zonePricingConfigured}
                onChange={(e) => setZonePricingConfigured(e.target.checked)}
                className="accent-[#142B4A]"
              />
              <span>{isBn ? 'চার্জ কনফিগার সম্পন্ন' : 'Mark pricing configured'}</span>
            </label>
            <button
              type="submit"
              className="sm:col-span-2 py-2 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer"
            >
              {isBn ? 'জোন সংরক্ষণ করুন' : 'Save Delivery Zone'}
            </button>
          </form>
          <div className="pt-2 border-t border-slate-100 max-h-48 overflow-y-auto divide-y divide-slate-100">
            {zones.length === 0 ? (
              <div className="text-slate-500 py-3">
                {isBn ? 'কোনো জোন যোগ করা হয়নি।' : 'No zones configured yet.'}
              </div>
            ) : (
              zones.map((z) => (
                <div key={z.id} className="py-2 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[#142B4A]">
                      {isBn ? z.name_bn : z.name_en}
                    </div>
                    <div className="text-[11px] text-slate-500">{z.district || z.zone_code}</div>
                  </div>
                  <span className="tabular-nums font-medium">
                    {z.is_pricing_configured ? formatBdt(Number(z.base_charge)) : 'Unconfigured'}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Live Quote Calculator */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center gap-2 font-bold text-sm text-[#142B4A]">
            <Calculator className="w-4 h-4 text-[#F28C28]" />
            <span>{isBn ? 'ডেলিভারি চার্জ ক্যালকুলেটর' : 'Server-Side Delivery Charge Preview'}</span>
          </div>
          <form onSubmit={(e) => void handleQuote(e)} className="grid sm:grid-cols-2 gap-3">
            <select
              required
              value={calcMethodId}
              onChange={(e) => setCalcMethodId(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 bg-white sm:col-span-2"
            >
              {methods.map((m) => (
                <option key={m.id} value={m.id}>
                  {isBn ? m.name_bn : m.name_en}
                </option>
              ))}
            </select>
            <select
              value={calcZoneId}
              onChange={(e) => setCalcZoneId(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 bg-white sm:col-span-2"
            >
              <option value="">{isBn ? 'কোনো জোন নির্বাচিত নয়' : 'No zone selected'}</option>
              {zones.map((z) => (
                <option key={z.id} value={z.id}>
                  {isBn ? z.name_bn : z.name_en}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={0}
              value={calcSubtotal}
              onChange={(e) => setCalcSubtotal(e.target.value)}
              placeholder="Order subtotal (৳)"
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              type="number"
              min={0}
              step="0.1"
              value={calcWeight}
              onChange={(e) => setCalcWeight(e.target.value)}
              placeholder="Weight (kg)"
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
            <button
              type="submit"
              className="sm:col-span-2 py-2 rounded-lg bg-[#F28C28] text-white font-semibold cursor-pointer"
            >
              {isBn ? 'চার্জ হিসাব করুন' : 'Calculate Charge'}
            </button>
          </form>
          {calcResult ? (
            <div className="rounded-lg border border-slate-200 bg-[#F7F8FA] p-4 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#142B4A] uppercase">{calcResult.status}</span>
                <span className="text-base font-bold text-[#142B4A] tabular-nums">
                  {calcResult.chargeAmount !== null
                    ? formatBdt(calcResult.chargeAmount)
                    : isBn
                      ? 'কোটেশন প্রয়োজন'
                      : 'Quote Required'}
                </span>
              </div>
              <p className="text-[11px] text-slate-600">
                {isBn ? calcResult.messageBn : calcResult.messageEn}
              </p>
            </div>
          ) : null}
        </div>
      </div>

      {/* Failure Reasons */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
        <h4 className="font-bold text-sm text-[#142B4A]">
          {isBn ? 'ব্যর্থ ডেলিভারির স্ট্যান্ডার্ড কারণসমূহ' : 'Standard Delivery Failure Reasons'} ({reasons.length})
        </h4>
        <div className="flex flex-wrap gap-2">
          {reasons.map((r) => (
            <span
              key={r.id}
              className="px-2.5 py-1 rounded-md border border-slate-200 bg-slate-50 text-[11px] text-[#142B4A]"
            >
              {isBn ? r.label_bn : r.label_en}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
