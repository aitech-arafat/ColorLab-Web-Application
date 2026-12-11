import { ApiClientError, apiRequest, ensureCsrfToken } from './authApi';
import type {
  ArtworkSummaryResponse,
  CustomerActivityResponse,
  CustomerClassificationView,
  CustomerCommunicationView,
  CustomerContactView,
  CustomerCrmAddressView,
  CustomerDetailView,
  CustomerDocumentView,
  CustomerFollowUpView,
  CustomerGroupView,
  CustomerInquiryView,
  CustomerListItemView,
  CustomerNoteView,
  CustomerOrderProductionTracking,
  CustomerServiceIssueView,
  CustomerSpecialPricingView,
  CustomerTimelineEntry,
  DashboardActionItem,
  DashboardDatePreset,
  DashboardOverviewData,
  DuplicateCandidateView,
  GlobalSearchGroup,
  MachineAvailabilityWindowItem,
  NotificationItem,
  OperationalReportsData,
  OrderActivityResponse,
  ProductionCalendarPayload,
  ProductionDashboardPayload,
  ProductionEligibilityResult,
  ProductionJobDetailData,
  ProductionJobListItem,
  ProductionMachineItem,
  ProductionOperationalReports,
  QuotationSummaryResponse,
  UnifiedAuditLogItem,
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

export const erpApi = {
  // Dashboard & Operational Analytics
  getDashboardOverview(params: { preset?: DashboardDatePreset; from?: string; to?: string }) {
    return apiRequest<DashboardOverviewData>(`/admin/dashboard/overview${qs(params)}`);
  },
  getOrderActivity(params: { preset?: DashboardDatePreset; from?: string; to?: string }) {
    return apiRequest<OrderActivityResponse>(`/admin/dashboard/order-activity${qs(params)}`);
  },
  getCustomerActivity(params: { preset?: DashboardDatePreset; from?: string; to?: string }) {
    return apiRequest<CustomerActivityResponse>(`/admin/dashboard/customer-activity${qs(params)}`);
  },
  getQuotationSummary(params: { preset?: DashboardDatePreset; from?: string; to?: string }) {
    return apiRequest<QuotationSummaryResponse>(`/admin/dashboard/quotation-summary${qs(params)}`);
  },
  getArtworkSummary(params: { preset?: DashboardDatePreset; from?: string; to?: string }) {
    return apiRequest<ArtworkSummaryResponse>(`/admin/dashboard/artwork-summary${qs(params)}`);
  },
  getActionCenter() {
    return apiRequest<{ items: DashboardActionItem[] }>('/admin/dashboard/action-center');
  },
  globalSearch(q: string) {
    return apiRequest<{ query: string; groups: GlobalSearchGroup[] }>(`/admin/search${qs({ q })}`);
  },
  getOperationalReports(params: { preset?: DashboardDatePreset; from?: string; to?: string }) {
    return apiRequest<OperationalReportsData>(`/admin/reports/operational${qs(params)}`);
  },

  // Notifications
  listNotifications(params: {
    isRead?: 'all' | 'unread' | 'read';
    eventKey?: string;
    page?: number;
    limit?: number;
  } = {}) {
    return apiRequest<{
      items: NotificationItem[];
      total: number;
      unreadCount: number;
      page: number;
      limit: number;
    }>(`/admin/notifications${qs(params)}`);
  },
  markNotificationRead(id: number) {
    return apiRequest<{ marked: boolean }>(`/admin/notifications/${id}/read`, { method: 'POST' });
  },
  markAllNotificationsRead() {
    return apiRequest<{ updatedCount: number }>('/admin/notifications/read-all', { method: 'POST' });
  },

  // Audit Logs
  listAuditLogs(params: {
    source?: 'all' | 'system' | 'activity' | 'security';
    moduleKey?: string;
    actionType?: string;
    q?: string;
    from?: string;
    to?: string;
    page?: number;
    limit?: number;
  }) {
    return apiRequest<{ items: UnifiedAuditLogItem[]; total: number; page: number; limit: number }>(
      `/admin/audit-logs${qs(params)}`,
    );
  },

  // Customers & Classifications
  listClassifications() {
    return apiRequest<{ classifications: CustomerClassificationView[] }>(
      '/admin/customer-classifications',
    );
  },
  createClassification(body: Record<string, unknown>) {
    return apiRequest<{ id: number }>('/admin/customer-classifications', { method: 'POST', body });
  },
  updateClassification(id: number, body: Record<string, unknown>) {
    return apiRequest<{ updated: boolean }>(`/admin/customer-classifications/${id}`, {
      method: 'PATCH',
      body,
    });
  },
  listSalesExecutives() {
    return apiRequest<{ executives: Array<{ id: number; fullName: string; email: string }> }>(
      '/admin/customers/sales-executives',
    );
  },
  listCustomers(params: {
    q?: string;
    customerType?: string;
    classificationId?: number;
    customerGroupId?: number;
    status?: string;
    assignedSalesExecutiveId?: number;
    sortBy?: string;
    sortDir?: 'asc' | 'desc';
    page?: number;
    limit?: number;
  }) {
    return apiRequest<{
      items: CustomerListItemView[];
      total: number;
      page: number;
      limit: number;
    }>(`/admin/customers${qs(params)}`);
  },
  checkDuplicates(body: Record<string, unknown>) {
    return apiRequest<{ matches: DuplicateCandidateView[] }>(
      '/admin/customers/duplicate-check',
      { method: 'POST', body },
    );
  },
  createCustomer(body: Record<string, unknown>) {
    return apiRequest<{ customer: CustomerDetailView }>('/admin/customers', { method: 'POST', body });
  },
  getCustomer(id: number) {
    return apiRequest<{ customer: CustomerDetailView }>(`/admin/customers/${id}`);
  },
  updateCustomer(id: number, body: Record<string, unknown>) {
    return apiRequest<{ customer: CustomerDetailView }>(`/admin/customers/${id}`, {
      method: 'PATCH',
      body,
    });
  },
  archiveCustomer(id: number, reason: string) {
    return apiRequest<{ customer: CustomerDetailView }>(`/admin/customers/${id}/archive`, {
      method: 'POST',
      body: { reason },
    });
  },
  restoreCustomer(id: number) {
    return apiRequest<{ customer: CustomerDetailView }>(`/admin/customers/${id}/restore`, {
      method: 'POST',
    });
  },
  assignCustomer(id: number, salesExecutiveId: number | null, reason?: string) {
    return apiRequest<{ customer: CustomerDetailView }>(`/admin/customers/${id}/assign`, {
      method: 'POST',
      body: { salesExecutiveId, reason },
    });
  },
  bulkCustomerAction(body: {
    customerIds: number[];
    action: 'assign_group' | 'assign_sales_executive' | 'activate' | 'deactivate' | 'archive';
    customerGroupId?: number | null;
    salesExecutiveId?: number | null;
    reason?: string;
  }) {
    return apiRequest<{ updatedCount: number; failedCount: number }>('/admin/customers/bulk-actions', {
      method: 'POST',
      body,
    });
  },
  updatePaymentTerms(id: number, body: Record<string, unknown>) {
    return apiRequest<{ customer: CustomerDetailView }>(`/admin/customers/${id}/payment-terms`, {
      method: 'PATCH',
      body,
    });
  },
  applyCreditDecision(id: number, body: Record<string, unknown>) {
    return apiRequest<{ customer: CustomerDetailView }>(`/admin/customers/${id}/credit-decision`, {
      method: 'POST',
      body,
    });
  },
  linkAccount(id: number, body: Record<string, unknown>) {
    return apiRequest<{
      customer: CustomerDetailView;
      invitationEmailSent: boolean;
      smtpConfigured: boolean;
    }>(`/admin/customers/${id}/link-account`, { method: 'POST', body });
  },
  listContacts(id: number) {
    return apiRequest<{ contacts: CustomerContactView[] }>(`/admin/customers/${id}/contacts`);
  },
  createContact(id: number, body: Record<string, unknown>) {
    return apiRequest<{ id: number; contacts: CustomerContactView[] }>(
      `/admin/customers/${id}/contacts`,
      { method: 'POST', body },
    );
  },
  deleteContact(id: number, contactId: number) {
    return apiRequest<{ archived: boolean }>(`/admin/customers/${id}/contacts/${contactId}`, {
      method: 'DELETE',
    });
  },
  listAddresses(id: number) {
    return apiRequest<{ addresses: CustomerCrmAddressView[] }>(`/admin/customers/${id}/addresses`);
  },
  createAddress(id: number, body: Record<string, unknown>) {
    return apiRequest<{ id: number; addresses: CustomerCrmAddressView[] }>(
      `/admin/customers/${id}/addresses`,
      { method: 'POST', body },
    );
  },
  archiveAddress(id: number, addressId: number) {
    return apiRequest<{ archived: boolean }>(`/admin/customers/${id}/addresses/${addressId}`, {
      method: 'DELETE',
    });
  },
  listNotes(id: number) {
    return apiRequest<{ notes: CustomerNoteView[] }>(`/admin/customers/${id}/notes`);
  },
  createNote(id: number, body: Record<string, unknown>) {
    return apiRequest<{ id: number; notes: CustomerNoteView[] }>(
      `/admin/customers/${id}/notes`,
      { method: 'POST', body },
    );
  },
  listSpecialPricing(id: number) {
    return apiRequest<{ items: CustomerSpecialPricingView[] }>(
      `/admin/customers/${id}/special-pricing`,
    );
  },
  createSpecialPricing(id: number, body: Record<string, unknown>) {
    return apiRequest<{ id: number; items: CustomerSpecialPricingView[] }>(
      `/admin/customers/${id}/special-pricing`,
      { method: 'POST', body },
    );
  },
  getCustomerOrders(id: number) {
    return apiRequest<{ orders: Array<Record<string, unknown>> }>(`/admin/customers/${id}/orders`);
  },
  getCustomerQuotations(id: number) {
    return apiRequest<{ quotations: Array<Record<string, unknown>> }>(
      `/admin/customers/${id}/quotations`,
    );
  },
  getCustomerArtwork(id: number) {
    return apiRequest<{ artwork: Array<Record<string, unknown>> }>(`/admin/customers/${id}/artwork`);
  },
  getCustomerPayments(id: number) {
    return apiRequest<{ summary: Record<string, unknown> }>(`/admin/customers/${id}/payments`);
  },
  getCustomerTimeline(id: number) {
    return apiRequest<{ timeline: CustomerTimelineEntry[] }>(`/admin/customers/${id}/activity`);
  },
  listCustomerCommunications(id: number) {
    return apiRequest<{ communications: CustomerCommunicationView[] }>(
      `/admin/customers/${id}/communications`,
    );
  },
  createCustomerCommunication(id: number, body: Record<string, unknown>) {
    return apiRequest<{ id: number; communications: CustomerCommunicationView[] }>(
      `/admin/customers/${id}/communications`,
      { method: 'POST', body },
    );
  },
  listCustomerDocuments(id: number) {
    return apiRequest<{ documents: CustomerDocumentView[] }>(`/admin/customers/${id}/documents`);
  },
  async uploadCustomerDocument(id: number, formData: FormData) {
    const token = await ensureCsrfToken();
    const res = await fetch(`/api/v1/admin/customers/${id}/documents`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'X-CSRF-Token': token },
      body: formData,
    });
    const json = (await res.json().catch(() => null)) as {
      success?: boolean;
      data?: { id: number; documents: CustomerDocumentView[] };
      error?: { code?: string; message?: string };
    } | null;
    if (!res.ok || !json?.success || !json.data) {
      throw new ApiClientError(
        json?.error?.message || 'Document upload failed.',
        res.status,
        json?.error?.code || 'UPLOAD_FAILED',
      );
    }
    return json.data;
  },
  archiveCustomerDocument(id: number, docId: number) {
    return apiRequest<{ archived: boolean }>(`/admin/customers/${id}/documents/${docId}/archive`, {
      method: 'POST',
    });
  },
  async previewCustomerImport(file: File) {
    const token = await ensureCsrfToken();
    const fd = new FormData();
    fd.append('file', file);
    const res = await fetch('/api/v1/admin/customers/import/preview', {
      method: 'POST',
      credentials: 'include',
      headers: { 'X-CSRF-Token': token },
      body: fd,
    });
    const json = (await res.json().catch(() => null)) as {
      success?: boolean;
      data?: {
        totalRows: number;
        validRows: number;
        duplicateWarningCount: number;
        rows: Array<Record<string, unknown>>;
      };
      error?: { code?: string; message?: string };
    } | null;
    if (!res.ok || !json?.success || !json.data) {
      throw new ApiClientError(
        json?.error?.message || 'Import preview failed.',
        res.status,
        json?.error?.code || 'IMPORT_PREVIEW_FAILED',
      );
    }
    return json.data;
  },
  confirmCustomerImport(body: { skipDuplicates: boolean; rows: Array<Record<string, unknown>> }) {
    return apiRequest<{ importedCount: number; skippedCount: number }>(
      '/admin/customers/import/confirm',
      { method: 'POST', body },
    );
  },

  // Customer Groups
  listCustomerGroups() {
    return apiRequest<{ groups: CustomerGroupView[] }>('/admin/customer-groups');
  },
  getCustomerGroup(id: number) {
    return apiRequest<{
      group: CustomerGroupView;
      members: Array<Record<string, unknown>>;
      specialPricing: CustomerSpecialPricingView[];
    }>(`/admin/customer-groups/${id}`);
  },
  createCustomerGroup(body: Record<string, unknown>) {
    return apiRequest<{ group: CustomerGroupView }>('/admin/customer-groups', {
      method: 'POST',
      body,
    });
  },
  updateCustomerGroup(id: number, body: Record<string, unknown>) {
    return apiRequest<{ group: CustomerGroupView }>(`/admin/customer-groups/${id}`, {
      method: 'PATCH',
      body,
    });
  },
  archiveCustomerGroup(id: number) {
    return apiRequest<{ group: CustomerGroupView }>(`/admin/customer-groups/${id}/archive`, {
      method: 'POST',
    });
  },
  restoreCustomerGroup(id: number) {
    return apiRequest<{ group: CustomerGroupView }>(`/admin/customer-groups/${id}/restore`, {
      method: 'POST',
    });
  },
  createGroupSpecialPricing(id: number, body: Record<string, unknown>) {
    return apiRequest<{ id: number; items: CustomerSpecialPricingView[] }>(
      `/admin/customer-groups/${id}/special-pricing`,
      { method: 'POST', body },
    );
  },

  // CRM Workspace, Inquiries, Follow-ups & Service Issues
  getCrmWorkspace() {
    return apiRequest<{
      scope: 'organization' | 'assigned';
      assignedCustomersCount: number;
      pendingFollowUpsCount: number;
      overdueFollowUpsCount: number;
      activeInquiriesCount: number;
      newInquiriesCount: number;
      openServiceIssuesCount: number;
      recentCommunications: Array<{
        id: number;
        customerId: number;
        customerCode: string;
        customerName: string;
        channel: string;
        direction: string;
        subject: string;
        summary: string;
        communicationAt: string;
        staffName: string | null;
      }>;
    }>('/admin/crm/workspace');
  },
  listInquiries(params: { status?: string; q?: string; page?: number; limit?: number } = {}) {
    return apiRequest<{ items: CustomerInquiryView[]; total: number; page: number; limit: number }>(
      `/admin/crm/inquiries${qs(params)}`,
    );
  },
  createInquiry(body: Record<string, unknown>) {
    return apiRequest<{ inquiry: CustomerInquiryView }>('/admin/crm/inquiries', {
      method: 'POST',
      body,
    });
  },
  updateInquiry(id: number, body: Record<string, unknown>) {
    return apiRequest<{ inquiry: CustomerInquiryView }>(`/admin/crm/inquiries/${id}`, {
      method: 'PATCH',
      body,
    });
  },
  convertInquiryToQuotation(id: number) {
    return apiRequest<{
      inquiry: CustomerInquiryView;
      quotation: { id: number; quoteNumber: string };
    }>(`/admin/crm/inquiries/${id}/create-quotation`, { method: 'POST' });
  },
  listFollowUps(params: {
    status?: string;
    overdueOnly?: boolean;
    customerId?: number;
    page?: number;
    limit?: number;
  } = {}) {
    return apiRequest<{ items: CustomerFollowUpView[]; total: number; page: number; limit: number }>(
      `/admin/crm/follow-ups${qs(params)}`,
    );
  },
  createFollowUp(body: Record<string, unknown>) {
    return apiRequest<{ id: number }>('/admin/crm/follow-ups', { method: 'POST', body });
  },
  completeFollowUp(id: number, completionNotes: string) {
    return apiRequest<{ updated: boolean }>(`/admin/crm/follow-ups/${id}/complete`, {
      method: 'POST',
      body: { completionNotes },
    });
  },
  cancelFollowUp(id: number, reason?: string) {
    return apiRequest<{ updated: boolean }>(`/admin/crm/follow-ups/${id}/cancel`, {
      method: 'POST',
      body: { reason },
    });
  },
  listServiceIssues(params: {
    status?: string;
    priority?: string;
    customerId?: number;
    q?: string;
    page?: number;
    limit?: number;
  } = {}) {
    return apiRequest<{
      items: CustomerServiceIssueView[];
      total: number;
      page: number;
      limit: number;
    }>(`/admin/crm/service-issues${qs(params)}`);
  },
  createServiceIssue(body: Record<string, unknown>) {
    return apiRequest<{ id: number; issueNumber: string }>('/admin/crm/service-issues', {
      method: 'POST',
      body,
    });
  },
  updateServiceIssue(id: number, body: Record<string, unknown>) {
    return apiRequest<{ updated: boolean }>(`/admin/crm/service-issues/${id}`, {
      method: 'PATCH',
      body,
    });
  },
  resolveServiceIssue(id: number, resolutionNotes: string) {
    return apiRequest<{ updated: boolean }>(`/admin/crm/service-issues/${id}/resolve`, {
      method: 'POST',
      body: { resolutionNotes, status: 'resolved' },
    });
  },

  // Customer Portal Overview & Profile
  getCustomerPortalOverview() {
    return apiRequest<{
      profile: {
        customerId: number;
        customerCode: string;
        customerType: string;
        classificationNameEn: string | null;
        classificationNameBn: string | null;
        displayName: string;
        companyName: string | null;
        contactPerson: string | null;
        phone: string;
        alternatePhone: string | null;
        whatsappNumber: string | null;
        email: string | null;
        preferredLanguage: 'en' | 'bn';
        preferredChannel: 'phone' | 'whatsapp' | 'email' | 'in_person' | 'portal';
        taxBinTin: string | null;
        memberSince: string;
      };
      summary: {
        totalOrders: number;
        activeOrders: number;
        totalQuotes: number;
        pendingDecisionQuotes: number;
        totalArtwork: number;
        awaitingApprovalArtwork: number;
        unreadNotifications: number;
      };
      recentOrders: Array<{
        id: number;
        orderNumber: string;
        trackingId: string;
        statusKey: string;
        statusNameEn: string;
        statusNameBn: string;
        totalAmount: number;
        createdAt: string;
      }>;
    }>('/customer/overview');
  },
  updateCustomerPortalProfile(body: Record<string, unknown>) {
    return apiRequest<Awaited<ReturnType<typeof erpApi.getCustomerPortalOverview>>>(
      '/customer/profile',
      { method: 'PATCH', body },
    );
  },
  listCustomerNotifications(params: { page?: number; limit?: number } = {}) {
    return apiRequest<{ items: NotificationItem[]; total: number; unreadCount: number }>(
      `/customer/notifications${qs(params)}`,
    );
  },
  markCustomerNotificationRead(id: number) {
    return apiRequest<{ marked: boolean }>(`/customer/notifications/${id}/read`, { method: 'POST' });
  },

  // ===========================================================================
  // Phase 10 — Commercial Printing Production Management
  // ===========================================================================
  getProductionDashboard() {
    return apiRequest<ProductionDashboardPayload>('/admin/production/dashboard');
  },
  listProductionJobs(
    params: {
      status?: string;
      stageKey?: string;
      priority?: string;
      search?: string;
      assignedOnly?: boolean;
      limit?: number;
      offset?: number;
    } = {},
  ) {
    return apiRequest<{ items: ProductionJobListItem[]; total: number }>(
      `/admin/production/jobs${qs(params)}`,
    );
  },
  checkProductionOrderEligibility(orderId: number) {
    return apiRequest<ProductionEligibilityResult>(`/admin/production/orders/${orderId}/eligibility`);
  },
  createProductionJob(body: Record<string, unknown>) {
    return apiRequest<ProductionJobDetailData>('/admin/production/jobs', {
      method: 'POST',
      body,
    });
  },
  getProductionJobDetail(idOrNumber: string | number) {
    return apiRequest<ProductionJobDetailData>(`/admin/production/jobs/${idOrNumber}`);
  },
  async fetchPrintableJobCardHtml(idOrNumber: string | number): Promise<string> {
    const res = await fetch(`/api/v1/admin/production/jobs/${idOrNumber}/print-card`, {
      method: 'GET',
      credentials: 'include',
    });
    if (!res.ok) {
      throw new ApiClientError('Unable to load printable job card.', res.status, 'PRINT_CARD_FAILED');
    }
    return res.text();
  },
  updateProductionJobCard(jobCardId: number, body: Record<string, unknown>) {
    return apiRequest<ProductionJobDetailData>(`/admin/production/job-cards/${jobCardId}`, {
      method: 'PATCH',
      body,
    });
  },
  transitionProductionStage(jobCardId: number, body: Record<string, unknown>) {
    return apiRequest<ProductionJobDetailData>(`/admin/production/job-cards/${jobCardId}/stage`, {
      method: 'POST',
      body,
    });
  },
  holdProductionJob(jobCardId: number, body: Record<string, unknown>) {
    return apiRequest<ProductionJobDetailData>(`/admin/production/job-cards/${jobCardId}/hold`, {
      method: 'POST',
      body,
    });
  },
  resumeProductionJob(jobCardId: number, body: Record<string, unknown>) {
    return apiRequest<ProductionJobDetailData>(`/admin/production/job-cards/${jobCardId}/resume`, {
      method: 'POST',
      body,
    });
  },
  addProductionTask(jobCardId: number, body: Record<string, unknown>) {
    return apiRequest<ProductionJobDetailData>(`/admin/production/job-cards/${jobCardId}/tasks`, {
      method: 'POST',
      body,
    });
  },
  performProductionTaskAction(taskId: number, body: Record<string, unknown>) {
    return apiRequest<ProductionJobDetailData>(`/admin/production/tasks/${taskId}/action`, {
      method: 'POST',
      body,
    });
  },
  listProductionCalendar(
    params: { startDate?: string; endDate?: string; machineId?: number; staffId?: number } = {},
  ) {
    return apiRequest<ProductionCalendarPayload>(`/admin/production/calendar${qs(params)}`);
  },
  createProductionSchedule(body: Record<string, unknown>) {
    return apiRequest<{ scheduleId: number; conflicts: unknown[] }>('/admin/production/schedules', {
      method: 'POST',
      body,
    });
  },
  updateProductionSchedule(scheduleId: number, body: Record<string, unknown>) {
    return apiRequest<{ updated: boolean; conflicts: unknown[] }>(
      `/admin/production/schedules/${scheduleId}`,
      { method: 'PATCH', body },
    );
  },
  listProductionMachines() {
    return apiRequest<{
      machines: ProductionMachineItem[];
      windows: MachineAvailabilityWindowItem[];
    }>('/admin/production/machines');
  },
  updateProductionMachine(machineId: number, body: Record<string, unknown>) {
    return apiRequest<{ updated: boolean }>(`/admin/production/machines/${machineId}`, {
      method: 'PATCH',
      body,
    });
  },
  createProductionMachineWindow(machineId: number, body: Record<string, unknown>) {
    return apiRequest<{ windowId: number; impactedSchedulesCount: number }>(
      `/admin/production/machines/${machineId}/windows`,
      { method: 'POST', body },
    );
  },
  resolveProductionMachineWindow(windowId: number, body: Record<string, unknown>) {
    return apiRequest<{ resolved: boolean }>(`/admin/production/machine-windows/${windowId}`, {
      method: 'PATCH',
      body,
    });
  },
  updateProductionMaterial(materialReqId: number, body: Record<string, unknown>) {
    return apiRequest<ProductionJobDetailData>(`/admin/production/materials/${materialReqId}`, {
      method: 'PATCH',
      body,
    });
  },
  createProductionMaterialRequest(materialReqId: number, body: Record<string, unknown>) {
    return apiRequest<ProductionJobDetailData>(
      `/admin/production/materials/${materialReqId}/requests`,
      { method: 'POST', body },
    );
  },
  createProductionQcInspection(jobCardId: number, body: Record<string, unknown>) {
    return apiRequest<ProductionJobDetailData>(`/admin/production/job-cards/${jobCardId}/qc`, {
      method: 'POST',
      body,
    });
  },
  async uploadProductionQcEvidence(
    qcRecordId: number,
    files: File[],
    meta: { evidenceType?: string; defectId?: number | null; notes?: string },
  ): Promise<{ uploaded: Array<Record<string, unknown>> }> {
    const form = new FormData();
    files.forEach((f) => form.append('files', f));
    if (meta.evidenceType) form.set('evidenceType', meta.evidenceType);
    if (meta.defectId) form.set('defectId', String(meta.defectId));
    if (meta.notes) form.set('notes', meta.notes);
    const csrf = await ensureCsrfToken();
    const res = await fetch(`/api/v1/admin/production/qc/${qcRecordId}/evidence`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'X-CSRF-Token': csrf },
      body: form,
    });
    const payload = await res.json();
    if (!res.ok || !payload.success) {
      throw new ApiClientError(
        payload?.error?.message || 'Failed to upload QC evidence.',
        res.status,
        payload?.error?.code || 'QC_EVIDENCE_UPLOAD_FAILED',
      );
    }
    return payload.data;
  },
  getQcEvidenceDownloadUrl(evidenceUuid: string, mode: 'download' | 'preview' = 'preview'): string {
    return `/api/v1/production/qc-evidence/${encodeURIComponent(evidenceUuid)}?mode=${mode}`;
  },
  createProductionRework(jobCardId: number, body: Record<string, unknown>) {
    return apiRequest<ProductionJobDetailData>(`/admin/production/job-cards/${jobCardId}/rework`, {
      method: 'POST',
      body,
    });
  },
  resolveProductionRework(reworkId: number, body: Record<string, unknown>) {
    return apiRequest<ProductionJobDetailData>(`/admin/production/rework/${reworkId}`, {
      method: 'PATCH',
      body,
    });
  },
  createProductionReprint(jobCardId: number, body: Record<string, unknown>) {
    return apiRequest<ProductionJobDetailData>(`/admin/production/job-cards/${jobCardId}/reprint`, {
      method: 'POST',
      body,
    });
  },
  recordProductionWastage(jobCardId: number, body: Record<string, unknown>) {
    return apiRequest<ProductionJobDetailData>(
      `/admin/production/job-cards/${jobCardId}/wastage`,
      { method: 'POST', body },
    );
  },
  recordProductionCost(jobCardId: number, body: Record<string, unknown>) {
    return apiRequest<ProductionJobDetailData>(`/admin/production/job-cards/${jobCardId}/costs`, {
      method: 'POST',
      body,
    });
  },
  createProductionChangeRequest(jobCardId: number, body: Record<string, unknown>) {
    return apiRequest<ProductionJobDetailData>(
      `/admin/production/job-cards/${jobCardId}/change-requests`,
      { method: 'POST', body },
    );
  },
  createProductionPackage(jobCardId: number, body: Record<string, unknown>) {
    return apiRequest<ProductionJobDetailData>(
      `/admin/production/job-cards/${jobCardId}/packages`,
      { method: 'POST', body },
    );
  },
  completeProductionJob(jobCardId: number, body: Record<string, unknown>) {
    return apiRequest<ProductionJobDetailData>(
      `/admin/production/job-cards/${jobCardId}/complete`,
      { method: 'POST', body },
    );
  },
  getProductionOperationalReports() {
    return apiRequest<ProductionOperationalReports>('/admin/production/reports');
  },
  getCustomerOrderProductionTracking(orderIdOrNumber: string | number) {
    return apiRequest<CustomerOrderProductionTracking>(
      `/customer/production/orders/${orderIdOrNumber}`,
    );
  },
};
