import React, { useCallback, useEffect, useState } from 'react';
import {
  Archive,
  Building2,
  CheckCircle2,
  Download,
  FileText,
  MapPin,
  Package,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Upload,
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
import { inventoryPurchaseApi } from '../../services/inventoryPurchaseApi';
import type {
  InventoryItemSummary,
  MeasurementUnitItem,
  SupplierClassificationItem,
  SupplierDetailPayload,
  SupplierSummary,
} from '../../types/erp';

type DetailTab = 'overview' | 'contacts' | 'catalog' | 'orders' | 'documents';

export function SupplierManagementView() {
  const { language } = useLanguage();
  const isBn = language === 'bn';
  const { hasAnyPermission } = useAuth();
  const canManage = hasAnyPermission('suppliers.manage', 'purchases.manage');

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [canViewFinancials, setCanViewFinancials] = useState(false);
  const [classifications, setClassifications] = useState<SupplierClassificationItem[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierSummary[]>([]);
  const [total, setTotal] = useState(0);

  const [q, setQ] = useState('');
  const [classificationFilter, setClassificationFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [includeArchived, setIncludeArchived] = useState(false);

  const [selectedDetail, setSelectedDetail] = useState<SupplierDetailPayload | null>(null);
  const [detailTab, setDetailTab] = useState<DetailTab>('overview');

  const [inventoryItems, setInventoryItems] = useState<InventoryItemSummary[]>([]);
  const [units, setUnits] = useState<MeasurementUnitItem[]>([]);

  // Create / Edit Modal
  const [supplierModalOpen, setSupplierModalOpen] = useState(false);
  const [editingSupplierId, setEditingSupplierId] = useState<number | null>(null);
  const [form, setForm] = useState({
    name: '',
    companyName: '',
    classificationId: '',
    contactPerson: '',
    phone: '',
    altPhone: '',
    email: '',
    paymentTerms: 'Net 15 Days',
    leadTimeDays: '3',
    creditLimit: '',
    status: 'active',
    notes: '',
    addressLine1: '',
    cityDistrict: 'Cumilla',
  });

  // Import modal
  const [importOpen, setImportOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importResult, setImportResult] = useState<{
    totalRows: number;
    createdCount: number;
    failedCount: number;
    errors: Array<{ row: number; error: string }>;
  } | null>(null);

  // Sub-forms inside 360 detail
  const [contactForm, setContactForm] = useState({
    contactName: '',
    designation: '',
    phone: '',
    email: '',
    whatsapp: '',
    isPrimary: false,
  });
  const [addressForm, setAddressForm] = useState({
    addressLine1: '',
    cityDistrict: 'Cumilla',
    postalCode: '',
    isPrimary: false,
  });
  const [noteText, setNoteText] = useState('');
  const [catalogForm, setCatalogForm] = useState({
    inventoryItemId: '',
    supplierSku: '',
    purchaseUnitId: '',
    lastUnitPrice: '',
    minOrderQty: '',
    leadTimeDays: '',
    isPreferred: false,
  });
  const [docType, setDocType] = useState('trade_license');
  const [docFile, setDocFile] = useState<File | null>(null);

  const loadSuppliers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await inventoryPurchaseApi.listSuppliers({
        q: q.trim() || undefined,
        classificationId: classificationFilter ? Number(classificationFilter) : undefined,
        status: statusFilter,
        includeArchived,
        limit: 60,
      });
      setCanViewFinancials(res.canViewFinancials);
      setClassifications(res.classifications);
      setSuppliers(res.items);
      setTotal(res.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load suppliers.');
    } finally {
      setLoading(false);
    }
  }, [q, classificationFilter, statusFilter, includeArchived]);

  useEffect(() => {
    void loadSuppliers();
  }, [loadSuppliers]);

  useEffect(() => {
    if (!canManage) return;
    void Promise.all([
      inventoryPurchaseApi.listItems({ limit: 100 }).catch(() => null),
      inventoryPurchaseApi.getCategoriesAndUnits().catch(() => null),
    ]).then(([itemsRes, catRes]) => {
      if (itemsRes) setInventoryItems(itemsRes.items);
      if (catRes) setUnits(catRes.units);
    });
  }, [canManage]);

  const openDetail = async (id: number) => {
    setBusy(true);
    setError(null);
    try {
      const detail = await inventoryPurchaseApi.getSupplierDetail(id);
      setSelectedDetail(detail);
      setDetailTab('overview');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load supplier details.');
    } finally {
      setBusy(false);
    }
  };

  const openCreateModal = () => {
    setEditingSupplierId(null);
    setForm({
      name: '',
      companyName: '',
      classificationId: classifications[0] ? String(classifications[0].id) : '',
      contactPerson: '',
      phone: '',
      altPhone: '',
      email: '',
      paymentTerms: 'Net 15 Days',
      leadTimeDays: '3',
      creditLimit: '',
      status: 'active',
      notes: '',
      addressLine1: '',
      cityDistrict: 'Cumilla',
    });
    setSupplierModalOpen(true);
  };

  const openEditModal = (d: SupplierDetailPayload) => {
    const s = d.supplier;
    setEditingSupplierId(Number(s.id));
    setForm({
      name: String(s.name || ''),
      companyName: String(s.companyName || ''),
      classificationId: s.classificationId ? String(s.classificationId) : '',
      contactPerson: String(s.contactPerson || ''),
      phone: String(s.phone || ''),
      altPhone: String(s.altPhone || ''),
      email: String(s.email || ''),
      paymentTerms: String(s.paymentTerms || ''),
      leadTimeDays: s.leadTimeDays !== null && s.leadTimeDays !== undefined ? String(s.leadTimeDays) : '',
      creditLimit: s.creditLimit !== null && s.creditLimit !== undefined ? String(s.creditLimit) : '',
      status: String(s.status || 'active'),
      notes: String(s.notes || ''),
      addressLine1: '',
      cityDistrict: 'Cumilla',
    });
    setSupplierModalOpen(true);
  };

  const handleSaveSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const payload: Record<string, unknown> = {
        name: form.name.trim(),
        companyName: form.companyName.trim() || null,
        classificationId: form.classificationId ? Number(form.classificationId) : null,
        contactPerson: form.contactPerson.trim() || null,
        phone: form.phone.trim(),
        altPhone: form.altPhone.trim() || null,
        email: form.email.trim() || null,
        paymentTerms: form.paymentTerms.trim() || null,
        leadTimeDays: form.leadTimeDays !== '' ? Number(form.leadTimeDays) : null,
        creditLimit: form.creditLimit !== '' ? Number(form.creditLimit) : null,
        status: form.status,
        notes: form.notes.trim() || null,
      };
      if (!editingSupplierId && form.addressLine1.trim()) {
        payload.primaryAddress = {
          addressLine1: form.addressLine1.trim(),
          cityDistrict: form.cityDistrict.trim() || 'Cumilla',
          country: 'Bangladesh',
        };
      }
      const saved = editingSupplierId
        ? await inventoryPurchaseApi.updateSupplier(editingSupplierId, payload)
        : await inventoryPurchaseApi.createSupplier(payload);
      setSelectedDetail(saved);
      setSupplierModalOpen(false);
      await loadSuppliers();
      setNotice(
        editingSupplierId
          ? isBn
            ? 'সাপ্লায়ার তথ্য হালনাগাদ হয়েছে।'
            : 'Supplier profile updated.'
          : isBn
            ? 'নতুন সাপ্লায়ার তৈরি হয়েছে।'
            : 'New supplier created.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save supplier.');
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
      const res = await inventoryPurchaseApi.importSuppliersFile(importFile);
      setImportResult(res);
      await loadSuppliers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Supplier import failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white rounded-xl border border-slate-200 p-5">
        <div>
          <h2 className="text-xl font-bold text-[#142B4A]">
            {isBn ? 'সাপ্লায়ার ও ভেন্ডর ডিরেক্টরি (৩৬০°)' : 'Supplier Directory & Vendor Scorecards'}
          </h2>
          <p className="text-xs text-slate-500">
            {isBn
              ? 'কাগজ মিল, কালি সরবরাহকারী, প্লেট/কেমিক্যাল এবং আউটসোর্স প্রেস ভেন্ডর, মূল্য ইতিহাস ও পারফরম্যান্স ট্র্যাকিং।'
              : 'Paper mills, ink vendors, prepress suppliers & outsourced finishers with normalized pricing history and delivery QC scorecards.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={inventoryPurchaseApi.getSuppliersExportUrl('csv')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-[#142B4A] hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </a>
          <a
            href={inventoryPurchaseApi.getSuppliersExportUrl('xlsx')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-[#142B4A] hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>XLSX</span>
          </a>
          {canManage && (
            <>
              <button
                type="button"
                onClick={() => {
                  setImportResult(null);
                  setImportFile(null);
                  setImportOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-[#142B4A] hover:bg-slate-50 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{isBn ? 'ইম্পোর্ট' : 'Import'}</span>
              </button>
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#F28C28] hover:bg-[#D97718] text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{isBn ? 'নতুন সাপ্লায়ার' : 'New Supplier'}</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => void loadSuppliers()}
            className="p-2 rounded-lg border border-slate-200 text-slate-600 cursor-pointer"
            aria-label="Refresh suppliers"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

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

      {/* Filter Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center gap-3 text-xs">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={
              isBn
                ? 'কোড, নাম, কোম্পানি, ফোন বা ইমেইল দিয়ে খুঁজুন...'
                : 'Search supplier code, name, company, phone, email...'
            }
            className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-300 focus:border-[#142B4A] focus:outline-none"
          />
        </div>
        <select
          value={classificationFilter}
          onChange={(e) => setClassificationFilter(e.target.value)}
          className="h-9 px-2.5 rounded-lg border border-slate-300 bg-white"
        >
          <option value="">{isBn ? 'সব ধরন' : 'All Classifications'}</option>
          {classifications.map((c) => (
            <option key={c.id} value={c.id}>
              {isBn ? c.nameBn : c.nameEn}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-9 px-2.5 rounded-lg border border-slate-300 bg-white"
        >
          <option value="all">{isBn ? 'সব স্ট্যাটাস' : 'All Statuses'}</option>
          <option value="active">{isBn ? 'সক্রিয়' : 'Active'}</option>
          <option value="inactive">{isBn ? 'নিষ্ক্রিয়' : 'Inactive'}</option>
          <option value="blocked">{isBn ? 'ব্লকড' : 'Blocked'}</option>
        </select>
        <label className="inline-flex items-center gap-1.5 text-slate-600 cursor-pointer">
          <input
            type="checkbox"
            checked={includeArchived}
            onChange={(e) => setIncludeArchived(e.target.checked)}
          />
          <span>{isBn ? 'আর্কাইভসহ' : 'Show Archived'}</span>
        </label>
        <span className="text-slate-500 ml-auto tabular-nums">
          {total} {isBn ? 'টি সাপ্লায়ার' : 'suppliers'}
        </span>
      </div>

      {suppliers.length === 0 ? (
        <ErpEmptyState
          title={isBn ? 'কোনো সাপ্লায়ার পাওয়া যায়নি' : 'No Suppliers Registered Yet'}
          description={
            isBn
              ? 'ডাটাবেজে এখনো কোনো সাপ্লায়ার যোগ করা হয়নি। শুরু করতে "নতুন সাপ্লায়ার" বাটনে ক্লিক করুন বা CSV/XLSX ইম্পোর্ট করুন।'
              : 'No supplier records exist yet in the live database. Create your first supplier profile or bulk import via CSV/XLSX.'
          }
          action={
            canManage ? (
              <button
                type="button"
                onClick={openCreateModal}
                className="px-4 py-2 rounded-lg bg-[#142B4A] text-white text-xs font-semibold cursor-pointer"
              >
                {isBn ? 'সাপ্লায়ার যোগ করুন' : 'Create First Supplier'}
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid lg:grid-cols-12 gap-6 items-start text-xs">
          {/* Left Directory List */}
          <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="divide-y divide-slate-100 max-h-[680px] overflow-y-auto">
              {suppliers.map((s) => {
                const isSelected = Number(selectedDetail?.supplier?.id) === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => void openDetail(s.id)}
                    className={`w-full text-left p-4 transition-colors cursor-pointer space-y-1.5 ${
                      isSelected ? 'bg-[#142B4A] text-white' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-[11px] flex items-center gap-1.5">
                        <Building2 className={`w-3.5 h-3.5 ${isSelected ? 'text-[#F28C28]' : 'text-slate-400'}`} />
                        {s.supplierCode}
                      </span>
                      <ErpStatusBadge status={s.archivedAt ? 'archived' : s.status} />
                    </div>
                    <div className="font-bold text-sm">{s.name}</div>
                    {s.companyName && (
                      <div className={isSelected ? 'text-slate-200' : 'text-slate-600'}>
                        {s.companyName}
                      </div>
                    )}
                    <div
                      className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] ${
                        isSelected ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      <span>{s.phone}</span>
                      {s.classificationNameEn && (
                        <span>· {isBn ? s.classificationNameBn : s.classificationNameEn}</span>
                      )}
                      <span>· POs: {s.poCount}</span>
                      <span>· Items: {s.catalogCount}</span>
                      {canViewFinancials && s.totalSpend !== null && (
                        <span className="tabular-nums font-semibold">
                          · {formatBdt(s.totalSpend)}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right 360° Detail Panel */}
          <div className="lg:col-span-7">
            {!selectedDetail ? (
              <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-slate-500">
                {isBn
                  ? 'বাম তালিকা থেকে যেকোনো সাপ্লায়ার নির্বাচন করে ৩৬০° প্রোফাইল ও পারফরম্যান্স দেখুন।'
                  : 'Select a supplier from the directory to view their 360° scorecard, supplied item catalog, purchase orders, and price history.'}
              </div>
            ) : (
              <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#F28C28]">
                        {String(selectedDetail.supplier.supplierCode)}
                      </span>
                      <ErpStatusBadge
                        status={
                          selectedDetail.supplier.archivedAt
                            ? 'archived'
                            : String(selectedDetail.supplier.status)
                        }
                      />
                    </div>
                    <h3 className="text-lg font-bold text-[#142B4A] mt-0.5">
                      {String(selectedDetail.supplier.name)}
                    </h3>
                    <p className="text-slate-500">
                      {[
                        selectedDetail.supplier.companyName,
                        selectedDetail.supplier.classificationNameEn,
                        selectedDetail.supplier.phone,
                        selectedDetail.supplier.email,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                  {canManage && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => openEditModal(selectedDetail)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 font-semibold text-[#142B4A] hover:bg-slate-50 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>{isBn ? 'সম্পাদনা' : 'Edit'}</span>
                      </button>
                      {selectedDetail.supplier.archivedAt ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={async () => {
                            setBusy(true);
                            try {
                              await inventoryPurchaseApi.restoreSupplier(
                                Number(selectedDetail.supplier.id),
                              );
                              await openDetail(Number(selectedDetail.supplier.id));
                              await loadSuppliers();
                            } finally {
                              setBusy(false);
                            }
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-emerald-300 text-emerald-700 font-semibold cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Restore</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={async () => {
                            setBusy(true);
                            try {
                              await inventoryPurchaseApi.archiveSupplier(
                                Number(selectedDetail.supplier.id),
                              );
                              await openDetail(Number(selectedDetail.supplier.id));
                              await loadSuppliers();
                            } finally {
                              setBusy(false);
                            }
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                        >
                          <Archive className="w-3.5 h-3.5" />
                          <span>Archive</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Performance KPIs */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <KpiMetricCard
                    label={isBn ? 'মোট পিও' : 'Total POs'}
                    value={selectedDetail.performance.totalPurchaseOrders}
                  />
                  <KpiMetricCard
                    label={isBn ? 'জিআরএন সংখ্যা' : 'Goods Receipts'}
                    value={selectedDetail.performance.totalGoodsReceipts}
                  />
                  <KpiMetricCard
                    label={isBn ? 'সময়মতো ডেলিভারি' : 'On-Time Rate'}
                    value={
                      selectedDetail.performance.onTimeDeliveryPercent !== null
                        ? `${selectedDetail.performance.onTimeDeliveryPercent}%`
                        : '—'
                    }
                  />
                  <KpiMetricCard
                    label={isBn ? 'কিউসি গ্রহণযোগ্যতা' : 'QC Acceptance'}
                    value={
                      selectedDetail.performance.qcAcceptancePercent !== null
                        ? `${selectedDetail.performance.qcAcceptancePercent}%`
                        : '—'
                    }
                  />
                </div>

                {/* Tabs */}
                <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2">
                  {(
                    [
                      ['overview', isBn ? 'তথ্য ও নোট' : 'Overview & Notes'],
                      ['contacts', isBn ? 'যোগাযোগ ও ঠিকানা' : 'Contacts & Addresses'],
                      ['catalog', isBn ? 'সরবরাহকৃত পণ্য ও দাম' : 'Supplied Items & Prices'],
                      ['orders', isBn ? 'পিও / জিআরএন / ইনভয়েস' : 'POs, GRNs & Invoices'],
                      ['documents', isBn ? 'নথিপত্র' : 'Documents'],
                    ] as Array<[DetailTab, string]>
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setDetailTab(key)}
                      className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                        detailTab === key
                          ? 'bg-[#142B4A] text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {detailTab === 'overview' && (
                  <div className="space-y-4">
                    <div className="grid sm:grid-cols-2 gap-3 bg-slate-50 rounded-xl p-4 border border-slate-200">
                      <div>
                        <div className="text-slate-500">Payment Terms</div>
                        <div className="font-semibold text-[#142B4A]">
                          {String(selectedDetail.supplier.paymentTerms || '—')}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-500">Lead Time</div>
                        <div className="font-semibold text-[#142B4A]">
                          {selectedDetail.supplier.leadTimeDays !== null
                            ? `${selectedDetail.supplier.leadTimeDays} days`
                            : '—'}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-500">Credit Limit</div>
                        <div className="font-semibold text-[#142B4A] tabular-nums">
                          {selectedDetail.canViewFinancials
                            ? formatBdt(selectedDetail.supplier.creditLimit as number | null)
                            : '—'}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-500">Current Balance</div>
                        <div className="font-semibold text-[#142B4A] tabular-nums">
                          {selectedDetail.canViewFinancials
                            ? formatBdt(selectedDetail.supplier.currentBalance as number | null)
                            : '—'}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="font-bold text-[#142B4A]">
                        Internal Notes ({selectedDetail.notes.length})
                      </div>
                      {canManage && (
                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            if (!noteText.trim()) return;
                            setBusy(true);
                            try {
                              await inventoryPurchaseApi.addSupplierNote(
                                Number(selectedDetail.supplier.id),
                                noteText.trim(),
                              );
                              setNoteText('');
                              await openDetail(Number(selectedDetail.supplier.id));
                            } finally {
                              setBusy(false);
                            }
                          }}
                          className="flex gap-2"
                        >
                          <input
                            value={noteText}
                            onChange={(e) => setNoteText(e.target.value)}
                            placeholder="Add supplier note..."
                            className="flex-1 h-9 px-3 rounded-lg border border-slate-300"
                          />
                          <button
                            type="submit"
                            disabled={busy}
                            className="px-3.5 h-9 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer"
                          >
                            Save Note
                          </button>
                        </form>
                      )}
                      {selectedDetail.notes.map((n) => (
                        <div key={n.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                          <div className="text-slate-800">{String(n.noteText)}</div>
                          <div className="text-[11px] text-slate-400 mt-1">
                            {String(n.authorName || 'Staff')} · {new Date(n.createdAt).toLocaleString()}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {detailTab === 'contacts' && (
                  <div className="space-y-5">
                    <div className="space-y-2">
                      <h4 className="font-bold text-[#142B4A] flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-[#F28C28]" />
                        <span>Contacts ({selectedDetail.contacts.length})</span>
                      </h4>
                      {canManage && (
                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            setBusy(true);
                            try {
                              await inventoryPurchaseApi.addSupplierContact(
                                Number(selectedDetail.supplier.id),
                                {
                                  ...contactForm,
                                  designation: contactForm.designation || null,
                                  email: contactForm.email || null,
                                  whatsapp: contactForm.whatsapp || null,
                                },
                              );
                              setContactForm({
                                contactName: '',
                                designation: '',
                                phone: '',
                                email: '',
                                whatsapp: '',
                                isPrimary: false,
                              });
                              await openDetail(Number(selectedDetail.supplier.id));
                            } catch (err) {
                              setError(err instanceof Error ? err.message : 'Failed to add contact.');
                            } finally {
                              setBusy(false);
                            }
                          }}
                          className="grid sm:grid-cols-5 gap-2 p-3 rounded-lg bg-slate-50 border border-slate-200"
                        >
                          <input
                            required
                            placeholder="Contact Name *"
                            value={contactForm.contactName}
                            onChange={(e) =>
                              setContactForm({ ...contactForm, contactName: e.target.value })
                            }
                            className="h-8 px-2 rounded border border-slate-300 bg-white"
                          />
                          <input
                            placeholder="Designation"
                            value={contactForm.designation}
                            onChange={(e) =>
                              setContactForm({ ...contactForm, designation: e.target.value })
                            }
                            className="h-8 px-2 rounded border border-slate-300 bg-white"
                          />
                          <input
                            required
                            placeholder="Phone *"
                            value={contactForm.phone}
                            onChange={(e) => setContactForm({ ...contactForm, phone: e.target.value })}
                            className="h-8 px-2 rounded border border-slate-300 bg-white"
                          />
                          <input
                            type="email"
                            placeholder="Email"
                            value={contactForm.email}
                            onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })}
                            className="h-8 px-2 rounded border border-slate-300 bg-white"
                          />
                          <button
                            type="submit"
                            disabled={busy}
                            className="h-8 px-3 rounded bg-[#142B4A] text-white font-semibold cursor-pointer"
                          >
                            Add Contact
                          </button>
                        </form>
                      )}
                      {selectedDetail.contacts.map((c) => (
                        <div key={c.id} className="p-3 rounded-lg border border-slate-200 flex justify-between">
                          <div>
                            <strong>{String(c.contactName)}</strong>
                            {c.designation ? ` · ${String(c.designation)}` : ''}
                            <div className="text-slate-500">
                              {[c.phone, c.email, c.whatsapp].filter(Boolean).join(' · ')}
                            </div>
                          </div>
                          {c.isPrimary && <ErpStatusBadge status="active" label="Primary" />}
                        </div>
                      ))}
                    </div>

                    <div className="space-y-2">
                      <h4 className="font-bold text-[#142B4A] flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-[#F28C28]" />
                        <span>Addresses ({selectedDetail.addresses.length})</span>
                      </h4>
                      {canManage && (
                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            setBusy(true);
                            try {
                              await inventoryPurchaseApi.addSupplierAddress(
                                Number(selectedDetail.supplier.id),
                                {
                                  addressLine1: addressForm.addressLine1,
                                  cityDistrict: addressForm.cityDistrict,
                                  postalCode: addressForm.postalCode || null,
                                  isPrimary: addressForm.isPrimary,
                                },
                              );
                              setAddressForm({
                                addressLine1: '',
                                cityDistrict: 'Cumilla',
                                postalCode: '',
                                isPrimary: false,
                              });
                              await openDetail(Number(selectedDetail.supplier.id));
                            } catch (err) {
                              setError(err instanceof Error ? err.message : 'Failed to add address.');
                            } finally {
                              setBusy(false);
                            }
                          }}
                          className="grid sm:grid-cols-4 gap-2 p-3 rounded-lg bg-slate-50 border border-slate-200"
                        >
                          <input
                            required
                            placeholder="Address Line *"
                            value={addressForm.addressLine1}
                            onChange={(e) =>
                              setAddressForm({ ...addressForm, addressLine1: e.target.value })
                            }
                            className="sm:col-span-2 h-8 px-2 rounded border border-slate-300 bg-white"
                          />
                          <input
                            required
                            placeholder="District *"
                            value={addressForm.cityDistrict}
                            onChange={(e) =>
                              setAddressForm({ ...addressForm, cityDistrict: e.target.value })
                            }
                            className="h-8 px-2 rounded border border-slate-300 bg-white"
                          />
                          <button
                            type="submit"
                            disabled={busy}
                            className="h-8 px-3 rounded bg-[#142B4A] text-white font-semibold cursor-pointer"
                          >
                            Add Address
                          </button>
                        </form>
                      )}
                      {selectedDetail.addresses.map((a) => (
                        <div key={a.id} className="p-3 rounded-lg border border-slate-200">
                          {String(a.addressLine1)}, {String(a.cityDistrict)} {a.postalCode ? `-${String(a.postalCode)}` : ''}, {String(a.country)}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {detailTab === 'catalog' && (
                  <div className="space-y-4">
                    {canManage && inventoryItems.length > 0 && (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          if (!catalogForm.inventoryItemId) return;
                          setBusy(true);
                          try {
                            await inventoryPurchaseApi.upsertSupplierItem(
                              Number(selectedDetail.supplier.id),
                              {
                                inventoryItemId: Number(catalogForm.inventoryItemId),
                                supplierSku: catalogForm.supplierSku || null,
                                purchaseUnitId: catalogForm.purchaseUnitId
                                  ? Number(catalogForm.purchaseUnitId)
                                  : null,
                                lastUnitPrice:
                                  catalogForm.lastUnitPrice !== ''
                                    ? Number(catalogForm.lastUnitPrice)
                                    : null,
                                minOrderQty:
                                  catalogForm.minOrderQty !== '' ? Number(catalogForm.minOrderQty) : null,
                                leadTimeDays:
                                  catalogForm.leadTimeDays !== ''
                                    ? Number(catalogForm.leadTimeDays)
                                    : null,
                                isPreferred: catalogForm.isPreferred,
                              },
                            );
                            setCatalogForm({
                              inventoryItemId: '',
                              supplierSku: '',
                              purchaseUnitId: '',
                              lastUnitPrice: '',
                              minOrderQty: '',
                              leadTimeDays: '',
                              isPreferred: false,
                            });
                            await openDetail(Number(selectedDetail.supplier.id));
                            await loadSuppliers();
                          } catch (err) {
                            setError(err instanceof Error ? err.message : 'Unable to link catalog item.');
                          } finally {
                            setBusy(false);
                          }
                        }}
                        className="grid sm:grid-cols-6 gap-2 p-3 rounded-lg bg-slate-50 border border-slate-200"
                      >
                        <select
                          required
                          value={catalogForm.inventoryItemId}
                          onChange={(e) =>
                            setCatalogForm({ ...catalogForm, inventoryItemId: e.target.value })
                          }
                          className="sm:col-span-2 h-8 px-2 rounded border border-slate-300 bg-white"
                        >
                          <option value="">Select Inventory Item...</option>
                          {inventoryItems.map((it) => (
                            <option key={it.id} value={it.id}>
                              {it.sku} · {it.nameEn}
                            </option>
                          ))}
                        </select>
                        <select
                          value={catalogForm.purchaseUnitId}
                          onChange={(e) =>
                            setCatalogForm({ ...catalogForm, purchaseUnitId: e.target.value })
                          }
                          className="h-8 px-2 rounded border border-slate-300 bg-white"
                        >
                          <option value="">Default Unit</option>
                          {units.map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.unitCode}
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          step="0.01"
                          placeholder="Unit Price (BDT)"
                          value={catalogForm.lastUnitPrice}
                          onChange={(e) =>
                            setCatalogForm({ ...catalogForm, lastUnitPrice: e.target.value })
                          }
                          className="h-8 px-2 rounded border border-slate-300 bg-white"
                        />
                        <label className="inline-flex items-center gap-1 px-1">
                          <input
                            type="checkbox"
                            checked={catalogForm.isPreferred}
                            onChange={(e) =>
                              setCatalogForm({ ...catalogForm, isPreferred: e.target.checked })
                            }
                          />
                          <span>Preferred</span>
                        </label>
                        <button
                          type="submit"
                          disabled={busy}
                          className="h-8 px-3 rounded bg-[#142B4A] text-white font-semibold cursor-pointer"
                        >
                          Link Item
                        </button>
                      </form>
                    )}

                    <div className="space-y-2">
                      <h4 className="font-bold text-[#142B4A] flex items-center gap-1.5">
                        <Package className="w-3.5 h-3.5 text-[#F28C28]" />
                        <span>Supplied Items ({selectedDetail.suppliedItems.length})</span>
                      </h4>
                      {selectedDetail.suppliedItems.length === 0 ? (
                        <p className="text-slate-500">No items linked to this supplier yet.</p>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left">
                            <thead className="bg-slate-50 text-slate-600">
                              <tr>
                                <th className="p-2">SKU</th>
                                <th className="p-2">Item</th>
                                <th className="p-2">Unit</th>
                                <th className="p-2 text-right">Last Price</th>
                                <th className="p-2">Preferred</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {selectedDetail.suppliedItems.map((si) => (
                                <tr key={si.id}>
                                  <td className="p-2 font-mono">{String(si.sku)}</td>
                                  <td className="p-2">{String(si.itemNameEn)}</td>
                                  <td className="p-2">{String(si.purchaseUnitCode || '—')}</td>
                                  <td className="p-2 text-right tabular-nums">
                                    {selectedDetail.canViewFinancials
                                      ? formatBdt(si.lastUnitPrice as number | null)
                                      : '—'}
                                  </td>
                                  <td className="p-2">
                                    {si.isPreferred ? <ErpStatusBadge status="active" label="Preferred" /> : '—'}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>

                    {selectedDetail.canViewFinancials && selectedDetail.priceHistory.length > 0 && (
                      <div className="space-y-2 pt-2">
                        <h4 className="font-bold text-[#142B4A]">
                          Price History ({selectedDetail.priceHistory.length})
                        </h4>
                        <div className="overflow-x-auto max-h-48">
                          <table className="w-full text-left">
                            <thead className="bg-slate-50 text-slate-600">
                              <tr>
                                <th className="p-2">Date</th>
                                <th className="p-2">Item</th>
                                <th className="p-2">Source</th>
                                <th className="p-2 text-right">Unit Price</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {selectedDetail.priceHistory.map((h) => (
                                <tr key={h.id}>
                                  <td className="p-2">{new Date(h.recordedAt).toLocaleDateString()}</td>
                                  <td className="p-2">
                                    <span className="font-mono">{String(h.sku)}</span> · {String(h.itemNameEn)}
                                  </td>
                                  <td className="p-2 uppercase">{String(h.sourceType)}</td>
                                  <td className="p-2 text-right tabular-nums font-semibold">
                                    {formatBdt(h.unitPrice as number)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {detailTab === 'orders' && (
                  <div className="space-y-4">
                    <div>
                      <h4 className="font-bold text-[#142B4A] mb-2">
                        Purchase Orders ({selectedDetail.purchaseOrders.length})
                      </h4>
                      {selectedDetail.purchaseOrders.length === 0 ? (
                        <p className="text-slate-500">No purchase orders recorded for this supplier.</p>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left">
                            <thead className="bg-slate-50 text-slate-600">
                              <tr>
                                <th className="p-2">PO #</th>
                                <th className="p-2">Date</th>
                                <th className="p-2">Status</th>
                                <th className="p-2">Receiving</th>
                                <th className="p-2 text-right">Total</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {selectedDetail.purchaseOrders.map((po) => (
                                <tr key={po.id}>
                                  <td className="p-2 font-mono font-semibold">{String(po.poNumber)}</td>
                                  <td className="p-2">{String(po.orderDate)}</td>
                                  <td className="p-2"><ErpStatusBadge status={String(po.status)} /></td>
                                  <td className="p-2">{String(po.receivingStatus)}</td>
                                  <td className="p-2 text-right tabular-nums">
                                    {selectedDetail.canViewFinancials ? formatBdt(po.totalAmount) : '—'}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>

                    {selectedDetail.invoices.length > 0 && (
                      <div>
                        <h4 className="font-bold text-[#142B4A] mb-2">
                          Supplier Invoices ({selectedDetail.invoices.length})
                        </h4>
                        <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                          {selectedDetail.invoices.map((inv) => (
                            <div key={inv.id} className="p-2.5 flex items-center justify-between">
                              <div>
                                <span className="font-mono font-semibold">{String(inv.invoiceNumber)}</span>{' '}
                                · {String(inv.invoiceDate)} · Match: {String(inv.matchingStatus)}
                              </div>
                              <div className="font-semibold tabular-nums">
                                {selectedDetail.canViewFinancials ? formatBdt(inv.totalAmount) : '—'}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {detailTab === 'documents' && (
                  <div className="space-y-4">
                    {canManage && (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          if (!docFile) return;
                          setBusy(true);
                          try {
                            await inventoryPurchaseApi.uploadDocument(docFile, {
                              entityType: 'supplier',
                              entityId: Number(selectedDetail.supplier.id),
                              documentType: docType,
                            });
                            setDocFile(null);
                            await openDetail(Number(selectedDetail.supplier.id));
                          } catch (err) {
                            setError(err instanceof Error ? err.message : 'Document upload failed.');
                          } finally {
                            setBusy(false);
                          }
                        }}
                        className="flex flex-wrap items-center gap-2 p-3 rounded-lg bg-slate-50 border border-slate-200"
                      >
                        <select
                          value={docType}
                          onChange={(e) => setDocType(e.target.value)}
                          className="h-8 px-2 rounded border border-slate-300 bg-white"
                        >
                          <option value="trade_license">Trade License</option>
                          <option value="rate_card">Rate Card / Contract</option>
                          <option value="tin_bin">TIN / BIN Certificate</option>
                          <option value="other">Other Document</option>
                        </select>
                        <input
                          type="file"
                          onChange={(e) => setDocFile(e.target.files?.[0] || null)}
                          className="text-xs"
                        />
                        <button
                          type="submit"
                          disabled={busy || !docFile}
                          className="h-8 px-3 rounded bg-[#142B4A] text-white font-semibold cursor-pointer disabled:opacity-50"
                        >
                          Upload File
                        </button>
                      </form>
                    )}

                    {selectedDetail.documents.length === 0 ? (
                      <p className="text-slate-500">No supplier compliance or rate documents uploaded.</p>
                    ) : (
                      <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                        {selectedDetail.documents.map((doc) => (
                          <div key={doc.id} className="p-3 flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <FileText className="w-4 h-4 text-[#F28C28]" />
                              <div>
                                <div className="font-semibold text-[#142B4A]">
                                  {String(doc.originalFilename)}
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  {String(doc.documentType)} · {(Number(doc.fileSizeBytes) / 1024).toFixed(1)} KB
                                </div>
                              </div>
                            </div>
                            <a
                              href={inventoryPurchaseApi.getDocumentDownloadUrl(String(doc.documentUuid))}
                              target="_blank"
                              rel="noreferrer"
                              className="px-2.5 py-1 rounded border border-slate-200 text-[#142B4A] hover:bg-slate-50"
                            >
                              Download
                            </a>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Create / Edit Supplier Modal */}
      <ErpModal
        open={supplierModalOpen}
        title={
          editingSupplierId
            ? isBn
              ? 'সাপ্লায়ার তথ্য সম্পাদনা'
              : 'Edit Supplier Profile'
            : isBn
              ? 'নতুন সাপ্লায়ার তৈরি করুন'
              : 'Create Supplier Profile'
        }
        onClose={() => setSupplierModalOpen(false)}
      >
        <form onSubmit={(e) => void handleSaveSupplier(e)} className="space-y-3 text-xs">
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Supplier Name *</label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Bashundhara Paper Distributors"
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Company Name</label>
              <input
                value={form.companyName}
                onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Classification</label>
              <select
                value={form.classificationId}
                onChange={(e) => setForm({ ...form, classificationId: e.target.value })}
                className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white"
              >
                <option value="">Select classification...</option>
                {classifications.map((c) => (
                  <option key={c.id} value={c.id}>
                    {isBn ? c.nameBn : c.nameEn}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Primary Contact Person</label>
              <input
                value={form.contactPerson}
                onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Phone *</label>
              <input
                required
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="017XXXXXXXX"
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Email</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Payment Terms</label>
              <input
                value={form.paymentTerms}
                onChange={(e) => setForm({ ...form, paymentTerms: e.target.value })}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Default Lead Time (Days)</label>
              <input
                type="number"
                min="0"
                value={form.leadTimeDays}
                onChange={(e) => setForm({ ...form, leadTimeDays: e.target.value })}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Credit Limit (BDT)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.creditLimit}
                onChange={(e) => setForm({ ...form, creditLimit: e.target.value })}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white"
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="blocked">Blocked</option>
              </select>
            </div>
          </div>

          {!editingSupplierId && (
            <div className="grid sm:grid-cols-3 gap-3 pt-1">
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Primary Address</label>
                <input
                  value={form.addressLine1}
                  onChange={(e) => setForm({ ...form, addressLine1: e.target.value })}
                  placeholder="Street / Bazar / Industrial Plot"
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">City / District</label>
                <input
                  value={form.cityDistrict}
                  onChange={(e) => setForm({ ...form, cityDistrict: e.target.value })}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Notes</label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full p-2.5 rounded-lg border border-slate-300"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setSupplierModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-lg bg-[#142B4A] text-white font-semibold cursor-pointer"
            >
              {editingSupplierId ? 'Update Supplier' : 'Create Supplier'}
            </button>
          </div>
        </form>
      </ErpModal>

      {/* Bulk Import Modal */}
      <ErpModal
        open={importOpen}
        title={isBn ? 'CSV / XLSX সাপ্লায়ার ইম্পোর্ট' : 'Import Suppliers (CSV / XLSX)'}
        onClose={() => setImportOpen(false)}
      >
        <form onSubmit={(e) => void handleImportSubmit(e)} className="space-y-4 text-xs">
          <p className="text-slate-600">
            Required columns: <code>name</code>, <code>phone</code>. Optional: <code>company_name</code>,{' '}
            <code>email</code>, <code>payment_terms</code>, <code>lead_time_days</code>,{' '}
            <code>credit_limit</code>.
          </p>
          <input
            type="file"
            accept=".csv,.xlsx"
            required
            onChange={(e) => setImportFile(e.target.files?.[0] || null)}
          />
          {importResult && (
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
              <div>
                Processed: <strong>{importResult.totalRows}</strong> · Created:{' '}
                <strong className="text-emerald-700">{importResult.createdCount}</strong> · Failed:{' '}
                <strong className="text-rose-700">{importResult.failedCount}</strong>
              </div>
              {importResult.errors.slice(0, 8).map((er, i) => (
                <div key={i} className="text-rose-600">
                  Row {er.row}: {er.error}
                </div>
              ))}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setImportOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 cursor-pointer"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={busy || !importFile}
              className="px-4 py-2 rounded-lg bg-[#F28C28] text-white font-semibold cursor-pointer"
            >
              Run Import
            </button>
          </div>
        </form>
      </ErpModal>
    </div>
  );
}
