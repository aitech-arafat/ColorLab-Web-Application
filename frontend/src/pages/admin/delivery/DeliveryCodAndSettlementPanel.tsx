import { useEffect, useState } from 'react';
import { Banknote, CheckCircle2, HandCoins, Landmark, XCircle } from 'lucide-react';
import { useLanguage } from '../../../app/LanguageContext';
import { formatBdt } from '../../../components/admin/ErpPrimitives';
import { deliveryApi } from '../../../services/deliveryApi';
import type {
  CodCollectionRecord,
  CourierSettlementRecord,
  StaffHandoverRecord,
} from '../../../types/delivery';

export function DeliveryCodAndSettlementPanel() {
  const { language } = useLanguage();
  const isBn = language === 'bn';

  const [collections, setCollections] = useState<CodCollectionRecord[]>([]);
  const [handovers, setHandovers] = useState<StaffHandoverRecord[]>([]);
  const [settlements, setSettlements] = useState<CourierSettlementRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [c, h, s] = await Promise.all([
        deliveryApi.listCodCollections(),
        deliveryApi.listStaffHandovers(),
        deliveryApi.listCourierSettlements(),
      ]);
      setCollections(c.items);
      setHandovers(h.items);
      setSettlements(s.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load COD records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleVerify = async (id: number, approve: boolean) => {
    setError(null);
    try {
      await deliveryApi.verifyCodCollection(
        id,
        approve,
        approve ? undefined : 'Rejected during cash verification',
      );
      setToast(
        approve
          ? isBn
            ? 'COD কালেকশন যাচাই ও অনুমোদিত হয়েছে।'
            : 'COD collection verified.'
          : isBn
            ? 'COD কালেকশন প্রত্যাখ্যান করা হয়েছে।'
            : 'COD collection rejected.',
      );
      window.setTimeout(() => setToast(null), 3500);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-xs text-slate-500">
        {isBn ? 'COD রেকর্ড লোড হচ্ছে...' : 'Loading COD & settlement ledgers...'}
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

      {/* COD Collections */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center gap-2 font-bold text-sm text-[#142B4A] bg-[#F7F8FA]">
          <Banknote className="w-4 h-4 text-[#F28C28]" />
          <span>{isBn ? 'COD কালেকশন (যাচাইকৃত ও অপেক্ষমাণ)' : 'COD Collections'}</span>
        </div>
        {collections.length === 0 ? (
          <div className="p-8 text-center text-slate-500">
            {isBn
              ? 'এখনও কোনো COD কালেকশন রেকর্ড হয়নি। কোনো কাল্পনিক লেনদেন সিড করা হয়নি।'
              : 'No COD collections recorded yet. Zero synthetic financial rows exist.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="py-2.5 px-4 font-semibold">Collection #</th>
                  <th className="py-2.5 px-4 font-semibold">Shipment</th>
                  <th className="py-2.5 px-4 font-semibold">Custody</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Amount</th>
                  <th className="py-2.5 px-4 font-semibold">Status</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Verify</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {collections.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2.5 px-4 font-semibold text-[#142B4A] tabular-nums">
                      {c.collection_number}
                    </td>
                    <td className="py-2.5 px-4 tabular-nums">{c.shipment_number || c.shipment_id}</td>
                    <td className="py-2.5 px-4">{c.custody_type}</td>
                    <td className="py-2.5 px-4 text-right tabular-nums font-semibold">
                      {formatBdt(Number(c.collected_amount))}
                    </td>
                    <td className="py-2.5 px-4">
                      <span className="px-2 py-0.5 rounded border border-slate-200 bg-slate-50 text-[11px] font-semibold">
                        {c.verification_status}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                      {c.verification_status === 'pending_verification' ? (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleVerify(c.id, true)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-700 text-white font-semibold cursor-pointer"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>{isBn ? 'অনুমোদন' : 'Verify'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleVerify(c.id, false)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-rose-300 text-rose-700 font-semibold cursor-pointer"
                          >
                            <XCircle className="w-3 h-3" />
                            <span>{isBn ? 'বাতিল' : 'Reject'}</span>
                          </button>
                        </>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Staff Handovers & Courier Settlements */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center gap-2 font-bold text-sm text-[#142B4A] bg-[#F7F8FA]">
            <HandCoins className="w-4 h-4 text-[#F28C28]" />
            <span>{isBn ? 'স্টাফ ক্যাশ হ্যান্ডওভার' : 'Staff COD Handovers'}</span>
          </div>
          {handovers.length === 0 ? (
            <div className="p-8 text-center text-slate-500">
              {isBn ? 'কোনো স্টাফ হ্যান্ডওভার রেকর্ড নেই।' : 'No staff handovers recorded yet.'}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {handovers.map((h) => (
                <div key={h.id} className="px-5 py-3 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[#142B4A] tabular-nums">
                      {h.handover_number}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {h.staff_name || `User #${h.staff_user_id}`} · {h.handover_date}
                    </div>
                  </div>
                  <div className="text-right tabular-nums">
                    <div className="font-bold text-[#142B4A]">
                      {formatBdt(Number(h.actual_amount))}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Var: {formatBdt(Number(h.variance_amount))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center gap-2 font-bold text-sm text-[#142B4A] bg-[#F7F8FA]">
            <Landmark className="w-4 h-4 text-[#F28C28]" />
            <span>{isBn ? 'কুরিয়ার সেটেলমেন্ট ও রিকনসিলিয়েশন' : 'Courier Settlements'}</span>
          </div>
          {settlements.length === 0 ? (
            <div className="p-8 text-center text-slate-500">
              {isBn ? 'কোনো কুরিয়ার সেটেলমেন্ট রেকর্ড নেই।' : 'No courier settlements recorded yet.'}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {settlements.map((s) => (
                <div key={s.id} className="px-5 py-3 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[#142B4A] tabular-nums">
                      {s.settlement_number}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {s.courier_name_en || `Courier #${s.courier_provider_id}`} · {s.reconciliation_outcome}
                    </div>
                  </div>
                  <div className="text-right tabular-nums">
                    <div className="font-bold text-[#142B4A]">
                      {formatBdt(Number(s.received_amount))}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Fees: {formatBdt(Number(s.delivery_charge_deduction) + Number(s.cod_fee_deduction))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
