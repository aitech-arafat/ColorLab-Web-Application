import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  FileSpreadsheet,
  PackageCheck,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Scale,
  ShoppingCart,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { useLanguage } from '../../app/LanguageContext';
import {
  ErpEmptyState,
  ErpModal,
  ErpStatusBadge,
  KpiMetricCard,
  formatBdt,
} from '../../components/admin/ErpPrimitives';
import { PrintableDocumentModal } from '../../components/commerce/PrintableDocumentModal';
import { inventoryPurchaseApi } from '../../services/inventoryPurchaseApi';
import type {
  InventoryItemSummary,
  MeasurementUnitItem,
  PurchaseOverviewPayload,
  SupplierSummary,
  WarehouseSummary,
} from '../../types/erp';

type PurchaseTab =
  | 'overview'
  | 'requisitions'
  | 'quotations'
  | 'orders'
  | 'grn'
  | 'invoices'
  | 'returns'
  | 'reports';

export function PurchaseManagementView() {
  const { language } = useLanguage();
  const isBn = language === 'bn';
  const { hasAnyPermission } = useAuth();
  const canManage = hasAnyPermission('purchases.manage');
  const canApprove = hasAnyPermission('purchases.approve');
  const canReceive = hasAnyPermission('purchases.receive', 'purchases.manage');

  const [tab, setTab] = useState<PurchaseTab>('overview');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [overview, setOverview] = useState<PurchaseOverviewPayload | null>(null);
  const [requisitions, setRequisitions] = useState<Array<Record<string, any>>>([]);
  const [quotations, setQuotations] = useState<Array<Record<string, any>>>([]);
  const [orders, setOrders] = useState<Array<Record<string, any>>>([]);
  const [outsourcedOnly, setOutsourcedOnly] = useState(false);
  const [grns, setGrns] = useState<Array<Record<string, any>>>([]);
  const [invoices, setInvoices] = useState<Array<Record<string, any>>>([]);
  const [returnsData, setReturnsData] = useState<{
    returns: Array<Record<string, any>>;
    adjustments: Array<Record<string, any>>;
  }>({ returns: [], adjustments: [] });
  const [reports, setReports] = useState<{
    canViewCosts: boolean;
    spendBySupplier: Array<Record<string, any>>;
    poReceivingSummary: Array<Record<string, any>>;
  } | null>(null);

  // Master dropdown caches
  const [warehouses, setWarehouses] = useState<WarehouseSummary[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierSummary[]>([]);
  const [inventoryItems, setInventoryItems] = useState<InventoryItemSummary[]>([]);
  const [units, setUnits] = useState<MeasurementUnitItem[]>([]);

  // Auto low-stock PR selector
  const [autoPrWarehouseId, setAutoPrWarehouseId] = useState('');

  // Compare quotations
  const [compareItemId, setCompareItemId] = useState('');
  const [compareCandidates, setCompareCandidates] = useState<Array<Record<string, any>>>([]);

  // PO Detail & Printable Modal
  const [poDetail, setPoDetail] = useState<Record<string, any> | null>(null);
  const [printHtml, setPrintHtml] = useState<string | null>(null);
  const [printTitle, setPrintTitle] = useState('');

  // Create Requisition Modal
  const [reqModalOpen, setReqModalOpen] = useState(false);
  const [reqForm, setReqForm] = useState({
    warehouseId: '',
    priority: 'normal',
    neededByDate: '',
    notes: '',
    inventoryItemId: '',
    unitId: '',
    requestedQty: '100',
    estimatedUnitPrice: '',
  });

  // Create Quotation Modal
  const [quoteModalOpen, setQuoteModalOpen] = useState(false);
  const [quoteForm, setQuoteForm] = useState({
    supplierId: '',
    supplierQuoteRef: '',
    quoteDate: new Date().toISOString().slice(0, 10),
    validUntil: '',
    leadTimeDays: '3',
    freightAmount: '0',
    inventoryItemId: '',
    unitId: '',
    quantity: '100',
    unitPrice: '0',
    taxRatePercent: '0',
  });

  // Create PO Modal
  const [poModalOpen, setPoModalOpen] = useState(false);
  const [poForm, setPoForm] = useState({
    supplierId: '',
    warehouseId: '',
    requisitionId: '',
    supplierQuotationId: '',
    productionJobId: '',
    isOutsourcedService: false,
    orderDate: new Date().toISOString().slice(0, 10),
    expectedDate: '',
    freightAmount: '0',
    paymentTerms: 'Net 15 Days',
    notes: '',
    itemType: 'inventory_item' as 'inventory_item' | 'non_stock_service' | 'outsourced_production',
    inventoryItemId: '',
    descriptionSnapshot: '',
    purchaseUnitId: '',
    orderedQuantity: '100',
    unitPrice: '0',
    taxRatePercent: '0',
  });

  // Create GRN Modal
  const [grnModalOpen, setGrnModalOpen] = useState(false);
  const [grnPoDetail, setGrnPoDetail] = useState<Record<string, any> | null>(null);
  const [grnHeader, setGrnHeader] = useState({
    purchaseOrderId: '',
    warehouseId: '',
    supplierDeliveryRef: '',
    overReceiptReason: '',
    landedFreight: '',
    allocationMethod: 'by_value',
    notes: '',
  });
  const [grnLines, setGrnLines] = useState<
    Array<{
      purchaseOrderItemId: number;
      label: string;
      orderedRemaining: number;
      receivedQty: string;
      acceptedQty: string;
      rejectedQty: string;
      quarantinedQty: string;
      batchNumber: string;
      gsmVerified: boolean;
      dimensionVerified: boolean;
      moistureVisualOk: boolean;
      inspectionNotes: string;
    }>
  >([]);

  // Create Supplier Invoice Modal
  const [invModalOpen, setInvModalOpen] = useState(false);
  const [invForm, setInvForm] = useState({
    invoiceNumber: '',
    purchaseOrderId: '',
    invoiceDate: new Date().toISOString().slice(0, 10),
    dueDate: '',
    allowManualOverride: false,
    description: '',
    purchaseOrderItemId: '',
    inventoryItemId: '',
    billedQuantity: '',
    unitPrice: '',
    taxAmount: '0',
  });

  // Purchase Return Modal
  const [retModalOpen, setRetModalOpen] = useState(false);
  const [retForm, setRetForm] = useState({
    purchaseOrderId: '',
    warehouseId: '',
    inventoryItemId: '',
    quantityReturned: '1',
    disposition: 'return_from_usable',
    reason: '',
  });

  const loadMasters = useCallback(async () => {
    const [whRes, supRes, itemRes, catRes] = await Promise.all([
      inventoryPurchaseApi.listWarehouses().catch(() => ({ items: [] })),
      inventoryPurchaseApi.listSuppliers({ limit: 100 }).catch(() => ({ items: [] })),
      inventoryPurchaseApi.listItems({ limit: 100 }).catch(() => ({ items: [] })),
      inventoryPurchaseApi.getCategoriesAndUnits().catch(() => null),
    ]);
    setWarehouses(whRes.items);
    setSuppliers(supRes.items);
    setInventoryItems(itemRes.items);
    if (catRes) setUnits(catRes.units);
    if (whRes.items[0]) {
      const defWh = String(whRes.items[0].id);
      setAutoPrWarehouseId((p) => p || defWh);
      setReqForm((p) => ({ ...p, warehouseId: p.warehouseId || defWh }));
      setPoForm((p) => ({ ...p, warehouseId: p.warehouseId || defWh }));
      setRetForm((p) => ({ ...p, warehouseId: p.warehouseId || defWh }));
    }
    if (catRes?.units[0]) {
      const defU = String(catRes.units[0].id);
      setReqForm((p) => ({ ...p, unitId: p.unitId || defU }));
      setQuoteForm((p) => ({ ...p, unitId: p.unitId || defU }));
      setPoForm((p) => ({ ...p, purchaseUnitId: p.purchaseUnitId || defU }));
    }
  }, []);

  const loadActiveTab = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const ov = await inventoryPurchaseApi.getPurchasesOverview();
      setOverview(ov);

      if (tab === 'requisitions') {
        const res = await inventoryPurchaseApi.listRequisitions();
        setRequisitions(res.items);
      } else if (tab === 'quotations') {
        const res = await inventoryPurchaseApi.listQuotations();
        setQuotations(res.items);
      } else if (tab === 'orders') {
        const res = await inventoryPurchaseApi.listPurchaseOrders(outsourcedOnly);
        setOrders(res.items);
      } else if (tab === 'grn') {
        const [grRes, poRes] = await Promise.all([
          inventoryPurchaseApi.listGoodsReceipts(),
          inventoryPurchaseApi.listPurchaseOrders(false),
        ]);
        setGrns(grRes.items);
        setOrders(poRes.items);
      } else if (tab === 'invoices') {
        const [invRes, poRes] = await Promise.all([
          inventoryPurchaseApi.listSupplierInvoices(),
          inventoryPurchaseApi.listPurchaseOrders(false),
        ]);
        setInvoices(invRes.items);
        setOrders(poRes.items);
      } else if (tab === 'returns') {
        const [retRes, poRes] = await Promise.all([
          inventoryPurchaseApi.listReturnsAndAdjustments(),
          inventoryPurchaseApi.listPurchaseOrders(false),
        ]);
        setReturnsData({ returns: retRes.returns, adjustments: retRes.adjustments });
        setOrders(poRes.items);
      } else if (tab === 'reports') {
        const rep = await inventoryPurchaseApi.getPurchaseReports();
        setReports(rep);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load purchase data.');
    } finally {
      setLoading(false);
    }
  }, [tab, outsourcedOnly]);

  useEffect(() => {
    void loadMasters();
  }, [loadMasters]);

  useEffect(() => {
    void loadActiveTab();
  }, [loadActiveTab]);

  const openPoDetail = async (id: number) => {
    setBusy(true);
    setError(null);
    try {
      const d = await inventoryPurchaseApi.getPurchaseOrderDetail(id);
      setPoDetail(d);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load PO details.');
    } finally {
      setBusy(false);
    }
  };

  const openGrnForPo = async (poId: number) => {
    setBusy(true);
    setError(null);
    try {
      const d = await inventoryPurchaseApi.getPurchaseOrderDetail(poId);
      setGrnPoDetail(d);
      setGrnHeader({
        purchaseOrderId: String(poId),
        warehouseId: String(d.po.warehouseId),
        supplierDeliveryRef: '',
        overReceiptReason: '',
        landedFreight: '',
        allocationMethod: 'by_value',
        notes: '',
      });
      setGrnLines(
        (d.items as Array<Record<string, any>>)
          .filter((l) => Number(l.orderedQuantity) - Number(l.receivedQuantity) > 0)
          .map((l) => {
            const rem = Math.max(0, Number(l.orderedQuantity) - Number(l.receivedQuantity));
            return {
              purchaseOrderItemId: Number(l.id),
              label: `${l.sku || 'SERVICE'} — ${l.description}`,
              orderedRemaining: rem,
              receivedQty: String(rem),
              acceptedQty: String(rem),
              rejectedQty: '0',
              quarantinedQty: '0',
              batchNumber: '',
              gsmVerified: true,
              dimensionVerified: true,
              moistureVisualOk: true,
              inspectionNotes: '',
            };
          }),
      );
      setGrnModalOpen(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to prepare Goods Receipt.');
    } finally {
      setBusy(false);
    }
  };

  const handlePrintPo = async (poId: number, poNumber: string) => {
    setBusy(true);
    try {
      const html = await inventoryPurchaseApi.fetchPrintablePoHtml(poId);
      setPrintTitle(`Purchase Order — ${poNumber}`);
      setPrintHtml(html);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open printable PO.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white rounded-xl border border-slate-200 p-5">
        <div>
          <h2 className="text-xl font-bold text-[#142B4A]">
            {isBn ? 'ক্রয় ব্যবস্থাপনা, জিআরএন ও থ্রি-ওয়ে ম্যাচিং' : 'Purchase Management, GRN QC & 3-Way Matching'}
          </h2>
          <p className="text-xs text-slate-500">
            {isBn
              ? 'রিকুইজিশন, কোটেশন তুলনা, ডুয়াল-কন্ট্রোল পিও অনুমোদন, ল্যান্ডেড কস্টসহ জিআরএন এবং আউটসোর্সড প্রিন্টিং।'
              : 'Requisitions, normalized supplier quotation comparison, dual-control PO approval, landed-cost GRNs, 3-way invoice matching & outsourced jobs.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canManage && (
            <>
              <button
                type="button"
                onClick={() => setReqModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-[#142B4A] hover:bg-slate-50 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isBn ? 'রিকুইজিশন' : 'Requisition'}</span>
              </button>
              <button
                type="button"
                onClick={() => setPoModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#F28C28] hover:bg-[#D97718] text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{isBn ? 'নতুন পারচেজ অর্ডার' : 'New Purchase Order'}</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => void loadActiveTab()}
            className="p-2 rounded-lg border border-slate-200 text-slate-600 cursor-pointer"
            aria-label="Refresh purchases"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap gap-1.5 bg-white rounded-xl border border-slate-200 p-2 text-xs">
        {(
          [
            ['overview', isBn ? 'ওভারভিউ' : 'Overview'],
            ['requisitions', isBn ? 'রিকুইজিশন' : 'Requisitions'],
            ['quotations', isBn ? 'কোটেশন ও তুলনা' : 'Quotations & Compare'],
            ['orders', isBn ? 'পারচেজ অর্ডার' : 'Purchase Orders'],
            ['grn', isBn ? 'জিআরএন ও কিউসি' : 'Goods Receipts (GRN)'],
            ['invoices', isBn ? 'ইনভয়েস ও ম্যাচিং' : 'Invoices & 3-Way Match'],
            ['returns', isBn ? 'রিটার্ন ও অ্যাডজাস্টমেন্ট' : 'Returns & Claims'],
            ['reports', isBn ? 'রিপোর্ট' : 'Purchase Reports'],
          ] as Array<[PurchaseTab, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
              tab === key
                ? 'bg-[#142B4A] text-white'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs text-emerald-800">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="flex items-start gap-2 rounded-lg bg-rose-50 border border-rose-200 px-4 py-3 text-xs text-rose-800">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* TAB: OVERVIEW */}
      {tab === 'overview' && overview?.kpis && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiMetricCard
              label={isBn ? 'খোলা রিকুইজিশন' : 'Open Requisitions'}
              value={overview.kpis.openRequisitions ?? 0}
              icon={ClipboardCheck}
              onClick={() => setTab('requisitions')}
            />
            <KpiMetricCard
              label={isBn ? 'অনুমোদন বাকি পিও' : 'POs Pending Approval'}
              value={overview.kpis.pendingApprovalPos ?? 0}
              icon={ShoppingCart}
              onClick={() => setTab('orders')}
            />
            <KpiMetricCard
              label={isBn ? 'চলমান পিও (আউটসোর্সসহ)' : 'Open POs'}
              value={overview.kpis.openPos ?? 0}
              sublabel={`Outsourced active: ${overview.kpis.outsourcedOpenPos ?? 0}`}
              icon={PackageCheck}
              onClick={() => setTab('orders')}
            />
            <KpiMetricCard
              label={isBn ? 'মাসিক ক্রয় ব্যয়' : 'Monthly Purchase Spend'}
              value={
                overview.canViewCosts ? formatBdt(overview.kpis.monthSpendBdt) : '—'
              }
              sublabel={`3-Way Mismatch Invoices: ${overview.kpis.discrepancyInvoices ?? 0}`}
              icon={FileSpreadsheet}
              onClick={() => setTab('invoices')}
            />
          </div>

          <div className="grid lg:grid-cols-2 gap-6 text-xs">
            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#142B4A]">
                {isBn ? 'সাম্প্রতিক পারচেজ অর্ডার' : 'Recent Purchase Orders'}
              </h3>
              {(overview.recentPos ?? []).length === 0 ? (
                <ErpEmptyState
                  title={isBn ? 'কোনো পারচেজ অর্ডার নেই' : 'No Purchase Orders Yet'}
                  description={
                    isBn
                      ? 'এখনো কোনো ক্রয় আদেশ তৈরি হয়নি। সাপ্লায়ার ও পণ্য যোগ করে প্রথম পিও তৈরি করুন।'
                      : 'No purchase orders exist yet. Create your first PO once suppliers and inventory items are configured.'
                  }
                />
              ) : (
                <div className="divide-y divide-slate-100">
                  {overview.recentPos.map((po) => (
                    <div
                      key={po.id}
                      className="py-2.5 flex items-center justify-between gap-2"
                    >
                      <div>
                        <button
                          type="button"
                          onClick={() => {
                            setTab('orders');
                            void openPoDetail(po.id);
                          }}
                          className="font-mono font-bold text-[#142B4A] hover:text-[#F28C28] cursor-pointer"
                        >
                          {po.poNumber}
                        </button>
                        {po.isOutsourcedService && (
                          <span className="ml-2 px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px] font-semibold">
                            Outsourced
                          </span>
                        )}
                        <div className="text-slate-500">
                          {po.supplierName} · {po.warehouseCode} · {po.orderDate}
                        </div>
                      </div>
                      <div className="text-right space-y-1">
                        <ErpStatusBadge status={po.approvalStatus === 'pending_approval' ? 'pending' : po.status} />
                        <div className="font-semibold tabular-nums">
                          {overview.canViewCosts ? formatBdt(po.totalAmount) : '—'}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#142B4A]">
                {isBn ? 'অমিল বা অনুমোদন বাকি ইনভয়েস' : 'Invoices Requiring 3-Way Match Attention'}
              </h3>
              {(overview.attentionInvoices ?? []).length === 0 ? (
                <ErpEmptyState
                  title={isBn ? 'কোনো অমিল ইনভয়েস নেই' : 'No Discrepancy Invoices'}
                  description={
                    isBn
                      ? 'কোনো সাপ্লায়ার ইনভয়েসে পরিমাণ বা দামের অমিল নেই।'
                      : 'All supplier invoices are clean or none have been recorded yet.'
                  }
                />
              ) : (
                <div className="divide-y divide-slate-100">
                  {(overview.attentionInvoices ?? []).map((inv) => (
                    <div key={inv.id} className="py-2.5 flex items-center justify-between">
                      <div>
                        <div className="font-mono font-bold text-[#142B4A]">
                          {inv.invoiceNumber}
                        </div>
                        <div className="text-slate-500">
                          PO {inv.poNumber} · {inv.supplierName}
                        </div>
                      </div>
                      <div className="text-right space-y-1">
                        <ErpStatusBadge status={inv.matchingStatus} />
                        <div className="font-semibold tabular-nums">
                          {overview.canViewCosts ? formatBdt(inv.totalAmount) : '—'}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB: REQUISITIONS */}
      {tab === 'requisitions' && (
        <div className="space-y-4 text-xs">
          {canManage && warehouses.length > 0 && (
            <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#F28C28]" />
                <span className="font-semibold text-[#142B4A]">
                  {isBn
                    ? 'স্বয়ংক্রিয় লো-স্টক রিকুইজিশন তৈরি:'
                    : 'Auto-Generate Low-Stock Requisition:'}
                </span>
                <select
                  value={autoPrWarehouseId}
                  onChange={(e) => setAutoPrWarehouseId(e.target.value)}
                  className="h-8 px-2 rounded border border-slate-300 bg-white"
                >
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.code} · {w.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={busy || !autoPrWarehouseId}
                  onClick={async () => {
                    setBusy(true);
                    setError(null);
                    try {
                      const res = await inventoryPurchaseApi.generateLowStockRequisition(
                        Number(autoPrWarehouseId),
                      );
                      setNotice(`Low-stock requisition created (${res.linesCount} lines).`);
                      await loadActiveTab();
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'No low-stock items found.');
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="h-8 px-3 rounded bg-[#142B4A] text-white font-semibold cursor-pointer"
                >
                  Scan & Generate PR
                </button>
              </div>
              <button
                type="button"
                onClick={() => setReqModalOpen(true)}
                className="h-8 px-3 rounded bg-[#F28C28] text-white font-semibold cursor-pointer"
              >
                + Manual PR
              </button>
            </div>
          )}

          {requisitions.length === 0 ? (
            <ErpEmptyState
              title="No Purchase Requisitions"
              description="Create a manual requisition or run the Low-Stock Replenishment Scanner for a warehouse."
            />
          ) : (
            <div className="space-y-3">
              {requisitions.map((r) => (
                <div
                  key={r.id}
                  className="bg-white rounded-xl border border-slate-200 p-4 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-sm text-[#142B4A]">
                        {String(r.requisitionNumber)}
                      </span>
                      <ErpStatusBadge status={String(r.status)} />
                      <ErpStatusBadge status={String(r.priority)} />
                      <span className="text-slate-500">
                        {String(r.warehouseCode)} · {r.jobNumber ? `Job ${r.jobNumber}` : 'General Store'}
                      </span>
                    </div>
                    <div className="flex gap-2">
                      {canApprove && ['draft', 'submitted'].includes(String(r.status)) && (
                        <>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={async () => {
                              setBusy(true);
                              try {
                                await inventoryPurchaseApi.approveRequisition(Number(r.id));
                                await loadActiveTab();
                              } finally {
                                setBusy(false);
                              }
                            }}
                            className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold cursor-pointer"
                          >
                            Approve PR
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={async () => {
                              setBusy(true);
                              try {
                                await inventoryPurchaseApi.rejectRequisition(
                                  Number(r.id),
                                  'Rejected by reviewer',
                                );
                                await loadActiveTab();
                              } finally {
                                setBusy(false);
                              }
                            }}
                            className="px-2.5 py-1 rounded border border-rose-300 text-rose-700 font-semibold cursor-pointer"
                          >
                            Reject
                          </button>
                        </>
                      )}
                      {canManage && r.status === 'approved' && r.lines?.[0] && (
                        <button
                          type="button"
                          onClick={() => {
                            const firstLine = r.lines[0];
                            setPoForm((p) => ({
                              ...p,
                              requisitionId: String(r.id),
                              warehouseId: String(r.warehouseId),
                              supplierId: firstLine.preferredSupplierId
                                ? String(firstLine.preferredSupplierId)
                                : p.supplierId,
                              inventoryItemId: String(firstLine.inventoryItemId),
                              purchaseUnitId: String(firstLine.unitId),
                              orderedQuantity: String(firstLine.requestedQty),
                              unitPrice:
                                firstLine.estimatedUnitPrice !== null
                                  ? String(firstLine.estimatedUnitPrice)
                                  : '0',
                            }));
                            setPoModalOpen(true);
                          }}
                          className="px-2.5 py-1 rounded bg-[#142B4A] text-white font-semibold cursor-pointer"
                        >
                          Create PO from PR
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead className="bg-slate-50 text-slate-600">
                        <tr>
                          <th className="p-2">SKU</th>
                          <th className="p-2">Item</th>
                          <th className="p-2 text-right">Qty</th>
                          <th className="p-2">Preferred Supplier</th>
                          <th className="p-2 text-right">Est. Rate</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(r.lines as Array<Record<string, any>>).map((l) => (
                          <tr key={l.id}>
                            <td className="p-2 font-mono">{String(l.sku)}</td>
                            <td className="p-2">{String(l.itemNameEn)}</td>
                            <td className="p-2 text-right tabular-nums">
                              {l.requestedQty} {String(l.unitCode)}
                            </td>
                            <td className="p-2">{String(l.preferredSupplierName || '—')}</td>
                            <td className="p-2 text-right tabular-nums">
                              {l.estimatedUnitPrice !== null ? formatBdt(l.estimatedUnitPrice) : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: QUOTATIONS & COMPARISON */}
      {tab === 'quotations' && (
        <div className="space-y-4 text-xs">
          <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Scale className="w-4 h-4 text-[#F28C28]" />
              <span className="font-semibold text-[#142B4A]">
                {isBn
                  ? 'বেস-ইউনিট ল্যান্ডেড কস্ট অনুযায়ী কোটেশন তুলনা:'
                  : 'Normalized Base-Unit Landed Cost Comparison:'}
              </span>
              <select
                value={compareItemId}
                onChange={(e) => setCompareItemId(e.target.value)}
                className="h-8 px-2 rounded border border-slate-300 bg-white"
              >
                <option value="">Select Inventory Item...</option>
                {inventoryItems.map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.sku} · {it.nameEn}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={busy || !compareItemId}
                onClick={async () => {
                  setBusy(true);
                  try {
                    const res = await inventoryPurchaseApi.compareQuotationsForItem(
                      Number(compareItemId),
                    );
                    setCompareCandidates(res.candidates);
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Comparison failed.');
                  } finally {
                    setBusy(false);
                  }
                }}
                className="h-8 px-3 rounded bg-[#142B4A] text-white font-semibold cursor-pointer"
              >
                Compare Quotes
              </button>
            </div>
            {canManage && (
              <button
                type="button"
                onClick={() => setQuoteModalOpen(true)}
                className="h-8 px-3 rounded bg-[#F28C28] text-white font-semibold cursor-pointer"
              >
                + Record Supplier Quote
              </button>
            )}
          </div>

          {compareCandidates.length > 0 && (
            <div className="bg-white rounded-xl border border-emerald-200 p-4 space-y-2">
              <div className="font-bold text-[#142B4A]">
                Ranked Normalized Supplier Candidates (Lowest Effective Base-Unit Cost First)
              </div>
              <table className="w-full text-left">
                <thead className="bg-emerald-50 text-emerald-900">
                  <tr>
                    <th className="p-2">Rank</th>
                    <th className="p-2">Supplier</th>
                    <th className="p-2 text-right">Normalized Base Cost</th>
                    <th className="p-2 text-right">Lead Time (Days)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {compareCandidates.map((c, idx) => (
                    <tr key={idx}>
                      <td className="p-2 font-bold">#{idx + 1}</td>
                      <td className="p-2 font-semibold">{String(c.supplierName)}</td>
                      <td className="p-2 text-right tabular-nums font-bold text-[#142B4A]">
                        {formatBdt(c.normalizedBaseUnitLandedCost)}
                      </td>
                      <td className="p-2 text-right">{c.leadTimeDays ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {quotations.length === 0 ? (
            <ErpEmptyState
              title="No Supplier Quotations Recorded"
              description="Record incoming vendor quotations to normalize reams/sheets/kg prices and select the best offer."
            />
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="p-3">Quote #</th>
                    <th className="p-3">Supplier</th>
                    <th className="p-3">Date / Valid Until</th>
                    <th className="p-3">Lead Time</th>
                    <th className="p-3">Status</th>
                    <th className="p-3 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {quotations.map((q) => (
                    <tr key={q.id}>
                      <td className="p-3 font-mono font-semibold">{String(q.quotationNumber)}</td>
                      <td className="p-3">{String(q.supplierName)}</td>
                      <td className="p-3">
                        {String(q.quoteDate)} → {q.validUntil || 'Open'}
                      </td>
                      <td className="p-3">{q.leadTimeDays !== null ? `${q.leadTimeDays}d` : '—'}</td>
                      <td className="p-3"><ErpStatusBadge status={String(q.status)} /></td>
                      <td className="p-3 text-right tabular-nums font-semibold">
                        {q.totalAmount !== null ? formatBdt(q.totalAmount) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB: PURCHASE ORDERS */}
      {tab === 'orders' && (
        <div className="space-y-4 text-xs">
          <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 font-medium text-[#142B4A] cursor-pointer">
              <input
                type="checkbox"
                checked={outsourcedOnly}
                onChange={(e) => setOutsourcedOnly(e.target.checked)}
              />
              <span>
                {isBn
                  ? 'শুধুমাত্র আউটসোর্সড প্রিন্টিং / ফিনিশিং সার্ভিস পিও দেখান'
                  : 'Show Outsourced Printing / Finishing Service POs Only'}
              </span>
            </label>
            {canManage && (
              <button
                type="button"
                onClick={() => setPoModalOpen(true)}
                className="px-3 py-1.5 rounded-lg bg-[#F28C28] text-white font-semibold cursor-pointer"
              >
                + New Purchase Order
              </button>
            )}
          </div>

          {orders.length === 0 ? (
            <ErpEmptyState
              title="No Purchase Orders Found"
              description="No purchase orders match the selected filter. Create a stock PO or outsourced production PO to proceed."
            />
          ) : (
            <div className="grid lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-6 bg-white rounded-xl border border-slate-200 overflow-hidden">
                <div className="divide-y divide-slate-100 max-h-[620px] overflow-y-auto">
                  {orders.map((po) => {
                    const selected = Number(poDetail?.po?.id) === Number(po.id);
                    return (
                      <button
                        key={po.id}
                        type="button"
                        onClick={() => void openPoDetail(Number(po.id))}
                        className={`w-full text-left p-4 space-y-1.5 cursor-pointer ${
                          selected ? 'bg-[#142B4A] text-white' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-bold text-sm">{String(po.poNumber)}</span>
                          <div className="flex items-center gap-1.5">
                            {po.isOutsourcedService && (
                              <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-semibold">
                                Outsourced
                              </span>
                            )}
                            <ErpStatusBadge
                              status={
                                po.approvalStatus === 'pending_approval' ? 'pending' : String(po.status)
                              }
                            />
                          </div>
                        </div>
                        <div className={selected ? 'text-slate-200' : 'text-slate-700 font-medium'}>
                          {String(po.supplierName)}
                        </div>
                        <div
                          className={`flex justify-between ${
                            selected ? 'text-slate-300' : 'text-slate-500'
                          }`}
                        >
                          <span>
                            {String(po.warehouseCode)} · {String(po.orderDate)} ·{' '}
                            {String(po.receivingStatus).replace(/_/g, ' ')}
                          </span>
                          <span className="font-semibold tabular-nums">
                            {po.totalAmount !== null ? formatBdt(po.totalAmount) : '—'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-6">
                {!poDetail ? (
                  <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-slate-500">
                    {isBn
                      ? 'যেকোনো পারচেজ অর্ডার নির্বাচন করে বিস্তারিত, অনুমোদন, জিআরএন এবং প্রিন্ট দেখুন।'
                      : 'Select a Purchase Order to inspect line items, dual-control approval, GRN receiving, or print A4 PO.'}
                  </div>
                ) : (
                  <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-3">
                      <div>
                        <div className="font-mono font-bold text-base text-[#142B4A]">
                          {String(poDetail.po.poNumber)}
                        </div>
                        <div className="text-slate-600">
                          {String(poDetail.po.supplierName)} → {String(poDetail.po.warehouseName)}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Created by: {String(poDetail.po.createdByName || 'Staff')}
                          {poDetail.po.approvedByName
                            ? ` · Approved by: ${String(poDetail.po.approvedByName)}`
                            : ''}
                          {poDetail.po.jobNumber ? ` · Job: ${String(poDetail.po.jobNumber)}` : ''}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            void handlePrintPo(
                              Number(poDetail.po.id),
                              String(poDetail.po.poNumber),
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 font-semibold text-[#142B4A] hover:bg-slate-50 cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>Print A4 PO</span>
                        </button>
                        {canApprove && poDetail.po.approvalStatus === 'pending_approval' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={async () => {
                              setBusy(true);
                              setError(null);
                              try {
                                const updated = await inventoryPurchaseApi.approvePurchaseOrder(
                                  Number(poDetail.po.id),
                                );
                                setPoDetail(updated);
                                await loadActiveTab();
                                setNotice(`PO ${poDetail.po.poNumber} approved for issuing/receiving.`);
                              } catch (err) {
                                setError(
                                  err instanceof Error ? err.message : 'Approval blocked.',
                                );
                              } finally {
                                setBusy(false);
                              }
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Approve PO</span>
                          </button>
                        )}
                        {canReceive &&
                          poDetail.po.approvalStatus !== 'pending_approval' &&
                          ['ordered', 'partially_received'].includes(String(poDetail.po.status)) && (
                            <button
                              type="button"
                              onClick={() => void openGrnForPo(Number(poDetail.po.id))}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer"
                            >
                              <PackageCheck className="w-3.5 h-3.5" />
                              <span>Receive GRN</span>
                            </button>
                          )}
                        {canManage &&
                          ['draft', 'pending_approval', 'ordered'].includes(
                            String(poDetail.po.status),
                          ) && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={async () => {
                                setBusy(true);
                                try {
                                  const updated = await inventoryPurchaseApi.cancelPurchaseOrder(
                                    Number(poDetail.po.id),
                                    'Cancelled from Purchase Management Console',
                                  );
                                  setPoDetail(updated as unknown as Record<string, any>);
                                  await loadActiveTab();
                                } catch (err) {
                                  setError(
                                    err instanceof Error ? err.message : 'Cancellation failed.',
                                  );
                                } finally {
                                  setBusy(false);
                                }
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-300 text-rose-700 font-semibold cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Cancel PO</span>
                            </button>
                          )}
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left">
                        <thead className="bg-slate-50 text-slate-600">
                          <tr>
                            <th className="p-2">Item / Service</th>
                            <th className="p-2 text-right">Ordered</th>
                            <th className="p-2 text-right">Received / Accepted</th>
                            <th className="p-2 text-right">Unit Price</th>
                            <th className="p-2 text-right">Total</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {(poDetail.items as Array<Record<string, any>>).map((l) => (
                            <tr key={l.id}>
                              <td className="p-2">
                                <div className="font-semibold text-[#142B4A]">{String(l.description)}</div>
                                <div className="text-[11px] text-slate-500">
                                  {l.sku ? `${String(l.sku)} · ` : ''}
                                  {String(l.itemType).replace(/_/g, ' ')}
                                </div>
                              </td>
                              <td className="p-2 text-right tabular-nums">
                                {l.orderedQuantity} {l.purchaseUnitCode || ''}
                              </td>
                              <td className="p-2 text-right tabular-nums">
                                {l.receivedQuantity} / <span className="text-emerald-700">{l.acceptedQuantity}</span>
                              </td>
                              <td className="p-2 text-right tabular-nums">
                                {poDetail.canViewCosts ? formatBdt(l.unitPrice) : '—'}
                              </td>
                              <td className="p-2 text-right tabular-nums font-semibold">
                                {poDetail.canViewCosts ? formatBdt(l.lineTotal) : '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {poDetail.canViewCosts && (
                      <div className="bg-slate-50 rounded-lg p-3 flex flex-wrap justify-between items-center text-xs">
                        <span>
                          Subtotal: {formatBdt(poDetail.po.subtotalAmount)} · Tax:{' '}
                          {formatBdt(poDetail.po.taxAmount)} · Freight:{' '}
                          {formatBdt(poDetail.po.freightAmount)}
                        </span>
                        <span className="text-sm font-bold text-[#142B4A] tabular-nums">
                          Grand Total: {formatBdt(poDetail.po.totalAmount)}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB: GOODS RECEIPTS */}
      {tab === 'grn' && (
        <div className="space-y-4 text-xs">
          {grns.length === 0 ? (
            <ErpEmptyState
              title="No Goods Receipts Posted Yet"
              description="Open an approved Purchase Order and click Receive GRN to perform incoming quality inspection, record batch/expiry, allocate landed freight, and update stock."
              action={
                <button
                  type="button"
                  onClick={() => setTab('orders')}
                  className="px-4 py-2 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer"
                >
                  Open Purchase Orders
                </button>
              }
            />
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="p-3">GRN #</th>
                    <th className="p-3">PO #</th>
                    <th className="p-3">Supplier</th>
                    <th className="p-3">Warehouse</th>
                    <th className="p-3">QC Inspection</th>
                    <th className="p-3 text-right">Landed Add-ons</th>
                    <th className="p-3">Received At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {grns.map((g) => (
                    <tr key={g.id}>
                      <td className="p-3 font-mono font-bold text-[#142B4A]">
                        {String(g.receiptNumber)}
                      </td>
                      <td className="p-3 font-mono">{String(g.poNumber)}</td>
                      <td className="p-3">{String(g.supplierName)}</td>
                      <td className="p-3">{String(g.warehouseCode)}</td>
                      <td className="p-3">
                        <ErpStatusBadge
                          status={
                            g.inspectionStatus === 'passed'
                              ? 'completed'
                              : g.inspectionStatus === 'failed'
                                ? 'blocked'
                                : 'pending'
                          }
                          label={String(g.inspectionStatus)}
                        />
                      </td>
                      <td className="p-3 text-right tabular-nums">
                        {g.landedCostTotal !== null ? formatBdt(g.landedCostTotal) : '—'}
                      </td>
                      <td className="p-3">{new Date(g.receivedAt).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB: INVOICES & 3-WAY MATCH */}
      {tab === 'invoices' && (
        <div className="space-y-4 text-xs">
          <div className="flex justify-end">
            {canManage && (
              <button
                type="button"
                onClick={() => setInvModalOpen(true)}
                className="px-3.5 py-2 rounded-lg bg-[#F28C28] text-white font-semibold cursor-pointer"
              >
                + Record Supplier Invoice (3-Way Match)
              </button>
            )}
          </div>
          {invoices.length === 0 ? (
            <ErpEmptyState
              title="No Supplier Invoices Recorded"
              description="Record supplier bills against Purchase Orders & GRNs to validate PO Ordered vs GRN Accepted vs Invoice Billed quantities and prices."
            />
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="p-3">Invoice #</th>
                    <th className="p-3">PO / GRN</th>
                    <th className="p-3">Supplier</th>
                    <th className="p-3">3-Way Match</th>
                    <th className="p-3">Approval</th>
                    <th className="p-3">Phase 12 Status</th>
                    <th className="p-3 text-right">Total</th>
                    <th className="p-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {invoices.map((inv) => (
                    <tr key={inv.id}>
                      <td className="p-3 font-mono font-bold text-[#142B4A]">
                        {String(inv.invoiceNumber)}
                      </td>
                      <td className="p-3 font-mono">
                        {String(inv.poNumber)} {inv.receiptNumber ? `/ ${inv.receiptNumber}` : ''}
                      </td>
                      <td className="p-3">{String(inv.supplierName)}</td>
                      <td className="p-3">
                        <ErpStatusBadge
                          status={
                            inv.matchingStatus === 'matched' ||
                            inv.matchingStatus === 'manual_override'
                              ? 'completed'
                              : 'urgent'
                          }
                          label={String(inv.matchingStatus)}
                        />
                        {inv.matchingNotes && (
                          <div className="text-[11px] text-slate-500 mt-0.5 max-w-xs">
                            {String(inv.matchingNotes)}
                          </div>
                        )}
                      </td>
                      <td className="p-3">
                        <ErpStatusBadge status={String(inv.approvalStatus)} />
                      </td>
                      <td className="p-3 text-slate-500">
                        {String(inv.accountingPostingStatus)}
                      </td>
                      <td className="p-3 text-right tabular-nums font-semibold">
                        {inv.totalAmount !== null ? formatBdt(inv.totalAmount) : '—'}
                      </td>
                      <td className="p-3">
                        {canApprove && inv.approvalStatus !== 'approved' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={async () => {
                              setBusy(true);
                              setError(null);
                              try {
                                await inventoryPurchaseApi.approveSupplierInvoice(Number(inv.id));
                                await loadActiveTab();
                                setNotice('Supplier invoice approved (ready for Phase 12 AP posting).');
                              } catch (err) {
                                setError(
                                  err instanceof Error ? err.message : 'Invoice approval failed.',
                                );
                              } finally {
                                setBusy(false);
                              }
                            }}
                            className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold cursor-pointer"
                          >
                            Approve
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB: RETURNS & CLAIMS */}
      {tab === 'returns' && (
        <div className="space-y-5 text-xs">
          <div className="flex justify-end">
            {canManage && (
              <button
                type="button"
                onClick={() => setRetModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Dispatch Purchase Return</span>
              </button>
            )}
          </div>
          {returnsData.returns.length === 0 && returnsData.adjustments.length === 0 ? (
            <ErpEmptyState
              title="No Purchase Returns or Vendor Claims"
              description="Damaged or rejected supplier goods returned to vendor are logged here with warehouse stock reversals."
            />
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="p-3">Return #</th>
                    <th className="p-3">PO #</th>
                    <th className="p-3">Supplier</th>
                    <th className="p-3">Warehouse</th>
                    <th className="p-3">Reason</th>
                    <th className="p-3">Status</th>
                    <th className="p-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {returnsData.returns.map((r) => (
                    <tr key={r.id}>
                      <td className="p-3 font-mono font-bold">{String(r.returnNumber)}</td>
                      <td className="p-3 font-mono">{String(r.poNumber)}</td>
                      <td className="p-3">{String(r.supplierName)}</td>
                      <td className="p-3">{String(r.warehouseCode || '—')}</td>
                      <td className="p-3">{String(r.reason)}</td>
                      <td className="p-3"><ErpStatusBadge status={String(r.status)} /></td>
                      <td className="p-3 text-right tabular-nums">
                        {r.totalReturnAmount !== null ? formatBdt(r.totalReturnAmount) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB: REPORTS */}
      {tab === 'reports' && reports && (
        <div className="grid lg:grid-cols-2 gap-6 text-xs">
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#142B4A]">
              {isBn ? 'সাপ্লায়ার অনুযায়ী ক্রয় ব্যয়' : 'Spend by Supplier'}
            </h3>
            {reports.spendBySupplier.length === 0 ? (
              <p className="text-slate-500">No supplier purchase orders recorded yet.</p>
            ) : (
              <table className="w-full text-left">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="p-2">Supplier</th>
                    <th className="p-2 text-right">POs</th>
                    <th className="p-2 text-right">Total Spend</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {reports.spendBySupplier.map((s) => (
                    <tr key={s.supplierId}>
                      <td className="p-2 font-semibold">{String(s.supplierName)}</td>
                      <td className="p-2 text-right tabular-nums">{s.poCount}</td>
                      <td className="p-2 text-right tabular-nums font-bold">
                        {reports.canViewCosts ? formatBdt(s.totalSpend) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#142B4A]">
              {isBn ? 'পিও বনাম প্রাপ্তি সারসংক্ষেপ' : 'PO Ordered vs Accepted Summary'}
            </h3>
            {reports.poReceivingSummary.length === 0 ? (
              <p className="text-slate-500">No PO receiving metrics available yet.</p>
            ) : (
              <table className="w-full text-left">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="p-2">PO #</th>
                    <th className="p-2 text-right">Ordered</th>
                    <th className="p-2 text-right">Accepted</th>
                    <th className="p-2 text-right">Rejected</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {reports.poReceivingSummary.map((r, i) => (
                    <tr key={i}>
                      <td className="p-2 font-mono">{String(r.poNumber)}</td>
                      <td className="p-2 text-right tabular-nums">{r.orderedQty}</td>
                      <td className="p-2 text-right tabular-nums text-emerald-700">{r.acceptedQty}</td>
                      <td className="p-2 text-right tabular-nums text-rose-700">{r.rejectedQty}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* MODAL: Create Requisition */}
      <ErpModal
        open={reqModalOpen}
        title="Create Purchase Requisition"
        onClose={() => setReqModalOpen(false)}
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError(null);
            try {
              await inventoryPurchaseApi.createRequisition({
                warehouseId: Number(reqForm.warehouseId),
                priority: reqForm.priority,
                neededByDate: reqForm.neededByDate || null,
                notes: reqForm.notes || null,
                submitImmediately: true,
                items: [
                  {
                    inventoryItemId: Number(reqForm.inventoryItemId),
                    requestedQty: Number(reqForm.requestedQty),
                    unitId: Number(reqForm.unitId),
                    estimatedUnitPrice:
                      reqForm.estimatedUnitPrice !== '' ? Number(reqForm.estimatedUnitPrice) : null,
                  },
                ],
              });
              setReqModalOpen(false);
              setTab('requisitions');
              await loadActiveTab();
              setNotice('Purchase requisition created and submitted for approval.');
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Failed to create requisition.');
            } finally {
              setBusy(false);
            }
          }}
          className="space-y-3 text-xs"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Warehouse *</label>
              <select
                required
                value={reqForm.warehouseId}
                onChange={(e) => setReqForm({ ...reqForm, warehouseId: e.target.value })}
                className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white"
              >
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.code} · {w.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Priority</label>
              <select
                value={reqForm.priority}
                onChange={(e) => setReqForm({ ...reqForm, priority: e.target.value })}
                className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white"
              >
                <option value="normal">Normal</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block font-semibold mb-1">Inventory Item *</label>
            <select
              required
              value={reqForm.inventoryItemId}
              onChange={(e) => setReqForm({ ...reqForm, inventoryItemId: e.target.value })}
              className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white"
            >
              <option value="">Select item...</option>
              {inventoryItems.map((it) => (
                <option key={it.id} value={it.id}>
                  {it.sku} · {it.nameEn}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold mb-1">Quantity *</label>
              <input
                type="number"
                step="0.01"
                required
                value={reqForm.requestedQty}
                onChange={(e) => setReqForm({ ...reqForm, requestedQty: e.target.value })}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Unit *</label>
              <select
                required
                value={reqForm.unitId}
                onChange={(e) => setReqForm({ ...reqForm, unitId: e.target.value })}
                className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white"
              >
                {units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.unitCode}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Est. Unit Price</label>
              <input
                type="number"
                step="0.01"
                value={reqForm.estimatedUnitPrice}
                onChange={(e) => setReqForm({ ...reqForm, estimatedUnitPrice: e.target.value })}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setReqModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer"
            >
              Submit Requisition
            </button>
          </div>
        </form>
      </ErpModal>

      {/* MODAL: Create Supplier Quotation */}
      <ErpModal
        open={quoteModalOpen}
        title="Record Supplier Quotation"
        onClose={() => setQuoteModalOpen(false)}
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError(null);
            try {
              await inventoryPurchaseApi.createQuotation({
                supplierId: Number(quoteForm.supplierId),
                supplierQuoteRef: quoteForm.supplierQuoteRef || null,
                quoteDate: quoteForm.quoteDate,
                validUntil: quoteForm.validUntil || null,
                leadTimeDays: quoteForm.leadTimeDays ? Number(quoteForm.leadTimeDays) : null,
                freightAmount: Number(quoteForm.freightAmount || 0),
                items: [
                  {
                    inventoryItemId: Number(quoteForm.inventoryItemId),
                    unitId: Number(quoteForm.unitId),
                    quantity: Number(quoteForm.quantity),
                    unitPrice: Number(quoteForm.unitPrice),
                    taxRatePercent: Number(quoteForm.taxRatePercent || 0),
                  },
                ],
              });
              setQuoteModalOpen(false);
              await loadActiveTab();
              setNotice('Supplier quotation recorded.');
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Failed to create quotation.');
            } finally {
              setBusy(false);
            }
          }}
          className="space-y-3 text-xs"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Supplier *</label>
              <select
                required
                value={quoteForm.supplierId}
                onChange={(e) => setQuoteForm({ ...quoteForm, supplierId: e.target.value })}
                className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white"
              >
                <option value="">Select supplier...</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Inventory Item *</label>
              <select
                required
                value={quoteForm.inventoryItemId}
                onChange={(e) => setQuoteForm({ ...quoteForm, inventoryItemId: e.target.value })}
                className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white"
              >
                <option value="">Select item...</option>
                {inventoryItems.map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.sku} · {it.nameEn}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Unit *</label>
              <select
                required
                value={quoteForm.unitId}
                onChange={(e) => setQuoteForm({ ...quoteForm, unitId: e.target.value })}
                className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white"
              >
                {units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.unitCode} ({u.baseMultiplier})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Qty *</label>
              <input
                type="number"
                step="0.01"
                required
                value={quoteForm.quantity}
                onChange={(e) => setQuoteForm({ ...quoteForm, quantity: e.target.value })}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Unit Price (BDT) *</label>
              <input
                type="number"
                step="0.01"
                required
                value={quoteForm.unitPrice}
                onChange={(e) => setQuoteForm({ ...quoteForm, unitPrice: e.target.value })}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Freight Add-on (BDT)</label>
              <input
                type="number"
                step="0.01"
                value={quoteForm.freightAmount}
                onChange={(e) => setQuoteForm({ ...quoteForm, freightAmount: e.target.value })}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setQuoteModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer"
            >
              Save Quotation
            </button>
          </div>
        </form>
      </ErpModal>

      {/* MODAL: Create Purchase Order */}
      <ErpModal
        open={poModalOpen}
        title="Create Purchase Order (Dual-Control Workflow)"
        onClose={() => setPoModalOpen(false)}
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError(null);
            try {
              const res = await inventoryPurchaseApi.createPurchaseOrder({
                supplierId: Number(poForm.supplierId),
                warehouseId: Number(poForm.warehouseId),
                requisitionId: poForm.requisitionId ? Number(poForm.requisitionId) : null,
                productionJobId: poForm.productionJobId ? Number(poForm.productionJobId) : null,
                isOutsourcedService:
                  poForm.isOutsourcedService || poForm.itemType === 'outsourced_production',
                orderDate: poForm.orderDate,
                expectedDate: poForm.expectedDate || null,
                freightAmount: Number(poForm.freightAmount || 0),
                paymentTerms: poForm.paymentTerms || null,
                notes: poForm.notes || null,
                submitForApproval: true,
                items: [
                  {
                    itemType: poForm.itemType,
                    inventoryItemId:
                      poForm.itemType === 'inventory_item' && poForm.inventoryItemId
                        ? Number(poForm.inventoryItemId)
                        : null,
                    descriptionSnapshot: poForm.descriptionSnapshot || null,
                    purchaseUnitId:
                      poForm.itemType === 'inventory_item' && poForm.purchaseUnitId
                        ? Number(poForm.purchaseUnitId)
                        : null,
                    orderedQuantity: Number(poForm.orderedQuantity),
                    unitPrice: Number(poForm.unitPrice),
                    taxRatePercent: Number(poForm.taxRatePercent || 0),
                    productionJobId: poForm.productionJobId ? Number(poForm.productionJobId) : null,
                  },
                ],
              });
              setPoModalOpen(false);
              setTab('orders');
              setPoDetail(res);
              await loadActiveTab();
              setNotice('Purchase Order created and queued for dual-control approval.');
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Failed to create PO.');
            } finally {
              setBusy(false);
            }
          }}
          className="space-y-3 text-xs"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Supplier *</label>
              <select
                required
                value={poForm.supplierId}
                onChange={(e) => setPoForm({ ...poForm, supplierId: e.target.value })}
                className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white"
              >
                <option value="">Select supplier...</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.supplierCode} · {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Deliver To Warehouse *</label>
              <select
                required
                value={poForm.warehouseId}
                onChange={(e) => setPoForm({ ...poForm, warehouseId: e.target.value })}
                className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white"
              >
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.code} · {w.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Line Type *</label>
              <select
                value={poForm.itemType}
                onChange={(e) =>
                  setPoForm({
                    ...poForm,
                    itemType: e.target.value as
                      | 'inventory_item'
                      | 'non_stock_service'
                      | 'outsourced_production',
                  })
                }
                className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white"
              >
                <option value="inventory_item">Inventory Stock Item</option>
                <option value="outsourced_production">Outsourced Printing / Binding Job</option>
                <option value="non_stock_service">Non-Stock Service / Maintenance</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Expected Delivery Date</label>
              <input
                type="date"
                value={poForm.expectedDate}
                onChange={(e) => setPoForm({ ...poForm, expectedDate: e.target.value })}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300"
              />
            </div>
          </div>

          {poForm.itemType === 'inventory_item' ? (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Inventory Item *</label>
                <select
                  required
                  value={poForm.inventoryItemId}
                  onChange={(e) => setPoForm({ ...poForm, inventoryItemId: e.target.value })}
                  className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white"
                >
                  <option value="">Select item...</option>
                  {inventoryItems.map((it) => (
                    <option key={it.id} value={it.id}>
                      {it.sku} · {it.nameEn}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Purchase Unit *</label>
                <select
                  required
                  value={poForm.purchaseUnitId}
                  onChange={(e) => setPoForm({ ...poForm, purchaseUnitId: e.target.value })}
                  className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white"
                >
                  {units.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.unitCode} (×{u.baseMultiplier})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Service / Outsourced Job Description *</label>
                <input
                  required
                  value={poForm.descriptionSnapshot}
                  onChange={(e) => setPoForm({ ...poForm, descriptionSnapshot: e.target.value })}
                  placeholder="e.g. UV Spot Lamination & Die-Cutting"
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Production Job ID (Optional)</label>
                <input
                  type="number"
                  value={poForm.productionJobId}
                  onChange={(e) => setPoForm({ ...poForm, productionJobId: e.target.value })}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold mb-1">Ordered Qty *</label>
              <input
                type="number"
                step="0.01"
                required
                value={poForm.orderedQuantity}
                onChange={(e) => setPoForm({ ...poForm, orderedQuantity: e.target.value })}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Unit Price (BDT) *</label>
              <input
                type="number"
                step="0.01"
                required
                value={poForm.unitPrice}
                onChange={(e) => setPoForm({ ...poForm, unitPrice: e.target.value })}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Freight (BDT)</label>
              <input
                type="number"
                step="0.01"
                value={poForm.freightAmount}
                onChange={(e) => setPoForm({ ...poForm, freightAmount: e.target.value })}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setPoModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer"
            >
              Submit PO
            </button>
          </div>
        </form>
      </ErpModal>

      {/* MODAL: Receive GRN + Incoming QC + Landed Cost */}
      <ErpModal
        open={grnModalOpen}
        title={`Goods Receipt & Incoming QC — ${grnPoDetail?.po?.poNumber || ''}`}
        onClose={() => setGrnModalOpen(false)}
        maxWidth="max-w-3xl"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError(null);
            try {
              const res = await inventoryPurchaseApi.createGoodsReceipt({
                purchaseOrderId: Number(grnHeader.purchaseOrderId),
                warehouseId: Number(grnHeader.warehouseId),
                supplierDeliveryRef: grnHeader.supplierDeliveryRef || null,
                overReceiptReason: grnHeader.overReceiptReason || null,
                notes: grnHeader.notes || null,
                landedCosts:
                  grnHeader.landedFreight && Number(grnHeader.landedFreight) > 0
                    ? [
                        {
                          costType: 'freight',
                          allocationMethod: grnHeader.allocationMethod,
                          amount: Number(grnHeader.landedFreight),
                        },
                      ]
                    : undefined,
                lines: grnLines.map((l) => ({
                  purchaseOrderItemId: l.purchaseOrderItemId,
                  receivedQty: Number(l.receivedQty),
                  acceptedQty: Number(l.acceptedQty),
                  rejectedQty: Number(l.rejectedQty || 0),
                  quarantinedQty: Number(l.quarantinedQty || 0),
                  batchNumber: l.batchNumber || null,
                  gsmVerified: l.gsmVerified,
                  dimensionVerified: l.dimensionVerified,
                  moistureVisualOk: l.moistureVisualOk,
                  inspectionNotes: l.inspectionNotes || null,
                })),
              });
              setGrnModalOpen(false);
              setNotice(`GRN ${res.receiptNumber} posted and usable stock updated.`);
              await openPoDetail(Number(grnHeader.purchaseOrderId));
              await loadActiveTab();
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Failed to post GRN.');
            } finally {
              setBusy(false);
            }
          }}
          className="space-y-4 text-xs"
        >
          <div className="grid sm:grid-cols-3 gap-3">
            <input
              placeholder="Challan / Delivery Ref"
              value={grnHeader.supplierDeliveryRef}
              onChange={(e) =>
                setGrnHeader({ ...grnHeader, supplierDeliveryRef: e.target.value })
              }
              className="h-9 px-2.5 rounded-lg border border-slate-300"
            />
            <input
              type="number"
              step="0.01"
              placeholder="Landed Freight Cost (BDT)"
              value={grnHeader.landedFreight}
              onChange={(e) => setGrnHeader({ ...grnHeader, landedFreight: e.target.value })}
              className="h-9 px-2.5 rounded-lg border border-slate-300"
            />
            <select
              value={grnHeader.allocationMethod}
              onChange={(e) => setGrnHeader({ ...grnHeader, allocationMethod: e.target.value })}
              className="h-9 px-2 rounded-lg border border-slate-300 bg-white"
            >
              <option value="by_value">Allocate Landed Cost by Value</option>
              <option value="by_quantity">Allocate Landed Cost by Qty</option>
            </select>
          </div>

          <div className="space-y-3">
            {grnLines.map((l, idx) => (
              <div key={l.purchaseOrderItemId} className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                <div className="font-bold text-[#142B4A]">
                  {l.label} (Remaining PO Qty: {l.orderedRemaining})
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  <div>
                    <label className="text-[11px] text-slate-500">Received *</label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={l.receivedQty}
                      onChange={(e) => {
                        const copy = [...grnLines];
                        copy[idx].receivedQty = e.target.value;
                        setGrnLines(copy);
                      }}
                      className="w-full h-8 px-2 rounded border border-slate-300 bg-white"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-500">Accepted *</label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={l.acceptedQty}
                      onChange={(e) => {
                        const copy = [...grnLines];
                        copy[idx].acceptedQty = e.target.value;
                        setGrnLines(copy);
                      }}
                      className="w-full h-8 px-2 rounded border border-slate-300 bg-white"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-500">Rejected</label>
                    <input
                      type="number"
                      step="0.01"
                      value={l.rejectedQty}
                      onChange={(e) => {
                        const copy = [...grnLines];
                        copy[idx].rejectedQty = e.target.value;
                        setGrnLines(copy);
                      }}
                      className="w-full h-8 px-2 rounded border border-slate-300 bg-white"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-500">Quarantined</label>
                    <input
                      type="number"
                      step="0.01"
                      value={l.quarantinedQty}
                      onChange={(e) => {
                        const copy = [...grnLines];
                        copy[idx].quarantinedQty = e.target.value;
                        setGrnLines(copy);
                      }}
                      className="w-full h-8 px-2 rounded border border-slate-300 bg-white"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-500">Batch #</label>
                    <input
                      value={l.batchNumber}
                      onChange={(e) => {
                        const copy = [...grnLines];
                        copy[idx].batchNumber = e.target.value;
                        setGrnLines(copy);
                      }}
                      className="w-full h-8 px-2 rounded border border-slate-300 bg-white"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-4 text-[11px] pt-1">
                  <label className="inline-flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={l.gsmVerified}
                      onChange={(e) => {
                        const copy = [...grnLines];
                        copy[idx].gsmVerified = e.target.checked;
                        setGrnLines(copy);
                      }}
                    />
                    GSM Verified
                  </label>
                  <label className="inline-flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={l.dimensionVerified}
                      onChange={(e) => {
                        const copy = [...grnLines];
                        copy[idx].dimensionVerified = e.target.checked;
                        setGrnLines(copy);
                      }}
                    />
                    Dimension Verified
                  </label>
                  <label className="inline-flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={l.moistureVisualOk}
                      onChange={(e) => {
                        const copy = [...grnLines];
                        copy[idx].moistureVisualOk = e.target.checked;
                        setGrnLines(copy);
                      }}
                    />
                    Moisture / Visual OK
                  </label>
                </div>
              </div>
            ))}
          </div>

          <input
            placeholder="Over-receipt override reason (if exceeding PO tolerance)"
            value={grnHeader.overReceiptReason}
            onChange={(e) => setGrnHeader({ ...grnHeader, overReceiptReason: e.target.value })}
            className="w-full h-9 px-2.5 rounded-lg border border-slate-300"
          />

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setGrnModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || grnLines.length === 0}
              className="px-4 py-2 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer"
            >
              Post GRN & Update Stock
            </button>
          </div>
        </form>
      </ErpModal>

      {/* MODAL: Create Supplier Invoice (3-Way Match) */}
      <ErpModal
        open={invModalOpen}
        title="Record Supplier Invoice (3-Way PO-GRN-Invoice Match)"
        onClose={() => setInvModalOpen(false)}
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError(null);
            try {
              const res = await inventoryPurchaseApi.createSupplierInvoice({
                invoiceNumber: invForm.invoiceNumber.trim(),
                purchaseOrderId: Number(invForm.purchaseOrderId),
                invoiceDate: invForm.invoiceDate,
                dueDate: invForm.dueDate || null,
                allowManualOverride: invForm.allowManualOverride,
                items: [
                  {
                    purchaseOrderItemId: invForm.purchaseOrderItemId
                      ? Number(invForm.purchaseOrderItemId)
                      : null,
                    inventoryItemId: invForm.inventoryItemId
                      ? Number(invForm.inventoryItemId)
                      : null,
                    description: invForm.description.trim() || 'Invoiced line',
                    billedQuantity: Number(invForm.billedQuantity),
                    unitPrice: Number(invForm.unitPrice),
                    taxAmount: Number(invForm.taxAmount || 0),
                  },
                ],
              });
              setInvModalOpen(false);
              setNotice(
                `Invoice recorded (3-way match status: ${res.matching?.overallStatus || 'evaluated'}).`,
              );
              await loadActiveTab();
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Failed to record invoice.');
            } finally {
              setBusy(false);
            }
          }}
          className="space-y-3 text-xs"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Supplier Invoice # *</label>
              <input
                required
                value={invForm.invoiceNumber}
                onChange={(e) => setInvForm({ ...invForm, invoiceNumber: e.target.value })}
                placeholder="BILL-2026-001"
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Purchase Order *</label>
              <select
                required
                value={invForm.purchaseOrderId}
                onChange={async (e) => {
                  const poId = e.target.value;
                  setInvForm((p) => ({ ...p, purchaseOrderId: poId }));
                  if (poId) {
                    const detail = await inventoryPurchaseApi
                      .getPurchaseOrderDetail(Number(poId))
                      .catch(() => null);
                    const first = detail?.items?.[0];
                    if (first) {
                      setInvForm((p) => ({
                        ...p,
                        purchaseOrderId: poId,
                        purchaseOrderItemId: String(first.id),
                        inventoryItemId: first.inventoryItemId
                          ? String(first.inventoryItemId)
                          : '',
                        description: String(first.description),
                        billedQuantity: String(first.acceptedQuantity || first.orderedQuantity),
                        unitPrice:
                          first.unitPrice !== null ? String(first.unitPrice) : p.unitPrice,
                      }));
                    }
                  }
                }}
                className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white"
              >
                <option value="">Select PO...</option>
                {orders.map((po) => (
                  <option key={po.id} value={po.id}>
                    {po.poNumber} · {po.supplierName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Billed Quantity *</label>
              <input
                type="number"
                step="0.01"
                required
                value={invForm.billedQuantity}
                onChange={(e) => setInvForm({ ...invForm, billedQuantity: e.target.value })}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Invoiced Unit Price *</label>
              <input
                type="number"
                step="0.01"
                required
                value={invForm.unitPrice}
                onChange={(e) => setInvForm({ ...invForm, unitPrice: e.target.value })}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300"
              />
            </div>
          </div>
          <input
            required
            placeholder="Line Description *"
            value={invForm.description}
            onChange={(e) => setInvForm({ ...invForm, description: e.target.value })}
            className="w-full h-9 px-2.5 rounded-lg border border-slate-300"
          />
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={invForm.allowManualOverride}
              onChange={(e) =>
                setInvForm({ ...invForm, allowManualOverride: e.target.checked })
              }
            />
            <span>Allow manual variance override (logs explicit discrepancy flag)</span>
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setInvModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer"
            >
              Match & Record Invoice
            </button>
          </div>
        </form>
      </ErpModal>

      {/* MODAL: Purchase Return */}
      <ErpModal
        open={retModalOpen}
        title="Dispatch Purchase Return to Supplier"
        onClose={() => setRetModalOpen(false)}
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError(null);
            try {
              const res = await inventoryPurchaseApi.createPurchaseReturn({
                purchaseOrderId: Number(retForm.purchaseOrderId),
                warehouseId: Number(retForm.warehouseId),
                reason: retForm.reason.trim(),
                items: [
                  {
                    inventoryItemId: Number(retForm.inventoryItemId),
                    quantityReturned: Number(retForm.quantityReturned),
                    disposition: retForm.disposition,
                  },
                ],
              });
              setRetModalOpen(false);
              setNotice(`Return ${res.returnNumber} dispatched and stock reversed.`);
              await loadActiveTab();
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Return failed.');
            } finally {
              setBusy(false);
            }
          }}
          className="space-y-3 text-xs"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Purchase Order *</label>
              <select
                required
                value={retForm.purchaseOrderId}
                onChange={(e) => setRetForm({ ...retForm, purchaseOrderId: e.target.value })}
                className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white"
              >
                <option value="">Select PO...</option>
                {orders.map((po) => (
                  <option key={po.id} value={po.id}>
                    {po.poNumber} · {po.supplierName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Warehouse *</label>
              <select
                required
                value={retForm.warehouseId}
                onChange={(e) => setRetForm({ ...retForm, warehouseId: e.target.value })}
                className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white"
              >
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.code} · {w.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Item *</label>
              <select
                required
                value={retForm.inventoryItemId}
                onChange={(e) => setRetForm({ ...retForm, inventoryItemId: e.target.value })}
                className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white"
              >
                <option value="">Select item...</option>
                {inventoryItems.map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.sku} · {it.nameEn}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Quantity Returned *</label>
              <input
                type="number"
                step="0.01"
                required
                value={retForm.quantityReturned}
                onChange={(e) => setRetForm({ ...retForm, quantityReturned: e.target.value })}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300"
              />
            </div>
          </div>
          <select
            value={retForm.disposition}
            onChange={(e) => setRetForm({ ...retForm, disposition: e.target.value })}
            className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white"
          >
            <option value="return_from_usable">Return from Usable Warehouse Stock</option>
            <option value="return_from_quarantine">Return from Quarantine Hold</option>
          </select>
          <input
            required
            placeholder="Return reason (e.g. Damaged edges / Wrong GSM) *"
            value={retForm.reason}
            onChange={(e) => setRetForm({ ...retForm, reason: e.target.value })}
            className="w-full h-9 px-2.5 rounded-lg border border-slate-300"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRetModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer"
            >
              Dispatch Return
            </button>
          </div>
        </form>
      </ErpModal>

      <PrintableDocumentModal
        open={Boolean(printHtml)}
        title={printTitle}
        htmlContent={printHtml || ''}
        onClose={() => setPrintHtml(null)}
      />
    </div>
  );
}
