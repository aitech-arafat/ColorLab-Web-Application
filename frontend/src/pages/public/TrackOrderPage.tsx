import { useState, type FormEvent } from 'react';
import { ExternalLink, PackageSearch, ShieldCheck, Truck } from 'lucide-react';
import { useLanguage } from '../../app/LanguageContext';
import { ShipmentTimeline } from '../../components/delivery/ShipmentTimeline';
import { SeoHead } from '../../components/SeoHead';
import { deliveryApi } from '../../services/deliveryApi';
import { ApiClientError } from '../../services/authApi';
import {
  DELIVERY_STATUS_META,
  type PublicTrackingResponse,
} from '../../types/delivery';

export function TrackOrderPage() {
  const { language } = useLanguage();
  const isBn = language === 'bn';

  const [mode, setMode] = useState<'shipment' | 'token'>('shipment');
  const [shipmentNumber, setShipmentNumber] = useState('');
  const [phoneLast4, setPhoneLast4] = useState('');
  const [token, setToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PublicTrackingResponse | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setResult(null);
    setLoading(true);
    try {
      const payload =
        mode === 'token'
          ? { token: token.trim() }
          : { shipmentNumber: shipmentNumber.trim(), phoneLast4: phoneLast4.trim() };
      const data = await deliveryApi.lookupPublicTracking(payload);
      setResult(data);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError(
          isBn
            ? 'এই মুহূর্তে ট্র্যাকিং তথ্য লোড করা যাচ্ছে না।'
            : 'Unable to retrieve tracking information right now.',
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const statusMeta = result ? DELIVERY_STATUS_META[result.statusKey] : null;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-8">
      <SeoHead
        title={
          isBn
            ? 'ডেলিভারি ট্র্যাক করুন | কালারল্যাব প্রিন্টার্স'
            : 'Track Your Delivery | ColorLab Printers'
        }
        description={
          isBn
            ? 'আপনার শিপমেন্ট নম্বর ও ফোনের শেষ ৪ ডিজিট অথবা ট্র্যাকিং টোকেন দিয়ে কালারল্যাব প্রিন্টার্স-এর ডেলিভারি স্ট্যাটাস দেখুন।'
            : 'Check your ColorLab Printers shipment delivery progress securely using your shipment number and phone digits or tracking token.'
        }
      />

      <div className="text-center space-y-2">
        <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#F28C28]">
          <Truck className="w-4 h-4" />
          <span>{isBn ? 'নিরাপদ শিপমেন্ট ট্র্যাকিং' : 'Secure Shipment Tracking'}</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold text-[#142B4A]">
          {isBn ? 'আপনার অর্ডার ও ডেলিভারি ট্র্যাক করুন' : 'Track Your Order Delivery'}
        </h1>
        <p className="text-sm text-slate-600 max-w-xl mx-auto">
          {isBn
            ? 'আপনার ব্যক্তিগত তথ্য সুরক্ষিত রেখেই শিপমেন্টের বর্তমান অবস্থা ও প্রকৃত ডেলিভারি টাইমলাইন দেখুন।'
            : 'View live shipment milestones with customer privacy protection—full addresses and internal notes are never exposed publicly.'}
        </p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-7 space-y-5">
        <div className="inline-flex rounded-lg border border-slate-200 p-1 bg-slate-50">
          <button
            type="button"
            onClick={() => {
              setMode('shipment');
              setError(null);
            }}
            className={`px-3.5 py-2 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
              mode === 'shipment' ? 'bg-[#142B4A] text-white' : 'text-slate-600 hover:text-[#142B4A]'
            }`}
          >
            {isBn ? 'শিপমেন্ট নম্বর ও ফোন' : 'Shipment # + Phone'}
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('token');
              setError(null);
            }}
            className={`px-3.5 py-2 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
              mode === 'token' ? 'bg-[#142B4A] text-white' : 'text-slate-600 hover:text-[#142B4A]'
            }`}
          >
            {isBn ? 'ট্র্যাকিং টোকেন' : 'Tracking Token'}
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {mode === 'shipment' ? (
            <div className="grid sm:grid-cols-2 gap-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[#142B4A]">
                  {isBn ? 'শিপমেন্ট নম্বর' : 'Shipment Number'}
                </span>
                <input
                  type="text"
                  required
                  value={shipmentNumber}
                  onChange={(e) => setShipmentNumber(e.target.value)}
                  placeholder="CLP-SHP-2026-00001"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:border-[#142B4A] focus:outline-none"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[#142B4A]">
                  {isBn ? 'প্রাপকের ফোনের শেষ ৪ ডিজিট' : 'Recipient Phone (Last 4 Digits)'}
                </span>
                <input
                  type="text"
                  required
                  inputMode="numeric"
                  pattern="\d{4}"
                  maxLength={4}
                  value={phoneLast4}
                  onChange={(e) => setPhoneLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="0538"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm tabular-nums focus:border-[#142B4A] focus:outline-none"
                />
              </label>
            </div>
          ) : (
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[#142B4A]">
                {isBn ? 'নিরাপদ ট্র্যাকিং টোকেন' : 'Opaque Tracking Token'}
              </span>
              <input
                type="text"
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder={isBn ? 'আপনার প্রাপ্ত ট্র্যাকিং টোকেন লিখুন' : 'Paste the tracking token from your order update'}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono focus:border-[#142B4A] focus:outline-none"
              />
            </label>
          )}

          {error ? (
            <div
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800"
            >
              {error}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1.5 text-xs text-slate-500">
              <ShieldCheck className="w-4 h-4 text-emerald-700" />
              <span>
                {isBn
                  ? 'নিরাপত্তার স্বার্থে প্রতি মিনিটে সীমিত অনুসন্ধান অনুমোদিত'
                  : 'Rate-limited lookup · Customer PII stays redacted'}
              </span>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#142B4A] hover:bg-[#0F213A] text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
            >
              <PackageSearch className="w-4 h-4 text-[#F28C28]" />
              <span>{loading ? (isBn ? 'অনুসন্ধান হচ্ছে...' : 'Checking...') : isBn ? 'ট্র্যাক করুন' : 'Track Shipment'}</span>
            </button>
          </div>
        </form>
      </div>

      {result && statusMeta ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-7 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
            <div className="space-y-1">
              <div className="text-xs text-slate-500">
                {isBn ? 'শিপমেন্ট নম্বর' : 'Shipment Number'}
              </div>
              <div className="text-xl font-bold text-[#142B4A] tabular-nums">
                {result.shipmentNumber}
              </div>
              <div className="text-xs text-slate-600">
                {isBn ? 'অর্ডার:' : 'Order:'}{' '}
                <span className="font-semibold text-[#142B4A]">{result.orderNumber}</span>
                {result.recipientMasked ? ` · ${result.recipientMasked}` : ''}
              </div>
            </div>
            <span
              className={`inline-flex items-center px-3 py-1 rounded-md border text-xs font-semibold ${statusMeta.badgeClass}`}
            >
              {isBn ? statusMeta.labelBn : statusMeta.labelEn}
            </span>
          </div>

          <div className="grid sm:grid-cols-3 gap-4 text-xs">
            <div className="rounded-lg bg-[#F7F8FA] p-3.5 space-y-1">
              <div className="text-slate-500">{isBn ? 'ডেলিভারি পদ্ধতি' : 'Delivery Method'}</div>
              <div className="font-semibold text-[#142B4A]">
                {isBn ? result.methodNameBn : result.methodNameEn}
              </div>
            </div>
            <div className="rounded-lg bg-[#F7F8FA] p-3.5 space-y-1">
              <div className="text-slate-500">{isBn ? 'কুরিয়ার / ট্র্যাকিং' : 'Courier / Reference'}</div>
              <div className="font-semibold text-[#142B4A]">
                {result.courierName || (isBn ? 'ইন-হাউস / নির্ধারিত নয়' : 'In-House / Unassigned')}
              </div>
              {result.trackingNumber ? (
                <div className="font-mono text-[11px] text-slate-600">{result.trackingNumber}</div>
              ) : null}
            </div>
            <div className="rounded-lg bg-[#F7F8FA] p-3.5 space-y-1">
              <div className="text-slate-500">{isBn ? 'বাহ্যিক ট্র্যাকিং লিংক' : 'External Tracking'}</div>
              {result.safeTrackingUrl ? (
                <a
                  href={result.safeTrackingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-[#F28C28] hover:underline"
                >
                  <span>{isBn ? 'কুরিয়ার সাইটে দেখুন' : 'Open Courier Page'}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              ) : (
                <div className="text-slate-500">
                  {isBn ? 'কোনো বাহ্যিক লিংক যুক্ত নেই' : 'Manual tracking only'}
                </div>
              )}
            </div>
          </div>

          <div className="space-y-3">
            <h2 className="text-sm font-bold text-[#142B4A]">
              {isBn ? 'ডেলিভারি টাইমলাইন' : 'Delivery Timeline'}
            </h2>
            <ShipmentTimeline
              language={language}
              currentStatus={result.statusKey}
              estimatedStart={result.expectedDeliveryDate}
              estimatedEnd={result.expectedDeliveryEndDate}
              timeWindow={result.deliveryTimeWindow}
              events={result.timeline.map((t, idx) => ({
                id: idx,
                statusKey: t.statusKey,
                eventType: t.eventType,
                notes: t.notes,
                createdAt: t.createdAt,
              }))}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
