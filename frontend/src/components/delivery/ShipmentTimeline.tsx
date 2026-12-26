import { CheckCircle2, Clock, PackageCheck, RotateCcw, Truck, XCircle } from 'lucide-react';
import {
  DELIVERY_STATUS_META,
  type DeliveryStatusKey,
} from '../../types/delivery';

interface TimelineEntry {
  id?: number | string;
  statusKey: DeliveryStatusKey;
  eventType?: string;
  notes?: string | null;
  createdAt: string;
}

interface ShipmentTimelineProps {
  language: 'en' | 'bn';
  currentStatus: DeliveryStatusKey;
  events: TimelineEntry[];
  estimatedStart?: string | null;
  estimatedEnd?: string | null;
  timeWindow?: string | null;
}

function getStatusIcon(status: DeliveryStatusKey) {
  switch (status) {
    case 'delivered':
      return CheckCircle2;
    case 'failed_delivery':
      return XCircle;
    case 'returned':
      return RotateCcw;
    case 'dispatched':
    case 'in_transit':
      return Truck;
    case 'ready_for_dispatch':
      return PackageCheck;
    default:
      return Clock;
  }
}

export function ShipmentTimeline({
  language,
  currentStatus,
  events,
  estimatedStart,
  estimatedEnd,
  timeWindow,
}: ShipmentTimelineProps) {
  const isBn = language === 'bn';
  const showEstimate =
    currentStatus !== 'delivered' &&
    currentStatus !== 'returned' &&
    (estimatedStart || estimatedEnd);

  return (
    <div className="space-y-4">
      {showEstimate ? (
        <div className="rounded-lg border border-dashed border-[#F28C28]/60 bg-amber-50/50 px-3.5 py-2.5 text-xs text-[#142B4A]">
          <span className="font-semibold">
            {isBn ? 'আনুমানিক ডেলিভারি সময়সীমা (চূড়ান্ত নয়): ' : 'Estimated Delivery Window (non-final): '}
          </span>
          <span className="tabular-nums">
            {estimatedStart || '—'}
            {estimatedEnd && estimatedEnd !== estimatedStart ? ` → ${estimatedEnd}` : ''}
            {timeWindow ? ` (${timeWindow})` : ''}
          </span>
        </div>
      ) : null}

      {events.length === 0 ? (
        <div className="text-xs text-slate-500 py-2">
          {isBn ? 'এখনও কোনো ডেলিভারি ইভেন্ট রেকর্ড হয়নি।' : 'No actual tracking events recorded yet.'}
        </div>
      ) : (
        <ol className="relative border-l-2 border-slate-200 ml-3 space-y-4">
          {events.map((ev, idx) => {
            const meta = DELIVERY_STATUS_META[ev.statusKey] || DELIVERY_STATUS_META.pending;
            const Icon = getStatusIcon(ev.statusKey);
            const isLatest = idx === 0;
            return (
              <li key={ev.id ?? `${ev.statusKey}-${idx}`} className="ml-5 relative">
                <span
                  className={`absolute -left-[29px] top-0.5 w-6 h-6 rounded-full flex items-center justify-center border ${
                    isLatest
                      ? 'bg-[#142B4A] text-white border-[#142B4A]'
                      : 'bg-white text-slate-500 border-slate-300'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-[#142B4A]">
                    {isBn ? meta.labelBn : meta.labelEn}
                  </span>
                  <span className="text-[11px] text-slate-500 tabular-nums">
                    {new Date(ev.createdAt).toLocaleString(isBn ? 'bn-BD' : 'en-GB', {
                      timeZone: 'Asia/Dhaka',
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </span>
                </div>
                {ev.notes ? (
                  <p className="text-xs text-slate-600 mt-0.5">{ev.notes}</p>
                ) : null}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
