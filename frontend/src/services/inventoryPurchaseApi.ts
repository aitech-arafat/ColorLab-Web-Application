import { ApiClientError, apiRequest, ensureCsrfToken } from './authApi';
import type {
  InventoryCategoriesUnitsPayload,
  InventoryItemDetailPayload,
  InventoryItemSummary,
  InventoryOverviewPayload,
  PurchaseOverviewPayload,
  SupplierClassificationItem,
  SupplierDetailPayload,
  SupplierSummary,
  WarehouseDetailPayload,
  WarehouseSummary,
} from '../types/erp';

function qs(params: Record<string, string | number | boolean | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') {
      sp.set(k, String(v));
    }
  }
  const str = sp.toString();
  return str ? `?${str}` : '';
}

async function uploadMultipart<T>(path: string, form: FormData): Promise<T> {
  const csrf = await ensureCsrfToken();
  const res = await fetch(`/api/v1${path}`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'X-CSRF-Token': csrf },
    body: form,
  });
  const payload = await res.json().catch(() => null);
  if (!res.ok || !payload?.success) {
    throw new ApiClientError(
      payload?.error?.message || `Upload failed (HTTP ${res.status}).`,
      res.status,
      payload?.error?.code || 'UPLOAD_FAILED',
    );
  }
  return payload.data as T;
}

export const inventoryPurchaseApi = {
  // Inventory Overview & Policy
  getInventoryOverview() {
    return apiRequest<InventoryOverviewPayload>('/admin/inventory/overview');
  },
  updateInventoryPolicy(body: {
    valuationMethod: 'weighted_average' | 'fifo';
    allowNegativeStock?: boolean;
    grnOverReceiptTolerancePercent?: number;
  }) {
    return apiRequest<InventoryOverviewPayload>('/admin/inventory/policy', {
      method: 'PATCH',
      body,
    });
  },
  getCategoriesAndUnits() {
    return apiRequest<InventoryCategoriesUnitsPayload>('/admin/inventory/categories-units');
  },
  createCategory(body: Record<string, unknown>) {
    return apiRequest<{ id: number }>('/admin/inventory/categories', { method: 'POST', body });
  },
  createUnit(body: Record<string, unknown>) {
    return apiRequest<{ id: number }>('/admin/inventory/units', { method: 'POST', body });
  },
  createUnitConversion(body: Record<string, unknown>) {
    return apiRequest<{ id: number }>('/admin/inventory/unit-conversions', { method: 'POST', body });
  },

  // Inventory Items, Barcodes & Import/Export
  listItems(
    params: {
      q?: string;
      categoryId?: number;
      classification?: string;
      warehouseId?: number;
      stockStatus?: string;
      includeArchived?: boolean;
      page?: number;
      limit?: number;
    } = {},
  ) {
    return apiRequest<{
      canViewCosts: boolean;
      items: InventoryItemSummary[];
      total: number;
      page: number;
      limit: number;
    }>(`/admin/inventory/items${qs(params)}`);
  },
  getItemDetail(id: number) {
    return apiRequest<InventoryItemDetailPayload>(`/admin/inventory/items/${id}`);
  },
  createItem(body: Record<string, unknown>) {
    return apiRequest<InventoryItemDetailPayload>('/admin/inventory/items', { method: 'POST', body });
  },
  updateItem(id: number, body: Record<string, unknown>) {
    return apiRequest<InventoryItemDetailPayload>(`/admin/inventory/items/${id}`, {
      method: 'PATCH',
      body,
    });
  },
  archiveItem(id: number) {
    return apiRequest<{ archived: boolean }>(`/admin/inventory/items/${id}/archive`, {
      method: 'POST',
      body: {},
    });
  },
  restoreItem(id: number) {
    return apiRequest<{ restored: boolean }>(`/admin/inventory/items/${id}/restore`, {
      method: 'POST',
      body: {},
    });
  },
  getItemBarcodeAssets(id: number) {
    return apiRequest<{
      barcodeValue: string;
      qrPayload: string;
      code128Svg: string;
      qrSvg: string;
      printableLabelSvg: string;
    }>(`/admin/inventory/items/${id}/barcode`);
  },
  importItemsFile(file: File) {
    const form = new FormData();
    form.append('file', file);
    return uploadMultipart<{
      totalRows: number;
      createdCount: number;
      failedCount: number;
      errors: Array<{ row: number; error: string }>;
    }>('/admin/inventory/items/import', form);
  },
  getItemsExportUrl(format: 'csv' | 'xlsx') {
    return `/api/v1/admin/inventory/items/export?format=${format}`;
  },
  getItemsImportTemplateUrl(format: 'csv' | 'xlsx') {
    return `/api/v1/admin/inventory/items/import-template?format=${format}`;
  },

  // Opening Stocks & Ledger Movements
  listOpeningStocks() {
    return apiRequest<{ canViewCosts: boolean; items: Array<Record<string, any>> }>(
      '/admin/inventory/opening-stocks',
    );
  },
  createOpeningStock(body: Record<string, unknown>) {
    return apiRequest<{ openingStockId: number; documentNumber: string; status: string }>(
      '/admin/inventory/opening-stocks',
      { method: 'POST', body },
    );
  },
  approveOpeningStock(id: number) {
    return apiRequest<{ approved: boolean }>(`/admin/inventory/opening-stocks/${id}/approve`, {
      method: 'POST',
      body: {},
    });
  },
  rejectOpeningStock(id: number, reason: string) {
    return apiRequest<{ rejected: boolean }>(`/admin/inventory/opening-stocks/${id}/reject`, {
      method: 'POST',
      body: { reason },
    });
  },
  listMovements(
    params: {
      inventoryItemId?: number;
      warehouseId?: number;
      movementTypeKey?: string;
      fromDate?: string;
      toDate?: string;
      page?: number;
      limit?: number;
    } = {},
  ) {
    return apiRequest<{
      canViewCosts: boolean;
      items: Array<Record<string, any>>;
      total: number;
    }>(`/admin/inventory/movements${qs(params)}`);
  },

  // Production Integration
  listProductionMaterialQueue() {
    return apiRequest<{
      pendingRequests: Array<Record<string, any>>;
      requirements: Array<Record<string, any>>;
      activeReservations: Array<Record<string, any>>;
    }>('/admin/inventory/production-materials');
  },
  reserveStock(body: Record<string, unknown>) {
    return apiRequest<{ reservationId: number }>('/admin/inventory/reservations', {
      method: 'POST',
      body,
    });
  },
  releaseReservation(id: number) {
    return apiRequest<{ released: boolean }>(`/admin/inventory/reservations/${id}/release`, {
      method: 'POST',
      body: {},
    });
  },
  issueMaterials(body: Record<string, unknown>) {
    return apiRequest<{ materialIssueId: number; issueNumber: string }>(
      '/admin/inventory/material-issues',
      { method: 'POST', body },
    );
  },
  returnMaterials(body: Record<string, unknown>) {
    return apiRequest<{ materialReturnId: number; returnNumber: string }>(
      '/admin/inventory/material-returns',
      { method: 'POST', body },
    );
  },
  reconcileConsumption(body: Record<string, unknown>) {
    return apiRequest<{ materialRequirementId: number; summary: Record<string, any> }>(
      '/admin/inventory/material-reconcile',
      { method: 'POST', body },
    );
  },
  receiveFinishedGoods(body: Record<string, unknown>) {
    return apiRequest<{ finishedGoodsReceiptId: number; receiptNumber: string }>(
      '/admin/inventory/finished-goods-receipts',
      { method: 'POST', body },
    );
  },

  // Transfers, Adjustments, Counts & Quarantine
  listTransfers() {
    return apiRequest<{ items: Array<Record<string, any>> }>('/admin/inventory/transfers');
  },
  createTransfer(body: Record<string, unknown>) {
    return apiRequest<{ transferId: number; transferNumber: string }>('/admin/inventory/transfers', {
      method: 'POST',
      body,
    });
  },
  dispatchTransfer(id: number) {
    return apiRequest<{ dispatched: boolean }>(`/admin/inventory/transfers/${id}/dispatch`, {
      method: 'POST',
      body: {},
    });
  },
  receiveTransfer(id: number, body: Record<string, unknown>) {
    return apiRequest<{ status: string }>(`/admin/inventory/transfers/${id}/receive`, {
      method: 'POST',
      body,
    });
  },
  listAdjustments() {
    return apiRequest<{ canViewCosts: boolean; items: Array<Record<string, any>> }>(
      '/admin/inventory/adjustments',
    );
  },
  createAdjustment(body: Record<string, unknown>) {
    return apiRequest<{ adjustmentId: number; adjustmentNumber: string }>(
      '/admin/inventory/adjustments',
      { method: 'POST', body },
    );
  },
  approveAdjustment(id: number) {
    return apiRequest<{ approved: boolean }>(`/admin/inventory/adjustments/${id}/approve`, {
      method: 'POST',
      body: {},
    });
  },
  rejectAdjustment(id: number, reason: string) {
    return apiRequest<{ rejected: boolean }>(`/admin/inventory/adjustments/${id}/reject`, {
      method: 'POST',
      body: { reason },
    });
  },
  listStockCounts() {
    return apiRequest<{ canViewCosts: boolean; items: Array<Record<string, any>> }>(
      '/admin/inventory/stock-counts',
    );
  },
  createStockCount(body: Record<string, unknown>) {
    return apiRequest<{ stockCountId: number; countNumber: string }>(
      '/admin/inventory/stock-counts',
      { method: 'POST', body },
    );
  },
  submitStockCount(id: number, body: Record<string, unknown>) {
    return apiRequest<{ status: string }>(`/admin/inventory/stock-counts/${id}/submit`, {
      method: 'POST',
      body,
    });
  },
  approveStockCount(id: number) {
    return apiRequest<{ approved: boolean }>(`/admin/inventory/stock-counts/${id}/approve`, {
      method: 'POST',
      body: {},
    });
  },
  listQuarantine() {
    return apiRequest<{ items: Array<Record<string, any>> }>('/admin/inventory/quarantine');
  },
  resolveQuarantine(id: number, body: Record<string, unknown>) {
    return apiRequest<{ resolved: boolean; status: string }>(
      `/admin/inventory/quarantine/${id}/resolve`,
      { method: 'POST', body },
    );
  },
  uploadDocument(
    file: File,
    meta: { entityType: string; entityId: number; documentType: string; notes?: string },
  ) {
    const form = new FormData();
    form.append('file', file);
    form.set('entityType', meta.entityType);
    form.set('entityId', String(meta.entityId));
    form.set('documentType', meta.documentType);
    if (meta.notes) form.set('notes', meta.notes);
    return uploadMultipart<{ id: number; documentUuid: string }>('/admin/inventory/documents', form);
  },
  getDocumentDownloadUrl(uuid: string) {
    return `/api/v1/admin/inventory/documents/${encodeURIComponent(uuid)}/download`;
  },
  getInventoryReports() {
    return apiRequest<Record<string, any>>('/admin/inventory/reports');
  },
  async fetchPrintableStockSummaryHtml(): Promise<string> {
    const res = await fetch('/api/v1/admin/inventory/reports/print-summary', {
      method: 'GET',
      credentials: 'include',
    });
    if (!res.ok) throw new ApiClientError('Unable to load stock summary.', res.status, 'PRINT_FAILED');
    return res.text();
  },

  // Warehouses
  listWarehouses(includeArchived = false) {
    return apiRequest<{
      canViewCosts: boolean;
      valuationConfigured: boolean;
      items: WarehouseSummary[];
    }>(`/admin/warehouses${qs({ includeArchived })}`);
  },
  getWarehouseDetail(id: number) {
    return apiRequest<WarehouseDetailPayload>(`/admin/warehouses/${id}`);
  },
  createWarehouse(body: Record<string, unknown>) {
    return apiRequest<WarehouseDetailPayload>('/admin/warehouses', { method: 'POST', body });
  },
  updateWarehouse(id: number, body: Record<string, unknown>) {
    return apiRequest<WarehouseDetailPayload>(`/admin/warehouses/${id}`, { method: 'PATCH', body });
  },
  createWarehouseLocation(body: Record<string, unknown>) {
    return apiRequest<{ locationId: number }>('/admin/warehouses/locations', {
      method: 'POST',
      body,
    });
  },
  listWarehouseStaffAssignments() {
    return apiRequest<{ items: Array<Record<string, any>> }>('/admin/warehouses/staff-assignments');
  },
  upsertWarehouseStaffAssignment(body: Record<string, unknown>) {
    return apiRequest<{ saved: boolean }>('/admin/warehouses/staff-assignments', {
      method: 'POST',
      body,
    });
  },
  removeWarehouseStaffAssignment(id: number) {
    return apiRequest<{ removed: boolean }>(`/admin/warehouses/staff-assignments/${id}`, {
      method: 'DELETE',
    });
  },

  // Suppliers
  listSupplierClassifications() {
    return apiRequest<{ items: SupplierClassificationItem[] }>('/admin/suppliers/classifications');
  },
  listSuppliers(
    params: {
      q?: string;
      classificationId?: number;
      status?: string;
      includeArchived?: boolean;
      page?: number;
      limit?: number;
    } = {},
  ) {
    return apiRequest<{
      canViewFinancials: boolean;
      classifications: SupplierClassificationItem[];
      items: SupplierSummary[];
      total: number;
    }>(`/admin/suppliers${qs(params)}`);
  },
  getSupplierDetail(id: number) {
    return apiRequest<SupplierDetailPayload>(`/admin/suppliers/${id}`);
  },
  createSupplier(body: Record<string, unknown>) {
    return apiRequest<SupplierDetailPayload>('/admin/suppliers', { method: 'POST', body });
  },
  updateSupplier(id: number, body: Record<string, unknown>) {
    return apiRequest<SupplierDetailPayload>(`/admin/suppliers/${id}`, { method: 'PATCH', body });
  },
  archiveSupplier(id: number) {
    return apiRequest<{ archived: boolean }>(`/admin/suppliers/${id}/archive`, {
      method: 'POST',
      body: {},
    });
  },
  restoreSupplier(id: number) {
    return apiRequest<{ restored: boolean }>(`/admin/suppliers/${id}/restore`, {
      method: 'POST',
      body: {},
    });
  },
  addSupplierContact(id: number, body: Record<string, unknown>) {
    return apiRequest<{ contactId: number }>(`/admin/suppliers/${id}/contacts`, {
      method: 'POST',
      body,
    });
  },
  addSupplierAddress(id: number, body: Record<string, unknown>) {
    return apiRequest<{ addressId: number }>(`/admin/suppliers/${id}/addresses`, {
      method: 'POST',
      body,
    });
  },
  addSupplierNote(id: number, note: string) {
    return apiRequest<{ noteId: number }>(`/admin/suppliers/${id}/notes`, {
      method: 'POST',
      body: { note },
    });
  },
  upsertSupplierItem(id: number, body: Record<string, unknown>) {
    return apiRequest<{ saved: boolean }>(`/admin/suppliers/${id}/items`, {
      method: 'POST',
      body,
    });
  },
  importSuppliersFile(file: File) {
    const form = new FormData();
    form.append('file', file);
    return uploadMultipart<{
      totalRows: number;
      createdCount: number;
      failedCount: number;
      errors: Array<{ row: number; error: string }>;
    }>('/admin/suppliers/import', form);
  },
  getSuppliersExportUrl(format: 'csv' | 'xlsx') {
    return `/api/v1/admin/suppliers/export?format=${format}`;
  },

  // Purchases
  getPurchasesOverview() {
    return apiRequest<PurchaseOverviewPayload>('/admin/purchases/overview');
  },
  listRequisitions() {
    return apiRequest<{ canViewCosts: boolean; items: Array<Record<string, any>> }>(
      '/admin/purchases/requisitions',
    );
  },
  createRequisition(body: Record<string, unknown>) {
    return apiRequest<{ requisitionId: number }>('/admin/purchases/requisitions', {
      method: 'POST',
      body,
    });
  },
  generateLowStockRequisition(warehouseId: number) {
    return apiRequest<{ requisitionId: number; linesCount: number }>(
      '/admin/purchases/requisitions/auto-low-stock',
      { method: 'POST', body: { warehouseId } },
    );
  },
  approveRequisition(id: number) {
    return apiRequest<{ approved: boolean }>(`/admin/purchases/requisitions/${id}/approve`, {
      method: 'POST',
      body: {},
    });
  },
  rejectRequisition(id: number, reason: string) {
    return apiRequest<{ rejected: boolean }>(`/admin/purchases/requisitions/${id}/reject`, {
      method: 'POST',
      body: { reason },
    });
  },
  listQuotations() {
    return apiRequest<{ canViewCosts: boolean; items: Array<Record<string, any>> }>(
      '/admin/purchases/quotations',
    );
  },
  createQuotation(body: Record<string, unknown>) {
    return apiRequest<{ quotationId: number }>('/admin/purchases/quotations', {
      method: 'POST',
      body,
    });
  },
  compareQuotationsForItem(inventoryItemId: number) {
    return apiRequest<{ canViewCosts: boolean; candidates: Array<Record<string, any>> }>(
      `/admin/purchases/quotations/compare/${inventoryItemId}`,
    );
  },
  listPurchaseOrders(outsourcedOnly = false) {
    return apiRequest<{ canViewCosts: boolean; items: Array<Record<string, any>> }>(
      `/admin/purchases/orders${qs({ outsourcedOnly: outsourcedOnly ? 'true' : undefined })}`,
    );
  },
  createPurchaseOrder(body: Record<string, unknown>) {
    return apiRequest<Record<string, any>>('/admin/purchases/orders', { method: 'POST', body });
  },
  getPurchaseOrderDetail(id: number) {
    return apiRequest<Record<string, any>>(`/admin/purchases/orders/${id}`);
  },
  async fetchPrintablePoHtml(id: number): Promise<string> {
    const res = await fetch(`/api/v1/admin/purchases/orders/${id}/print`, {
      method: 'GET',
      credentials: 'include',
    });
    if (!res.ok) throw new ApiClientError('Unable to load printable PO.', res.status, 'PRINT_FAILED');
    return res.text();
  },
  approvePurchaseOrder(id: number) {
    return apiRequest<Record<string, any>>(`/admin/purchases/orders/${id}/approve`, {
      method: 'POST',
      body: {},
    });
  },
  cancelPurchaseOrder(id: number, reason: string) {
    return apiRequest<{ cancelled: boolean }>(`/admin/purchases/orders/${id}/cancel`, {
      method: 'POST',
      body: { reason },
    });
  },
  listGoodsReceipts() {
    return apiRequest<{ canViewCosts: boolean; items: Array<Record<string, any>> }>(
      '/admin/purchases/goods-receipts',
    );
  },
  createGoodsReceipt(body: Record<string, unknown>) {
    return apiRequest<Record<string, any>>('/admin/purchases/goods-receipts', {
      method: 'POST',
      body,
    });
  },
  listSupplierInvoices() {
    return apiRequest<{ canViewCosts: boolean; items: Array<Record<string, any>> }>(
      '/admin/purchases/invoices',
    );
  },
  createSupplierInvoice(body: Record<string, unknown>) {
    return apiRequest<Record<string, any>>('/admin/purchases/invoices', {
      method: 'POST',
      body,
    });
  },
  approveSupplierInvoice(id: number) {
    return apiRequest<Record<string, any>>(`/admin/purchases/invoices/${id}/approve`, {
      method: 'POST',
      body: {},
    });
  },
  listReturnsAndAdjustments() {
    return apiRequest<{
      canViewCosts: boolean;
      returns: Array<Record<string, any>>;
      adjustments: Array<Record<string, any>>;
    }>('/admin/purchases/returns-adjustments');
  },
  createPurchaseReturn(body: Record<string, unknown>) {
    return apiRequest<Record<string, any>>('/admin/purchases/returns', { method: 'POST', body });
  },
  createPurchaseAdjustment(body: Record<string, unknown>) {
    return apiRequest<Record<string, any>>('/admin/purchases/adjustments', {
      method: 'POST',
      body,
    });
  },
  getPurchaseReports() {
    return apiRequest<{
      canViewCosts: boolean;
      spendBySupplier: Array<Record<string, any>>;
      poReceivingSummary: Array<Record<string, any>>;
    }>('/admin/purchases/reports');
  },
};
