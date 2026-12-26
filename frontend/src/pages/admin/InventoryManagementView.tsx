import React, { useCallback, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  AlertTriangle,
  Boxes,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileSpreadsheet,
  Layers,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Settings2,
  ShieldAlert,
  Truck,
  Upload,
  Wrench,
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
  InventoryCategoriesUnitsPayload,
  InventoryItemDetailPayload,
  InventoryItemSummary,
  InventoryOverviewPayload,
  WarehouseSummary,
} from '../../types/erp';
import { InventoryItemDrawer } from './inventory/InventoryItemDrawer';

type InvTab =
  | 'overview'
  | 'items'
  | 'categories_units'
  | 'opening_ledger'
  | 'production'
  | 'transfers_adjustments'
  | 'counts_quarantine'
  | 'reports';

const VALID_TABS: InvTab[] = [
  'overview',
  'items',
  'categories_units',
  'opening_ledger',
  'production',
  'transfers_adjustments',
  'counts_quarantine',
  'reports',
];

const EMPTY_ITEM_FORM = {
  sku: '',
  inventoryCategoryId: '',
  unitId: '',
  purchaseUnitId: '',
  issueUnitId: '',
  itemClassification: 'raw_material',
  nameEn: '',
  nameBn: '',
  brand: '',
  barcode: '',
  preferredWarehouseId: '',
  reorderLevel: '0',
  minStockLevel: '0',
  safetyStock: '0',
  reorderQuantity: '0',
  trackBatches: false,
  trackExpiry: false,
  requiresQc: false,
  paperTypeId: '',
  gsm: '',
  dimensionsText: '',
  sheetSizeLabel: '',
  finishType: '',
  paperColor: '',
  sheetsPerReam: '',
  rollWidth: '',
  rollLength: '',
  compatibleTechnology: '',
  compatibleMachineId: '',
  internalNotes: '',
};

export function InventoryManagementView() {
  const { language } = useLanguage();
  const isBn = language === 'bn';
  const { search } = useLocation();
  const { hasAnyPermission } = useAuth();

  const canCreate = hasAnyPermission('inventory.create', 'inventory.manage');
  const canUpdate = hasAnyPermission('inventory.update', 'inventory.manage');
  const canDelete = hasAnyPermission('inventory.delete', 'inventory.manage');
  const canApprove = hasAnyPermission('inventory.approve', 'inventory.manage');
  const canOpening = hasAnyPermission('inventory.opening_stock', 'inventory.create', 'inventory.manage');
  const canAdjust = hasAnyPermission('inventory.adjust', 'inventory.manage');
  const canTransfer = hasAnyPermission('inventory.transfer', 'inventory.manage');
  const canIssue = hasAnyPermission('inventory.issue_material', 'inventory.manage');
  const canImportExport = hasAnyPermission('inventory.import_export', 'inventory.manage');

  const [tab, setTab] = useState<InvTab>(() => {
    const p = new URLSearchParams(search).get('tab') as InvTab | null;
    return p && VALID_TABS.includes(p) ? p : 'overview';
  });

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [overview, setOverview] = useState<InventoryOverviewPayload | null>(null);
  const [catUnits, setCatUnits] = useState<InventoryCategoriesUnitsPayload | null>(null);
  const [warehouses, setWarehouses] = useState<WarehouseSummary[]>([]);
  const [items, setItems] = useState<InventoryItemSummary[]>([]);
  const [selectedItem, setSelectedItem] = useState<InventoryItemDetailPayload | null>(null);

  // Filters
  const [q, setQ] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [stockFilter, setStockFilter] = useState('all');
  const [includeArchived, setIncludeArchived] = useState(false);

  // Modals & Forms
  const [policyModalOpen, setPolicyModalOpen] = useState(false);
  const [policyMethod, setPolicyMethod] = useState<'weighted_average' | 'fifo'>('weighted_average');
  const [allowNegStock, setAllowNegStock] = useState(false);
  const [overTolerance, setOverTolerance] = useState('5');

  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItemId, setEditingItemId] = useState<number | null>(null);
  const [itemForm, setItemForm] = useState(EMPTY_ITEM_FORM);

  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importResult, setImportResult] = useState<{
    totalRows: number;
    createdCount: number;
    failedCount: number;
    errors: Array<{ row: number; error: string }>;
  } | null>(null);

  const [printOpen, setPrintOpen] = useState(false);
  const [printHtml, setPrintHtml] = useState<string | null>(null);
  const [printLoading, setPrintLoading] = useState(false);

  // Sub-module operational state
  const [catForm, setCatForm] = useState({ code: '', nameEn: '', nameBn: '' });
  const [unitForm, setUnitForm] = useState({
    unitCode: '',
    nameEn: '',
    nameBn: '',
    symbol: '',
    dimensionCategory: 'count',
    baseReferenceUnitCode: '',
    baseMultiplier: '1',
  });
  const [convForm, setConvForm] = useState({
    inventoryItemId: '',
    fromUnitId: '',
    toUnitId: '',
    conversionFactor: '500',
  });

  const [openingStocks, setOpeningStocks] = useState<Array<Record<string, any>>>([]);
  const [movements, setMovements] = useState<Array<Record<string, any>>>([]);
  const [openStockForm, setOpenStockForm] = useState({
    warehouseId: '',
    inventoryItemId: '',
    unitId: '',
    quantity: '',
    unitCost: '',
    batchNumber: '',
    entryDate: new Date().toISOString().slice(0, 10),
    notes: '',
  });

  const [prodQueue, setProdQueue] = useState<{
    pendingRequests: Array<Record<string, any>>;
    requirements: Array<Record<string, any>>;
    activeReservations: Array<Record<string, any>>;
  } | null>(null);
  const [issueForm, setIssueForm] = useState({
    jobCardId: '',
    warehouseId: '',
    inventoryItemId: '',
    materialRequirementId: '',
    quantity: '',
    notes: '',
  });
  const [returnForm, setReturnForm] = useState({
    jobCardId: '',
    warehouseId: '',
    inventoryItemId: '',
    materialRequirementId: '',
    quantity: '',
    conditionStatus: 'usable',
    notes: '',
  });
  const [fgrForm, setFgrForm] = useState({
    productionJobId: '',
    jobCardId: '',
    warehouseId: '',
    inventoryItemId: '',
    quantityReceived: '',
    notes: '',
  });

  const [transfers, setTransfers] = useState<Array<Record<string, any>>>([]);
  const [adjustments, setAdjustments] = useState<Array<Record<string, any>>>([]);
  const [transferForm, setTransferForm] = useState({
    sourceWarehouseId: '',
    destinationWarehouseId: '',
    inventoryItemId: '',
    requestedQty: '',
    notes: '',
  });
  const [adjForm, setAdjForm] = useState({
    warehouseId: '',
    inventoryItemId: '',
    adjustmentType: 'negative',
    quantityAdjusted: '',
    reason: '',
  });

  const [stockCounts, setStockCounts] = useState<Array<Record<string, any>>>([]);
  const [quarantines, setQuarantines] = useState<Array<Record<string, any>>>([]);
  const [countForm, setCountForm] = useState({ warehouseId: '', countType: 'cycle', notes: '' });
  const [reports, setReports] = useState<Record<string, any> | null>(null);

  const loadBase = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ov, cu, whRes, itemRes] = await Promise.all([
        inventoryPurchaseApi.getInventoryOverview(),
        inventoryPurchaseApi.getCategoriesAndUnits(),
        inventoryPurchaseApi.listWarehouses().catch(() => ({ items: [] })),
        inventoryPurchaseApi.listItems({
          q: q || undefined,
          categoryId: catFilter ? Number(catFilter) : undefined,
          stockStatus: stockFilter,
          includeArchived,
          limit: 100,
        }),
      ]);
      setOverview(ov);
      setCatUnits(cu);
      setWarehouses(whRes.items ?? []);
      setItems(itemRes.items);

      if (ov.policy.valuationMethod === 'fifo' || ov.policy.valuationMethod === 'weighted_average') {
        setPolicyMethod(ov.policy.valuationMethod);
      }
      setAllowNegStock(ov.policy.allowNegativeStock);
      setOverTolerance(String(ov.policy.grnOverReceiptTolerancePercent));

      setItemForm((prev) => ({
        ...prev,
        inventoryCategoryId: prev.inventoryCategoryId || String(cu.categories[0]?.id ?? ''),
        unitId: prev.unitId || String(cu.units[0]?.id ?? ''),
      }));
      const defWh = String(whRes.items?.[0]?.id ?? '');
      if (defWh) {
        setOpenStockForm((p) => ({ ...p, warehouseId: p.warehouseId || defWh }));
        setIssueForm((p) => ({ ...p, warehouseId: p.warehouseId || defWh }));
        setReturnForm((p) => ({ ...p, warehouseId: p.warehouseId || defWh }));
        setFgrForm((p) => ({ ...p, warehouseId: p.warehouseId || defWh }));
        setAdjForm((p) => ({ ...p, warehouseId: p.warehouseId || defWh }));
        setCountForm((p) => ({ ...p, warehouseId: p.warehouseId || defWh }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load inventory data.');
    } finally {
      setLoading(false);
    }
  }, [q, catFilter, stockFilter, includeArchived]);

  useEffect(() => {
    void loadBase();
  }, [loadBase]);

  useEffect(() => {
    if (tab === 'opening_ledger') {
      Promise.all([
        inventoryPurchaseApi.listOpeningStocks().catch(() => ({ items: [] })),
        inventoryPurchaseApi.listMovements({ limit: 50 }).catch(() => ({ items: [] })),
      ]).then(([os, mv]) => {
        setOpeningStocks(os.items);
        setMovements(mv.items);
      });
    } else if (tab === 'production') {
      inventoryPurchaseApi
        .listProductionMaterialQueue()
        .then(setProdQueue)
        .catch(() => undefined);
    } else if (tab === 'transfers_adjustments') {
      Promise.all([
        inventoryPurchaseApi.listTransfers().catch(() => ({ items: [] })),
        inventoryPurchaseApi.listAdjustments().catch(() => ({ items: [] })),
      ]).then(([tr, ad]) => {
        setTransfers(tr.items);
        setAdjustments(ad.items);
      });
    } else if (tab === 'counts_quarantine') {
      Promise.all([
        inventoryPurchaseApi.listStockCounts().catch(() => ({ items: [] })),
        inventoryPurchaseApi.listQuarantine().catch(() => ({ items: [] })),
      ]).then(([sc, qr]) => {
        setStockCounts(sc.items);
        setQuarantines(qr.items);
      });
    } else if (tab === 'reports') {
      inventoryPurchaseApi
        .getInventoryReports()
        .then(setReports)
        .catch(() => undefined);
    }
  }, [tab]);

  const openItemDetail = async (id: number) => {
    setBusy(true);
    setError(null);
    try {
      const detail = await inventoryPurchaseApi.getItemDetail(id);
      setSelectedItem(detail);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load item details.');
    } finally {
      setBusy(false);
    }
  };

  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const next = await inventoryPurchaseApi.updateInventoryPolicy({
        valuationMethod: policyMethod,
        allowNegativeStock: allowNegStock,
        grnOverReceiptTolerancePercent: Number(overTolerance || 0),
      });
      setOverview(next);
      setPolicyModalOpen(false);
      setNotice(isBn ? 'ভ্যালুয়েশন নীতি সংরক্ষিত হয়েছে।' : 'Inventory valuation policy updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update policy.');
    } finally {
      setBusy(false);
    }
  };

  const startCreateItem = () => {
    setEditingItemId(null);
    setItemForm({
      ...EMPTY_ITEM_FORM,
      inventoryCategoryId: String(catUnits?.categories[0]?.id ?? ''),
      unitId: String(catUnits?.units[0]?.id ?? ''),
    });
    setItemModalOpen(true);
  };

  const startEditSelectedItem = () => {
    if (!selectedItem) return;
    const it = selectedItem.item;
    setEditingItemId(it.id);
    setItemForm({
      sku: String(it.sku || ''),
      inventoryCategoryId: String(it.inventoryCategoryId || ''),
      unitId: String(it.unitId || ''),
      purchaseUnitId: it.purchaseUnitId ? String(it.purchaseUnitId) : '',
      issueUnitId: it.issueUnitId ? String(it.issueUnitId) : '',
      itemClassification: String(it.itemClassification || 'raw_material'),
      nameEn: String(it.nameEn || ''),
      nameBn: String(it.nameBn || ''),
      brand: String(it.brand || ''),
      barcode: String(it.barcode || ''),
      preferredWarehouseId: it.preferredWarehouseId ? String(it.preferredWarehouseId) : '',
      reorderLevel: String(it.reorderLevel ?? 0),
      minStockLevel: String(it.minStockLevel ?? 0),
      safetyStock: String(it.safetyStock ?? 0),
      reorderQuantity: String(it.reorderQuantity ?? 0),
      trackBatches: Boolean(it.trackBatches),
      trackExpiry: Boolean(it.trackExpiry),
      requiresQc: Boolean(it.requiresQc),
      paperTypeId: it.paperTypeId ? String(it.paperTypeId) : '',
      gsm: it.gsm ? String(it.gsm) : '',
      dimensionsText: String(it.dimensionsText || ''),
      sheetSizeLabel: String(it.sheetSizeLabel || ''),
      finishType: String(it.finishType || ''),
      paperColor: String(it.paperColor || ''),
      sheetsPerReam: it.sheetsPerReam ? String(it.sheetsPerReam) : '',
      rollWidth: it.rollWidth ? String(it.rollWidth) : '',
      rollLength: it.rollLength ? String(it.rollLength) : '',
      compatibleTechnology: String(it.compatibleTechnology || ''),
      compatibleMachineId: it.compatibleMachineId ? String(it.compatibleMachineId) : '',
      internalNotes: String(it.internalNotes || ''),
    });
    setItemModalOpen(true);
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const payload = {
        sku: itemForm.sku.trim(),
        inventoryCategoryId: Number(itemForm.inventoryCategoryId),
        unitId: Number(itemForm.unitId),
        purchaseUnitId: itemForm.purchaseUnitId ? Number(itemForm.purchaseUnitId) : null,
        issueUnitId: itemForm.issueUnitId ? Number(itemForm.issueUnitId) : null,
        itemClassification: itemForm.itemClassification,
        nameEn: itemForm.nameEn.trim(),
        nameBn: itemForm.nameBn.trim() || itemForm.nameEn.trim(),
        brand: itemForm.brand.trim() || null,
        barcode: itemForm.barcode.trim() || null,
        preferredWarehouseId: itemForm.preferredWarehouseId ? Number(itemForm.preferredWarehouseId) : null,
        reorderLevel: Number(itemForm.reorderLevel || 0),
        minStockLevel: Number(itemForm.minStockLevel || 0),
        safetyStock: Number(itemForm.safetyStock || 0),
        reorderQuantity: Number(itemForm.reorderQuantity || 0),
        trackBatches: itemForm.trackBatches,
        trackExpiry: itemForm.trackExpiry,
        requiresQc: itemForm.requiresQc,
        paperTypeId: itemForm.paperTypeId ? Number(itemForm.paperTypeId) : null,
        gsm: itemForm.gsm ? Number(itemForm.gsm) : null,
        dimensionsText: itemForm.dimensionsText.trim() || null,
        sheetSizeLabel: itemForm.sheetSizeLabel.trim() || null,
        finishType: itemForm.finishType.trim() || null,
        paperColor: itemForm.paperColor.trim() || null,
        sheetsPerReam: itemForm.sheetsPerReam ? Number(itemForm.sheetsPerReam) : null,
        rollWidth: itemForm.rollWidth ? Number(itemForm.rollWidth) : null,
        rollLength: itemForm.rollLength ? Number(itemForm.rollLength) : null,
        compatibleTechnology: itemForm.compatibleTechnology.trim() || null,
        compatibleMachineId: itemForm.compatibleMachineId ? Number(itemForm.compatibleMachineId) : null,
        internalNotes: itemForm.internalNotes.trim() || null,
      };
      if (editingItemId) {
        const updated = await inventoryPurchaseApi.updateItem(editingItemId, payload);
        if (selectedItem?.item.id === editingItemId) setSelectedItem(updated);
        setNotice(isBn ? 'আইটেম হালনাগাদ হয়েছে।' : 'Inventory item updated.');
      } else {
        await inventoryPurchaseApi.createItem(payload);
        setNotice(isBn ? 'নতুন আইটেম তৈরি হয়েছে।' : 'Inventory item created.');
      }
      setItemModalOpen(false);
      await loadBase();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save inventory item.');
    } finally {
      setBusy(false);
    }
  };

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importFile) return;
    setBusy(true);
    setError(null);
    try {
      const res = await inventoryPurchaseApi.importItemsFile(importFile);
      setImportResult(res);
      await loadBase();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setBusy(false);
    }
  };

  const handlePrintSummary = async () => {
    setPrintOpen(true);
    setPrintLoading(true);
    setPrintHtml(null);
    try {
      const html = await inventoryPurchaseApi.fetchPrintableStockSummaryHtml();
      setPrintHtml(html);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load printable summary.');
      setPrintOpen(false);
    } finally {
      setPrintLoading(false);
    }
  };

  if (selectedItem) {
    return (
      <>
        <InventoryItemDrawer
          detail={selectedItem}
          canUpdate={canUpdate}
          canDelete={canDelete}
          canViewCosts={selectedItem.canViewCosts}
          onBack={() => setSelectedItem(null)}
          onEdit={startEditSelectedItem}
          onRefresh={() => openItemDetail(selectedItem.item.id)}
        />
        <ErpModal
          open={itemModalOpen}
          title={isBn ? 'আইটেম সম্পাদনা' : 'Edit Inventory Item'}
          onClose={() => setItemModalOpen(false)}
          maxWidth="max-w-3xl"
        >
          <form onSubmit={(e) => void handleSaveItem(e)} className="space-y-3 text-xs">
            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">SKU *</label>
                <input
                  required
                  value={itemForm.sku}
                  onChange={(e) => setItemForm({ ...itemForm, sku: e.target.value })}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Name (EN) *</label>
                <input
                  required
                  value={itemForm.nameEn}
                  onChange={(e) => setItemForm({ ...itemForm, nameEn: e.target.value })}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">নাম (বাংলা) *</label>
                <input
                  required
                  value={itemForm.nameBn}
                  onChange={(e) => setItemForm({ ...itemForm, nameBn: e.target.value })}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setItemModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </form>
        </ErpModal>
      </>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white rounded-xl border border-slate-200 p-5">
        <div>
          <h2 className="text-xl font-bold text-[#142B4A]">
            {isBn ? 'ইনভেন্টরি ও স্টক ব্যবস্থাপনা' : 'Inventory & Warehouse Stock Control'}
          </h2>
          <p className="text-xs text-slate-500">
            {isBn
              ? 'কাগজ, কালি, প্লেট ও প্রিন্টিং উপকরণের অপরিবর্তনীয় স্টক লেজার, প্রোডাকশন ইস্যু ও ব্যাচ ট্র্যাকিং।'
              : 'Immutable stock ledger, multi-unit conversions, production material allocation, and batch/expiry control.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setPolicyModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:border-[#F28C28] text-xs font-semibold text-[#142B4A] cursor-pointer"
          >
            <Settings2 className="w-3.5 h-3.5 text-[#F28C28]" />
            <span>
              {isBn ? 'নীতি:' : 'Policy:'} {overview?.policy?.valuationMethod || 'unconfigured'}
            </span>
          </button>
          {canCreate && (
            <button
              type="button"
              onClick={startCreateItem}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#F28C28] hover:bg-[#D97718] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{isBn ? 'নতুন আইটেম' : 'New Inventory Item'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadBase()}
            className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 cursor-pointer"
            aria-label="Refresh inventory"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Unconfigured Valuation Warning */}
      {overview?.policy?.valuationMethod === 'unconfigured' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-50 border border-amber-300 px-4 py-3 text-xs text-amber-900">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              {isBn
                ? 'ইনভেন্টরি ভ্যালুয়েশন মেথড এখনো নির্ধারিত নয় (unconfigured)। সঠিক মোট মূল্যায়ন হিসাব করতে Weighted Average বা FIFO নির্বাচন করুন।'
                : 'Inventory valuation method is currently UNCONFIGURED. Monetary valuation totals remain withheld until leadership selects Weighted Average or FIFO.'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setPolicyModalOpen(true)}
            className="px-3 py-1 rounded-lg bg-amber-700 text-white font-semibold cursor-pointer"
          >
            {isBn ? 'নীতি নির্ধারণ করুন' : 'Configure Policy'}
          </button>
        </div>
      )}

      {notice && (
        <div className="flex items-center gap-2 rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs text-emerald-800">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="rounded-lg bg-rose-50 border border-rose-200 px-4 py-3 text-xs text-rose-800">
          {error}
        </div>
      )}

      {/* Module Sub-Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-3 text-xs">
        {(
          [
            { key: 'overview', en: 'Overview', bn: 'ওভারভিউ', icon: Boxes },
            { key: 'items', en: `Items (${items.length})`, bn: `আইটেম (${items.length})`, icon: Layers },
            { key: 'categories_units', en: 'Categories & Units', bn: 'ক্যাটাগরি ও একক', icon: Settings2 },
            { key: 'opening_ledger', en: 'Opening Stock & Ledger', bn: 'ওপেনিং স্টক ও লেজার', icon: FileSpreadsheet },
            { key: 'production', en: 'Production Allocation', bn: 'প্রোডাকশন ইস্যু', icon: Wrench },
            { key: 'transfers_adjustments', en: 'Transfers & Adjustments', bn: 'ট্রান্সফার ও সমন্বয়', icon: Truck },
            { key: 'counts_quarantine', en: 'Counts & Quarantine', bn: 'স্টক কাউন্ট ও কোয়ারেন্টিন', icon: ClipboardCheck },
            { key: 'reports', en: 'Reports', bn: 'রিপোর্ট', icon: Printer },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg font-semibold cursor-pointer transition-colors ${
                tab === t.key
                  ? 'bg-[#142B4A] text-white'
                  : 'bg-white border border-slate-200 text-[#142B4A] hover:border-[#F28C28]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 text-[#F28C28]" />
              <span>{isBn ? t.bn : t.en}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW */}
      {tab === 'overview' && overview && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiMetricCard
              label={isBn ? 'সক্রিয় আইটেম' : 'Active Inventory SKUs'}
              value={overview.kpis.activeItems}
              sublabel={`Total: ${overview.kpis.totalItems} · Raw Materials: ${overview.kpis.rawMaterialsCount}`}
              icon={Boxes}
              onClick={() => setTab('items')}
            />
            <KpiMetricCard
              label={isBn ? 'কম স্টক সতর্কতা' : 'Low Stock Alerts'}
              value={overview.kpis.lowStockCount}
              sublabel={`Quarantined Qty: ${overview.kpis.totalQuarantinedQty} · Expiring: ${overview.kpis.expiringBatchesCount}`}
              icon={AlertTriangle}
            />
            <KpiMetricCard
              label={isBn ? 'প্রোডাকশন অনুরোধ' : 'Production Material Requests'}
              value={overview.kpis.pendingProductionMaterialRequests}
              sublabel={`Reserved Qty: ${overview.kpis.totalReservedQty} · In Transit: ${overview.kpis.totalInTransitQty}`}
              icon={Wrench}
              onClick={() => setTab('production')}
            />
            <KpiMetricCard
              label={isBn ? 'মোট স্টক মূল্যায়ন' : 'Stock Valuation'}
              value={
                overview.canViewCosts && overview.kpis.totalStockValuationBdt !== null
                  ? formatBdt(overview.kpis.totalStockValuationBdt)
                  : '—'
              }
              sublabel={`Policy: ${overview.policy.valuationMethod} · Pending Adj: ${overview.kpis.pendingAdjustments}`}
              icon={ShieldAlert}
            />
          </div>

          <div className="grid lg:grid-cols-2 gap-6 text-xs">
            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#142B4A]">
                {isBn ? 'রিঅর্ডার ও কম স্টক তালিকা' : 'Items At / Below Reorder Threshold'}
              </h3>
              {overview.lowStockItems.length === 0 ? (
                <ErpEmptyState
                  title={isBn ? 'কোনো কম স্টক সতর্কতা নেই' : 'No Low-Stock Alerts'}
                  description="All active items with configured reorder thresholds currently have healthy stock."
                />
              ) : (
                <table className="w-full text-left">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="p-2">SKU / Name</th>
                      <th className="p-2">Usable</th>
                      <th className="p-2">Reorder At</th>
                      <th className="p-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {overview.lowStockItems.map((it) => (
                      <tr key={it.id} className="hover:bg-slate-50 cursor-pointer" onClick={() => void openItemDetail(it.id)}>
                        <td className="p-2 font-semibold text-[#142B4A]">
                          {it.sku} · {isBn ? it.nameBn : it.nameEn}
                        </td>
                        <td className="p-2 font-bold text-rose-700">{it.usableAvailable} {it.unitCode}</td>
                        <td className="p-2">{it.reorderLevel}</td>
                        <td className="p-2"><ErpStatusBadge status={it.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#142B4A]">
                {isBn ? 'সাম্প্রতিক স্টক লেজার মুভমেন্ট' : 'Recent Immutable Stock Movements'}
              </h3>
              {overview.recentMovements.length === 0 ? (
                <ErpEmptyState
                  title={isBn ? 'এখনো কোনো স্টক মুভমেন্ট নেই' : 'No Stock Movements Yet'}
                  description="Stock ledger entries appear here after approved Opening Stock, GRN receipt, or material issues."
                />
              ) : (
                <table className="w-full text-left">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="p-2">Movement #</th>
                      <th className="p-2">Item</th>
                      <th className="p-2">Type</th>
                      <th className="p-2">Delta</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {overview.recentMovements.map((m) => (
                      <tr key={m.id}>
                        <td className="p-2 font-mono">{m.movementNumber}</td>
                        <td className="p-2">{m.sku} · {m.warehouseCode}</td>
                        <td className="p-2">{m.movementTypeKey}</td>
                        <td className={`p-2 font-bold ${m.direction === 'in' ? 'text-emerald-700' : 'text-rose-700'}`}>
                          {m.direction === 'in' ? '+' : '-'}{m.quantityDelta} {m.unitCode}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ITEMS DIRECTORY */}
      {tab === 'items' && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative min-w-[200px] flex-1 max-w-xs">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="search"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder={isBn ? 'SKU, নাম বা বারকোড খুঁজুন...' : 'Search SKU, name, barcode...'}
                  className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-300"
                />
              </div>
              <select
                value={catFilter}
                onChange={(e) => setCatFilter(e.target.value)}
                className="h-9 px-2.5 rounded-lg border border-slate-300 bg-white"
              >
                <option value="">All Categories</option>
                {(catUnits?.categories ?? []).map((c) => (
                  <option key={c.id} value={c.id}>{isBn ? c.nameBn : c.nameEn}</option>
                ))}
              </select>
              <select
                value={stockFilter}
                onChange={(e) => setStockFilter(e.target.value)}
                className="h-9 px-2.5 rounded-lg border border-slate-300 bg-white"
              >
                <option value="all">All Stock Status</option>
                <option value="healthy">Healthy Stock</option>
                <option value="low_stock">Low Stock</option>
                <option value="out_of_stock">Out of Stock</option>
              </select>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeArchived}
                  onChange={(e) => setIncludeArchived(e.target.checked)}
                />
                <span>Archived</span>
              </label>
            </div>

            {canImportExport && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setImportResult(null);
                    setImportModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold text-[#142B4A] cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-[#F28C28]" />
                  <span>Import CSV/XLSX</span>
                </button>
                <a
                  href={inventoryPurchaseApi.getItemsExportUrl('csv')}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold text-[#142B4A]"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>CSV</span>
                </a>
                <a
                  href={inventoryPurchaseApi.getItemsExportUrl('xlsx')}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold text-[#142B4A]"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>XLSX</span>
                </a>
              </div>
            )}
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden text-xs">
            {items.length === 0 ? (
              <div className="p-6">
                <ErpEmptyState
                  title={isBn ? 'কোনো ইনভেন্টরি আইটেম পাওয়া যায়নি' : 'No Inventory Items Recorded'}
                  description="Create real paper stocks, inks, plates, finishing consumables, or import via CSV/XLSX. Zero dummy items are seeded."
                  action={
                    canCreate ? (
                      <button
                        type="button"
                        onClick={startCreateItem}
                        className="px-4 py-2 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer"
                      >
                        {isBn ? 'প্রথম আইটেম যোগ করুন' : 'Create First Inventory Item'}
                      </button>
                    ) : undefined
                  }
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="p-3">SKU / Code</th>
                      <th className="p-3">Item Name</th>
                      <th className="p-3">Category / Class</th>
                      <th className="p-3">On Hand</th>
                      <th className="p-3">Reserved</th>
                      <th className="p-3">Available</th>
                      {overview?.canViewCosts && <th className="p-3">Avg Cost</th>}
                      <th className="p-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {items.map((it) => (
                      <tr
                        key={it.id}
                        onClick={() => void openItemDetail(it.id)}
                        className="hover:bg-slate-50 cursor-pointer"
                      >
                        <td className="p-3 font-mono">
                          <div className="font-bold text-[#142B4A]">{it.sku}</div>
                          <div className="text-[11px] text-slate-500">{it.itemCode}</div>
                        </td>
                        <td className="p-3">
                          <div className="font-semibold text-[#142B4A]">{isBn ? it.nameBn : it.nameEn}</div>
                          <div className="text-[11px] text-slate-500">
                            {it.gsm ? `${it.gsm} GSM ` : ''}{it.dimensionsText || ''}
                          </div>
                        </td>
                        <td className="p-3">
                          <div>{isBn ? it.categoryNameBn : it.categoryNameEn}</div>
                          <div className="text-[11px] text-slate-500 capitalize">
                            {it.itemClassification.replace(/_/g, ' ')}
                          </div>
                        </td>
                        <td className="p-3">{it.stock.onHand} {it.unitCode}</td>
                        <td className="p-3">{it.stock.reserved}</td>
                        <td className="p-3 font-bold text-emerald-700">{it.stock.available}</td>
                        {overview?.canViewCosts && <td className="p-3">{formatBdt(it.averageUnitCost)}</td>}
                        <td className="p-3"><ErpStatusBadge status={it.reorderStatus} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: CATEGORIES & UNITS */}
      {tab === 'categories_units' && catUnits && (
        <div className="grid lg:grid-cols-3 gap-6 text-xs">
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#142B4A]">Inventory Categories ({catUnits.categories.length})</h3>
            {canCreate && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await inventoryPurchaseApi.createCategory(catForm);
                    setCatForm({ code: '', nameEn: '', nameBn: '' });
                    await loadBase();
                    setNotice('Inventory category created.');
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Failed to create category.');
                  }
                }}
                className="space-y-2 p-3 rounded-lg bg-slate-50 border border-slate-200"
              >
                <input
                  required
                  placeholder="Code (e.g. LAM_FILM)"
                  value={catForm.code}
                  onChange={(e) => setCatForm({ ...catForm, code: e.target.value })}
                  className="w-full h-8 px-2 rounded border border-slate-300 bg-white"
                />
                <input
                  required
                  placeholder="Name (EN)"
                  value={catForm.nameEn}
                  onChange={(e) => setCatForm({ ...catForm, nameEn: e.target.value })}
                  className="w-full h-8 px-2 rounded border border-slate-300 bg-white"
                />
                <input
                  required
                  placeholder="নাম (বাংলা)"
                  value={catForm.nameBn}
                  onChange={(e) => setCatForm({ ...catForm, nameBn: e.target.value })}
                  className="w-full h-8 px-2 rounded border border-slate-300 bg-white"
                />
                <button type="submit" className="w-full py-1.5 rounded bg-[#142B4A] text-white font-semibold cursor-pointer">
                  Add Category
                </button>
              </form>
            )}
            <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
              {catUnits.categories.map((c) => (
                <div key={c.id} className="py-2 flex justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[#142B4A]">{isBn ? c.nameBn : c.nameEn}</div>
                    <div className="font-mono text-[11px] text-slate-500">{c.code}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#142B4A]">Measurement Units ({catUnits.units.length})</h3>
            {canCreate && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await inventoryPurchaseApi.createUnit({
                      ...unitForm,
                      baseMultiplier: Number(unitForm.baseMultiplier || 1),
                      baseReferenceUnitCode: unitForm.baseReferenceUnitCode || null,
                    });
                    setUnitForm({
                      unitCode: '',
                      nameEn: '',
                      nameBn: '',
                      symbol: '',
                      dimensionCategory: 'count',
                      baseReferenceUnitCode: '',
                      baseMultiplier: '1',
                    });
                    await loadBase();
                    setNotice('Measurement unit created.');
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Failed to create unit.');
                  }
                }}
                className="space-y-2 p-3 rounded-lg bg-slate-50 border border-slate-200"
              >
                <div className="grid grid-cols-2 gap-2">
                  <input required placeholder="Code (e.g. packet)" value={unitForm.unitCode} onChange={(e) => setUnitForm({ ...unitForm, unitCode: e.target.value })} className="h-8 px-2 rounded border border-slate-300 bg-white" />
                  <input required placeholder="Symbol" value={unitForm.symbol} onChange={(e) => setUnitForm({ ...unitForm, symbol: e.target.value })} className="h-8 px-2 rounded border border-slate-300 bg-white" />
                  <input required placeholder="Name EN" value={unitForm.nameEn} onChange={(e) => setUnitForm({ ...unitForm, nameEn: e.target.value })} className="h-8 px-2 rounded border border-slate-300 bg-white" />
                  <input required placeholder="Name BN" value={unitForm.nameBn} onChange={(e) => setUnitForm({ ...unitForm, nameBn: e.target.value })} className="h-8 px-2 rounded border border-slate-300 bg-white" />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <select value={unitForm.dimensionCategory} onChange={(e) => setUnitForm({ ...unitForm, dimensionCategory: e.target.value })} className="h-8 px-2 rounded border border-slate-300 bg-white">
                    <option value="count">Count</option>
                    <option value="weight">Weight</option>
                    <option value="volume">Volume</option>
                    <option value="length">Length</option>
                    <option value="area">Area</option>
                    <option value="pack">Pack</option>
                  </select>
                  <input placeholder="Ref Code" value={unitForm.baseReferenceUnitCode} onChange={(e) => setUnitForm({ ...unitForm, baseReferenceUnitCode: e.target.value })} className="h-8 px-2 rounded border border-slate-300 bg-white" />
                  <input type="number" step="0.0001" placeholder="Multiplier" value={unitForm.baseMultiplier} onChange={(e) => setUnitForm({ ...unitForm, baseMultiplier: e.target.value })} className="h-8 px-2 rounded border border-slate-300 bg-white" />
                </div>
                <button type="submit" className="w-full py-1.5 rounded bg-[#142B4A] text-white font-semibold cursor-pointer">
                  Add Unit
                </button>
              </form>
            )}
            <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
              {catUnits.units.map((u) => (
                <div key={u.id} className="py-1.5 flex justify-between">
                  <span className="font-semibold text-[#142B4A]">{u.unitCode} ({u.symbol})</span>
                  <span className="text-slate-500">{u.dimensionCategory} · x{u.baseMultiplier}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#142B4A]">Unit Conversions ({catUnits.conversions.length})</h3>
            {canUpdate && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await inventoryPurchaseApi.createUnitConversion({
                      inventoryItemId: convForm.inventoryItemId ? Number(convForm.inventoryItemId) : null,
                      fromUnitId: Number(convForm.fromUnitId),
                      toUnitId: Number(convForm.toUnitId),
                      conversionFactor: Number(convForm.conversionFactor),
                    });
                    await loadBase();
                    setNotice('Unit conversion rule added.');
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Failed to save conversion.');
                  }
                }}
                className="space-y-2 p-3 rounded-lg bg-slate-50 border border-slate-200"
              >
                <select value={convForm.inventoryItemId} onChange={(e) => setConvForm({ ...convForm, inventoryItemId: e.target.value })} className="w-full h-8 px-2 rounded border border-slate-300 bg-white">
                  <option value="">Global Conversion (All SKUs)</option>
                  {items.map((it) => (
                    <option key={it.id} value={it.id}>{it.sku} · {it.nameEn}</option>
                  ))}
                </select>
                <div className="grid grid-cols-3 gap-2">
                  <select required value={convForm.fromUnitId} onChange={(e) => setConvForm({ ...convForm, fromUnitId: e.target.value })} className="h-8 px-1.5 rounded border border-slate-300 bg-white">
                    <option value="">From...</option>
                    {catUnits.units.map((u) => <option key={u.id} value={u.id}>{u.unitCode}</option>)}
                  </select>
                  <select required value={convForm.toUnitId} onChange={(e) => setConvForm({ ...convForm, toUnitId: e.target.value })} className="h-8 px-1.5 rounded border border-slate-300 bg-white">
                    <option value="">To...</option>
                    {catUnits.units.map((u) => <option key={u.id} value={u.id}>{u.unitCode}</option>)}
                  </select>
                  <input required type="number" step="0.0001" value={convForm.conversionFactor} onChange={(e) => setConvForm({ ...convForm, conversionFactor: e.target.value })} className="h-8 px-2 rounded border border-slate-300 bg-white" />
                </div>
                <button type="submit" className="w-full py-1.5 rounded bg-[#142B4A] text-white font-semibold cursor-pointer">
                  Save Conversion
                </button>
              </form>
            )}
            <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
              {catUnits.conversions.map((c) => (
                <div key={c.id} className="py-1.5 flex justify-between">
                  <span className="font-mono">1 {c.fromUnitCode} = {c.conversionFactor} {c.toUnitCode}</span>
                  <span className="text-slate-500">{c.itemSku || 'Global'}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: OPENING STOCK & IMMUTABLE LEDGER */}
      {tab === 'opening_ledger' && (
        <div className="grid lg:grid-cols-12 gap-6 text-xs">
          <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            <h3 className="text-sm font-bold text-[#142B4A]">Opening Stock Entry & Approval Queue</h3>
            {canOpening && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await inventoryPurchaseApi.createOpeningStock({
                      warehouseId: Number(openStockForm.warehouseId),
                      entryDate: openStockForm.entryDate,
                      notes: openStockForm.notes || null,
                      submitImmediately: true,
                      items: [
                        {
                          inventoryItemId: Number(openStockForm.inventoryItemId),
                          unitId: Number(openStockForm.unitId || items.find((x) => x.id === Number(openStockForm.inventoryItemId))?.unitId),
                          quantity: Number(openStockForm.quantity),
                          unitCost: Number(openStockForm.unitCost),
                          batchNumber: openStockForm.batchNumber || null,
                        },
                      ],
                    });
                    const res = await inventoryPurchaseApi.listOpeningStocks();
                    setOpeningStocks(res.items);
                    setNotice('Opening stock submitted for approval.');
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Failed to create opening stock.');
                  }
                }}
                className="space-y-2.5 p-3.5 rounded-lg bg-slate-50 border border-slate-200"
              >
                <div className="grid grid-cols-2 gap-2">
                  <select required value={openStockForm.warehouseId} onChange={(e) => setOpenStockForm({ ...openStockForm, warehouseId: e.target.value })} className="h-8 px-2 rounded border border-slate-300 bg-white">
                    <option value="">Warehouse...</option>
                    {warehouses.map((w) => <option key={w.id} value={w.id}>{w.code} · {w.name}</option>)}
                  </select>
                  <input type="date" required value={openStockForm.entryDate} onChange={(e) => setOpenStockForm({ ...openStockForm, entryDate: e.target.value })} className="h-8 px-2 rounded border border-slate-300 bg-white" />
                </div>
                <select
                  required
                  value={openStockForm.inventoryItemId}
                  onChange={(e) => {
                    const it = items.find((x) => x.id === Number(e.target.value));
                    setOpenStockForm({
                      ...openStockForm,
                      inventoryItemId: e.target.value,
                      unitId: it ? String(it.unitId) : openStockForm.unitId,
                    });
                  }}
                  className="w-full h-8 px-2 rounded border border-slate-300 bg-white"
                >
                  <option value="">Select Inventory Item...</option>
                  {items.map((it) => <option key={it.id} value={it.id}>{it.sku} · {it.nameEn}</option>)}
                </select>
                <div className="grid grid-cols-3 gap-2">
                  <input required type="number" step="0.01" min="0.01" placeholder="Quantity" value={openStockForm.quantity} onChange={(e) => setOpenStockForm({ ...openStockForm, quantity: e.target.value })} className="h-8 px-2 rounded border border-slate-300 bg-white" />
                  <input required type="number" step="0.01" min="0" placeholder="Unit Cost (৳)" value={openStockForm.unitCost} onChange={(e) => setOpenStockForm({ ...openStockForm, unitCost: e.target.value })} className="h-8 px-2 rounded border border-slate-300 bg-white" />
                  <input placeholder="Batch #" value={openStockForm.batchNumber} onChange={(e) => setOpenStockForm({ ...openStockForm, batchNumber: e.target.value })} className="h-8 px-2 rounded border border-slate-300 bg-white" />
                </div>
                <button type="submit" className="w-full py-2 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer">
                  Submit Opening Stock
                </button>
              </form>
            )}

            <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
              {openingStocks.length === 0 ? (
                <p className="text-slate-500">No opening stock batches created yet.</p>
              ) : (
                openingStocks.map((os) => (
                  <div key={os.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-mono font-bold text-[#142B4A]">{os.documentNumber} · {os.warehouseCode}</div>
                      <div className="text-slate-500">{os.entryDate} · Status: {os.status}</div>
                    </div>
                    {canApprove && os.status === 'pending_approval' && (
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            await inventoryPurchaseApi.approveOpeningStock(os.id);
                            const [oRes, mRes] = await Promise.all([
                              inventoryPurchaseApi.listOpeningStocks(),
                              inventoryPurchaseApi.listMovements({ limit: 50 }),
                            ]);
                            setOpeningStocks(oRes.items);
                            setMovements(mRes.items);
                            await loadBase();
                            setNotice(`Approved ${os.documentNumber} into Stock Ledger.`);
                          }}
                          className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold cursor-pointer"
                        >
                          Approve
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#142B4A]">Stock Movements Ledger ({movements.length})</h3>
            {movements.length === 0 ? (
              <ErpEmptyState
                title="Stock Ledger Empty"
                description="Every approved stock receipt, production issue, adjustment, transfer, or return writes an immutable row here."
              />
            ) : (
              <div className="overflow-x-auto max-h-[460px]">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="p-2">Movement #</th>
                      <th className="p-2">Item</th>
                      <th className="p-2">Warehouse</th>
                      <th className="p-2">Type</th>
                      <th className="p-2">Delta</th>
                      <th className="p-2">Balance After</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {movements.map((m) => (
                      <tr key={m.id}>
                        <td className="p-2 font-mono">{m.movementNumber}</td>
                        <td className="p-2">{m.sku} · {m.itemNameEn}</td>
                        <td className="p-2">{m.warehouseCode}</td>
                        <td className="p-2">{m.movementTypeKey}</td>
                        <td className={`p-2 font-bold ${m.direction === 'in' ? 'text-emerald-700' : 'text-rose-700'}`}>
                          {m.direction === 'in' ? '+' : '-'}{m.quantityDelta} {m.unitCode}
                        </td>
                        <td className="p-2">{m.balanceAfter}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: PRODUCTION MATERIAL ALLOCATION & ISSUE */}
      {tab === 'production' && (
        <div className="space-y-6 text-xs">
          <div className="grid lg:grid-cols-3 gap-4">
            {canIssue && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await inventoryPurchaseApi.issueMaterials({
                      jobCardId: Number(issueForm.jobCardId),
                      warehouseId: Number(issueForm.warehouseId),
                      notes: issueForm.notes || null,
                      lines: [
                        {
                          inventoryItemId: Number(issueForm.inventoryItemId),
                          materialRequirementId: issueForm.materialRequirementId ? Number(issueForm.materialRequirementId) : null,
                          quantity: Number(issueForm.quantity),
                        },
                      ],
                    });
                    const qRes = await inventoryPurchaseApi.listProductionMaterialQueue();
                    setProdQueue(qRes);
                    await loadBase();
                    setNotice('Material issued and deducted from stock.');
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Material issue failed.');
                  }
                }}
                className="bg-white rounded-xl border border-slate-200 p-4 space-y-2.5"
              >
                <h3 className="text-sm font-bold text-[#142B4A]">Issue Material to Job Card</h3>
                <div className="grid grid-cols-2 gap-2">
                  <input required type="number" placeholder="Job Card ID *" value={issueForm.jobCardId} onChange={(e) => setIssueForm({ ...issueForm, jobCardId: e.target.value })} className="h-8 px-2 rounded border border-slate-300" />
                  <select required value={issueForm.warehouseId} onChange={(e) => setIssueForm({ ...issueForm, warehouseId: e.target.value })} className="h-8 px-2 rounded border border-slate-300 bg-white">
                    <option value="">Warehouse...</option>
                    {warehouses.map((w) => <option key={w.id} value={w.id}>{w.code}</option>)}
                  </select>
                </div>
                <select required value={issueForm.inventoryItemId} onChange={(e) => setIssueForm({ ...issueForm, inventoryItemId: e.target.value })} className="w-full h-8 px-2 rounded border border-slate-300 bg-white">
                  <option value="">Select Inventory Item...</option>
                  {items.map((it) => <option key={it.id} value={it.id}>{it.sku} · Avail: {it.stock.available}</option>)}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <input type="number" placeholder="Requirement ID" value={issueForm.materialRequirementId} onChange={(e) => setIssueForm({ ...issueForm, materialRequirementId: e.target.value })} className="h-8 px-2 rounded border border-slate-300" />
                  <input required type="number" step="0.01" placeholder="Qty *" value={issueForm.quantity} onChange={(e) => setIssueForm({ ...issueForm, quantity: e.target.value })} className="h-8 px-2 rounded border border-slate-300" />
                </div>
                <button type="submit" className="w-full py-2 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer">
                  Issue Stock
                </button>
              </form>
            )}

            {canIssue && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await inventoryPurchaseApi.returnMaterials({
                      jobCardId: Number(returnForm.jobCardId),
                      warehouseId: Number(returnForm.warehouseId),
                      conditionStatus: returnForm.conditionStatus,
                      notes: returnForm.notes || null,
                      lines: [
                        {
                          inventoryItemId: Number(returnForm.inventoryItemId),
                          materialRequirementId: returnForm.materialRequirementId ? Number(returnForm.materialRequirementId) : null,
                          quantity: Number(returnForm.quantity),
                        },
                      ],
                    });
                    const qRes = await inventoryPurchaseApi.listProductionMaterialQueue();
                    setProdQueue(qRes);
                    await loadBase();
                    setNotice('Production material return posted.');
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Material return failed.');
                  }
                }}
                className="bg-white rounded-xl border border-slate-200 p-4 space-y-2.5"
              >
                <h3 className="text-sm font-bold text-[#142B4A]">Return Unused Material</h3>
                <div className="grid grid-cols-2 gap-2">
                  <input required type="number" placeholder="Job Card ID *" value={returnForm.jobCardId} onChange={(e) => setReturnForm({ ...returnForm, jobCardId: e.target.value })} className="h-8 px-2 rounded border border-slate-300" />
                  <select required value={returnForm.warehouseId} onChange={(e) => setReturnForm({ ...returnForm, warehouseId: e.target.value })} className="h-8 px-2 rounded border border-slate-300 bg-white">
                    <option value="">Warehouse...</option>
                    {warehouses.map((w) => <option key={w.id} value={w.id}>{w.code}</option>)}
                  </select>
                </div>
                <select required value={returnForm.inventoryItemId} onChange={(e) => setReturnForm({ ...returnForm, inventoryItemId: e.target.value })} className="w-full h-8 px-2 rounded border border-slate-300 bg-white">
                  <option value="">Select Inventory Item...</option>
                  {items.map((it) => <option key={it.id} value={it.id}>{it.sku} · {it.nameEn}</option>)}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <input required type="number" step="0.01" placeholder="Return Qty *" value={returnForm.quantity} onChange={(e) => setReturnForm({ ...returnForm, quantity: e.target.value })} className="h-8 px-2 rounded border border-slate-300" />
                  <select value={returnForm.conditionStatus} onChange={(e) => setReturnForm({ ...returnForm, conditionStatus: e.target.value })} className="h-8 px-2 rounded border border-slate-300 bg-white">
                    <option value="usable">Usable (Restock)</option>
                    <option value="damaged">Damaged</option>
                    <option value="quarantined">Quarantined</option>
                  </select>
                </div>
                <button type="submit" className="w-full py-2 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer">
                  Post Return
                </button>
              </form>
            )}

            {canIssue && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await inventoryPurchaseApi.receiveFinishedGoods({
                      productionJobId: Number(fgrForm.productionJobId),
                      jobCardId: Number(fgrForm.jobCardId),
                      warehouseId: Number(fgrForm.warehouseId),
                      inventoryItemId: fgrForm.inventoryItemId ? Number(fgrForm.inventoryItemId) : null,
                      quantityReceived: Number(fgrForm.quantityReceived),
                      notes: fgrForm.notes || null,
                    });
                    await loadBase();
                    setNotice('Finished goods received into dispatch store.');
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Finished goods receipt failed.');
                  }
                }}
                className="bg-white rounded-xl border border-slate-200 p-4 space-y-2.5"
              >
                <h3 className="text-sm font-bold text-[#142B4A]">Receive Finished Goods</h3>
                <div className="grid grid-cols-2 gap-2">
                  <input required type="number" placeholder="Prod Job ID *" value={fgrForm.productionJobId} onChange={(e) => setFgrForm({ ...fgrForm, productionJobId: e.target.value })} className="h-8 px-2 rounded border border-slate-300" />
                  <input required type="number" placeholder="Job Card ID *" value={fgrForm.jobCardId} onChange={(e) => setFgrForm({ ...fgrForm, jobCardId: e.target.value })} className="h-8 px-2 rounded border border-slate-300" />
                </div>
                <select required value={fgrForm.warehouseId} onChange={(e) => setFgrForm({ ...fgrForm, warehouseId: e.target.value })} className="w-full h-8 px-2 rounded border border-slate-300 bg-white">
                  <option value="">Finished Goods Warehouse...</option>
                  {warehouses.map((w) => <option key={w.id} value={w.id}>{w.code} · {w.name}</option>)}
                </select>
                <input required type="number" step="0.01" placeholder="Quantity Completed *" value={fgrForm.quantityReceived} onChange={(e) => setFgrForm({ ...fgrForm, quantityReceived: e.target.value })} className="w-full h-8 px-2 rounded border border-slate-300" />
                <button type="submit" className="w-full py-2 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer">
                  Receive Finished Goods
                </button>
              </form>
            )}
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#142B4A]">
              Production Material Requests & Job Card Requirements ({prodQueue?.requirements.length ?? 0})
            </h3>
            {!prodQueue || (prodQueue.pendingRequests.length === 0 && prodQueue.requirements.length === 0) ? (
              <ErpEmptyState
                title="No Active Production Material Requirements"
                description="Material plans and Phase 10 material requests will appear here automatically when production job cards request stock."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="p-2">Job Card / Req ID</th>
                      <th className="p-2">Material</th>
                      <th className="p-2">Planned</th>
                      <th className="p-2">Reserved</th>
                      <th className="p-2">Issued</th>
                      <th className="p-2">Consumed / Wasted</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {prodQueue.requirements.map((r) => (
                      <tr key={r.id}>
                        <td className="p-2 font-mono">{r.job_card_number} · JC#{r.job_card_id} / Req#{r.id}</td>
                        <td className="p-2 font-semibold text-[#142B4A]">{r.material_name} {r.inventory_sku ? `(${r.inventory_sku})` : ''}</td>
                        <td className="p-2">{r.planned_quantity} {r.measurement_unit_code}</td>
                        <td className="p-2">{r.reserved_quantity ?? 0}</td>
                        <td className="p-2 font-bold text-[#142B4A]">{r.issued_quantity ?? 0}</td>
                        <td className="p-2">{r.consumed_quantity ?? 0} / {r.wasted_quantity ?? 0}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 6: TRANSFERS & ADJUSTMENTS */}
      {tab === 'transfers_adjustments' && (
        <div className="grid lg:grid-cols-2 gap-6 text-xs">
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            <h3 className="text-sm font-bold text-[#142B4A]">Inter-Warehouse Stock Transfers</h3>
            {canTransfer && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await inventoryPurchaseApi.createTransfer({
                      sourceWarehouseId: Number(transferForm.sourceWarehouseId),
                      destinationWarehouseId: Number(transferForm.destinationWarehouseId),
                      notes: transferForm.notes || null,
                      lines: [
                        {
                          inventoryItemId: Number(transferForm.inventoryItemId),
                          requestedQty: Number(transferForm.requestedQty),
                        },
                      ],
                    });
                    const tr = await inventoryPurchaseApi.listTransfers();
                    setTransfers(tr.items);
                    setNotice('Transfer created.');
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Transfer creation failed.');
                  }
                }}
                className="space-y-2 p-3 rounded-lg bg-slate-50 border border-slate-200"
              >
                <div className="grid grid-cols-2 gap-2">
                  <select required value={transferForm.sourceWarehouseId} onChange={(e) => setTransferForm({ ...transferForm, sourceWarehouseId: e.target.value })} className="h-8 px-2 rounded border border-slate-300 bg-white">
                    <option value="">Source Warehouse...</option>
                    {warehouses.map((w) => <option key={w.id} value={w.id}>{w.code} · {w.name}</option>)}
                  </select>
                  <select required value={transferForm.destinationWarehouseId} onChange={(e) => setTransferForm({ ...transferForm, destinationWarehouseId: e.target.value })} className="h-8 px-2 rounded border border-slate-300 bg-white">
                    <option value="">Dest Warehouse...</option>
                    {warehouses.map((w) => <option key={w.id} value={w.id}>{w.code} · {w.name}</option>)}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select required value={transferForm.inventoryItemId} onChange={(e) => setTransferForm({ ...transferForm, inventoryItemId: e.target.value })} className="h-8 px-2 rounded border border-slate-300 bg-white">
                    <option value="">Item...</option>
                    {items.map((it) => <option key={it.id} value={it.id}>{it.sku} · {it.nameEn}</option>)}
                  </select>
                  <input required type="number" step="0.01" placeholder="Qty" value={transferForm.requestedQty} onChange={(e) => setTransferForm({ ...transferForm, requestedQty: e.target.value })} className="h-8 px-2 rounded border border-slate-300 bg-white" />
                </div>
                <button type="submit" className="w-full py-1.5 rounded bg-[#142B4A] text-white font-semibold cursor-pointer">
                  Create Transfer
                </button>
              </form>
            )}
            <div className="divide-y divide-slate-100">
              {transfers.length === 0 ? (
                <p className="text-slate-500">No inter-warehouse transfers recorded.</p>
              ) : (
                transfers.map((tr) => (
                  <div key={tr.id} className="py-2 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-mono font-bold text-[#142B4A]">
                        {tr.transferNumber} ({tr.sourceCode} → {tr.destCode})
                      </div>
                      <div className="text-slate-500">Status: {tr.status}</div>
                    </div>
                    {canTransfer && tr.status === 'pending_approval' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await inventoryPurchaseApi.dispatchTransfer(tr.id);
                          const res = await inventoryPurchaseApi.listTransfers();
                          setTransfers(res.items);
                          setNotice(`Dispatched ${tr.transferNumber} into transit.`);
                        }}
                        className="px-2.5 py-1 rounded bg-[#F28C28] text-white font-semibold cursor-pointer"
                      >
                        Dispatch
                      </button>
                    )}
                    {canTransfer && tr.status === 'in_transit' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await inventoryPurchaseApi.receiveTransfer(tr.id, {
                            lines: (tr.lines || []).map((l: any) => ({
                              transferItemId: l.id,
                              receivedQty: l.requestedQty,
                            })),
                          });
                          const res = await inventoryPurchaseApi.listTransfers();
                          setTransfers(res.items);
                          await loadBase();
                          setNotice(`Received ${tr.transferNumber}.`);
                        }}
                        className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold cursor-pointer"
                      >
                        Receive
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            <h3 className="text-sm font-bold text-[#142B4A]">Stock Adjustments (Dual-Approval)</h3>
            {canAdjust && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await inventoryPurchaseApi.createAdjustment({
                      warehouseId: Number(adjForm.warehouseId),
                      inventoryItemId: Number(adjForm.inventoryItemId),
                      adjustmentType: adjForm.adjustmentType,
                      quantityAdjusted: Number(adjForm.quantityAdjusted),
                      reason: adjForm.reason.trim(),
                    });
                    const res = await inventoryPurchaseApi.listAdjustments();
                    setAdjustments(res.items);
                    setNotice('Adjustment request submitted for approval.');
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Adjustment failed.');
                  }
                }}
                className="space-y-2 p-3 rounded-lg bg-slate-50 border border-slate-200"
              >
                <div className="grid grid-cols-2 gap-2">
                  <select required value={adjForm.warehouseId} onChange={(e) => setAdjForm({ ...adjForm, warehouseId: e.target.value })} className="h-8 px-2 rounded border border-slate-300 bg-white">
                    <option value="">Warehouse...</option>
                    {warehouses.map((w) => <option key={w.id} value={w.id}>{w.code}</option>)}
                  </select>
                  <select required value={adjForm.inventoryItemId} onChange={(e) => setAdjForm({ ...adjForm, inventoryItemId: e.target.value })} className="h-8 px-2 rounded border border-slate-300 bg-white">
                    <option value="">Item...</option>
                    {items.map((it) => <option key={it.id} value={it.id}>{it.sku} · {it.nameEn}</option>)}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select value={adjForm.adjustmentType} onChange={(e) => setAdjForm({ ...adjForm, adjustmentType: e.target.value })} className="h-8 px-2 rounded border border-slate-300 bg-white">
                    <option value="positive">Positive Gain</option>
                    <option value="negative">Negative Write-off</option>
                    <option value="damage">Damaged Stock</option>
                    <option value="expiry_writeoff">Expired Write-off</option>
                    <option value="conversion_fix">Conversion Fix</option>
                  </select>
                  <input required type="number" step="0.01" min="0.01" placeholder="Quantity" value={adjForm.quantityAdjusted} onChange={(e) => setAdjForm({ ...adjForm, quantityAdjusted: e.target.value })} className="h-8 px-2 rounded border border-slate-300 bg-white" />
                </div>
                <input required placeholder="Mandatory reason (min 3 chars)" value={adjForm.reason} onChange={(e) => setAdjForm({ ...adjForm, reason: e.target.value })} className="w-full h-8 px-2 rounded border border-slate-300 bg-white" />
                <button type="submit" className="w-full py-1.5 rounded bg-[#142B4A] text-white font-semibold cursor-pointer">
                  Submit Adjustment
                </button>
              </form>
            )}
            <div className="divide-y divide-slate-100">
              {adjustments.length === 0 ? (
                <p className="text-slate-500">No stock adjustments recorded.</p>
              ) : (
                adjustments.map((a) => (
                  <div key={a.id} className="py-2 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-mono font-bold text-[#142B4A]">
                        {a.adjustmentNumber} · {a.sku} ({a.adjustmentType})
                      </div>
                      <div className="text-slate-500">Qty: {a.quantityAdjusted} · Status: {a.status}</div>
                    </div>
                    {canApprove && a.status === 'pending_approval' && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await inventoryPurchaseApi.approveAdjustment(a.id);
                            const res = await inventoryPurchaseApi.listAdjustments();
                            setAdjustments(res.items);
                            await loadBase();
                            setNotice(`Approved ${a.adjustmentNumber}.`);
                          } catch (err) {
                            setError(err instanceof Error ? err.message : 'Approval blocked.');
                          }
                        }}
                        className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold cursor-pointer"
                      >
                        Approve
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 7: PHYSICAL COUNTS & QUARANTINE */}
      {tab === 'counts_quarantine' && (
        <div className="grid lg:grid-cols-2 gap-6 text-xs">
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            <h3 className="text-sm font-bold text-[#142B4A]">Physical Stock Counts & Reconciliation</h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await inventoryPurchaseApi.createStockCount({
                    warehouseId: Number(countForm.warehouseId),
                    countType: countForm.countType,
                    blindCount: true,
                    notes: countForm.notes || null,
                  });
                  const res = await inventoryPurchaseApi.listStockCounts();
                  setStockCounts(res.items);
                  setNotice('Cycle stock count started.');
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Failed to start stock count.');
                }
              }}
              className="flex flex-wrap gap-2 p-3 rounded-lg bg-slate-50 border border-slate-200"
            >
              <select required value={countForm.warehouseId} onChange={(e) => setCountForm({ ...countForm, warehouseId: e.target.value })} className="h-8 px-2 rounded border border-slate-300 bg-white flex-1">
                <option value="">Warehouse...</option>
                {warehouses.map((w) => <option key={w.id} value={w.id}>{w.code} · {w.name}</option>)}
              </select>
              <select value={countForm.countType} onChange={(e) => setCountForm({ ...countForm, countType: e.target.value })} className="h-8 px-2 rounded border border-slate-300 bg-white">
                <option value="cycle">Cycle Count</option>
                <option value="full">Full Count</option>
                <option value="spot">Spot Check</option>
              </select>
              <button type="submit" className="h-8 px-3 rounded bg-[#142B4A] text-white font-semibold cursor-pointer">
                Start Count
              </button>
            </form>
            {stockCounts.length === 0 ? (
              <p className="text-slate-500">No physical stock counts initiated yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {stockCounts.map((sc) => (
                  <div key={sc.id} className="py-2 flex items-center justify-between">
                    <div>
                      <div className="font-mono font-bold text-[#142B4A]">{sc.countNumber} · {sc.warehouseCode}</div>
                      <div className="text-slate-500">{sc.countType} · Status: {sc.status}</div>
                    </div>
                    {canApprove && sc.status === 'pending_approval' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await inventoryPurchaseApi.approveStockCount(sc.id);
                          const res = await inventoryPurchaseApi.listStockCounts();
                          setStockCounts(res.items);
                          await loadBase();
                          setNotice(`Approved variance adjustment for ${sc.countNumber}.`);
                        }}
                        className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold cursor-pointer"
                      >
                        Approve Variance
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#142B4A]">QC Hold & Quarantine Records ({quarantines.length})</h3>
            {quarantines.length === 0 ? (
              <ErpEmptyState
                title="Quarantine Queue Empty"
                description="Rejected or quarantined material from GRN inspections or production returns appears here for disposition."
              />
            ) : (
              <div className="divide-y divide-slate-100">
                {quarantines.map((qr) => (
                  <div key={qr.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-mono font-bold text-[#142B4A]">{qr.quarantineNumber} · {qr.sku}</div>
                      <div className="text-slate-500">Remaining: {qr.remainingQuarantinedQty} · {qr.reason}</div>
                    </div>
                    {canApprove && qr.remainingQuarantinedQty > 0 && (
                      <button
                        type="button"
                        onClick={async () => {
                          await inventoryPurchaseApi.resolveQuarantine(qr.id, {
                            action: 'release_to_usable',
                            quantity: qr.remainingQuarantinedQty,
                            dispositionNotes: 'Cleared by QC inspector',
                          });
                          const res = await inventoryPurchaseApi.listQuarantine();
                          setQuarantines(res.items);
                          await loadBase();
                          setNotice(`Released ${qr.quarantineNumber} to usable stock.`);
                        }}
                        className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold cursor-pointer"
                      >
                        Release Usable
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 8: REPORTS & PRINTABLE SUMMARY */}
      {tab === 'reports' && (
        <div className="space-y-4 text-xs">
          <div className="bg-white rounded-xl border border-slate-200 p-5 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-[#142B4A]">Stock Valuation, Expiry & Consumption Reports</h3>
              <p className="text-slate-500">Live aggregations scoped by warehouse access and cost permissions.</p>
            </div>
            <button
              type="button"
              onClick={() => void handlePrintSummary()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Print Stock Summary</span>
            </button>
          </div>

          {reports && (
            <div className="grid lg:grid-cols-2 gap-6">
              <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-2">
                <h4 className="font-bold text-[#142B4A]">Warehouse Summary</h4>
                <table className="w-full text-left">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="p-2">Warehouse</th>
                      <th className="p-2">SKUs</th>
                      <th className="p-2">On Hand</th>
                      {reports.canViewCosts && <th className="p-2">Valuation</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {(reports.warehouseSummary || []).map((w: any) => (
                      <tr key={w.warehouseId}>
                        <td className="p-2 font-semibold">{w.code} · {w.name}</td>
                        <td className="p-2">{w.stockedSkus}</td>
                        <td className="p-2">{w.onHand}</td>
                        {reports.canViewCosts && <td className="p-2">{formatBdt(w.valuationAmount)}</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-2">
                <h4 className="font-bold text-[#142B4A]">Expiring Batches ({(reports.expiringBatches || []).length})</h4>
                {(reports.expiringBatches || []).length === 0 ? (
                  <p className="text-slate-500">No batches with expiry dates currently in stock.</p>
                ) : (
                  <table className="w-full text-left">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr><th className="p-2">Batch</th><th className="p-2">Item</th><th className="p-2">Expiry</th><th className="p-2">Days</th></tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 tabular-nums">
                      {reports.expiringBatches.map((b: any) => (
                        <tr key={b.batchId}>
                          <td className="p-2 font-mono">{b.batchNumber}</td>
                          <td className="p-2">{b.sku}</td>
                          <td className="p-2">{b.expiryDate}</td>
                          <td className="p-2 font-bold">{b.daysToExpiry}d</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* POLICY CONFIG MODAL */}
      <ErpModal
        open={policyModalOpen}
        title={isBn ? 'ইনভেন্টরি ভ্যালুয়েশন নীতি নির্ধারণ' : 'Configure Inventory Valuation Policy'}
        onClose={() => setPolicyModalOpen(false)}
      >
        <form onSubmit={(e) => void handleSavePolicy(e)} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Valuation Method *</label>
            <select
              value={policyMethod}
              onChange={(e) => setPolicyMethod(e.target.value as 'weighted_average' | 'fifo')}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white"
            >
              <option value="weighted_average">Weighted Average Cost (WAC)</option>
              <option value="fifo">First-In, First-Out (FIFO Batch Cost Layers)</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">GRN Over-Receipt Tolerance (%)</label>
            <input
              type="number"
              min="0"
              max="100"
              step="0.5"
              value={overTolerance}
              onChange={(e) => setOverTolerance(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-300"
            />
          </div>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={allowNegStock}
              onChange={(e) => setAllowNegStock(e.target.checked)}
            />
            <span>Allow Negative Stock Balances (Keep unchecked for strict commercial ERP integrity)</span>
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setPolicyModalOpen(false)} className="px-4 py-2 rounded-lg border border-slate-300 cursor-pointer">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer">
              Save Policy
            </button>
          </div>
        </form>
      </ErpModal>

      {/* CREATE/EDIT ITEM MODAL */}
      <ErpModal
        open={itemModalOpen}
        title={editingItemId ? (isBn ? 'আইটেম সম্পাদনা' : 'Edit Inventory Item') : (isBn ? 'নতুন ইনভেন্টরি আইটেম' : 'New Inventory Item')}
        onClose={() => setItemModalOpen(false)}
        maxWidth="max-w-3xl"
      >
        <form onSubmit={(e) => void handleSaveItem(e)} className="space-y-3 text-xs">
          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">SKU *</label>
              <input required value={itemForm.sku} onChange={(e) => setItemForm({ ...itemForm, sku: e.target.value })} placeholder="e.g. PAP-ART-300G" className="w-full h-9 px-2.5 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Category *</label>
              <select required value={itemForm.inventoryCategoryId} onChange={(e) => setItemForm({ ...itemForm, inventoryCategoryId: e.target.value })} className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white">
                {(catUnits?.categories ?? []).map((c) => <option key={c.id} value={c.id}>{c.nameEn}</option>)}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Base Unit *</label>
              <select required value={itemForm.unitId} onChange={(e) => setItemForm({ ...itemForm, unitId: e.target.value })} className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white">
                {(catUnits?.units ?? []).map((u) => <option key={u.id} value={u.id}>{u.unitCode} ({u.nameEn})</option>)}
              </select>
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Item Name (EN) *</label>
              <input required value={itemForm.nameEn} onChange={(e) => setItemForm({ ...itemForm, nameEn: e.target.value })} placeholder="Art Card 300 GSM" className="w-full h-9 px-2.5 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">নাম (বাংলা) *</label>
              <input required value={itemForm.nameBn} onChange={(e) => setItemForm({ ...itemForm, nameBn: e.target.value })} placeholder="আর্ট কার্ড ৩০০ জিএসএম" className="w-full h-9 px-2.5 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Classification</label>
              <select value={itemForm.itemClassification} onChange={(e) => setItemForm({ ...itemForm, itemClassification: e.target.value })} className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white">
                <option value="raw_material">Raw Material (Paper/Vinyl)</option>
                <option value="consumable">Printing Consumable (Ink/Plate)</option>
                <option value="packaging">Packaging Material</option>
                <option value="spare_part">Machine Spare Part</option>
                <option value="finished_good">Finished Good</option>
                <option value="non_stock_service">Non-Stock Service</option>
                <option value="outsourced_service">Outsourced Service</option>
              </select>
            </div>
          </div>

          <div className="grid sm:grid-cols-4 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">GSM</label>
              <input type="number" value={itemForm.gsm} onChange={(e) => setItemForm({ ...itemForm, gsm: e.target.value })} className="w-full h-9 px-2.5 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Dimensions</label>
              <input value={itemForm.dimensionsText} onChange={(e) => setItemForm({ ...itemForm, dimensionsText: e.target.value })} placeholder="23x36 in" className="w-full h-9 px-2.5 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Sheets / Ream</label>
              <input type="number" value={itemForm.sheetsPerReam} onChange={(e) => setItemForm({ ...itemForm, sheetsPerReam: e.target.value })} placeholder="500" className="w-full h-9 px-2.5 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Reorder Level</label>
              <input type="number" step="0.01" value={itemForm.reorderLevel} onChange={(e) => setItemForm({ ...itemForm, reorderLevel: e.target.value })} className="w-full h-9 px-2.5 rounded-lg border border-slate-300" />
            </div>
          </div>

          <div className="flex flex-wrap gap-4 pt-1">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={itemForm.trackBatches} onChange={(e) => setItemForm({ ...itemForm, trackBatches: e.target.checked })} />
              <span>Track Batches</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={itemForm.trackExpiry} onChange={(e) => setItemForm({ ...itemForm, trackExpiry: e.target.checked })} />
              <span>Track Expiry</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={itemForm.requiresQc} onChange={(e) => setItemForm({ ...itemForm, requiresQc: e.target.checked })} />
              <span>Requires GRN QC</span>
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setItemModalOpen(false)} className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 cursor-pointer">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-[#142B4A] hover:bg-[#F28C28] text-white font-semibold cursor-pointer">
              {editingItemId ? 'Save Changes' : 'Create Item'}
            </button>
          </div>
        </form>
      </ErpModal>

      {/* CSV/XLSX IMPORT MODAL */}
      <ErpModal
        open={importModalOpen}
        title="Import Inventory Items (CSV / XLSX)"
        onClose={() => setImportModalOpen(false)}
      >
        <form onSubmit={(e) => void handleImportSubmit(e)} className="space-y-4 text-xs">
          <div className="flex gap-2">
            <a href={inventoryPurchaseApi.getItemsImportTemplateUrl('csv')} className="px-3 py-1.5 rounded border border-slate-300 font-semibold text-[#142B4A]">
              Download CSV Template
            </a>
            <a href={inventoryPurchaseApi.getItemsImportTemplateUrl('xlsx')} className="px-3 py-1.5 rounded border border-slate-300 font-semibold text-[#142B4A]">
              Download XLSX Template
            </a>
          </div>
          <input
            type="file"
            accept=".csv,.xlsx"
            onChange={(e) => setImportFile(e.target.files?.[0] ?? null)}
            className="block w-full text-xs"
          />
          {importResult && (
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
              <div className="font-bold text-[#142B4A]">
                Processed {importResult.totalRows} rows · Created: {importResult.createdCount} · Failed: {importResult.failedCount}
              </div>
              {importResult.errors.slice(0, 5).map((e, idx) => (
                <div key={idx} className="text-rose-700">Row {e.row}: {e.error}</div>
              ))}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setImportModalOpen(false)} className="px-4 py-2 rounded-lg border border-slate-300 cursor-pointer">
              Close
            </button>
            <button type="submit" disabled={busy || !importFile} className="px-4 py-2 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer disabled:opacity-50">
              Upload & Import
            </button>
          </div>
        </form>
      </ErpModal>

      <PrintableDocumentModal
        open={printOpen}
        title="Inventory Stock Summary Report"
        htmlContent={printHtml}
        loading={printLoading}
        onClose={() => setPrintOpen(false)}
      />
    </div>
  );
}
