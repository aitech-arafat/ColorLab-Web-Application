import { useEffect, useState } from 'react';
import { Banknote, CheckCircle2, MapPin, Phone, Truck, XCircle } from 'lucide-react';
import { useAuth } from '../../../app/AuthContext';
import { useLanguage } from '../../../app/LanguageContext';
import { formatBdt } from '../../../components/admin/ErpPrimitives';
import { deliveryApi } from '../../../services/deliveryApi';
import {
  DELIVERY_STATUS_META,
  type ShipmentSummaryRecord,
} from '../../../types/delivery';

export function DeliveryStaffWorkspaceView() {
  const { language } = useLanguage();
  const isBn = language === 'bn';
  const { databaseStatus } = useAuth();

  const [items, setItems] = useState<ShipmentSummaryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [activeId, setActiveId] = useState<number | null>(null);
  const [proofName, setProofName] = useState('');
  const [codAmountInput, setCodAmountInput] = useState('');
  const [attemptNote, setAttemptNote] = useState('');

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await deliveryApi.listMyAssigned();
      setItems(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load assigned deliveries.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (databaseStatus !== 'ready') {
      setLoading(false);
      return;
    }
    void load();
  }, [databaseStatus]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3500);
  };

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <div className="bg-[#142B4A] text-white rounded-2xl p-5 flex items-center justify-between gap-3">
        <div>
          <div className="text-xs text-slate-300 uppercase tracking-wider font-semibold">
            {isBn ? 'ডেলিভারি স্টাফ ওয়ার্কস্পেস' : 'Delivery Staff Workspace'}
          </div>
          <h2 className="text-xl font-bold mt-0.5">
            {isBn ? 'আমার নির্ধারিত ডেলিভারিসমূহ' : 'My Assigned Deliveries'}
          </h2>
        </div>
        <div className="w-11 h-11 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
          <Truck className="w-5 h-5 text-[#F28C28]" />
        </div>
      </div>

      {toast ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          {toast}
        </div>
      ) : null}
      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          {error}
        </div>
      ) : null}

      {databaseStatus !== 'ready' ? (
        <div className="bg-white rounded-xl border border-slate-200 p-6 text-xs text-slate-600">
          {isBn
            ? 'ডেলিভারি অ্যাসাইনমেন্ট লোড করার জন্য লাইভ MySQL ডাটাবেজ সংযোগ প্রয়োজন।'
            : 'Assigned shipments load from live MySQL once connected.'}
        </div>
      ) : loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-xs text-slate-500">
          {isBn ? 'তালিকা লোড হচ্ছে...' : 'Loading your route...'}
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center space-y-2">
          <Truck className="w-8 h-8 text-slate-300 mx-auto" />
          <div className="text-sm font-bold text-[#142B4A]">
            {isBn ? 'এই মুহূর্তে কোনো নির্ধারিত ডেলিভারি নেই' : 'No deliveries assigned right now'}
          </div>
          <p className="text-xs text-slate-500">
            {isBn
              ? 'ডিসপ্যাচ ম্যানেজার আপনাকে কোনো শিপমেন্ট অ্যাসাইন করলে এখানে কার্ড আকারে দেখা যাবে।'
              : 'New dispatches assigned to you will appear here as touch-friendly cards.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((s) => {
            const meta = DELIVERY_STATUS_META[s.status_key] || DELIVERY_STATUS_META.pending;
            const expanded = activeId === s.id;
            return (
              <div
                key={s.id}
                className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm text-[#142B4A] tabular-nums">
                      {s.shipment_number}
                    </div>
                    <div className="text-xs text-slate-600">{s.customer_name}</div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${meta.badgeClass}`}
                  >
                    {isBn ? meta.labelBn : meta.labelEn}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs text-slate-600">
                  <div className="inline-flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-[#F28C28]" />
                    <a href={`tel:${s.recipient_phone || s.customer_phone}`} className="underline">
                      {s.recipient_phone || s.customer_phone}
                    </a>
                  </div>
                  <div className="inline-flex items-center gap-1.5 justify-end font-semibold text-[#142B4A] tabular-nums">
                    <Banknote className="w-3.5 h-3.5 text-emerald-700" />
                    <span>
                      {Number(s.cod_amount) > 0
                        ? `COD ${formatBdt(Number(s.cod_amount))}`
                        : isBn
                          ? 'প্রিপেইড'
                          : 'Prepaid'}
                    </span>
                  </div>
                </div>

                {s.zone_name_en ? (
                  <div className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
                    <MapPin className="w-3.5 h-3.5" />
                    <span>{isBn ? s.zone_name_bn || s.zone_name_en : s.zone_name_en}</span>
                  </div>
                ) : null}

                <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() =>
                      void deliveryApi
                        .staffPickup(s.id)
                        .then(() => {
                          showToast(isBn ? 'পিকআপ নিশ্চিত হয়েছে।' : 'Pickup confirmed.');
                          return load();
                        })
                        .catch((err) => setError(err.message))
                    }
                    className="flex-1 min-h-[42px] rounded-xl border border-slate-300 text-xs font-semibold text-[#142B4A] cursor-pointer"
                  >
                    {isBn ? 'পিকআপ নিশ্চিত' : 'Confirm Pickup'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveId(expanded ? null : s.id);
                      setCodAmountInput(Number(s.cod_amount) > 0 ? String(s.cod_amount) : '');
                    }}
                    className="flex-1 min-h-[42px] rounded-xl bg-[#142B4A] text-white text-xs font-semibold cursor-pointer"
                  >
                    {expanded
                      ? isBn
                        ? 'বন্ধ করুন'
                        : 'Close'
                      : isBn
                        ? 'আপডেট করুন'
                        : 'Update Delivery'}
                  </button>
                </div>

                {expanded ? (
                  <div className="pt-3 border-t border-slate-100 space-y-3 text-xs">
                    <div className="space-y-2">
                      <input
                        type="text"
                        value={proofName}
                        onChange={(e) => setProofName(e.target.value)}
                        placeholder={isBn ? 'গ্রহীতার স্বাক্ষরের নাম' : 'Recipient name (POD)'}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2.5"
                      />
                      <button
                        type="button"
                        disabled={proofName.trim().length < 2}
                        onClick={() =>
                          void deliveryApi
                            .staffComplete(s.id, { proofSignatureName: proofName.trim() })
                            .then(() => {
                              setProofName('');
                              setActiveId(null);
                              showToast(isBn ? 'ডেলিভারি সম্পন্ন হয়েছে।' : 'Delivery completed.');
                              return load();
                            })
                            .catch((err) => setError(err.message))
                        }
                        className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>{isBn ? 'ডেলিভারি সম্পন্ন' : 'Mark Delivered'}</span>
                      </button>
                    </div>

                    {Number(s.cod_amount) > 0 ? (
                      <div className="flex gap-2">
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={codAmountInput}
                          onChange={(e) => setCodAmountInput(e.target.value)}
                          placeholder="Collected COD (৳)"
                          className="flex-1 rounded-xl border border-slate-300 px-3 py-2.5"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            void deliveryApi
                              .staffRecordCod(s.id, {
                                collectedAmount: Number(codAmountInput || 0),
                                collectionMethod: 'cash',
                              })
                              .then(() => {
                                showToast(isBn ? 'COD জমা রেকর্ড হয়েছে।' : 'COD recorded (pending verify).');
                                return load();
                              })
                              .catch((err) => setError(err.message))
                          }
                          className="px-4 min-h-[42px] rounded-xl bg-[#F28C28] text-white font-semibold cursor-pointer"
                        >
                          {isBn ? 'COD জমা' : 'Log COD'}
                        </button>
                      </div>
                    ) : null}

                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={attemptNote}
                        onChange={(e) => setAttemptNote(e.target.value)}
                        placeholder={isBn ? 'ব্যর্থতার কারণ নোট' : 'Failed attempt note'}
                        className="flex-1 rounded-xl border border-slate-300 px-3 py-2.5"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          void deliveryApi
                            .staffAttempt(s.id, {
                              outcome: 'customer_unavailable',
                              notes: attemptNote || null,
                            })
                            .then(() => {
                              setAttemptNote('');
                              showToast(isBn ? 'ব্যর্থ প্রচেষ্টা রেকর্ড হয়েছে।' : 'Attempt logged.');
                              return load();
                            })
                            .catch((err) => setError(err.message))
                        }
                        className="px-4 min-h-[42px] inline-flex items-center gap-1 rounded-xl border border-rose-300 text-rose-700 font-semibold cursor-pointer"
                      >
                        <XCircle className="w-4 h-4" />
                        <span>{isBn ? 'ব্যর্থ' : 'Failed'}</span>
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
