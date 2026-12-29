import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  CheckSquare,
  Download,
  FileSpreadsheet,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Upload,
  Users,
} from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { useLanguage } from '../../app/LanguageContext';
import {
  ErpEmptyState,
  ErpModal,
  ErpStatusBadge,
  formatBdt,
} from '../../components/admin/ErpPrimitives';
import { erpApi } from '../../services/erpApi';
import type {
  CustomerClassificationView,
  CustomerGroupView,
  CustomerListItemView,
  DuplicateCandidateView,
} from '../../types/erp';
import { resolveAdminUrl } from '../../applications/shared/adminPath';

export function CustomersDirectoryView() {
  const { language } = useLanguage();
  const isBn = language === 'bn';
  const navigate = useNavigate();
  const { hasPermission, hasAnyPermission, databaseStatus } = useAuth();

  const canCreate = hasAnyPermission('customers.create', 'customers.manage');
  const canExport = hasAnyPermission('customers.export', 'customers.manage', 'customers.view_all');
  const canImport = hasPermission('customers.import');
  const canBulkUpdate = hasAnyPermission('customers.update', 'customers.manage', 'customers.assign');
  const canArchive = hasPermission('customers.archive');
  const canViewFinancial = hasPermission('customers.view_financial');

  // Filters & Table state
  const [q, setQ] = useState('');
  const [customerType, setCustomerType] = useState('all');
  const [classificationId, setClassificationId] = useState('');
  const [customerGroupId, setCustomerGroupId] = useState('');
  const [status, setStatus] = useState('all');
  const [assignedExecId] = useState('');
  const [sortBy, setSortBy] = useState('created_at');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);

  const [showCols, setShowCols] = useState({
    classification: true,
    group: true,
    executive: true,
    orders: true,
    value: true,
    district: true,
    terms: false,
  });
  const [colMenuOpen, setColMenuOpen] = useState(false);

  // Reference lists & directory rows
  const [items, setItems] = useState<CustomerListItemView[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [classifications, setClassifications] = useState<CustomerClassificationView[]>([]);
  const [groups, setGroups] = useState<CustomerGroupView[]>([]);
  const [executives, setExecutives] = useState<Array<{ id: number; fullName: string; email: string }>>([]);

  // Bulk selection state
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [bulkAction, setBulkAction] = useState<
    'assign_group' | 'assign_sales_executive' | 'activate' | 'deactivate' | 'archive'
  >('assign_group');
  const [bulkTargetGroupId, setBulkTargetGroupId] = useState('');
  const [bulkTargetExecId, setBulkTargetExecId] = useState('');
  const [bulkReason, setBulkReason] = useState('');
  const [bulkRunning, setBulkRunning] = useState(false);

  // Create Customer Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [createSubmitting, setCreateSubmitting] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [dupMatches, setDupMatches] = useState<DuplicateCandidateView[]>([]);
  const [ignoreDuplicateWarning, setIgnoreDuplicateWarning] = useState(false);
  const [form, setForm] = useState({
    customerType: 'individual' as 'individual' | 'business',
    classificationId: '',
    customerGroupId: '',
    displayName: '',
    companyName: '',
    contactPerson: '',
    phone: '',
    whatsappNumber: '',
    email: '',
    preferredLanguage: 'en' as 'en' | 'bn',
    preferredChannel: 'phone' as 'phone' | 'whatsapp' | 'email' | 'in_person' | 'portal',
    customerSource: 'admin_manual',
    assignedSalesExecutiveId: '',
    paymentTermType: 'advance_required',
    taxBinTin: '',
    addressLine1: '',
    district: '',
    division: '',
  });

  // Import Modal
  const [importOpen, setImportOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importPreview, setImportPreview] = useState<{
    totalRows: number;
    validRows: number;
    duplicateWarningCount: number;
    rows: Array<Record<string, unknown>>;
  } | null>(null);
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [importBusy, setImportBusy] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  const loadRefs = useCallback(async () => {
    if (databaseStatus !== 'ready') return;
    const [clsRes, grpRes, execRes] = await Promise.all([
      erpApi.listClassifications().catch(() => ({ classifications: [] })),
      erpApi.listCustomerGroups().catch(() => ({ groups: [] })),
      erpApi.listSalesExecutives().catch(() => ({ executives: [] })),
    ]);
    setClassifications(clsRes.classifications);
    setGroups(grpRes.groups.filter((g) => !g.isArchived));
    setExecutives(execRes.executives);
  }, [databaseStatus]);

  const loadCustomers = useCallback(async () => {
    if (databaseStatus !== 'ready') {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await erpApi.listCustomers({
        q: q.trim() || undefined,
        customerType,
        classificationId: classificationId ? Number(classificationId) : undefined,
        customerGroupId: customerGroupId ? Number(customerGroupId) : undefined,
        status,
        assignedSalesExecutiveId: assignedExecId ? Number(assignedExecId) : undefined,
        sortBy,
        sortDir,
        page,
        limit: 20,
      });
      setItems(res.items);
      setTotal(res.total);
      setSelectedIds([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load customer directory.');
    } finally {
      setLoading(false);
    }
  }, [
    databaseStatus,
    q,
    customerType,
    classificationId,
    customerGroupId,
    status,
    assignedExecId,
    sortBy,
    sortDir,
    page,
  ]);

  useEffect(() => {
    void loadRefs();
  }, [loadRefs]);

  useEffect(() => {
    void loadCustomers();
  }, [loadCustomers]);

  const exportUrl = useMemo(() => {
    const sp = new URLSearchParams();
    if (q.trim()) sp.set('q', q.trim());
    if (customerType !== 'all') sp.set('customerType', customerType);
    if (classificationId) sp.set('classificationId', classificationId);
    if (customerGroupId) sp.set('customerGroupId', customerGroupId);
    if (status !== 'all') sp.set('status', status);
    if (assignedExecId) sp.set('assignedSalesExecutiveId', assignedExecId);
    const qsStr = sp.toString();
    return `/api/v1/admin/customers/export${qsStr ? `?${qsStr}` : ''}`;
  }, [q, customerType, classificationId, customerGroupId, status, assignedExecId]);

  const runDuplicateCheck = async () => {
    if (!form.phone && !form.email && !form.companyName && !form.displayName) return;
    try {
      const res = await erpApi.checkDuplicates({
        phone: form.phone || null,
        whatsappNumber: form.whatsappNumber || null,
        email: form.email || null,
        companyName: form.companyName || null,
        displayName: form.displayName || null,
      });
      setDupMatches(res.matches);
    } catch {
      // Ignore background check error
    }
  };

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    setCreateSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        customerType: form.customerType,
        classificationId: form.classificationId ? Number(form.classificationId) : null,
        customerGroupId: form.customerGroupId ? Number(form.customerGroupId) : null,
        displayName: form.displayName.trim(),
        companyName: form.companyName.trim() || null,
        contactPerson: form.contactPerson.trim() || null,
        phone: form.phone.trim(),
        whatsappNumber: form.whatsappNumber.trim() || null,
        email: form.email.trim() || null,
        preferredLanguage: form.preferredLanguage,
        preferredChannel: form.preferredChannel,
        customerSource: form.customerSource,
        assignedSalesExecutiveId: form.assignedSalesExecutiveId
          ? Number(form.assignedSalesExecutiveId)
          : null,
        paymentTermType: form.paymentTermType,
        taxBinTin: form.taxBinTin.trim() || null,
        ignoreDuplicateWarning,
      };
      if (form.addressLine1.trim() && form.district.trim()) {
        payload.address = {
          addressType: 'both',
          label: 'Primary',
          recipientName: form.contactPerson.trim() || form.displayName.trim(),
          recipientPhone: form.phone.trim(),
          addressLine1: form.addressLine1.trim(),
          district: form.district.trim(),
          division: form.division.trim() || null,
        };
      }
      const res = await erpApi.createCustomer(payload);
      setCreateOpen(false);
      setDupMatches([]);
      setIgnoreDuplicateWarning(false);
      setNotice(`Created customer ${res.customer.customerCode} (${res.customer.displayName}).`);
      navigate(resolveAdminUrl(`/customers/${res.customer.id}`));
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Unable to create customer profile.');
      void runDuplicateCheck();
    } finally {
      setCreateSubmitting(false);
    }
  };

  const handleBulkRun = async () => {
    if (selectedIds.length === 0) return;
    setBulkRunning(true);
    setError(null);
    setNotice(null);
    try {
      const res = await erpApi.bulkCustomerAction({
        customerIds: selectedIds,
        action: bulkAction,
        customerGroupId:
          bulkAction === 'assign_group' && bulkTargetGroupId ? Number(bulkTargetGroupId) : null,
        salesExecutiveId:
          bulkAction === 'assign_sales_executive' && bulkTargetExecId
            ? Number(bulkTargetExecId)
            : null,
        reason: bulkReason.trim() || undefined,
      });
      setNotice(
        `Bulk action applied to ${res.updatedCount} customer(s)${
          res.failedCount ? ` (${res.failedCount} skipped)` : ''
        }.`,
      );
      await loadCustomers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bulk action failed.');
    } finally {
      setBulkRunning(false);
    }
  };

  const handlePreviewImport = async () => {
    if (!importFile) return;
    setImportBusy(true);
    setImportError(null);
    try {
      const res = await erpApi.previewCustomerImport(importFile);
      setImportPreview(res);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to parse spreadsheet.');
    } finally {
      setImportBusy(false);
    }
  };

  const handleConfirmImport = async () => {
    if (!importPreview) return;
    const validNormalizedRows = importPreview.rows
      .filter((r) => Boolean(r.valid))
      .map((r) => r.normalized as Record<string, unknown>);
    if (validNormalizedRows.length === 0) {
      setImportError('No valid rows are available to import.');
      return;
    }
    setImportBusy(true);
    setImportError(null);
    try {
      const res = await erpApi.confirmCustomerImport({
        skipDuplicates,
        rows: validNormalizedRows,
      });
      setImportOpen(false);
      setImportFile(null);
      setImportPreview(null);
      setNotice(
        `Imported ${res.importedCount} customer(s)${
          res.skippedCount > 0 ? ` (${res.skippedCount} duplicate rows skipped)` : ''
        }.`,
      );
      await loadCustomers();
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setImportBusy(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / 20));
  const allVisibleSelected =
    items.length > 0 && items.every((row) => selectedIds.includes(row.id));

  if (databaseStatus !== 'ready') {
    return (
      <ErpEmptyState
        title={isBn ? 'কাস্টমার ডিরেক্টরির জন্য MySQL প্রয়োজন' : 'Live MySQL Required for Customer Directory'}
        description={
          isBn
            ? 'ডাটাবেজ সংযোগ চালু হলে এখান থেকে কাস্টমার তৈরি, অনুসন্ধান ও পরিচালনা করা যাবে।'
            : 'Customer records are persisted exclusively in MySQL without synthetic demo rows. Connect MySQL to manage customers.'
        }
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* Header Toolbar */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Users className="w-5 h-5 text-[#F28C28]" />
          <div>
            <h2 className="text-lg font-bold text-[#142B4A]">
              {isBn ? 'কাস্টমার ডিরেক্টরি' : 'Customer Directory'}
            </h2>
            <p className="text-xs text-slate-500 tabular-nums">
              {isBn
                ? `মোট রেকর্ড: ${total}`
                : `Showing ${items.length} of ${total} customer profiles`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <button
              type="button"
              onClick={() => setColMenuOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 text-xs font-medium text-[#142B4A] hover:bg-slate-50 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{isBn ? 'কলাম' : 'Columns'}</span>
            </button>
            {colMenuOpen ? (
              <div className="absolute right-0 mt-1.5 w-48 bg-white border border-slate-200 rounded-xl shadow-lg p-3 z-30 space-y-2 text-xs">
                {(
                  [
                    ['classification', 'Classification'],
                    ['group', 'Customer Group'],
                    ['executive', 'Sales Executive'],
                    ['orders', 'Orders Count'],
                    ['value', 'Order Value'],
                    ['district', 'District'],
                    ['terms', 'Payment Terms'],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showCols[key]}
                      onChange={() =>
                        setShowCols((prev) => ({ ...prev, [key]: !prev[key] }))
                      }
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            ) : null}
          </div>

          {canImport ? (
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 text-xs font-medium text-[#142B4A] hover:bg-slate-50 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{isBn ? 'ইমপোর্ট CSV/XLSX' : 'Import CSV / XLSX'}</span>
            </button>
          ) : null}

          {canExport ? (
            <a
              href={exportUrl}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 text-xs font-medium text-[#142B4A] hover:bg-slate-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isBn ? 'এক্সপোর্ট CSV' : 'Export CSV'}</span>
            </a>
          ) : null}

          {canCreate ? (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#F28C28] hover:bg-[#e07d1d] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{isBn ? 'নতুন কাস্টমার' : 'New Customer'}</span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => void loadCustomers()}
            className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer"
            aria-label="Refresh customers"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="sm:col-span-2 relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder={isBn ? 'নাম, ফোন, কোড বা প্রতিষ্ঠান...' : 'Search code, name, company, phone, email...'}
            className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-300 text-xs"
          />
        </div>

        <select
          value={customerType}
          onChange={(e) => {
            setCustomerType(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
          aria-label="Filter by type"
        >
          <option value="all">{isBn ? 'সব ধরন' : 'All Types'}</option>
          <option value="individual">Individual</option>
          <option value="business">Business / Institutional</option>
        </select>

        <select
          value={classificationId}
          onChange={(e) => {
            setClassificationId(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
          aria-label="Filter by classification"
        >
          <option value="">{isBn ? 'সব শ্রেণীবিভাগ' : 'All Classifications'}</option>
          {classifications.map((c) => (
            <option key={c.id} value={c.id}>
              {isBn ? c.nameBn : c.nameEn}
            </option>
          ))}
        </select>

        <select
          value={customerGroupId}
          onChange={(e) => {
            setCustomerGroupId(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
          aria-label="Filter by customer group"
        >
          <option value="">{isBn ? 'সব গ্রুপ' : 'All Groups'}</option>
          {groups.map((g) => (
            <option key={g.id} value={g.id}>
              {isBn ? g.nameBn : g.nameEn}
            </option>
          ))}
        </select>

        <div className="flex gap-2">
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            className="flex-1 px-2.5 py-2 rounded-lg border border-slate-300 text-xs"
            aria-label="Filter by status"
          >
            <option value="all">{isBn ? 'সব অবস্থা' : 'All Active/Paused'}</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="restricted">Restricted</option>
            <option value="blocked">Blocked</option>
            <option value="archived">Archived</option>
          </select>

          <select
            value={`${sortBy}:${sortDir}`}
            onChange={(e) => {
              const [sb, sd] = e.target.value.split(':');
              setSortBy(sb);
              setSortDir(sd as 'asc' | 'desc');
            }}
            className="px-2 py-2 rounded-lg border border-slate-300 text-xs"
            aria-label="Sort customers"
          >
            <option value="created_at:desc">Newest</option>
            <option value="display_name:asc">Name A–Z</option>
            <option value="orders_count:desc">Most Orders</option>
            <option value="last_order_at:desc">Recent Order</option>
          </select>
        </div>
      </div>

      {/* Notices & Errors */}
      {notice ? (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-4 py-3 text-xs font-medium">
          {notice}
        </div>
      ) : null}
      {error ? (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-4 py-3 text-xs font-medium">
          {error}
        </div>
      ) : null}

      {/* Bulk Actions Bar */}
      {selectedIds.length > 0 && canBulkUpdate ? (
        <div className="bg-[#142B4A] text-white rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <CheckSquare className="w-4 h-4 text-[#F28C28]" />
            <span>{selectedIds.length} selected</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={bulkAction}
              onChange={(e) => setBulkAction(e.target.value as typeof bulkAction)}
              className="px-2.5 py-1.5 rounded bg-white text-[#142B4A] text-xs"
              aria-label="Bulk action type"
            >
              <option value="assign_group">Assign Customer Group</option>
              <option value="assign_sales_executive">Assign Sales Executive</option>
              <option value="activate">Set Active</option>
              <option value="deactivate">Set Inactive</option>
              {canArchive ? <option value="archive">Archive Selected</option> : null}
            </select>

            {bulkAction === 'assign_group' ? (
              <select
                value={bulkTargetGroupId}
                onChange={(e) => setBulkTargetGroupId(e.target.value)}
                className="px-2.5 py-1.5 rounded bg-white text-[#142B4A] text-xs"
                aria-label="Bulk target group"
              >
                <option value="">Remove Group</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.nameEn}
                  </option>
                ))}
              </select>
            ) : null}

            {bulkAction === 'assign_sales_executive' ? (
              <select
                value={bulkTargetExecId}
                onChange={(e) => setBulkTargetExecId(e.target.value)}
                className="px-2.5 py-1.5 rounded bg-white text-[#142B4A] text-xs"
                aria-label="Bulk target sales executive"
              >
                <option value="">Unassign</option>
                {executives.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.fullName}
                  </option>
                ))}
              </select>
            ) : null}

            {bulkAction === 'archive' ? (
              <input
                type="text"
                value={bulkReason}
                onChange={(e) => setBulkReason(e.target.value)}
                placeholder="Archive reason..."
                className="px-2.5 py-1.5 rounded bg-white text-[#142B4A] text-xs"
              />
            ) : null}

            <button
              type="button"
              disabled={bulkRunning}
              onClick={() => void handleBulkRun()}
              className="px-3 py-1.5 rounded bg-[#F28C28] hover:bg-[#e07d1d] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {bulkRunning ? 'Applying...' : 'Apply'}
            </button>
          </div>
        </div>
      ) : null}

      {/* Table or Empty State */}
      {items.length === 0 && !loading ? (
        <ErpEmptyState
          title={isBn ? 'কোনো কাস্টমার প্রোফাইল পাওয়া যায়নি' : 'No Customer Profiles Found'}
          description={
            isBn
              ? 'আপনার সার্চ বা ফিল্টারের সাথে কোনো কাস্টমার মেলেনি। নতুন কাস্টমার যুক্ত করুন অথবা CSV/XLSX ইমপোর্ট করুন।'
              : 'No customers match the active filters yet. Create a customer profile or import a spreadsheet to populate the directory.'
          }
          action={
            canCreate ? (
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#142B4A] text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isBn ? 'প্রথম কাস্টমার তৈরি করুন' : 'Create First Customer'}</span>
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  {canBulkUpdate ? (
                    <th className="px-3 py-3 text-left w-8">
                      <input
                        type="checkbox"
                        checked={allVisibleSelected}
                        onChange={(e) =>
                          setSelectedIds(e.target.checked ? items.map((r) => r.id) : [])
                        }
                        aria-label="Select all visible customers"
                      />
                    </th>
                  ) : null}
                  <th className="px-4 py-3 text-left font-semibold">{isBn ? 'কাস্টমার' : 'Customer'}</th>
                  <th className="px-4 py-3 text-left font-semibold">{isBn ? 'যোগাযোগ' : 'Contact'}</th>
                  {showCols.classification ? (
                    <th className="px-4 py-3 text-left font-semibold">{isBn ? 'শ্রেণী' : 'Classification'}</th>
                  ) : null}
                  {showCols.group ? (
                    <th className="px-4 py-3 text-left font-semibold">{isBn ? 'গ্রুপ' : 'Group'}</th>
                  ) : null}
                  {showCols.executive ? (
                    <th className="px-4 py-3 text-left font-semibold">{isBn ? 'এক্সিকিউটিভ' : 'Sales Exec'}</th>
                  ) : null}
                  {showCols.orders ? (
                    <th className="px-4 py-3 text-right font-semibold">{isBn ? 'অর্ডার' : 'Orders'}</th>
                  ) : null}
                  {showCols.value && canViewFinancial ? (
                    <th className="px-4 py-3 text-right font-semibold">{isBn ? 'মোট মূল্য' : 'Order Value'}</th>
                  ) : null}
                  {showCols.district ? (
                    <th className="px-4 py-3 text-left font-semibold">{isBn ? 'জেলা' : 'District'}</th>
                  ) : null}
                  {showCols.terms ? (
                    <th className="px-4 py-3 text-left font-semibold">{isBn ? 'টার্মস' : 'Terms'}</th>
                  ) : null}
                  <th className="px-4 py-3 text-left font-semibold">{isBn ? 'অবস্থা' : 'Status'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((row) => {
                  const checked = selectedIds.includes(row.id);
                  return (
                    <tr key={row.id} className="hover:bg-slate-50/70">
                      {canBulkUpdate ? (
                        <td className="px-3 py-3">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setSelectedIds((prev) =>
                                e.target.checked
                                  ? [...prev, row.id]
                                  : prev.filter((id) => id !== row.id),
                              )
                            }
                            aria-label={`Select ${row.displayName}`}
                          />
                        </td>
                      ) : null}
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => navigate(resolveAdminUrl(`/customers/${row.id}`))}
                          className="text-left group cursor-pointer"
                        >
                          <div className="font-bold text-[#142B4A] group-hover:text-[#F28C28]">
                            {row.displayName}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {row.customerCode}
                            {row.companyName ? ` · ${row.companyName}` : ''}
                          </div>
                        </button>
                      </td>
                      <td className="px-4 py-3">
                        <div className="tabular-nums text-slate-800">{row.phone}</div>
                        {row.email ? (
                          <div className="text-[11px] text-slate-500">{row.email}</div>
                        ) : null}
                      </td>
                      {showCols.classification ? (
                        <td className="px-4 py-3 text-slate-700">
                          {(isBn ? row.classificationNameBn : row.classificationNameEn) || row.customerType}
                        </td>
                      ) : null}
                      {showCols.group ? (
                        <td className="px-4 py-3 text-slate-700">
                          {(isBn ? row.customerGroupNameBn : row.customerGroupNameEn) || '—'}
                        </td>
                      ) : null}
                      {showCols.executive ? (
                        <td className="px-4 py-3 text-slate-700">
                          {row.assignedSalesExecutiveName || '—'}
                        </td>
                      ) : null}
                      {showCols.orders ? (
                        <td className="px-4 py-3 text-right font-semibold tabular-nums text-[#142B4A]">
                          {row.ordersCount}
                        </td>
                      ) : null}
                      {showCols.value && canViewFinancial ? (
                        <td className="px-4 py-3 text-right font-semibold tabular-nums">
                          {formatBdt(row.totalOrderValue)}
                        </td>
                      ) : null}
                      {showCols.district ? (
                        <td className="px-4 py-3 text-slate-600">{row.primaryDistrict || '—'}</td>
                      ) : null}
                      {showCols.terms ? (
                        <td className="px-4 py-3 text-slate-600">
                          {row.paymentTermType.replace(/_/g, ' ')}
                        </td>
                      ) : null}
                      <td className="px-4 py-3">
                        <ErpStatusBadge status={row.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
            <span className="tabular-nums">
              Page {page} of {totalPages} ({total} customers)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1 rounded border border-slate-300 disabled:opacity-40 cursor-pointer"
              >
                Prev
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1 rounded border border-slate-300 disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Customer Modal with Live Duplicate Check */}
      <ErpModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={isBn ? 'নতুন কাস্টমার প্রোফাইল তৈরি করুন' : 'Create Customer Profile'}
        maxWidth="max-w-3xl"
      >
        <form onSubmit={(e) => void handleCreateCustomer(e)} className="space-y-4 text-xs">
          {createError ? (
            <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-lg p-3">
              {createError}
            </div>
          ) : null}

          {dupMatches.length > 0 ? (
            <div className="bg-amber-50 border border-amber-300 rounded-xl p-3.5 space-y-2">
              <div className="flex items-center gap-2 font-bold text-amber-900">
                <AlertTriangle className="w-4 h-4 text-[#F28C28]" />
                <span>Possible Duplicate Customers Detected ({dupMatches.length})</span>
              </div>
              <div className="space-y-1.5">
                {dupMatches.map((m) => (
                  <div
                    key={m.customerId}
                    className="flex items-center justify-between bg-white rounded border border-amber-200 px-3 py-1.5"
                  >
                    <div>
                      <span className="font-semibold text-[#142B4A]">{m.displayName}</span>{' '}
                      <span className="text-slate-500">
                        ({m.customerCode} · {m.phone})
                      </span>
                      <div className="text-[11px] text-amber-800">
                        Matches: {m.matchReasons.join(', ')}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate(resolveAdminUrl(`/customers/${m.customerId}`))}
                      className="text-xs font-semibold text-[#F28C28] hover:underline cursor-pointer"
                    >
                      Open Profile
                    </button>
                  </div>
                ))}
              </div>
              <label className="flex items-center gap-2 pt-1 font-medium text-amber-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={ignoreDuplicateWarning}
                  onChange={(e) => setIgnoreDuplicateWarning(e.target.checked)}
                />
                <span>Confirm creating a separate profile despite duplicate match</span>
              </label>
            </div>
          ) : null}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Customer Type *</label>
              <select
                value={form.customerType}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    customerType: e.target.value as 'individual' | 'business',
                  }))
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              >
                <option value="individual">Individual</option>
                <option value="business">Business / Corporate / Institutional</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Classification</label>
              <select
                value={form.classificationId}
                onChange={(e) => setForm((f) => ({ ...f, classificationId: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              >
                <option value="">Default Classification</option>
                {classifications.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nameEn}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Customer Group</label>
              <select
                value={form.customerGroupId}
                onChange={(e) => setForm((f) => ({ ...f, customerGroupId: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              >
                <option value="">No Group</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.nameEn}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Display Name *</label>
              <input
                type="text"
                required
                value={form.displayName}
                onBlur={() => void runDuplicateCheck()}
                onChange={(e) => setForm((f) => ({ ...f, displayName: e.target.value }))}
                placeholder="e.g., Cumilla Central Madrasa or Md. Karim"
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Company / Organization</label>
              <input
                type="text"
                value={form.companyName}
                onBlur={() => void runDuplicateCheck()}
                onChange={(e) => setForm((f) => ({ ...f, companyName: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Primary Phone (BD) *</label>
              <input
                type="tel"
                required
                value={form.phone}
                onBlur={() => void runDuplicateCheck()}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                placeholder="01XXXXXXXXX"
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">WhatsApp Number</label>
              <input
                type="tel"
                value={form.whatsappNumber}
                onChange={(e) => setForm((f) => ({ ...f, whatsappNumber: e.target.value }))}
                placeholder="01XXXXXXXXX"
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Email Address</label>
              <input
                type="email"
                value={form.email}
                onBlur={() => void runDuplicateCheck()}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Contact Person</label>
              <input
                type="text"
                value={form.contactPerson}
                onChange={(e) => setForm((f) => ({ ...f, contactPerson: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Sales Executive</label>
              <select
                value={form.assignedSalesExecutiveId}
                onChange={(e) =>
                  setForm((f) => ({ ...f, assignedSalesExecutiveId: e.target.value }))
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              >
                <option value="">Default / Self</option>
                {executives.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.fullName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Acquisition Source</label>
              <select
                value={form.customerSource}
                onChange={(e) => setForm((f) => ({ ...f, customerSource: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              >
                <option value="admin_manual">Admin Manual</option>
                <option value="walk_in">Walk-in</option>
                <option value="telephone">Telephone</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="corporate">Corporate</option>
                <option value="institutional">Institutional</option>
                <option value="referral">Referral</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Default Payment Terms</label>
              <select
                value={form.paymentTermType}
                onChange={(e) => setForm((f) => ({ ...f, paymentTermType: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              >
                <option value="advance_required">Advance Required</option>
                <option value="full_payment_required">Full Payment Required</option>
                <option value="partial_advance">Partial Advance</option>
                <option value="payment_on_delivery">Payment on Delivery</option>
                <option value="approved_credit">Approved Credit</option>
              </select>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block font-medium text-slate-700 mb-1">
                Primary Address (Optional)
              </label>
              <input
                type="text"
                value={form.addressLine1}
                onChange={(e) => setForm((f) => ({ ...f, addressLine1: e.target.value }))}
                placeholder="Street / House / Area..."
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">District</label>
              <input
                type="text"
                value={form.district}
                onChange={(e) => setForm((f) => ({ ...f, district: e.target.value }))}
                placeholder="e.g., Cumilla"
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => void runDuplicateCheck()}
              className="px-3 py-2 rounded-lg border border-slate-300 text-slate-700 font-medium hover:bg-slate-50 cursor-pointer"
            >
              Check Duplicates Now
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={createSubmitting}
                className="px-4 py-2 rounded-lg bg-[#142B4A] hover:bg-[#1d3b66] text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                {createSubmitting ? 'Saving...' : 'Create Customer'}
              </button>
            </div>
          </div>
        </form>
      </ErpModal>

      {/* Import CSV / XLSX Modal */}
      <ErpModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title={isBn ? 'কাস্টমার স্প্রেডশিট ইমপোর্ট' : 'Import Customers (CSV or XLSX)'}
        maxWidth="max-w-3xl"
      >
        <div className="space-y-4 text-xs">
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1">
            <div className="font-semibold text-[#142B4A] flex items-center gap-1.5">
              <FileSpreadsheet className="w-4 h-4 text-[#F28C28]" />
              <span>Expected Spreadsheet Columns</span>
            </div>
            <p className="text-slate-600">
              <code>display_name</code>, <code>phone</code> (required), plus optional{' '}
              <code>customer_type</code>, <code>classification_key</code>, <code>company_name</code>,{' '}
              <code>email</code>, <code>whatsapp</code>, <code>district</code>, <code>address_line1</code>.
            </p>
          </div>

          {importError ? (
            <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-lg p-3">
              {importError}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-3">
            <input
              type="file"
              accept=".csv,.xlsx"
              onChange={(e) => {
                setImportFile(e.target.files?.[0] || null);
                setImportPreview(null);
              }}
              className="text-xs"
            />
            <button
              type="button"
              disabled={!importFile || importBusy}
              onClick={() => void handlePreviewImport()}
              className="px-4 py-2 rounded-lg bg-[#142B4A] text-white font-semibold disabled:opacity-50 cursor-pointer"
            >
              {importBusy ? 'Parsing...' : 'Preview & Validate'}
            </button>
          </div>

          {importPreview ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-4 bg-slate-50 border border-slate-200 rounded-lg p-3">
                <span>
                  Total rows: <strong className="tabular-nums">{importPreview.totalRows}</strong>
                </span>
                <span className="text-emerald-700">
                  Valid: <strong className="tabular-nums">{importPreview.validRows}</strong>
                </span>
                <span className="text-amber-700">
                  Duplicate warnings:{' '}
                  <strong className="tabular-nums">{importPreview.duplicateWarningCount}</strong>
                </span>
                <label className="flex items-center gap-1.5 ml-auto cursor-pointer">
                  <input
                    type="checkbox"
                    checked={skipDuplicates}
                    onChange={(e) => setSkipDuplicates(e.target.checked)}
                  />
                  <span>Skip duplicate matches on import</span>
                </label>
              </div>

              <div className="max-h-60 overflow-y-auto border border-slate-200 rounded-lg">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="px-3 py-2 text-left">Row</th>
                      <th className="px-3 py-2 text-left">Name</th>
                      <th className="px-3 py-2 text-left">Phone</th>
                      <th className="px-3 py-2 text-left">Validation / Duplicate Check</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {importPreview.rows.slice(0, 50).map((row) => {
                      const norm = row.normalized as Record<string, unknown>;
                      const errs = (row.errors as string[]) || [];
                      const dups = (row.duplicateMatches as DuplicateCandidateView[]) || [];
                      return (
                        <tr key={String(row.rowNumber)}>
                          <td className="px-3 py-2 tabular-nums">#{String(row.rowNumber)}</td>
                          <td className="px-3 py-2 font-medium">{String(norm.displayName || '—')}</td>
                          <td className="px-3 py-2 tabular-nums">{String(norm.phone || '—')}</td>
                          <td className="px-3 py-2">
                            {errs.length > 0 ? (
                              <span className="text-rose-700 font-medium">{errs.join('; ')}</span>
                            ) : dups.length > 0 ? (
                              <span className="text-amber-700">
                                Matches {dups[0].customerCode} ({dups[0].displayName})
                              </span>
                            ) : (
                              <span className="text-emerald-700">Ready</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setImportOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={importBusy || importPreview.validRows === 0}
                  onClick={() => void handleConfirmImport()}
                  className="px-4 py-2 rounded-lg bg-[#F28C28] text-white font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {importBusy ? 'Importing...' : `Import ${importPreview.validRows} Valid Row(s)`}
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </ErpModal>
    </div>
  );
}
