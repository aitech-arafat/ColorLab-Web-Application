import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  PackagePlus,
  Printer,
  Search,
  Send,
  Truck,
  UserPlus,
  X,
} from 'lucide-react';
import { useLanguage } from '../../../app/LanguageContext';
import { KpiMetricCard, formatBdt } from '../../../components/admin/ErpPrimitives';
import { PrintableDocumentModal } from '../../../components/commerce/PrintableDocumentModal';
import { ShipmentTimeline } from '../../../components/delivery/ShipmentTimeline';
import { deliveryApi } from '../../../services/deliveryApi';
import {
  CANONICAL_DELIVERY_STATUSES,
  DELIVERY_STATUS_META,
  type CourierProviderRecord,
  type DeliveryFailureReasonRecord,
  type DeliveryMethodRecord,
  type DeliveryOverviewPayload,
  type DeliveryStaffOption,
  type DeliveryZoneRecord,
  type ReadyOrderRecord,
  type ShipmentDetailPayload,
  type ShipmentSummaryRecord,
} from '../../../types/delivery';

interface Props {
  onRefreshCounts?: () => void;
}

export function DeliveryOverviewAndShipmentsPanel({ onRefreshCounts }: Props) {
  const { language } = useLanguage();
  const isBn = language === 'bn';

  const [overview, setOverview] = useState<DeliveryOverviewPayload | null>(null);
  const [shipments, setShipments] = useState<ShipmentSummaryRecord[]>([]);
  const [readyOrders, setReadyOrders] = useState<ReadyOrderRecord[]>([]);
  const [methods, setMethods] = useState<DeliveryMethodRecord[]>([]);
  const [zones, setZones] = useState<DeliveryZoneRecord[]>([]);
  const [couriers, setCouriers] = useState<CourierProviderRecord[]>([]);
  const [staff, setStaff] = useState<DeliveryStaffOption[]>([]);
  const [failureReasons, setFailureReasons] = useState<DeliveryFailureReasonRecord[]>([]);

  const [statusFilter, setStatusFilter] = useState('');
  const [searchQ, setSearchQ] = useState('');
  const [codOnly, setCodOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [createOrderId, setCreateOrderId] = useState('');
  const [createMethodId, setCreateMethodId] = useState('');
  const [createZoneId, setCreateZoneId] = useState('');
  const [createCourierId, setCreateCourierId] = useState('');
  const [createStaffId, setCreateStaffId] = useState('');
  const [createOrderItemId, setCreateOrderItemId] = useState('');
  const [createQty, setCreateQty] = useState('1');
  const [createCod, setCreateCod] = useState('0');
  const [createDispatchDate, setCreateDispatchDate] = useState('');
  const [createSubmitting, setCreateSubmitting] = useState(false);

  const [detail, setDetail] = useState<ShipmentDetailPayload | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Action forms inside detail drawer
  const [assignStaffId, setAssignStaffId] = useState('');
  const [trackingNo, setTrackingNo] = useState('');
  const [bookCourierId, setBookCourierId] = useState('');
  const [bookCharge, setBookCharge] = useState('');
  const [attemptOutcome, setAttemptOutcome] = useState<'customer_unavailable' | 'address_issue' | 'rescheduled' | 'returned'>('customer_unavailable');
  const [attemptReasonCode, setAttemptReasonCode] = useState('');
  const [attemptNotes, setAttemptNotes] = useState('');
  const [proofSig, setProofSig] = useState('');
  const [proofNote, setProofNote] = useState('');
  const [cancelReason, setCancelReason] = useState('');

  const [printOpen, setPrintOpen] = useState(false);
  const [printTitle, setPrintTitle] = useState('');
  const [printHtml, setPrintHtml] = useState<string | null>(null);
  const [printLoading, setPrintLoading] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [ov, list, ready, mRes, zRes, cRes, stRes, frRes] = await Promise.all([
        deliveryApi.getOverview(),
        deliveryApi.listShipments({
          status: statusFilter || undefined,
          q: searchQ.trim() || undefined,
          codOnly: codOnly || undefined,
        }),
        deliveryApi.listReadyOrders().catch(() => ({ items: [] })),
        deliveryApi.listMethods().catch(() => ({ items: [] })),
        deliveryApi.listZones().catch(() => ({ items: [] })),
        deliveryApi.listCouriers().catch(() => ({ items: [] })),
        deliveryApi.listStaff().catch(() => ({ items: [] })),
        deliveryApi.listFailureReasons().catch(() => ({ items: [] })),
      ]);
      setOverview(ov);
      setShipments(list.items);
      setReadyOrders(ready.items);
      setMethods(mRes.items);
      setZones(zRes.items);
      setCouriers(cRes.items);
      setStaff(stRes.items);
      setFailureReasons(frRes.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load delivery overview.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, [statusFilter, codOnly]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 4000);
  };

  const openDetail = async (id: number) => {
    setDetailLoading(true);
    try {
      const res = await deliveryApi.getShipment(id);
      setDetail(res);
      setAssignStaffId(res.shipment.assigned_staff_id ? String(res.shipment.assigned_staff_id) : '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load shipment details.');
    } finally {
      setDetailLoading(false);
    }
  };

  const refreshAfterMutation = async (shipmentId: number, msg: string) => {
    showToast(msg);
    await Promise.all([openDetail(shipmentId), loadAll()]);
    onRefreshCounts?.();
  };

  const handleCreateShipment = async (e: FormEvent) => {
    e.preventDefault();
    setCreateSubmitting(true);
    setError(null);
    try {
      const res = await deliveryApi.createShipment({
        orderId: Number(createOrderId),
        deliveryMethodId: Number(createMethodId),
        deliveryZoneId: createZoneId ? Number(createZoneId) : null,
        courierProviderId: createCourierId ? Number(createCourierId) : null,
        assignedStaffId: createStaffId ? Number(createStaffId) : null,
        codAmount: Number(createCod || 0),
        scheduledDispatchDate: createDispatchDate || null,
        items: [{ orderItemId: Number(createOrderItemId), quantityShipped: Number(createQty) }],
      });
      setCreateOpen(false);
      showToast(
        isBn
          ? `শিপমেন্ট তৈরি হয়েছে: ${res.shipmentNumber}`
          : `Shipment created: ${res.shipmentNumber}`,
      );
      await loadAll();
      onRefreshCounts?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Shipment creation failed.');
    } finally {
      setCreateSubmitting(false);
    }
  };

  const openPrint = async (
    shipment: ShipmentSummaryRecord,
    kind: 'label_a4' | 'label_thermal' | 'challan' | 'packing_slip',
  ) => {
    setPrintOpen(true);
    setPrintLoading(true);
    setPrintHtml(null);
    setPrintTitle(
      `${shipment.shipment_number} — ${
        kind === 'label_a4'
          ? 'Shipping Label (A4)'
          : kind === 'label_thermal'
            ? 'Label (100×150mm)'
            : kind === 'packing_slip'
              ? 'Packing Slip'
              : 'Delivery Challan'
      }`,
    );
    try {
      const html =
        kind === 'label_a4'
          ? await deliveryApi.getLabelHtml(shipment.id, language, 'a4')
          : kind === 'label_thermal'
            ? await deliveryApi.getLabelHtml(shipment.id, language, 'thermal_100x150')
            : await deliveryApi.getChallanHtml(
                shipment.id,
                language,
                kind === 'packing_slip' ? 'packing_slip' : 'challan',
              );
      setPrintHtml(html);
    } catch {
      setPrintHtml(null);
    } finally {
      setPrintLoading(false);
    }
  };

  const counts = overview?.counts ?? {};

  return (
    <div className="space-y-6">
      {toast ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          {toast}
        </div>
      ) : null}
      {error ? (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800">
          {error}
        </div>
      ) : null}

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-5 gap-3">
        <KpiMetricCard
          label={isBn ? 'পাঠানোর অপেক্ষায় অর্ডার' : 'Orders Ready to Ship'}
          value={overview?.readyForShipmentOrders ?? 0}
          icon={PackagePlus}
        />
        <KpiMetricCard
          label={isBn ? 'মোট শিপমেন্ট' : 'Total Shipments'}
          value={Number(counts.total_shipments ?? 0)}
          sublabel={`${isBn ? 'অপেক্ষমাণ' : 'Pending'}: ${Number(counts.pending ?? 0)}`}
          icon={Truck}
        />
        <KpiMetricCard
          label={isBn ? 'পরিবহনে আছে' : 'In Transit / Dispatched'}
          value={Number(counts.dispatched ?? 0) + Number(counts.in_transit ?? 0)}
          sublabel={`${isBn ? 'ব্যর্থ' : 'Failed'}: ${Number(counts.failed_delivery ?? 0)}`}
          icon={Send}
        />
        <KpiMetricCard
          label={isBn ? 'আজ ডেলিভারি সম্পন্ন' : 'Delivered Today'}
          value={Number(counts.delivered_today ?? 0)}
          sublabel={`${isBn ? 'মোট সম্পন্ন' : 'Total'}: ${Number(counts.delivered ?? 0)}`}
          icon={CheckCircle2}
        />
        <KpiMetricCard
          label={isBn ? 'যাচাই বাকি COD' : 'Pending COD Verification'}
          value={formatBdt(overview?.pendingCod?.totalAmount ?? 0)}
          sublabel={`${overview?.pendingCod?.count ?? 0} ${isBn ? 'টি কালেকশন' : 'collections'}`}
          icon={ClipboardCheck}
        />
      </div>

      {/* Unconfigured Integration Notice */}
      {(overview?.unconfiguredCourierCount ?? 0) > 0 ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-900">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#F28C28]" />
          <div>
            <span className="font-semibold">
              {isBn ? 'কুরিয়ার API সংযোগ এখনো কনফিগার করা হয়নি: ' : 'Manual Courier Mode Active: '}
            </span>
            {isBn
              ? `${overview?.unconfiguredCourierCount}টি কুরিয়ার প্রোভাইডার unconfigured অবস্থায় রয়েছে। API বুকিংয়ের পরিবর্তে ম্যানুয়াল বুকিং ও ট্র্যাকিং রেফারেন্স ব্যবহার করুন।`
              : `${overview?.unconfiguredCourierCount} courier providers are unconfigured. Use manual booking references until live API credentials are provisioned.`}
          </div>
        </div>
      ) : null}

      {/* Toolbar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
          <div className="relative flex-1 min-w-[180px] max-w-xs">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="search"
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void loadAll();
              }}
              placeholder={isBn ? 'শিপমেন্ট, অর্ডার বা ট্র্যাকিং...' : 'Shipment #, order #, tracking...'}
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs focus:border-[#142B4A] focus:outline-none"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs bg-white focus:border-[#142B4A] focus:outline-none"
          >
            <option value="">{isBn ? 'সকল স্ট্যাটাস' : 'All Statuses'}</option>
            {CANONICAL_DELIVERY_STATUSES.map((k) => (
              <option key={k} value={k}>
                {isBn ? DELIVERY_STATUS_META[k].labelBn : DELIVERY_STATUS_META[k].labelEn}
              </option>
            ))}
          </select>
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer px-2">
            <input
              type="checkbox"
              checked={codOnly}
              onChange={(e) => setCodOnly(e.target.checked)}
              className="accent-[#142B4A]"
            />
            <span>{isBn ? 'শুধু COD' : 'COD Only'}</span>
          </label>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-[#142B4A] hover:bg-slate-50 cursor-pointer"
          >
            {isBn ? 'রিফ্রেশ' : 'Apply'}
          </button>
        </div>

        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#142B4A] hover:bg-[#0F213A] text-white text-xs font-semibold cursor-pointer"
        >
          <PackagePlus className="w-4 h-4 text-[#F28C28]" />
          <span>{isBn ? 'নতুন শিপমেন্ট তৈরি' : 'Create Shipment'}</span>
        </button>
      </div>

      {/* Shipments Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500">
            {isBn ? 'শিপমেন্ট তালিকা লোড হচ্ছে...' : 'Loading shipments...'}
          </div>
        ) : shipments.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Truck className="w-8 h-8 text-slate-300 mx-auto" />
            <div className="text-sm font-semibold text-[#142B4A]">
              {isBn ? 'কোনো শিপমেন্ট রেকর্ড পাওয়া যায়নি' : 'No shipments recorded yet'}
            </div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              {isBn
                ? 'সত্যিকারের অর্ডার প্রোডাকশন সম্পন্ন হলে এখানে শিপমেন্ট তৈরি ও পরিচালনা করুন। কোনো ডেমো শিপমেন্ট সিড করা হয়নি।'
                : 'No synthetic shipments exist. Create shipments from eligible production-completed orders.'}
            </p>
          </div>
        ) : (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#F7F8FA] border-b border-slate-200 text-slate-600">
                <th className="py-3 px-4 font-semibold">{isBn ? 'শিপমেন্ট' : 'Shipment'}</th>
                <th className="py-3 px-4 font-semibold">{isBn ? 'অর্ডার / কাস্টমার' : 'Order / Customer'}</th>
                <th className="py-3 px-4 font-semibold">{isBn ? 'পদ্ধতি / কুরিয়ার' : 'Method / Courier'}</th>
                <th className="py-3 px-4 font-semibold">{isBn ? 'স্টাফ' : 'Assigned'}</th>
                <th className="py-3 px-4 font-semibold">{isBn ? 'স্ট্যাটাস' : 'Status'}</th>
                <th className="py-3 px-4 font-semibold text-right">{isBn ? 'COD' : 'COD'}</th>
                <th className="py-3 px-4 font-semibold text-right">{isBn ? 'অ্যাকশন' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {shipments.map((s) => {
                const meta = DELIVERY_STATUS_META[s.status_key] || DELIVERY_STATUS_META.pending;
                return (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 tabular-nums">
                      <div className="font-semibold text-[#142B4A]">{s.shipment_number}</div>
                      {s.tracking_number ? (
                        <div className="text-[11px] font-mono text-slate-500">{s.tracking_number}</div>
                      ) : null}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#142B4A] tabular-nums">{s.order_number}</div>
                      <div className="text-[11px] text-slate-500">{s.customer_name}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-slate-800">{isBn ? s.method_name_bn : s.method_name_en}</div>
                      <div className="text-[11px] text-slate-500">
                        {(isBn ? s.courier_name_bn : s.courier_name_en) || '—'}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-700">{s.assigned_staff_name || '—'}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded border text-[11px] font-semibold ${meta.badgeClass}`}
                      >
                        {isBn ? meta.labelBn : meta.labelEn}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums text-slate-800">
                      {Number(s.cod_amount) > 0 ? formatBdt(Number(s.cod_amount)) : '—'}
                    </td>
                    <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => void openDetail(s.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer"
                      >
                        {isBn ? 'বিস্তারিত' : 'Manage'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void openPrint(s, 'label_a4')}
                        title="Print shipping label"
                        className="p-1.5 rounded-lg border border-slate-300 text-[#142B4A] hover:bg-slate-100 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void openPrint(s, 'challan')}
                        title="Print delivery challan"
                        className="p-1.5 rounded-lg border border-slate-300 text-[#142B4A] hover:bg-slate-100 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Create Shipment Modal */}
      {createOpen ? (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void handleCreateShipment(e)}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-[#142B4A]">
                {isBn ? 'নতুন শিপমেন্ট তৈরি করুন' : 'Create New Shipment'}
              </h3>
              <button type="button" onClick={() => setCreateOpen(false)} className="p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <label className="space-y-1 sm:col-span-2">
                <span className="font-semibold text-[#142B4A]">{isBn ? 'অর্ডার ID' : 'Order ID'}</span>
                {readyOrders.length > 0 ? (
                  <select
                    required
                    value={createOrderId}
                    onChange={(e) => setCreateOrderId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
                  >
                    <option value="">{isBn ? 'অর্ডার নির্বাচন করুন' : 'Select ready order'}</option>
                    {readyOrders.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.order_number} — {o.customer_name} (Due {formatBdt(Number(o.due_total))})
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="number"
                    required
                    min={1}
                    value={createOrderId}
                    onChange={(e) => setCreateOrderId(e.target.value)}
                    placeholder="Order numeric ID"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                )}
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-[#142B4A]">{isBn ? 'ডেলিভারি পদ্ধতি' : 'Method'}</span>
                <select
                  required
                  value={createMethodId}
                  onChange={(e) => setCreateMethodId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
                >
                  <option value="">{isBn ? 'নির্বাচন করুন' : 'Select'}</option>
                  {methods.map((m) => (
                    <option key={m.id} value={m.id}>
                      {isBn ? m.name_bn : m.name_en}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-[#142B4A]">{isBn ? 'জোন' : 'Zone'}</span>
                <select
                  value={createZoneId}
                  onChange={(e) => setCreateZoneId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
                >
                  <option value="">{isBn ? 'ঐচ্ছিক' : 'Optional'}</option>
                  {zones.map((z) => (
                    <option key={z.id} value={z.id}>
                      {isBn ? z.name_bn : z.name_en}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-[#142B4A]">{isBn ? 'কুরিয়ার' : 'Courier'}</span>
                <select
                  value={createCourierId}
                  onChange={(e) => setCreateCourierId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
                >
                  <option value="">{isBn ? 'ঐচ্ছিক' : 'Optional'}</option>
                  {couriers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {isBn ? c.name_bn : c.name_en} ({c.integration_mode})
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-[#142B4A]">{isBn ? 'ডেলিভারি স্টাফ' : 'Assign Staff'}</span>
                <select
                  value={createStaffId}
                  onChange={(e) => setCreateStaffId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
                >
                  <option value="">{isBn ? 'পরে নির্ধারণ' : 'Assign later'}</option>
                  {staff.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.full_name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-[#142B4A]">{isBn ? 'অর্ডার আইটেম ID' : 'Order Item ID'}</span>
                <input
                  type="number"
                  required
                  min={1}
                  value={createOrderItemId}
                  onChange={(e) => setCreateOrderItemId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-[#142B4A]">{isBn ? 'পরিমাণ' : 'Quantity'}</span>
                <input
                  type="number"
                  required
                  min={1}
                  value={createQty}
                  onChange={(e) => setCreateQty(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-[#142B4A]">{isBn ? 'COD পরিমাণ (৳)' : 'COD Amount (৳)'}</span>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={createCod}
                  onChange={(e) => setCreateCod(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-[#142B4A]">{isBn ? 'ডিসপ্যাচ তারিখ' : 'Dispatch Date'}</span>
                <input
                  type="date"
                  value={createDispatchDate}
                  onChange={(e) => setCreateDispatchDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 font-semibold cursor-pointer"
              >
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={createSubmitting}
                className="px-4 py-2 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer disabled:opacity-60"
              >
                {createSubmitting
                  ? isBn
                    ? 'তৈরি হচ্ছে...'
                    : 'Creating...'
                  : isBn
                    ? 'শিপমেন্ট তৈরি করুন'
                    : 'Create Shipment'}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* Shipment Detail Drawer */}
      {detail || detailLoading ? (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex justify-end"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white w-full max-w-2xl h-full overflow-y-auto shadow-2xl flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-[#F7F8FA] sticky top-0 z-10">
              <div>
                <h3 className="font-bold text-sm text-[#142B4A] tabular-nums">
                  {detail ? detail.shipment.shipment_number : 'Loading...'}
                </h3>
                {detail ? (
                  <div className="text-[11px] text-slate-500">
                    {detail.shipment.order_number} · {detail.shipment.customer_name}
                  </div>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => setDetail(null)}
                className="p-1.5 rounded-lg border border-slate-300 bg-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {detailLoading || !detail ? (
              <div className="p-8 text-center text-xs text-slate-500">Loading shipment details...</div>
            ) : (
              <div className="p-5 space-y-6 text-xs">
                {/* Print & Status Actions */}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void openPrint(detail.shipment, 'label_a4')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 font-semibold text-[#142B4A] cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>A4 Label</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void openPrint(detail.shipment, 'label_thermal')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 font-semibold text-[#142B4A] cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>100×150 Label</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void openPrint(detail.shipment, 'challan')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Challan</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void deliveryApi
                        .dispatchShipment(detail.shipment.id, {})
                        .then(() => refreshAfterMutation(detail.shipment.id, 'Shipment dispatched.'))
                        .catch((err) => setError(err.message))
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#F28C28] text-white font-semibold cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{isBn ? 'ডিসপ্যাচ করুন' : 'Dispatch'}</span>
                  </button>
                </div>

                {/* Assign Staff */}
                <div className="rounded-xl border border-slate-200 p-4 space-y-2.5">
                  <div className="font-bold text-[#142B4A] flex items-center gap-1.5">
                    <UserPlus className="w-4 h-4 text-[#F28C28]" />
                    <span>{isBn ? 'ডেলিভারি স্টাফ অ্যাসাইন' : 'Assign Delivery Staff'}</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <select
                      value={assignStaffId}
                      onChange={(e) => setAssignStaffId(e.target.value)}
                      className="flex-1 min-w-[180px] rounded-lg border border-slate-300 px-3 py-1.5 bg-white"
                    >
                      <option value="">{isBn ? 'অ্যাসাইন করা হয়নি' : 'Unassigned'}</option>
                      {staff.map((st) => (
                        <option key={st.id} value={st.id}>
                          {st.full_name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        void deliveryApi
                          .assignStaff(
                            detail.shipment.id,
                            assignStaffId ? Number(assignStaffId) : null,
                          )
                          .then(() =>
                            refreshAfterMutation(detail.shipment.id, 'Delivery assignment updated.'),
                          )
                          .catch((err) => setError(err.message))
                      }
                      className="px-3.5 py-1.5 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer"
                    >
                      {isBn ? 'সংরক্ষণ' : 'Save'}
                    </button>
                  </div>
                </div>

                {/* Manual Courier Booking */}
                <div className="rounded-xl border border-slate-200 p-4 space-y-2.5">
                  <div className="font-bold text-[#142B4A]">
                    {isBn ? 'ম্যানুয়াল কুরিয়ার বুকিং রেকর্ড' : 'Record Manual Courier Booking'}
                  </div>
                  <div className="grid sm:grid-cols-3 gap-2">
                    <select
                      value={bookCourierId}
                      onChange={(e) => setBookCourierId(e.target.value)}
                      className="rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
                    >
                      <option value="">{isBn ? 'কুরিয়ার' : 'Courier'}</option>
                      {couriers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {isBn ? c.name_bn : c.name_en}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={trackingNo}
                      onChange={(e) => setTrackingNo(e.target.value)}
                      placeholder="Tracking / CN #"
                      className="rounded-lg border border-slate-300 px-2.5 py-1.5"
                    />
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={bookCharge}
                      onChange={(e) => setBookCharge(e.target.value)}
                      placeholder="Booked charge (৳)"
                      className="rounded-lg border border-slate-300 px-2.5 py-1.5"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={!bookCourierId || !trackingNo.trim()}
                    onClick={() =>
                      void deliveryApi
                        .bookCourierManual(detail.shipment.id, {
                          courierProviderId: Number(bookCourierId),
                          trackingNumber: trackingNo.trim(),
                          bookedDeliveryCharge: bookCharge ? Number(bookCharge) : null,
                          bookedCodAmount: Number(detail.shipment.cod_amount || 0),
                        })
                        .then(() => {
                          setTrackingNo('');
                          return refreshAfterMutation(detail.shipment.id, 'Manual courier booking recorded.');
                        })
                        .catch((err) => setError(err.message))
                    }
                    className="px-3.5 py-1.5 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {isBn ? 'বুকিং সংরক্ষণ' : 'Save Manual Booking'}
                  </button>
                </div>

                {/* Record Failed Attempt / Complete Delivery */}
                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="rounded-xl border border-slate-200 p-4 space-y-2.5">
                    <div className="font-bold text-[#142B4A]">
                      {isBn ? 'ব্যর্থ প্রচেষ্টা রেকর্ড' : 'Record Delivery Attempt'}
                    </div>
                    <select
                      value={attemptOutcome}
                      onChange={(e) =>
                        setAttemptOutcome(e.target.value as typeof attemptOutcome)
                      }
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
                    >
                      <option value="customer_unavailable">Customer Unavailable</option>
                      <option value="address_issue">Address Issue</option>
                      <option value="rescheduled">Rescheduled</option>
                      <option value="returned">Returned / Refused</option>
                    </select>
                    <select
                      value={attemptReasonCode}
                      onChange={(e) => setAttemptReasonCode(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
                    >
                      <option value="">{isBn ? 'কারণ (ঐচ্ছিক)' : 'Reason code'}</option>
                      {failureReasons.map((r) => (
                        <option key={r.id} value={r.reason_code}>
                          {isBn ? r.label_bn : r.label_en}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={attemptNotes}
                      onChange={(e) => setAttemptNotes(e.target.value)}
                      placeholder={isBn ? 'নোট' : 'Notes'}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        void deliveryApi
                          .recordAttempt(detail.shipment.id, {
                            outcome: attemptOutcome,
                            failureReasonCode: attemptReasonCode || null,
                            notes: attemptNotes || null,
                          })
                          .then(() => {
                            setAttemptNotes('');
                            return refreshAfterMutation(detail.shipment.id, 'Delivery attempt recorded.');
                          })
                          .catch((err) => setError(err.message))
                      }
                      className="w-full py-1.5 rounded-lg border border-rose-300 text-rose-800 font-semibold hover:bg-rose-50 cursor-pointer"
                    >
                      {isBn ? 'প্রচেষ্টা সংরক্ষণ' : 'Log Attempt'}
                    </button>
                  </div>

                  <div className="rounded-xl border border-slate-200 p-4 space-y-2.5">
                    <div className="font-bold text-[#142B4A]">
                      {isBn ? 'ডেলিভারি সম্পন্ন করুন' : 'Complete Delivery (POD)'}
                    </div>
                    <input
                      type="text"
                      value={proofSig}
                      onChange={(e) => setProofSig(e.target.value)}
                      placeholder={isBn ? 'গ্রহীতার নাম' : 'Recipient signature name'}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                    />
                    <input
                      type="text"
                      value={proofNote}
                      onChange={(e) => setProofNote(e.target.value)}
                      placeholder={isBn ? 'ডেলিভারি নোট' : 'POD notes'}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                    />
                    <button
                      type="button"
                      disabled={proofSig.trim().length < 2}
                      onClick={() =>
                        void deliveryApi
                          .completeDelivery(detail.shipment.id, {
                            proofSignatureName: proofSig.trim(),
                            proofNote: proofNote || null,
                          })
                          .then(() => {
                            setProofSig('');
                            setProofNote('');
                            return refreshAfterMutation(detail.shipment.id, 'Delivery marked complete.');
                          })
                          .catch((err) => setError(err.message))
                      }
                      className="w-full py-1.5 rounded-lg bg-emerald-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {isBn ? 'ডেলিভারি নিশ্চিত করুন' : 'Confirm Delivered'}
                    </button>
                  </div>
                </div>

                {/* Cancel */}
                {!detail.shipment.is_cancelled && detail.shipment.status_key !== 'delivered' ? (
                  <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-4 flex flex-wrap gap-2 items-center">
                    <input
                      type="text"
                      value={cancelReason}
                      onChange={(e) => setCancelReason(e.target.value)}
                      placeholder={isBn ? 'বাতিলের কারণ (কমপক্ষে ৫ অক্ষর)' : 'Cancellation reason (min 5 chars)'}
                      className="flex-1 min-w-[200px] rounded-lg border border-rose-200 bg-white px-3 py-1.5"
                    />
                    <button
                      type="button"
                      disabled={cancelReason.trim().length < 5}
                      onClick={() =>
                        void deliveryApi
                          .cancelShipment(detail.shipment.id, cancelReason.trim())
                          .then(() => {
                            setCancelReason('');
                            return refreshAfterMutation(detail.shipment.id, 'Shipment cancelled.');
                          })
                          .catch((err) => setError(err.message))
                      }
                      className="px-3.5 py-1.5 rounded-lg bg-rose-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {isBn ? 'শিপমেন্ট বাতিল' : 'Cancel Shipment'}
                    </button>
                  </div>
                ) : null}

                {/* Timeline */}
                <div>
                  <h4 className="font-bold text-[#142B4A] mb-3">
                    {isBn ? 'স্ট্যাটাস ইতিহাস' : 'Shipment Timeline'}
                  </h4>
                  <ShipmentTimeline
                    language={language}
                    currentStatus={detail.shipment.status_key}
                    estimatedStart={detail.shipment.expected_delivery_date}
                    estimatedEnd={detail.shipment.expected_delivery_end_date}
                    timeWindow={detail.shipment.delivery_time_window}
                    events={detail.history.map((h) => ({
                      id: h.id,
                      statusKey: h.status_key,
                      eventType: h.event_type,
                      notes: h.notes,
                      createdAt: h.created_at,
                    }))}
                  />
                </div>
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
