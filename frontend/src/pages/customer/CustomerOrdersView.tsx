import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  MapPin,
  Package,
  PauseCircle,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  Wrench,
  XCircle,
} from 'lucide-react';
import { useCart } from '../../app/CartContext';
import { useLanguage } from '../../app/LanguageContext';
import { PrintableDocumentModal } from '../../components/commerce/PrintableDocumentModal';
import { Button, StateNotice } from '../../components/ui/Primitives';
import { commerceApi } from '../../services/commerceApi';
import { erpApi } from '../../services/erpApi';
import type { OrderDetailView, OrderSummaryView } from '../../types/commerce';
import type { CustomerOrderProductionTracking } from '../../types/erp';
import { formatBdt, formatDisplayDate } from '../../utils/formatters';

const CUSTOMER_CANCELLABLE = new Set([
  'pending',
  'confirmed',
  'awaiting_artwork',
  'artwork_review',
  'payment_pending',
  'on_hold',
]);

function getStatusBadgeClass(statusKey: string): string {
  switch (statusKey) {
    case 'completed':
    case 'delivered':
    case 'paid_verified':
    case 'artwork_approved':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'cancelled':
    case 'rejected':
    case 'refunded':
      return 'bg-red-50 text-red-800 border-red-200';
    case 'on_hold':
    case 'awaiting_artwork':
    case 'payment_pending':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    default:
      return 'bg-sky-50 text-[#142B4A] border-sky-200';
  }
}

export function CustomerOrdersView() {
  const { language } = useLanguage();
  const isBn = language === 'bn';
  const navigate = useNavigate();
  const { refreshCart } = useCart();

  const [orders, setOrders] = useState<OrderSummaryView[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [selectedOrder, setSelectedOrder] = useState<OrderDetailView | null>(null);
  const [productionTracking, setProductionTracking] =
    useState<CustomerOrderProductionTracking | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [cancelReason, setCancelReason] = useState('');
  const [showCancelForm, setShowCancelForm] = useState(false);
  const [submittingCancel, setSubmittingCancel] = useState(false);
  const [reordering, setReordering] = useState(false);

  const [printOpen, setPrintOpen] = useState(false);
  const [printLoading, setPrintLoading] = useState(false);
  const [printHtml, setPrintHtml] = useState<string | null>(null);

  const loadProductionTracking = useCallback(async (orderId: number) => {
    const tracking = await erpApi.getCustomerOrderProductionTracking(orderId).catch(() => null);
    setProductionTracking(tracking);
  }, []);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await commerceApi.listCustomerOrders({
        status: statusFilter,
        q: searchQuery.trim(),
        limit: 50,
      });
      setOrders(res.items);
      setTotal(res.total);
      if (res.items.length > 0 && !selectedOrder) {
        const detail = await commerceApi.getCustomerOrder(res.items[0].id);
        setSelectedOrder(detail.order);
        void loadProductionTracking(detail.order.id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load orders.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, searchQuery, loadProductionTracking]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const openOrderDetail = async (id: number) => {
    setDetailLoading(true);
    setActionNotice(null);
    setActionError(null);
    setShowCancelForm(false);
    setCancelReason('');
    setProductionTracking(null);
    try {
      const [res, tracking] = await Promise.all([
        commerceApi.getCustomerOrder(id),
        erpApi.getCustomerOrderProductionTracking(id).catch(() => null),
      ]);
      setSelectedOrder(res.order);
      setProductionTracking(tracking);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to load order details.');
    } finally {
      setDetailLoading(false);
    }
  };

  const handlePrintOrder = async (order: OrderDetailView) => {
    setPrintOpen(true);
    setPrintLoading(true);
    setPrintHtml(null);
    try {
      const html = await commerceApi.fetchOrderDocumentHtml('customer', order.id, language);
      setPrintHtml(html);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to load printable summary.');
      setPrintOpen(false);
    } finally {
      setPrintLoading(false);
    }
  };

  const handleCancelSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder || cancelReason.trim().length < 5) {
      setActionError(
        isBn ? 'কমপক্ষে ৫ অক্ষরের কারণ উল্লেখ করুন।' : 'Please enter at least 5 characters.',
      );
      return;
    }
    setSubmittingCancel(true);
    setActionError(null);
    setActionNotice(null);
    try {
      const res = await commerceApi.requestCancellation(selectedOrder.id, cancelReason.trim());
      setSelectedOrder(res.order);
      setShowCancelForm(false);
      setCancelReason('');
      setActionNotice(
        isBn
          ? 'অর্ডার বাতিলের আবেদন জমা হয়েছে। স্টাফ পর্যালোচনা করে আপডেট জানাবেন।'
          : 'Cancellation request submitted for staff review.',
      );
      await loadOrders();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Cancellation request failed.');
    } finally {
      setSubmittingCancel(false);
    }
  };

  const handleReorder = async (order: OrderDetailView) => {
    setReordering(true);
    setActionError(null);
    setActionNotice(null);
    try {
      const res = await commerceApi.reorderOrder(order.id);
      await refreshCart();
      if (res.skippedItems.length > 0 && res.addedItems.length === 0) {
        setActionError(
          isBn
            ? 'এই অর্ডারের পণ্যগুলো বর্তমানে কার্টে পুনরায় যোগ করা যায়নি।'
            : `Could not add items to cart: ${res.skippedItems.map((s) => `${s.productName} (${s.reason})`).join(', ')}`,
        );
      } else {
        navigate('/cart');
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to reorder items.');
    } finally {
      setReordering(false);
    }
  };

  const canRequestCancellation =
    selectedOrder &&
    CUSTOMER_CANCELLABLE.has(selectedOrder.statusKey) &&
    selectedOrder.productionStatusContract === 'not_started' &&
    !selectedOrder.cancellations.some((c) => c.status === 'pending' || c.status === 'approved');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#142B4A]">
            {isBn ? 'আমার অর্ডার ও ট্র্যাকিং' : 'My Orders & Tracking'}
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            {isBn
              ? `মোট ${total}টি অর্ডারের লাইভ অবস্থান ও প্রিন্টিং অগ্রগতি দেখুন`
              : `Track live status transitions, payment balance, and documents across ${total} orders.`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadOrders()}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-[#142B4A] hover:bg-slate-50 cursor-pointer self-start"
        >
          <RefreshCw className="w-4 h-4" />
          <span>{isBn ? 'রিফ্রেশ' : 'Refresh'}</span>
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              isBn
                ? 'অর্ডার নম্বর বা ট্র্যাকিং আইডি দিয়ে খুঁজুন...'
                : 'Search by Order Number (CLP-ORD-...) or Tracking ID...'
            }
            aria-label={isBn ? 'অর্ডার খুঁজুন' : 'Search orders'}
            className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#F28C28]"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label={isBn ? 'অর্ডার স্ট্যাটাস ফিল্টার' : 'Filter by order status'}
          className="h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-[#142B4A]"
        >
          <option value="all">{isBn ? 'সকল স্ট্যাটাস' : 'All Statuses'}</option>
          <option value="pending">{isBn ? 'অপেক্ষমান (Pending)' : 'Pending'}</option>
          <option value="confirmed">{isBn ? 'নিশ্চিত (Confirmed)' : 'Confirmed'}</option>
          <option value="awaiting_artwork">{isBn ? 'আর্টওয়ার্ক অপেক্ষায়' : 'Awaiting Artwork'}</option>
          <option value="artwork_review">{isBn ? 'আর্টওয়ার্ক রিভিউ' : 'Artwork Review'}</option>
          <option value="payment_pending">{isBn ? 'পেমেন্ট অপেক্ষায়' : 'Payment Pending'}</option>
          <option value="production_queued">{isBn ? 'প্রোডাকশন কিউ' : 'Production Queued'}</option>
          <option value="printing">{isBn ? 'প্রিন্টিং চলছে' : 'Printing'}</option>
          <option value="finishing">{isBn ? 'ফিনিশিং' : 'Finishing'}</option>
          <option value="ready_for_delivery">{isBn ? 'ডেলিভারির জন্য প্রস্তুত' : 'Ready for Delivery'}</option>
          <option value="dispatched">{isBn ? 'প্রেরিত (Dispatched)' : 'Dispatched'}</option>
          <option value="delivered">{isBn ? 'ডেলিভারড' : 'Delivered'}</option>
          <option value="completed">{isBn ? 'সম্পন্ন' : 'Completed'}</option>
          <option value="cancelled">{isBn ? 'বাতিল' : 'Cancelled'}</option>
        </select>
      </div>

      {error && <StateNotice tone="error" title={error} />}

      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-600">
          {isBn ? 'অর্ডার লোড হচ্ছে...' : 'Loading your orders...'}
        </div>
      ) : orders.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center space-y-3">
          <Package className="w-10 h-10 text-slate-300 mx-auto" />
          <div className="font-bold text-[#142B4A]">
            {isBn ? 'কোনো অর্ডার পাওয়া যায়নি' : 'No Orders Found'}
          </div>
          <p className="text-sm text-slate-600">
            {isBn
              ? 'আমাদের প্রিন্টিং ক্যাটালগ থেকে পণ্য পছন্দ করে প্রথম অর্ডার করুন।'
              : 'Configure a printing product from our catalogue to place your first order.'}
          </p>
          <Button variant="primary" onClick={() => navigate('/products')}>
            {isBn ? 'পণ্য দেখুন' : 'Browse Printing Catalogue'}
          </Button>
        </div>
      ) : (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Orders List */}
          <div className="lg:col-span-5 space-y-3">
            {orders.map((order) => {
              const active = selectedOrder?.id === order.id;
              return (
                <button
                  key={order.id}
                  type="button"
                  onClick={() => void openOrderDetail(order.id)}
                  className={`w-full text-left bg-white rounded-xl border p-4 transition-colors cursor-pointer space-y-2 ${
                    active
                      ? 'border-[#F28C28] ring-2 ring-[#F28C28]/20'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-sm text-[#142B4A] font-mono">
                        {order.orderNumber}
                      </div>
                      <div className="text-xs text-slate-500">
                        {formatDisplayDate(order.createdAt, language)} · {order.itemCount}{' '}
                        {isBn ? 'আইটেম' : 'items'}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${getStatusBadgeClass(
                        order.statusKey,
                      )}`}
                    >
                      {isBn ? order.statusNameBn : order.statusNameEn}
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-1 border-t border-slate-100 text-xs">
                    <span className="text-slate-600">
                      {isBn ? 'ট্র্যাকিং:' : 'Track:'}{' '}
                      <span className="font-mono text-slate-800">{order.trackingId}</span>
                    </span>
                    <span className="font-bold text-[#142B4A] tabular-nums">
                      {formatBdt(order.totalAmount, language)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Order Detail Workspace */}
          <div className="lg:col-span-7">
            {detailLoading ? (
              <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-600">
                {isBn ? 'বিস্তারিত লোড হচ্ছে...' : 'Loading order details...'}
              </div>
            ) : selectedOrder ? (
              <div className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 space-y-6">
                {actionError && <StateNotice tone="error" title={actionError} />}
                {actionNotice && <StateNotice tone="success" title={actionNotice} />}

                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-200 pb-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-bold text-[#142B4A] font-mono">
                        {selectedOrder.orderNumber}
                      </h3>
                      <span
                        className={`px-2.5 py-0.5 rounded text-xs font-semibold border ${getStatusBadgeClass(
                          selectedOrder.statusKey,
                        )}`}
                      >
                        {isBn ? selectedOrder.statusNameBn : selectedOrder.statusNameEn}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-xs font-medium uppercase">
                        {selectedOrder.paymentStatus}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">
                      {isBn ? 'ট্র্যাকিং আইডি:' : 'Tracking ID:'}{' '}
                      <span className="font-mono font-semibold text-[#142B4A]">
                        {selectedOrder.trackingId}
                      </span>{' '}
                      · {formatDisplayDate(selectedOrder.createdAt, language)}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void handlePrintOrder(selectedOrder)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#142B4A] cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>{isBn ? 'প্রিন্ট / PDF' : 'Print Summary'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleReorder(selectedOrder)}
                      disabled={reordering}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#142B4A] hover:bg-[#0F213A] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>
                        {reordering
                          ? isBn
                            ? 'যোগ হচ্ছে...'
                            : 'Adding...'
                          : isBn
                            ? 'পুনরায় অর্ডার (Reorder)'
                            : 'Reorder into Cart'}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Delivery & Payment Info */}
                <div className="grid sm:grid-cols-2 gap-4 text-xs">
                  <div className="rounded-lg bg-[#F7F8FA] border border-slate-200 p-3.5 space-y-1">
                    <div className="font-bold text-[#142B4A] flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#F28C28]" />
                      <span>{isBn ? 'ডেলিভারি ঠিকানা' : 'Delivery Address'}</span>
                    </div>
                    <div className="font-semibold text-slate-800">
                      {selectedOrder.shippingAddressSnapshot.recipientName}
                    </div>
                    <div className="text-slate-600">
                      {selectedOrder.shippingAddressSnapshot.recipientPhone}
                    </div>
                    <div className="text-slate-600">
                      {selectedOrder.shippingAddressSnapshot.addressLine1}
                      {selectedOrder.shippingAddressSnapshot.addressLine2
                        ? `, ${selectedOrder.shippingAddressSnapshot.addressLine2}`
                        : ''}
                    </div>
                    <div className="text-slate-600">
                      {[
                        selectedOrder.shippingAddressSnapshot.upazilaThana,
                        selectedOrder.shippingAddressSnapshot.district,
                        selectedOrder.shippingAddressSnapshot.division,
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </div>
                  </div>

                  <div className="rounded-lg bg-[#F7F8FA] border border-slate-200 p-3.5 space-y-1.5">
                    <div className="font-bold text-[#142B4A]">
                      {isBn ? 'আর্থিক সারসংক্ষেপ (BDT)' : 'Payment & Balance (BDT)'}
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>{isBn ? 'সাবটোটাল:' : 'Subtotal:'}</span>
                      <span className="tabular-nums">
                        {formatBdt(selectedOrder.subtotalAmount, language)}
                      </span>
                    </div>
                    {selectedOrder.discountAmount > 0 && (
                      <div className="flex justify-between text-emerald-700">
                        <span>{isBn ? 'ডিসকাউন্ট:' : 'Discount:'}</span>
                        <span className="tabular-nums">
                          -{formatBdt(selectedOrder.discountAmount, language)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between text-slate-600">
                      <span>{isBn ? 'ডেলিভারি চার্জ:' : 'Delivery:'}</span>
                      <span className="tabular-nums">
                        {formatBdt(selectedOrder.deliveryCharge, language)}
                      </span>
                    </div>
                    {selectedOrder.taxAmount > 0 && (
                      <div className="flex justify-between text-slate-600">
                        <span>{isBn ? 'ভ্যাট/ট্যাক্স:' : 'VAT / Tax:'}</span>
                        <span className="tabular-nums">
                          {formatBdt(selectedOrder.taxAmount, language)}
                        </span>
                      </div>
                    )}
                    {selectedOrder.adjustmentAmount !== 0 && (
                      <div className="flex justify-between text-slate-600">
                        <span>{isBn ? 'সমন্বয়:' : 'Adjustment:'}</span>
                        <span className="tabular-nums">
                          {formatBdt(selectedOrder.adjustmentAmount, language)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between font-bold text-[#142B4A] border-t border-slate-200 pt-1">
                      <span>{isBn ? 'সর্বমোট:' : 'Grand Total:'}</span>
                      <span className="tabular-nums">
                        {formatBdt(selectedOrder.totalAmount, language)}
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-700">
                      <span>{isBn ? 'প্রয়োজনীয় অগ্রিম:' : 'Required Advance:'}</span>
                      <span className="font-semibold tabular-nums">
                        {formatBdt(selectedOrder.requiredAdvanceAmount, language)}
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-700">
                      <span>{isBn ? 'পরিশোধিত / বকেয়া:' : 'Paid / Due:'}</span>
                      <span className="font-semibold tabular-nums">
                        {formatBdt(selectedOrder.paidAmount, language)} /{' '}
                        {formatBdt(selectedOrder.dueAmount, language)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Live Production Progress & Milestones (Customer-Safe Projection) */}
                {productionTracking && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-sm font-bold text-[#142B4A]">
                        <Wrench className="w-4 h-4 text-[#F28C28]" />
                        <span>
                          {isBn ? 'লাইভ প্রোডাকশন অগ্রগতি' : 'Live Production Progress'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-xs">
                        {productionTracking.isOnHold && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">
                            <PauseCircle className="w-3.5 h-3.5" />
                            <span>{isBn ? 'হোল্ড করা আছে' : 'Temporarily On Hold'}</span>
                          </span>
                        )}
                        {productionTracking.qualityChecked && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{isBn ? 'কিউসি সম্পন্ন' : 'QC Verified'}</span>
                          </span>
                        )}
                        <span className="font-bold text-[#142B4A] tabular-nums">
                          {productionTracking.overallProgressPercent}%
                        </span>
                      </div>
                    </div>

                    <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className="h-full bg-[#F28C28] transition-all"
                        style={{
                          width: `${Math.max(4, Math.min(100, productionTracking.overallProgressPercent))}%`,
                        }}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700">
                      <span>
                        {isBn ? 'বর্তমান ধাপ:' : 'Current Milestone:'}{' '}
                        <strong className="text-[#142B4A]">
                          {isBn
                            ? productionTracking.currentCustomerStageBn
                            : productionTracking.currentCustomerStageEn}
                        </strong>
                      </span>
                      {productionTracking.expectedDeliveryDate && (
                        <span>
                          {isBn ? 'সম্ভাব্য ডেলিভারি:' : 'Est. Completion:'}{' '}
                          <strong>{productionTracking.expectedDeliveryDate}</strong>
                        </span>
                      )}
                    </div>

                    {productionTracking.milestones.length > 0 && (
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-1.5 pt-1">
                        {productionTracking.milestones.map((ms) => (
                          <div
                            key={ms.key}
                            className={`px-2 py-1.5 rounded-lg border text-[11px] font-medium text-center ${
                              ms.completed
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                : ms.active
                                  ? 'bg-amber-50 border-[#F28C28] text-[#142B4A] font-bold'
                                  : 'bg-white border-slate-200 text-slate-400'
                            }`}
                          >
                            {isBn ? ms.labelBn : ms.labelEn}
                          </div>
                        ))}
                      </div>
                    )}

                    {productionTracking.jobs.length > 0 && (
                      <div className="space-y-1.5 pt-2 border-t border-slate-200">
                        {productionTracking.jobs.map((pj) => (
                          <div
                            key={pj.jobCardNumber}
                            className="flex flex-wrap items-center justify-between gap-2 bg-white rounded-lg border border-slate-200 px-3 py-2 text-xs"
                          >
                            <div>
                              <span className="font-mono font-bold text-[#142B4A]">
                                {pj.jobNumber}
                              </span>{' '}
                              · {isBn ? pj.productNameBn : pj.productNameEn}
                              {pj.batchLabel ? ` (${pj.batchLabel})` : ''}
                            </div>
                            <div className="flex items-center gap-2 text-[11px]">
                              <span className="px-2 py-0.5 rounded bg-slate-100 text-[#142B4A] font-semibold">
                                {isBn ? pj.currentStageLabelBn : pj.currentStageLabelEn}
                              </span>
                              <span className="text-slate-600 tabular-nums">
                                {pj.quantityCompleted} / {pj.quantityTarget}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Items */}
                <div className="space-y-2.5">
                  <h4 className="text-sm font-bold text-[#142B4A]">
                    {isBn ? 'অর্ডার আইটেম ও প্রিন্টিং স্পেসিফিকেশন' : 'Ordered Items & Specifications'}
                  </h4>
                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl">
                    {selectedOrder.items.map((item) => (
                      <div key={item.id} className="p-3.5 space-y-1.5 text-xs">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="font-bold text-sm text-[#142B4A]">
                              {isBn ? item.productNameBn : item.productNameEn}
                            </div>
                            <div className="text-slate-500">
                              {isBn ? 'পরিমাণ:' : 'Qty:'} {item.quantity} ·{' '}
                              {isBn ? 'একক মূল্য:' : 'Unit:'} {formatBdt(item.unitPrice, language)}
                              {item.widthInch && item.heightInch
                                ? ` · ${item.widthInch}" × ${item.heightInch}"`
                                : ''}
                            </div>
                          </div>
                          <div className="font-bold text-sm text-[#142B4A] tabular-nums">
                            {formatBdt(item.lineTotal, language)}
                          </div>
                        </div>
                        {item.options.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {item.options.map((opt, idx) => (
                              <span
                                key={`${opt.optionCode}-${idx}`}
                                className="px-2 py-0.5 rounded bg-slate-100 text-slate-700"
                              >
                                {isBn ? opt.optionNameBn : opt.optionNameEn}:{' '}
                                <strong>{isBn ? opt.valueLabelBn : opt.valueLabelEn}</strong>
                              </span>
                            ))}
                          </div>
                        )}
                        {item.artwork && (
                          <div className="pt-2 mt-1 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono font-semibold text-[#142B4A]">
                                {item.artwork.requestNumber}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${
                                  item.artwork.isProductionReady
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                    : item.artwork.stageKey === 'customer_preview'
                                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                                      : 'bg-slate-100 text-slate-700 border-slate-200'
                                }`}
                              >
                                {item.artwork.stageKey.replace(/_/g, ' ')}
                              </span>
                              <span className="text-[11px] text-slate-500">
                                {isBn ? 'প্রি-প্রেস:' : 'Prepress:'}{' '}
                                {item.artwork.prepressStatus.replace(/_/g, ' ')}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                navigate(
                                  `/customer?tab=artwork&requestId=${item.artwork!.designRequestId}`,
                                )
                              }
                              className="px-2.5 py-1 rounded-lg bg-[#FFF4E8] border border-[#F28C28]/40 text-[#142B4A] hover:bg-[#F28C28] hover:text-white font-semibold text-[11px] transition-colors cursor-pointer"
                            >
                              {isBn ? 'আর্টওয়ার্ক ও প্রুফ দেখুন →' : 'Manage Artwork & Proofs →'}
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Status Timeline */}
                <div className="space-y-3">
                  <h4 className="text-sm font-bold text-[#142B4A] flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-[#F28C28]" />
                    <span>{isBn ? 'অর্ডার স্ট্যাটাস টাইমলাইন' : 'Order Timeline'}</span>
                  </h4>
                  <ol className="space-y-2.5 border-l-2 border-slate-200 pl-4 ml-1.5">
                    {selectedOrder.statusHistory.map((ev) => (
                      <li key={ev.id} className="relative text-xs">
                        <span className="w-2.5 h-2.5 rounded-full bg-[#F28C28] absolute -left-[21px] top-1 ring-2 ring-white" />
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-[#142B4A] uppercase tracking-wide">
                            {ev.toStatusKey.replace(/_/g, ' ')}
                          </span>
                          <span className="text-slate-500">
                            {formatDisplayDate(ev.createdAt, language)}
                          </span>
                        </div>
                        {ev.notes && <p className="text-slate-600 mt-0.5">{ev.notes}</p>}
                      </li>
                    ))}
                  </ol>
                </div>

                {/* Customer Visible Notes */}
                {selectedOrder.notes.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-sm font-bold text-[#142B4A]">
                      {isBn ? 'ColorLab টিম নোটস' : 'Order Updates & Notes'}
                    </h4>
                    <div className="space-y-2">
                      {selectedOrder.notes.map((n) => (
                        <div
                          key={n.id}
                          className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1"
                        >
                          <div className="flex justify-between text-slate-500">
                            <span>{n.authorName || 'ColorLab Support'}</span>
                            <span>{formatDisplayDate(n.createdAt, language)}</span>
                          </div>
                          <p className="text-slate-800">{n.noteText}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Existing Cancellation Requests */}
                {selectedOrder.cancellations.length > 0 && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs space-y-1.5">
                    <div className="font-bold text-amber-900 flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4" />
                      <span>{isBn ? 'অর্ডার বাতিলের আবেদন' : 'Cancellation Requests'}</span>
                    </div>
                    {selectedOrder.cancellations.map((c) => (
                      <div key={c.id} className="text-amber-900">
                        <span className="font-semibold uppercase">[{c.status}]</span> {c.reason}
                        {c.decisionNote ? ` — ${c.decisionNote}` : ''}
                      </div>
                    ))}
                  </div>
                )}

                {/* Cancellation Request Action */}
                {canRequestCancellation && (
                  <div className="pt-2 border-t border-slate-200">
                    {!showCancelForm ? (
                      <button
                        type="button"
                        onClick={() => setShowCancelForm(true)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 hover:text-red-800 cursor-pointer"
                      >
                        <XCircle className="w-4 h-4" />
                        <span>
                          {isBn ? 'অর্ডার বাতিলের আবেদন করুন' : 'Request Order Cancellation'}
                        </span>
                      </button>
                    ) : (
                      <form onSubmit={(e) => void handleCancelSubmit(e)} className="space-y-3">
                        <label className="block text-xs font-semibold text-[#142B4A]">
                          {isBn
                            ? 'অর্ডার বাতিলের কারণ লিখুন'
                            : 'Reason for cancellation request'}
                        </label>
                        <textarea
                          rows={2}
                          value={cancelReason}
                          onChange={(e) => setCancelReason(e.target.value)}
                          placeholder={
                            isBn
                              ? 'কেন অর্ডারটি বাতিল করতে চান বিস্তারিত লিখুন...'
                              : 'Explain why you need to cancel before production starts...'
                          }
                          className="w-full rounded-lg border border-slate-300 p-2.5 text-xs"
                        />
                        <div className="flex gap-2">
                          <Button type="submit" variant="primary" disabled={submittingCancel}>
                            {submittingCancel
                              ? isBn
                                ? 'জমা হচ্ছে...'
                                : 'Submitting...'
                              : isBn
                                ? 'আবেদন পাঠান'
                                : 'Submit Cancellation Request'}
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => setShowCancelForm(false)}
                          >
                            {isBn ? 'ফিরে যান' : 'Cancel'}
                          </Button>
                        </div>
                      </form>
                    )}
                  </div>
                )}
              </div>
            ) : null}
          </div>
        </div>
      )}

      <PrintableDocumentModal
        open={printOpen}
        title={
          selectedOrder
            ? `${selectedOrder.orderNumber} — ${isBn ? 'অর্ডার সারসংক্ষেপ' : 'Order Confirmation'}`
            : 'Order Summary'
        }
        htmlContent={printHtml}
        loading={printLoading}
        onClose={() => setPrintOpen(false)}
      />
    </div>
  );
}
