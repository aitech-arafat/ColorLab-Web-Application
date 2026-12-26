import { useEffect, useState, type FormEvent } from 'react';
import { FileText, Package, RotateCcw, Truck, X } from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { useLanguage } from '../../app/LanguageContext';
import { PrintableDocumentModal } from '../../components/commerce/PrintableDocumentModal';
import { ShipmentTimeline } from '../../components/delivery/ShipmentTimeline';
import { formatBdt } from '../../components/admin/ErpPrimitives';
import { deliveryApi } from '../../services/deliveryApi';
import {
  DELIVERY_STATUS_META,
  type ShipmentDetailPayload,
  type ShipmentSummaryRecord,
} from '../../types/delivery';

export function CustomerDeliveriesView() {
  const { language } = useLanguage();
  const isBn = language === 'bn';
  const { databaseStatus } = useAuth();

  const [items, setItems] = useState<ShipmentSummaryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<ShipmentDetailPayload | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [printOpen, setPrintOpen] = useState(false);
  const [printHtml, setPrintHtml] = useState<string | null>(null);
  const [printLoading, setPrintLoading] = useState(false);
  const [printTitle, setPrintTitle] = useState('');

  const [returnReason, setReturnReason] = useState('');
  const [returnSubmitting, setReturnSubmitting] = useState(false);
  const [returnFeedback, setReturnFeedback] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await deliveryApi.listCustomerShipments();
      setItems(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load deliveries.');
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

  const openDetail = async (id: number) => {
    setDetailLoading(true);
    setReturnFeedback(null);
    try {
      const detail = await deliveryApi.getCustomerShipment(id);
      setSelectedDetail(detail);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load shipment details.');
    } finally {
      setDetailLoading(false);
    }
  };

  const openChallan = async (shipment: ShipmentSummaryRecord) => {
    setPrintTitle(
      `${isBn ? 'ডেলিভারি চালান' : 'Delivery Challan'} — ${shipment.shipment_number}`,
    );
    setPrintOpen(true);
    setPrintLoading(true);
    setPrintHtml(null);
    try {
      const html = await deliveryApi.getCustomerChallanHtml(shipment.id, language);
      setPrintHtml(html);
    } catch {
      setPrintHtml(null);
    } finally {
      setPrintLoading(false);
    }
  };

  const handleReturnSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedDetail) return;
    setReturnSubmitting(true);
    setReturnFeedback(null);
    try {
      await deliveryApi.customerRequestReturn(selectedDetail.shipment.id, {
        reasonDescription: returnReason.trim(),
        items: selectedDetail.items.map((it) => ({
          orderItemId: it.order_item_id,
          quantity: it.quantity_shipped,
          reason: returnReason.trim(),
        })),
      });
      setReturnReason('');
      setReturnFeedback(
        isBn
          ? 'আপনার রিটার্ন অনুরোধ জমা হয়েছে। আমাদের টিম যাচাই করে যোগাযোগ করবে।'
          : 'Your return request has been submitted for review.',
      );
      await openDetail(selectedDetail.shipment.id);
    } catch (err) {
      setReturnFeedback(err instanceof Error ? err.message : 'Return request failed.');
    } finally {
      setReturnSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#142B4A]">
            {isBn ? 'আমার ডেলিভারি ও শিপমেন্ট' : 'My Deliveries & Shipments'}
          </h2>
          <p className="text-xs text-slate-600">
            {isBn
              ? 'আপনার প্রতিটি অর্ডারের ডেলিভারি অবস্থা, চালান এবং পিকআপ নির্দেশনা দেখুন।'
              : 'Track active shipments, print delivery challans, and review pickup instructions.'}
          </p>
        </div>
      </div>

      {databaseStatus !== 'ready' ? (
        <div className="bg-white rounded-xl border border-slate-200 p-6 text-sm text-slate-600">
          {isBn
            ? 'ডেলিভারি তথ্য দেখার জন্য লাইভ MySQL ডাটাবেজ সংযোগ প্রয়োজন।'
            : 'Customer shipments load directly from live MySQL tables once connected.'}
        </div>
      ) : error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800">
          {error}
        </div>
      ) : loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          {isBn ? 'ডেলিভারি তালিকা লোড হচ্ছে...' : 'Loading shipments...'}
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center space-y-2">
          <Package className="w-8 h-8 text-slate-300 mx-auto" />
          <div className="text-sm font-semibold text-[#142B4A]">
            {isBn ? 'এখনও কোনো শিপমেন্ট তৈরি হয়নি' : 'No shipments yet'}
          </div>
          <p className="text-xs text-slate-500">
            {isBn
              ? 'আপনার অর্ডার প্রোডাকশন সম্পন্ন হয়ে ডিসপ্যাচের জন্য প্রস্তুত হলে এখানে দেখা যাবে।'
              : 'Shipments appear here once your order completes production and is dispatched.'}
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#F7F8FA] border-b border-slate-200 text-slate-600">
                <th className="py-3 px-4 font-semibold">{isBn ? 'শিপমেন্ট' : 'Shipment'}</th>
                <th className="py-3 px-4 font-semibold">{isBn ? 'অর্ডার' : 'Order'}</th>
                <th className="py-3 px-4 font-semibold">{isBn ? 'পদ্ধতি' : 'Method'}</th>
                <th className="py-3 px-4 font-semibold">{isBn ? 'স্ট্যাটাস' : 'Status'}</th>
                <th className="py-3 px-4 font-semibold text-right">{isBn ? 'COD পরিমাণ' : 'COD'}</th>
                <th className="py-3 px-4 font-semibold text-right">{isBn ? 'অ্যাকশন' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((s) => {
                const meta = DELIVERY_STATUS_META[s.status_key] || DELIVERY_STATUS_META.pending;
                return (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-semibold text-[#142B4A] tabular-nums">
                      {s.shipment_number}
                      {s.tracking_number ? (
                        <div className="text-[11px] font-normal text-slate-500 font-mono">
                          {s.tracking_number}
                        </div>
                      ) : null}
                    </td>
                    <td className="py-3 px-4 text-slate-700 tabular-nums">{s.order_number}</td>
                    <td className="py-3 px-4 text-slate-700">
                      {isBn ? s.method_name_bn : s.method_name_en}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded border text-[11px] font-semibold ${meta.badgeClass}`}
                      >
                        {isBn ? meta.labelBn : meta.labelEn}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums text-slate-700">
                      {Number(s.cod_amount) > 0 ? formatBdt(Number(s.cod_amount)) : '—'}
                    </td>
                    <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => void openDetail(s.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 hover:border-[#142B4A] text-[#142B4A] font-semibold cursor-pointer"
                      >
                        <Truck className="w-3.5 h-3.5" />
                        <span>{isBn ? 'ট্র্যাক' : 'Track'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void openChallan(s)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>{isBn ? 'চালান' : 'Challan'}</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {selectedDetail || detailLoading ? (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex justify-end"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white w-full max-w-xl h-full overflow-y-auto shadow-2xl flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-[#F7F8FA]">
              <h3 className="font-bold text-sm text-[#142B4A]">
                {selectedDetail
                  ? selectedDetail.shipment.shipment_number
                  : isBn
                    ? 'লোড হচ্ছে...'
                    : 'Loading shipment...'}
              </h3>
              <button
                type="button"
                onClick={() => setSelectedDetail(null)}
                className="p-1.5 rounded-lg border border-slate-300 bg-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {detailLoading || !selectedDetail ? (
              <div className="p-8 text-center text-xs text-slate-500">
                {isBn ? 'বিস্তারিত তথ্য লোড হচ্ছে...' : 'Loading details...'}
              </div>
            ) : (
              <div className="p-5 space-y-6 text-xs">
                {selectedDetail.shipment.pickup_instructions ? (
                  <div className="rounded-lg border border-sky-200 bg-sky-50 p-3.5 space-y-1 text-sky-900">
                    <div className="font-semibold">
                      {isBn ? 'স্টোর পিকআপ নির্দেশনা' : 'Store Pickup Instructions'}
                    </div>
                    <p>{selectedDetail.shipment.pickup_instructions}</p>
                    {selectedDetail.shipment.pickup_location ? (
                      <div className="text-[11px] opacity-80">
                        {selectedDetail.shipment.pickup_location}
                      </div>
                    ) : null}
                  </div>
                ) : null}

                <div>
                  <h4 className="font-bold text-[#142B4A] mb-3">
                    {isBn ? 'ডেলিভারি টাইমলাইন' : 'Delivery Timeline'}
                  </h4>
                  <ShipmentTimeline
                    language={language}
                    currentStatus={selectedDetail.shipment.status_key}
                    estimatedStart={selectedDetail.shipment.expected_delivery_date}
                    estimatedEnd={selectedDetail.shipment.expected_delivery_end_date}
                    timeWindow={selectedDetail.shipment.delivery_time_window}
                    events={selectedDetail.history
                      .filter((h) => Boolean(h.is_customer_visible))
                      .map((h) => ({
                        id: h.id,
                        statusKey: h.status_key,
                        eventType: h.event_type,
                        notes: h.notes,
                        createdAt: h.created_at,
                      }))}
                  />
                </div>

                <div>
                  <h4 className="font-bold text-[#142B4A] mb-2">
                    {isBn ? 'শিপমেন্টের আইটেমসমূহ' : 'Items in Shipment'}
                  </h4>
                  <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {selectedDetail.items.map((it) => (
                      <li key={it.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                        <span className="text-[#142B4A] font-medium">
                          {isBn ? it.product_name_bn || it.product_name_en : it.product_name_en}
                        </span>
                        <span className="tabular-nums font-semibold">× {it.quantity_shipped}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {selectedDetail.shipment.status_key === 'delivered' ? (
                  <form
                    onSubmit={(e) => void handleReturnSubmit(e)}
                    className="rounded-xl border border-slate-200 p-4 space-y-3"
                  >
                    <div className="flex items-center gap-2 font-bold text-[#142B4A]">
                      <RotateCcw className="w-4 h-4 text-[#F28C28]" />
                      <span>{isBn ? 'রিটার্ন / সমস্যার অনুরোধ' : 'Request Return / Report Issue'}</span>
                    </div>
                    <textarea
                      required
                      minLength={5}
                      value={returnReason}
                      onChange={(e) => setReturnReason(e.target.value)}
                      rows={3}
                      placeholder={
                        isBn
                          ? 'পণ্য ক্ষতিগ্রস্ত বা অন্য কোনো সমস্যা থাকলে বিস্তারিত লিখুন...'
                          : 'Describe the issue (minimum 5 characters)...'
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#142B4A] focus:outline-none"
                    />
                    {returnFeedback ? (
                      <div className="text-[11px] font-medium text-emerald-700">{returnFeedback}</div>
                    ) : null}
                    <button
                      type="submit"
                      disabled={returnSubmitting}
                      className="px-4 py-2 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer disabled:opacity-60"
                    >
                      {returnSubmitting
                        ? isBn
                          ? 'জমা হচ্ছে...'
                          : 'Submitting...'
                        : isBn
                          ? 'অনুরোধ জমা দিন'
                          : 'Submit Return Request'}
                    </button>
                  </form>
                ) : null}
              </div>
            )}
          </div>
        </div>
      ) : null}

      <PrintableDocumentModal
        open={printOpen}
        title={printTitle}
        htmlContent={printHtml}
        loading={printLoading}
        onClose={() => setPrintOpen(false)}
      />
    </div>
  );
}
