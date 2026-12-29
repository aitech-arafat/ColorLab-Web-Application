import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  DollarSign,
  Plus,
  Printer,
  RefreshCw,
  Search,
  UserCheck,
  Wrench,
  X,
} from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { useLanguage } from '../../app/LanguageContext';
import { PrintableDocumentModal } from '../../components/commerce/PrintableDocumentModal';
import { Button, StateNotice } from '../../components/ui/Primitives';
import { adminCatalogApi } from '../../services/adminCatalogApi';
import { authApi } from '../../services/authApi';
import { commerceApi } from '../../services/commerceApi';
import type { AdminProductSummary } from '../../types/adminCatalog';
import type { ManagedUserView } from '../../types/auth';
import type {
  CheckoutOptionsView,
  OrderDetailView,
  OrderSummaryView,
} from '../../types/commerce';
import { formatBdt, formatDisplayDate } from '../../utils/formatters';
import { resolveAdminUrl } from '../../applications/shared/adminPath';

const ALL_19_ORDER_STATUSES = [
  'pending',
  'confirmed',
  'awaiting_artwork',
  'artwork_review',
  'artwork_approved',
  'payment_pending',
  'paid_verified',
  'production_queued',
  'printing',
  'finishing',
  'quality_check',
  'ready_for_delivery',
  'dispatched',
  'delivered',
  'completed',
  'cancelled',
  'rejected',
  'on_hold',
  'refunded',
] as const;

interface ManualItemDraft {
  productId: number | null;
  productTitle: string;
  quantity: number;
  width: string;
  height: string;
  dimensionUnit: 'mm' | 'cm' | 'in' | 'ft' | 'm';
  sideMode: 'single_side' | 'double_side';
  colorMode: 'black_white' | 'single_color' | 'two_color' | 'full_color_cmyk';
  manualUnitPrice: string;
  notes: string;
}

const DEFAULT_MANUAL_ITEM: ManualItemDraft = {
  productId: null,
  productTitle: '',
  quantity: 100,
  width: '',
  height: '',
  dimensionUnit: 'in',
  sideMode: 'double_side',
  colorMode: 'full_color_cmyk',
  manualUnitPrice: '',
  notes: '',
};

export function OrderManagementView() {
  const { language } = useLanguage();
  const isBn = language === 'bn';
  const navigate = useNavigate();
  const { hasPermission, hasAnyPermission } = useAuth();

  const canCreate = hasPermission('orders.create');
  const canChangeStatus = hasAnyPermission('orders.change_status', 'orders.edit');
  const canAdjust = hasPermission('orders.adjust');
  const canAssign = hasPermission('orders.assign');
  const canManageNotes = hasAnyPermission('orders.manage_notes', 'orders.edit');
  const canReviewCancel = hasPermission('orders.cancel_approve');
  const canOverridePrice = hasPermission('pricing.override_price');

  const [summary, setSummary] = useState<{
    totalOrders: number;
    statusCounts: Record<string, number>;
    pendingCancellations: number;
    unpaidTotalBdt: number;
  } | null>(null);
  const [orders, setOrders] = useState<OrderSummaryView[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [statusFilter, setStatusFilter] = useState('all');
  const [channelFilter, setChannelFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [searchParams] = useSearchParams();
  const initialQuery = searchParams.get('q') ?? '';
  const [searchQuery, setSearchQuery] = useState(initialQuery);

  useEffect(() => {
    const qParam = searchParams.get('q');
    if (qParam !== null) {
      setSearchQuery(qParam);
    }
  }, [searchParams]);

  // Detail State
  const [selectedOrder, setSelectedOrder] = useState<OrderDetailView | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Action Inputs
  const [nextStatus, setNextStatus] = useState('confirmed');
  const [statusNote, setStatusNote] = useState('');
  const [statusCustomerVisible, setStatusCustomerVisible] = useState(true);
  const [forceOverride, setForceOverride] = useState(false);

  const [noteType, setNoteType] = useState<'internal' | 'customer_visible'>('internal');
  const [noteText, setNoteText] = useState('');

  const [adjType, setAdjType] = useState<'surcharge' | 'discount' | 'correction'>('discount');
  const [adjAmount, setAdjAmount] = useState('');
  const [adjReason, setAdjReason] = useState('');

  const [assignedStaffId, setAssignedStaffId] = useState<string>('');
  const [staffUsers, setStaffUsers] = useState<ManagedUserView[]>([]);

  const [cancelDecisionNote, setCancelDecisionNote] = useState('');
  const [cancelRefundRequired, setCancelRefundRequired] = useState(false);

  // Print Modal
  const [printOpen, setPrintOpen] = useState(false);
  const [printLoading, setPrintLoading] = useState(false);
  const [printHtml, setPrintHtml] = useState<string | null>(null);

  // Manual Order Modal
  const [manualOpen, setManualOpen] = useState(false);
  const [products, setProducts] = useState<AdminProductSummary[]>([]);
  const [checkoutOpts, setCheckoutOpts] = useState<CheckoutOptionsView | null>(null);
  const [manualSubmitting, setManualSubmitting] = useState(false);
  const [manualError, setManualError] = useState<string | null>(null);
  const [mChannel, setMChannel] = useState<
    'walk_in' | 'telephone' | 'whatsapp' | 'corporate' | 'institutional' | 'website'
  >('walk_in');
  const [mName, setMName] = useState('');
  const [mPhone, setMPhone] = useState('');
  const [mEmail, setMEmail] = useState('');
  const [mCompany, setMCompany] = useState('');
  const [mAddressLine1, setMAddressLine1] = useState('Laksam Bypass, Cumilla');
  const [mDistrict, setMDistrict] = useState('Cumilla');
  const [mDeliveryMethodId, setMDeliveryMethodId] = useState<string>('');
  const [mPaymentMethodId, setMPaymentMethodId] = useState<string>('');
  const [mDeliveryCharge, setMDeliveryCharge] = useState('0');
  const [mExpectedDate, setMExpectedDate] = useState('');
  const [mNotes, setMNotes] = useState('');
  const [mSkipApproval, setMSkipApproval] = useState(true);
  const [mItems, setMItems] = useState<ManualItemDraft[]>([{ ...DEFAULT_MANUAL_ITEM }]);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [sumRes, listRes] = await Promise.all([
        commerceApi.getAdminOrderSummary(),
        commerceApi.listAdminOrders({
          status: statusFilter,
          channel: channelFilter,
          source: sourceFilter,
          paymentStatus: paymentFilter,
          q: searchQuery.trim(),
          limit: 50,
        }),
      ]);
      setSummary(sumRes);
      setOrders(listRes.items);
      setTotal(listRes.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load orders.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, channelFilter, sourceFilter, paymentFilter, searchQuery]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  useEffect(() => {
    if (canAssign) {
      authApi
        .listUsers({ limit: 50 })
        .then((res) => {
          setStaffUsers(res.users.filter((u) => u.roles.some((r) => r !== 'customer')));
        })
        .catch(() => undefined);
    }
  }, [canAssign]);

  const selectOrder = async (id: number) => {
    setDetailLoading(true);
    setActionError(null);
    setActionNotice(null);
    try {
      const res = await commerceApi.getAdminOrder(id);
      setSelectedOrder(res.order);
      setNextStatus(res.order.statusKey);
      setAssignedStaffId(res.order.salesExecutiveId ? String(res.order.salesExecutiveId) : '');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to load order details.');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleStatusUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    setActionError(null);
    setActionNotice(null);
    try {
      const res = await commerceApi.updateAdminOrderStatus(selectedOrder.id, {
        statusKey: nextStatus,
        notes: statusNote.trim() || undefined,
        isCustomerVisible: statusCustomerVisible,
        forceOverride,
      });
      setSelectedOrder(res.order);
      setStatusNote('');
      setForceOverride(false);
      setActionNotice(`Order status updated to ${res.order.statusNameEn}.`);
      await loadOrders();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Status transition rejected.');
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder || noteText.trim().length < 2) return;
    setActionError(null);
    setActionNotice(null);
    try {
      const res = await commerceApi.addAdminOrderNote(selectedOrder.id, {
        noteType,
        noteText: noteText.trim(),
      });
      setSelectedOrder(res.order);
      setNoteText('');
      setActionNotice('Order note saved.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to save note.');
    }
  };

  const handleAddAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    const amt = Number(adjAmount);
    if (!Number.isFinite(amt) || amt === 0 || adjReason.trim().length < 4) {
      setActionError('Enter a non-zero BDT amount and a clear reason (min 4 chars).');
      return;
    }
    setActionError(null);
    setActionNotice(null);
    try {
      const res = await commerceApi.addAdminOrderAdjustment(selectedOrder.id, {
        adjustmentType: adjType,
        amount: amt,
        reason: adjReason.trim(),
      });
      setSelectedOrder(res.order);
      setAdjAmount('');
      setAdjReason('');
      setActionNotice('Order financial adjustment recorded.');
      await loadOrders();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Adjustment failed.');
    }
  };

  const handleAssignStaff = async () => {
    if (!selectedOrder) return;
    setActionError(null);
    setActionNotice(null);
    try {
      const res = await commerceApi.assignAdminOrderStaff(
        selectedOrder.id,
        assignedStaffId ? Number(assignedStaffId) : null,
      );
      setSelectedOrder(res.order);
      setActionNotice('Assigned staff updated.');
      await loadOrders();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Assignment failed.');
    }
  };

  const handleCancellationDecision = async (cancelId: number, decision: 'approved' | 'rejected') => {
    if (!selectedOrder) return;
    if (cancelDecisionNote.trim().length < 3) {
      setActionError('Enter a clear decision note before approving or rejecting cancellation.');
      return;
    }
    setActionError(null);
    setActionNotice(null);
    try {
      const res = await commerceApi.reviewAdminCancellation(selectedOrder.id, cancelId, {
        decision,
        decisionNote: cancelDecisionNote.trim(),
        refundRequired: cancelRefundRequired,
      });
      setSelectedOrder(res.order);
      setCancelDecisionNote('');
      setActionNotice(`Cancellation request ${decision}.`);
      await loadOrders();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Cancellation decision failed.');
    }
  };

  const handlePrint = async (order: OrderDetailView) => {
    setPrintOpen(true);
    setPrintLoading(true);
    setPrintHtml(null);
    try {
      const html = await commerceApi.fetchOrderDocumentHtml('admin', order.id, language);
      setPrintHtml(html);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to load printable document.');
      setPrintOpen(false);
    } finally {
      setPrintLoading(false);
    }
  };

  const openManualOrderModal = async () => {
    setManualOpen(true);
    setManualError(null);
    try {
      const [prodRes, optRes] = await Promise.all([
        products.length ? Promise.resolve({ items: products }) : adminCatalogApi.listProducts({ limit: 100 }),
        checkoutOpts ? Promise.resolve(checkoutOpts) : commerceApi.getCheckoutOptions(),
      ]);
      setProducts(prodRes.items);
      setCheckoutOpts(optRes);
      if (optRes.deliveryMethods.length > 0 && !mDeliveryMethodId) {
        setMDeliveryMethodId(String(optRes.deliveryMethods[0].id));
      }
      if (optRes.paymentMethods.length > 0 && !mPaymentMethodId) {
        setMPaymentMethodId(String(optRes.paymentMethods[0].id));
      }
    } catch (err) {
      setManualError(err instanceof Error ? err.message : 'Failed to load catalog options.');
    }
  };

  const handleCreateManualOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setManualSubmitting(true);
    setManualError(null);
    try {
      const payload = {
        customerName: mName.trim(),
        customerPhone: mPhone.trim(),
        customerEmail: mEmail.trim() || null,
        companyName: mCompany.trim() || null,
        orderChannel: mChannel,
        deliveryMethodId: mDeliveryMethodId ? Number(mDeliveryMethodId) : null,
        paymentMethodId: mPaymentMethodId ? Number(mPaymentMethodId) : null,
        deliveryCharge: Number(mDeliveryCharge) || 0,
        expectedDeliveryDate: mExpectedDate || null,
        customerNotes: mNotes.trim() || null,
        skipApprovalPending: mSkipApproval,
        shippingAddress: {
          recipientName: mName.trim(),
          recipientPhone: mPhone.trim(),
          addressLine1: mAddressLine1.trim(),
          district: mDistrict.trim() || 'Cumilla',
        },
        items: mItems.map((item) => ({
          productId: item.productId,
          productTitle: item.productTitle.trim() || undefined,
          quantity: Number(item.quantity) || 1,
          width: item.width ? Number(item.width) : null,
          height: item.height ? Number(item.height) : null,
          dimensionUnit: item.dimensionUnit,
          sideMode: item.sideMode,
          colorMode: item.colorMode,
          manualUnitPrice:
            item.manualUnitPrice && Number(item.manualUnitPrice) >= 0
              ? Number(item.manualUnitPrice)
              : null,
          notes: item.notes.trim() || null,
        })),
      };
      const res = await commerceApi.createManualOrder(payload);
      setManualOpen(false);
      setSelectedOrder(res.order);
      setNextStatus(res.order.statusKey);
      setActionNotice(`Manual order ${res.order.orderNumber} created.`);
      setMName('');
      setMPhone('');
      setMEmail('');
      setMCompany('');
      setMNotes('');
      setMItems([{ ...DEFAULT_MANUAL_ITEM }]);
      await loadOrders();
    } catch (err) {
      setManualError(err instanceof Error ? err.message : 'Could not create manual order.');
    } finally {
      setManualSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#142B4A]">
            {isBn ? 'অর্ডার ব্যবস্থাপনা ও অপারেশনস' : 'Orders Management & Press Operations'}
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            {isBn
              ? `মোট ${total}টি অর্ডার — ১৯ ধাপের ওয়ার্কফ্লো, সমন্বয়, ও ম্যানুয়াল অর্ডার`
              : `Manage all ${total} printing orders, 19-stage workflow transitions, adjustments, and manual channel intake.`}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {canCreate && (
            <Button variant="primary" onClick={() => void openManualOrderModal()}>
              <Plus className="w-4 h-4 mr-1.5" />
              {isBn ? 'ম্যানুয়াল অর্ডার তৈরি করুন' : 'Create Manual Order'}
            </Button>
          )}
          <button
            type="button"
            onClick={() => void loadOrders()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-[#142B4A] cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            <span>{isBn ? 'রিফ্রেশ' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* Summary KPI Cards */}
      {summary && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">{isBn ? 'মোট অর্ডার' : 'Total Orders'}</div>
            <div className="text-2xl font-bold text-[#142B4A] tabular-nums mt-1">
              {summary.totalOrders}
            </div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">
              {isBn ? 'অপেক্ষমান (Pending)' : 'Pending Approval'}
            </div>
            <div className="text-2xl font-bold text-[#F28C28] tabular-nums mt-1">
              {summary.statusCounts.pending ?? 0}
            </div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">
              {isBn ? 'বাতিল আবেদন অপেক্ষায়' : 'Pending Cancellations'}
            </div>
            <div className="text-2xl font-bold text-red-700 tabular-nums mt-1">
              {summary.pendingCancellations}
            </div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">
              {isBn ? 'মোট বকেয়া (Unpaid)' : 'Open Unpaid Balance'}
            </div>
            <div className="text-2xl font-bold text-[#142B4A] tabular-nums mt-1">
              {formatBdt(summary.unpaidTotalBdt, language)}
            </div>
          </div>
        </div>
      )}

      {/* Filter Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Order #, tracking ID, customer name or phone..."
            className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-300 text-xs"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
        >
          <option value="all">All 19 Statuses</option>
          {ALL_19_ORDER_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s.replace(/_/g, ' ')}
            </option>
          ))}
        </select>
        <select
          value={channelFilter}
          onChange={(e) => setChannelFilter(e.target.value)}
          className="h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
        >
          <option value="all">All Channels</option>
          <option value="website">Website</option>
          <option value="walk_in">Walk-In</option>
          <option value="telephone">Telephone</option>
          <option value="whatsapp">WhatsApp</option>
          <option value="corporate">Corporate</option>
          <option value="institutional">Institutional</option>
        </select>
        <div className="grid grid-cols-2 gap-2">
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="h-9 px-2 rounded-lg border border-slate-300 bg-white text-xs"
          >
            <option value="all">All Sources</option>
            <option value="web_storefront">Web</option>
            <option value="admin_manual">Manual</option>
            <option value="quotation_converted">Quote</option>
          </select>
          <select
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value)}
            className="h-9 px-2 rounded-lg border border-slate-300 bg-white text-xs"
          >
            <option value="all">Payment</option>
            <option value="unpaid">Unpaid</option>
            <option value="partial">Partial</option>
            <option value="paid">Paid</option>
          </select>
        </div>
      </div>

      {error && <StateNotice tone="error" title={error} />}

      {/* Master-Detail Workspace */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-sm text-slate-600">Loading orders...</div>
          ) : orders.length === 0 ? (
            <div className="p-8 text-center space-y-2 text-sm text-slate-600">
              <ClipboardList className="w-8 h-8 text-slate-300 mx-auto" />
              <div>No orders matched your filter criteria.</div>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 max-h-[75vh] overflow-y-auto">
              {orders.map((order) => (
                <button
                  key={order.id}
                  type="button"
                  onClick={() => void selectOrder(order.id)}
                  className={`w-full text-left p-4 transition-colors cursor-pointer space-y-1.5 ${
                    selectedOrder?.id === order.id ? 'bg-[#FFFDF9] border-l-4 border-[#F28C28]' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-[#142B4A] font-mono">
                      {order.orderNumber}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-[#142B4A] text-[11px] font-semibold uppercase">
                      {order.statusKey.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <div className="text-xs text-slate-700 font-medium">
                    {order.customerNameSnapshot} · {order.customerPhoneSnapshot}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>
                      {order.orderChannel} · {order.paymentStatus.toUpperCase()}
                    </span>
                    <span className="font-bold text-xs text-[#142B4A] tabular-nums">
                      {formatBdt(order.totalAmount, language)}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Order Detail & Operations Panel */}
        <div className="lg:col-span-7">
          {detailLoading ? (
            <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-600">
              Loading order record...
            </div>
          ) : !selectedOrder ? (
            <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
              Select an order from the queue to inspect specifications, transition status, adjust totals, or print.
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 space-y-6">
              {actionError && <StateNotice tone="error" title={actionError} />}
              {actionNotice && <StateNotice tone="success" title={actionNotice} />}

              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-slate-200 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-bold text-[#142B4A] font-mono">
                      {selectedOrder.orderNumber}
                    </h3>
                    <span className="px-2.5 py-0.5 rounded bg-[#142B4A] text-white text-xs font-semibold uppercase">
                      {selectedOrder.statusKey.replace(/_/g, ' ')}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-xs font-medium uppercase">
                      {selectedOrder.orderChannel}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 mt-1">
                    {selectedOrder.customerId ? (
                      <Link
                        to={resolveAdminUrl(`/customers/${selectedOrder.customerId}`)}
                        className="font-semibold text-[#142B4A] hover:text-[#F28C28] underline decoration-dotted"
                      >
                        {selectedOrder.customerNameSnapshot}
                      </Link>
                    ) : (
                      selectedOrder.customerNameSnapshot
                    )}{' '}
                    ({selectedOrder.customerPhoneSnapshot}) ·{' '}
                    Track: <span className="font-mono">{selectedOrder.trackingId}</span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {hasAnyPermission(
                    'production.view',
                    'production.view_all',
                    'production.create',
                    'production.manage',
                  ) && (
                    <button
                      type="button"
                      onClick={() =>
                        navigate(resolveAdminUrl(`/production?q=${encodeURIComponent(selectedOrder.orderNumber)}`))
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-amber-300 bg-amber-50 hover:bg-[#F28C28] hover:text-white text-xs font-semibold text-[#142B4A] transition-colors cursor-pointer"
                    >
                      <Wrench className="w-3.5 h-3.5" />
                      <span>
                        Production: {selectedOrder.productionStatusContract.replace(/_/g, ' ')} →
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handlePrint(selectedOrder)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#142B4A] cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print Order</span>
                  </button>
                </div>
              </div>

              {/* Financial Breakdown */}
              <div className="grid sm:grid-cols-2 gap-4 text-xs">
                <div className="rounded-lg bg-[#F7F8FA] border border-slate-200 p-3.5 space-y-1">
                  <div className="font-bold text-[#142B4A]">Customer & Delivery Address</div>
                  <div>{selectedOrder.shippingAddressSnapshot.recipientName}</div>
                  <div>{selectedOrder.shippingAddressSnapshot.recipientPhone}</div>
                  <div className="text-slate-600">
                    {selectedOrder.shippingAddressSnapshot.addressLine1},{' '}
                    {selectedOrder.shippingAddressSnapshot.district}
                  </div>
                  <div className="text-slate-500 pt-1">
                    Method: {selectedOrder.deliveryMethodNameEn || 'Standard'} · Payment:{' '}
                    {selectedOrder.paymentMethodNameEn || 'Manual'}
                  </div>
                </div>
                <div className="rounded-lg bg-[#F7F8FA] border border-slate-200 p-3.5 space-y-1">
                  <div className="font-bold text-[#142B4A]">Totals (BDT)</div>
                  <div className="flex justify-between">
                    <span>Subtotal:</span>
                    <span className="tabular-nums">{formatBdt(selectedOrder.subtotalAmount)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Discount:</span>
                    <span className="tabular-nums">-{formatBdt(selectedOrder.discountAmount)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Delivery + Tax:</span>
                    <span className="tabular-nums">
                      {formatBdt(selectedOrder.deliveryCharge + selectedOrder.taxAmount)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Adjustments:</span>
                    <span className="tabular-nums">{formatBdt(selectedOrder.adjustmentAmount)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-[#142B4A] border-t border-slate-200 pt-1">
                    <span>Grand Total:</span>
                    <span className="tabular-nums">{formatBdt(selectedOrder.totalAmount)}</span>
                  </div>
                  <div className="flex justify-between text-slate-700">
                    <span>Paid / Due (Adv Req):</span>
                    <span className="font-semibold tabular-nums">
                      {formatBdt(selectedOrder.paidAmount)} / {formatBdt(selectedOrder.dueAmount)} (
                      {formatBdt(selectedOrder.requiredAdvanceAmount)})
                    </span>
                  </div>
                </div>
              </div>

              {/* Pending Cancellations Review */}
              {selectedOrder.cancellations.some((c) => c.status === 'pending') &&
                canReviewCancel && (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-4 space-y-3 text-xs">
                    <div className="font-bold text-red-900 flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4" />
                      <span>Pending Cancellation Review</span>
                    </div>
                    {selectedOrder.cancellations
                      .filter((c) => c.status === 'pending')
                      .map((c) => (
                        <div key={c.id} className="space-y-2">
                          <p className="text-red-900">
                            Requested by {c.requestedByName || 'Customer'}: <strong>{c.reason}</strong>
                          </p>
                          <input
                            type="text"
                            value={cancelDecisionNote}
                            onChange={(e) => setCancelDecisionNote(e.target.value)}
                            placeholder="Decision note (required)..."
                            className="w-full h-9 px-3 rounded-lg border border-red-300 bg-white text-xs"
                          />
                          <label className="inline-flex items-center gap-2 text-red-900 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={cancelRefundRequired}
                              onChange={(e) => setCancelRefundRequired(e.target.checked)}
                            />
                            <span>Mark refund processing required (Phase 12 link)</span>
                          </label>
                          <div className="flex gap-2">
                            <Button
                              variant="primary"
                              onClick={() => void handleCancellationDecision(c.id, 'approved')}
                            >
                              Approve Cancellation
                            </Button>
                            <Button
                              variant="outline"
                              onClick={() => void handleCancellationDecision(c.id, 'rejected')}
                            >
                              Reject Request
                            </Button>
                          </div>
                        </div>
                      ))}
                  </div>
                )}

              {/* Order Items */}
              <div className="space-y-2">
                <h4 className="text-sm font-bold text-[#142B4A]">Order Line Items</h4>
                <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl">
                  {selectedOrder.items.map((item) => (
                    <div key={item.id} className="p-3 text-xs space-y-1">
                      <div className="flex justify-between font-bold text-[#142B4A]">
                        <span>
                          {item.productNameEn} (Qty: {item.quantity})
                        </span>
                        <span className="tabular-nums">{formatBdt(item.lineTotal)}</span>
                      </div>
                      <div className="text-slate-500">
                        Unit: {formatBdt(item.unitPrice)} · Pricing: {item.pricingMethod}
                        {item.internalCostSnapshot ? ' · Internal cost snapshot saved' : ''}
                      </div>
                      {item.options.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {item.options.map((opt, idx) => (
                            <span key={idx} className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                              {opt.optionNameEn}: {opt.valueLabelEn}
                            </span>
                          ))}
                        </div>
                      )}
                      {item.artwork && (
                        <div className="pt-1.5 mt-1 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono font-semibold text-[#142B4A]">
                              {item.artwork.requestNumber}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                                item.artwork.isProductionReady
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {item.artwork.stageKey.replace(/_/g, ' ')}
                            </span>
                            <span className="text-[11px] text-slate-500">
                              Prepress: {item.artwork.prepressStatus}
                              {item.artwork.isProductionReady ? ' · Production Ready' : ' · Not Released'}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              navigate(resolveAdminUrl(`/artwork?requestId=${item.artwork!.designRequestId}`))
                            }
                            className="px-2 py-1 rounded bg-[#FFF4E8] border border-[#F28C28]/40 text-[#142B4A] hover:bg-[#F28C28] hover:text-white font-semibold text-[11px] cursor-pointer"
                          >
                            Open Artwork Studio →
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Workflow Transition + Staff Assignment */}
              <div className="grid sm:grid-cols-2 gap-4">
                {canChangeStatus && (
                  <form
                    onSubmit={(e) => void handleStatusUpdate(e)}
                    className="rounded-xl border border-slate-200 p-4 space-y-3 text-xs"
                  >
                    <div className="font-bold text-[#142B4A] flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-[#F28C28]" />
                      <span>Workflow Status Transition</span>
                    </div>
                    <select
                      value={nextStatus}
                      onChange={(e) => setNextStatus(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
                    >
                      {ALL_19_ORDER_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s.replace(/_/g, ' ')}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={statusNote}
                      onChange={(e) => setStatusNote(e.target.value)}
                      placeholder="Transition note (required for cancel/reject)"
                      className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs"
                    />
                    <div className="flex flex-col gap-1.5">
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={statusCustomerVisible}
                          onChange={(e) => setStatusCustomerVisible(e.target.checked)}
                        />
                        <span>Visible to customer timeline</span>
                      </label>
                      <label className="inline-flex items-center gap-2 cursor-pointer text-amber-800">
                        <input
                          type="checkbox"
                          checked={forceOverride}
                          onChange={(e) => setForceOverride(e.target.checked)}
                        />
                        <span>Supervisor override (bypass prerequisite guard)</span>
                      </label>
                    </div>
                    {selectedOrder.requiresArtwork &&
                      selectedOrder.artworkStatusContract !== 'production_ready' &&
                      (nextStatus === 'production_queued' || nextStatus === 'printing') && (
                        <div className="rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-amber-900">
                          <strong>Production Release Gate:</strong> Artwork contract status is{' '}
                          <code>{selectedOrder.artworkStatusContract}</code>. Transition to{' '}
                          <code>{nextStatus}</code> is blocked until all artwork items pass prepress,
                          customer approval, and Release for Production (unless supervisor override
                          is checked).
                        </div>
                      )}
                    <Button type="submit" variant="primary">
                      Update Order Status
                    </Button>
                  </form>
                )}

                {canAssign && (
                  <div className="rounded-xl border border-slate-200 p-4 space-y-3 text-xs">
                    <div className="font-bold text-[#142B4A] flex items-center gap-1.5">
                      <UserCheck className="w-4 h-4 text-[#F28C28]" />
                      <span>Assign Sales Executive / Staff</span>
                    </div>
                    {staffUsers.length > 0 ? (
                      <select
                        value={assignedStaffId}
                        onChange={(e) => setAssignedStaffId(e.target.value)}
                        className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
                      >
                        <option value="">Unassigned</option>
                        {staffUsers.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.fullName} ({u.roles.join(', ')})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="number"
                        value={assignedStaffId}
                        onChange={(e) => setAssignedStaffId(e.target.value)}
                        placeholder="Staff User ID (optional)"
                        className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs"
                      />
                    )}
                    <Button type="button" variant="outline" onClick={() => void handleAssignStaff()}>
                      Save Staff Assignment
                    </Button>
                  </div>
                )}
              </div>

              {/* Financial Adjustments & Notes */}
              <div className="grid sm:grid-cols-2 gap-4">
                {canAdjust && (
                  <form
                    onSubmit={(e) => void handleAddAdjustment(e)}
                    className="rounded-xl border border-slate-200 p-4 space-y-3 text-xs"
                  >
                    <div className="font-bold text-[#142B4A] flex items-center gap-1.5">
                      <DollarSign className="w-4 h-4 text-[#F28C28]" />
                      <span>Authorized Adjustment (BDT)</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={adjType}
                        onChange={(e) =>
                          setAdjType(e.target.value as 'surcharge' | 'discount' | 'correction')
                        }
                        className="h-9 px-2 rounded-lg border border-slate-300 bg-white text-xs"
                      >
                        <option value="discount">Discount (-)</option>
                        <option value="surcharge">Surcharge (+)</option>
                        <option value="correction">Correction (+/-)</option>
                      </select>
                      <input
                        type="number"
                        step="0.01"
                        value={adjAmount}
                        onChange={(e) => setAdjAmount(e.target.value)}
                        placeholder="BDT amount"
                        className="h-9 px-2.5 rounded-lg border border-slate-300 text-xs"
                      />
                    </div>
                    <input
                      type="text"
                      value={adjReason}
                      onChange={(e) => setAdjReason(e.target.value)}
                      placeholder="Audit reason (min 4 chars)"
                      className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs"
                    />
                    <Button type="submit" variant="outline">
                      Record Adjustment
                    </Button>
                  </form>
                )}

                {canManageNotes && (
                  <form
                    onSubmit={(e) => void handleAddNote(e)}
                    className="rounded-xl border border-slate-200 p-4 space-y-3 text-xs"
                  >
                    <div className="font-bold text-[#142B4A]">Add Order Note</div>
                    <select
                      value={noteType}
                      onChange={(e) =>
                        setNoteType(e.target.value as 'internal' | 'customer_visible')
                      }
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
                    >
                      <option value="internal">Internal Press Desk Note (Private)</option>
                      <option value="customer_visible">Customer-Visible Update Note</option>
                    </select>
                    <textarea
                      rows={2}
                      value={noteText}
                      onChange={(e) => setNoteText(e.target.value)}
                      placeholder="Enter internal instruction or customer update..."
                      className="w-full rounded-lg border border-slate-300 p-2 text-xs"
                    />
                    <Button type="submit" variant="outline">
                      Post Note
                    </Button>
                  </form>
                )}
              </div>

              {/* Audit Logs / Notes / History */}
              {(selectedOrder.notes.length > 0 || selectedOrder.adjustments.length > 0) && (
                <div className="space-y-2 text-xs">
                  <div className="font-bold text-[#142B4A]">Recent Notes & Adjustments</div>
                  {selectedOrder.adjustments.map((a) => (
                    <div key={`adj-${a.id}`} className="p-2.5 rounded-lg bg-amber-50 border border-amber-200">
                      <strong>[{a.adjustmentType.toUpperCase()}]</strong> {formatBdt(a.amount)} —{' '}
                      {a.reason} ({a.createdByName || 'Staff'} · {formatDisplayDate(a.createdAt)})
                    </div>
                  ))}
                  {selectedOrder.notes.map((n) => (
                    <div key={`note-${n.id}`} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                      <span className="font-semibold uppercase text-[11px]">[{n.noteType}]</span>{' '}
                      {n.noteText} — {n.authorName || 'Staff'} ({formatDisplayDate(n.createdAt)})
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Create Manual Order Modal */}
      {manualOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Create Manual Order"
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-[#F7F8FA]">
              <h3 className="font-bold text-base text-[#142B4A]">
                Create Manual Order (Walk-In / Phone / WhatsApp / Corporate)
              </h3>
              <button
                type="button"
                onClick={() => setManualOpen(false)}
                aria-label="Close manual order modal"
                className="p-1.5 rounded-lg border border-slate-300 bg-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleCreateManualOrder(e)}
              className="p-5 overflow-y-auto space-y-4 text-xs"
            >
              {manualError && <StateNotice tone="error" title={manualError} />}

              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Order Channel *</label>
                  <select
                    value={mChannel}
                    onChange={(e) => setMChannel(e.target.value as typeof mChannel)}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="walk_in">Walk-In Counter</option>
                    <option value="telephone">Telephone</option>
                    <option value="whatsapp">WhatsApp</option>
                    <option value="corporate">Corporate Account</option>
                    <option value="institutional">Institutional / Govt</option>
                    <option value="website">Website Assist</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Customer Name *</label>
                  <input
                    type="text"
                    required
                    value={mName}
                    onChange={(e) => setMName(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Phone (BD) *</label>
                  <input
                    type="tel"
                    required
                    value={mPhone}
                    onChange={(e) => setMPhone(e.target.value)}
                    placeholder="01XXXXXXXXX"
                    className="w-full h-9 px-3 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    value={mEmail}
                    onChange={(e) => setMEmail(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Company</label>
                  <input
                    type="text"
                    value={mCompany}
                    onChange={(e) => setMCompany(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Expected Delivery</label>
                  <input
                    type="date"
                    value={mExpectedDate}
                    onChange={(e) => setMExpectedDate(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Shipping Address *</label>
                  <input
                    type="text"
                    required
                    value={mAddressLine1}
                    onChange={(e) => setMAddressLine1(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">District *</label>
                  <input
                    type="text"
                    required
                    value={mDistrict}
                    onChange={(e) => setMDistrict(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300"
                  />
                </div>
              </div>

              {checkoutOpts && (
                <div className="grid sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Delivery Method</label>
                    <select
                      value={mDeliveryMethodId}
                      onChange={(e) => setMDeliveryMethodId(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white"
                    >
                      {checkoutOpts.deliveryMethods.map((dm) => (
                        <option key={dm.id} value={dm.id}>
                          {dm.nameEn}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Payment Method</label>
                    <select
                      value={mPaymentMethodId}
                      onChange={(e) => setMPaymentMethodId(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white"
                    >
                      {checkoutOpts.paymentMethods.map((pm) => (
                        <option key={pm.id} value={pm.id}>
                          {pm.nameEn}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Delivery Fee (BDT)</label>
                    <input
                      type="number"
                      min="0"
                      value={mDeliveryCharge}
                      onChange={(e) => setMDeliveryCharge(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-slate-300"
                    />
                  </div>
                </div>
              )}

              {/* Line Items */}
              <div className="space-y-3 border-t border-slate-200 pt-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#142B4A]">Order Items</span>
                  <button
                    type="button"
                    onClick={() => setMItems([...mItems, { ...DEFAULT_MANUAL_ITEM }])}
                    className="text-xs font-semibold text-[#F28C28] cursor-pointer"
                  >
                    + Add Line Item
                  </button>
                </div>
                {mItems.map((item, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-xl bg-slate-50 border border-slate-200 grid sm:grid-cols-4 gap-2.5"
                  >
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                        Catalog Product
                      </label>
                      <select
                        value={item.productId ?? ''}
                        onChange={(e) => {
                          const pid = e.target.value ? Number(e.target.value) : null;
                          const prod = products.find((p) => p.id === pid);
                          const copy = [...mItems];
                          copy[idx] = {
                            ...item,
                            productId: pid,
                            productTitle: prod ? prod.nameEn : item.productTitle,
                          };
                          setMItems(copy);
                        }}
                        className="w-full h-8 px-2 rounded border border-slate-300 bg-white"
                      >
                        <option value="">Custom Item (Manual Title)</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.nameEn} ({p.sku})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                        Item Title *
                      </label>
                      <input
                        type="text"
                        required
                        value={item.productTitle}
                        onChange={(e) => {
                          const copy = [...mItems];
                          copy[idx] = { ...item, productTitle: e.target.value };
                          setMItems(copy);
                        }}
                        className="w-full h-8 px-2 rounded border border-slate-300 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                        Qty *
                      </label>
                      <input
                        type="number"
                        min={1}
                        required
                        value={item.quantity}
                        onChange={(e) => {
                          const copy = [...mItems];
                          copy[idx] = { ...item, quantity: Number(e.target.value) || 1 };
                          setMItems(copy);
                        }}
                        className="w-full h-8 px-2 rounded border border-slate-300 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                        Width ({item.dimensionUnit})
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={item.width}
                        onChange={(e) => {
                          const copy = [...mItems];
                          copy[idx] = { ...item, width: e.target.value };
                          setMItems(copy);
                        }}
                        className="w-full h-8 px-2 rounded border border-slate-300 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                        Height ({item.dimensionUnit})
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={item.height}
                        onChange={(e) => {
                          const copy = [...mItems];
                          copy[idx] = { ...item, height: e.target.value };
                          setMItems(copy);
                        }}
                        className="w-full h-8 px-2 rounded border border-slate-300 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                        Unit Price Override
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        disabled={!canOverridePrice && item.productId !== null}
                        value={item.manualUnitPrice}
                        onChange={(e) => {
                          const copy = [...mItems];
                          copy[idx] = { ...item, manualUnitPrice: e.target.value };
                          setMItems(copy);
                        }}
                        placeholder={item.productId ? 'Auto Phase 06' : 'Required BDT'}
                        className="w-full h-8 px-2 rounded border border-slate-300 bg-white disabled:bg-slate-100"
                      />
                    </div>
                    <div className="flex items-end justify-end">
                      {mItems.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setMItems(mItems.filter((_, i) => i !== idx))}
                          className="text-red-600 font-semibold text-[11px] cursor-pointer"
                        >
                          Remove Item
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={mSkipApproval}
                  onChange={(e) => setMSkipApproval(e.target.checked)}
                />
                <span>Skip pending review (auto-advance to awaiting artwork / payment pending)</span>
              </label>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <Button type="button" variant="outline" onClick={() => setManualOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={manualSubmitting}>
                  {manualSubmitting ? 'Creating Order...' : 'Create Order'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      <PrintableDocumentModal
        open={printOpen}
        title={selectedOrder ? `${selectedOrder.orderNumber} — Order Document` : 'Order Document'}
        htmlContent={printHtml}
        loading={printLoading}
        onClose={() => setPrintOpen(false)}
      />
    </div>
  );
}
