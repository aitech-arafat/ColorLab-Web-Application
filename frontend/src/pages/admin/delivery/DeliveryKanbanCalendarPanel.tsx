import { useEffect, useState } from 'react';
import { CalendarDays, Columns3 } from 'lucide-react';
import { useLanguage } from '../../../app/LanguageContext';
import { formatBdt } from '../../../components/admin/ErpPrimitives';
import { deliveryApi } from '../../../services/deliveryApi';
import {
  CANONICAL_DELIVERY_STATUSES,
  DELIVERY_STATUS_META,
  type DeliveryStatusKey,
  type ShipmentSummaryRecord,
} from '../../../types/delivery';

const ALLOWED_NEXT: Record<DeliveryStatusKey, DeliveryStatusKey[]> = {
  pending: ['ready_for_dispatch', 'dispatched'],
  ready_for_dispatch: ['dispatched'],
  dispatched: ['in_transit', 'delivered', 'failed_delivery', 'returned'],
  in_transit: ['delivered', 'failed_delivery', 'returned'],
  failed_delivery: ['ready_for_dispatch', 'dispatched', 'in_transit', 'delivered', 'returned'],
  delivered: ['returned'],
  returned: [],
};

export function DeliveryKanbanCalendarPanel() {
  const { language } = useLanguage();
  const isBn = language === 'bn';

  const [mode, setMode] = useState<'kanban' | 'calendar'>('kanban');
  const [shipments, setShipments] = useState<ShipmentSummaryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await deliveryApi.listShipments({ pageSize: 100 });
      setShipments(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load shipments.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleMove = async (shipmentId: number, nextStatus: DeliveryStatusKey) => {
    setError(null);
    try {
      await deliveryApi.updateStatus(shipmentId, nextStatus);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status transition rejected.');
    }
  };

  const groupedByDate = shipments.reduce<Record<string, ShipmentSummaryRecord[]>>((acc, s) => {
    const key = s.scheduled_dispatch_date || s.expected_delivery_date || 'Unscheduled';
    if (!acc[key]) acc[key] = [];
    acc[key].push(s);
    return acc;
  }, {});
  const dateKeys = Object.keys(groupedByDate).sort();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
          <button
            type="button"
            onClick={() => setMode('kanban')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
              mode === 'kanban' ? 'bg-[#142B4A] text-white' : 'text-slate-600'
            }`}
          >
            <Columns3 className="w-3.5 h-3.5" />
            <span>{isBn ? '৭-স্টেজ কানবান বোর্ড' : '7-Status Kanban'}</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('calendar')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
              mode === 'calendar' ? 'bg-[#142B4A] text-white' : 'text-slate-600'
            }`}
          >
            <CalendarDays className="w-3.5 h-3.5" />
            <span>{isBn ? 'ডেলিভারি ক্যালেন্ডার (ঢাকা সময়)' : 'Delivery Calendar (Asia/Dhaka)'}</span>
          </button>
        </div>
      </div>

      {error ? (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800">
          {error}
        </div>
      ) : null}

      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-xs text-slate-500">
          {isBn ? 'বোর্ড লোড হচ্ছে...' : 'Loading delivery board...'}
        </div>
      ) : mode === 'kanban' ? (
        <div className="flex gap-3 overflow-x-auto pb-3">
          {CANONICAL_DELIVERY_STATUSES.map((statusKey) => {
            const meta = DELIVERY_STATUS_META[statusKey];
            const colItems = shipments.filter((s) => s.status_key === statusKey && !s.is_cancelled);
            return (
              <div
                key={statusKey}
                className="w-64 shrink-0 rounded-xl border border-slate-200 bg-slate-50 flex flex-col max-h-[68vh]"
              >
                <div className="px-3.5 py-2.5 border-b border-slate-200 flex items-center justify-between bg-white rounded-t-xl">
                  <span className="text-xs font-bold text-[#142B4A]">
                    {isBn ? meta.labelBn : meta.labelEn}
                  </span>
                  <span className="text-[11px] font-bold tabular-nums text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded">
                    {colItems.length}
                  </span>
                </div>
                <div className="p-2.5 space-y-2.5 overflow-y-auto flex-1">
                  {colItems.length === 0 ? (
                    <div className="text-[11px] text-slate-400 text-center py-6">
                      {isBn ? 'কোনো শিপমেন্ট নেই' : 'Empty'}
                    </div>
                  ) : (
                    colItems.map((s) => {
                      const nextTargets = ALLOWED_NEXT[s.status_key] || [];
                      return (
                        <div
                          key={s.id}
                          className="bg-white rounded-lg border border-slate-200 p-3 space-y-2 text-xs shadow-xs"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-bold text-[#142B4A] tabular-nums">
                              {s.shipment_number}
                            </span>
                            {Number(s.cod_amount) > 0 ? (
                              <span className="text-[10px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded tabular-nums">
                                COD {formatBdt(Number(s.cod_amount))}
                              </span>
                            ) : null}
                          </div>
                          <div className="text-[11px] text-slate-600 truncate">
                            {s.customer_name} · {s.order_number}
                          </div>
                          {nextTargets.length > 0 ? (
                            <select
                              aria-label={`Move ${s.shipment_number}`}
                              defaultValue=""
                              onChange={(e) => {
                                const val = e.target.value as DeliveryStatusKey;
                                if (val) void handleMove(s.id, val);
                              }}
                              className="w-full rounded border border-slate-200 px-2 py-1 text-[11px] bg-slate-50 text-[#142B4A]"
                            >
                              <option value="">{isBn ? 'স্ট্যাটাস পরিবর্তন...' : 'Move to...'}</option>
                              {nextTargets.map((nt) => (
                                <option key={nt} value={nt}>
                                  → {isBn ? DELIVERY_STATUS_META[nt].labelBn : DELIVERY_STATUS_META[nt].labelEn}
                                </option>
                              ))}
                            </select>
                          ) : null}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-3">
          {dateKeys.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-xs text-slate-500">
              {isBn ? 'কোনো নির্ধারিত ডেলিভারি শিডিউল নেই।' : 'No scheduled deliveries yet.'}
            </div>
          ) : (
            dateKeys.map((dk) => (
              <div key={dk} className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                <div className="px-4 py-2.5 bg-[#F7F8FA] border-b border-slate-200 text-xs font-bold text-[#142B4A] tabular-nums">
                  {dk} ({groupedByDate[dk].length})
                </div>
                <div className="divide-y divide-slate-100">
                  {groupedByDate[dk].map((s) => {
                    const meta = DELIVERY_STATUS_META[s.status_key] || DELIVERY_STATUS_META.pending;
                    return (
                      <div
                        key={s.id}
                        className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <span className="font-semibold text-[#142B4A] tabular-nums">
                            {s.shipment_number}
                          </span>{' '}
                          <span className="text-slate-500">· {s.customer_name}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          {s.delivery_time_window ? (
                            <span className="text-[11px] text-slate-500">
                              {s.delivery_time_window}
                            </span>
                          ) : null}
                          <span
                            className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${meta.badgeClass}`}
                          >
                            {isBn ? meta.labelBn : meta.labelEn}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
