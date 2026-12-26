import { ApiClientError, apiRequest, ensureCsrfToken } from './authApi';
import type {
  CodCollectionRecord,
  CourierProviderRecord,
  CourierSettlementRecord,
  DeliveryFailureReasonRecord,
  DeliveryMethodRecord,
  DeliveryOverviewPayload,
  DeliveryPricingRuleRecord,
  DeliveryQuoteResult,
  DeliveryReportsPayload,
  DeliveryStaffOption,
  DeliveryZoneRecord,
  IncidentRecord,
  PublicTrackingResponse,
  ReadyOrderRecord,
  ReturnRecord,
  ShipmentDetailPayload,
  ShipmentSummaryRecord,
  StaffHandoverRecord,
} from '../types/delivery';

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

async function fetchTextDocument(path: string): Promise<string> {
  const res = await fetch(`/api/v1${path}`, {
    method: 'GET',
    credentials: 'include',
    headers: { Accept: 'text/html, text/csv, */*' },
  });
  if (!res.ok) {
    const payload = await res.json().catch(() => null);
    throw new ApiClientError(
      payload?.error?.message || `Document request failed (HTTP ${res.status}).`,
      res.status,
      payload?.error?.code || 'DOCUMENT_FETCH_FAILED',
    );
  }
  return res.text();
}

export const deliveryApi = {
  // Public
  listPublicMethods() {
    return apiRequest<{ methods: DeliveryMethodRecord[]; zones: DeliveryZoneRecord[] }>(
      '/public/delivery/methods',
    );
  },
  publicQuote(body: {
    deliveryMethodId: number;
    deliveryZoneId?: number | null;
    courierProviderId?: number | null;
    orderSubtotal: number;
    totalQuantity: number;
    packageCount: number;
    actualWeightKg?: number | null;
    lengthCm?: number | null;
    widthCm?: number | null;
    heightCm?: number | null;
    distanceKm?: number | null;
  }) {
    return apiRequest<DeliveryQuoteResult>('/public/delivery/quote', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },
  lookupPublicTracking(body: { token?: string; shipmentNumber?: string; phoneLast4?: string }) {
    return apiRequest<PublicTrackingResponse>('/public/tracking', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  // Customer Portal
  listCustomerShipments() {
    return apiRequest<{ items: ShipmentSummaryRecord[] }>('/customer/shipments');
  },
  getCustomerShipment(id: number) {
    return apiRequest<ShipmentDetailPayload>(`/customer/shipments/${id}`);
  },
  getCustomerChallanHtml(id: number, lang: 'en' | 'bn') {
    return fetchTextDocument(`/customer/shipments/${id}/challan/print?lang=${lang}`);
  },
  async customerRequestReturn(
    id: number,
    body: {
      reasonDescription: string;
      items: Array<{ orderItemId?: number; quantity: number; reason?: string }>;
    },
  ) {
    await ensureCsrfToken();
    return apiRequest<ReturnRecord>(`/customer/shipments/${id}/return-request`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  // Delivery Staff Mobile Workspace
  listMyAssigned() {
    return apiRequest<{ items: ShipmentSummaryRecord[] }>('/delivery-staff/my-shipments');
  },
  getMyShipment(id: number) {
    return apiRequest<ShipmentDetailPayload>(`/delivery-staff/my-shipments/${id}`);
  },
  async staffPickup(id: number, notes?: string) {
    await ensureCsrfToken();
    return apiRequest(`/delivery-staff/my-shipments/${id}/pickup`, {
      method: 'POST',
      body: JSON.stringify({ notes }),
    });
  },
  async staffAttempt(id: number, body: Record<string, unknown>) {
    await ensureCsrfToken();
    return apiRequest(`/delivery-staff/my-shipments/${id}/attempt`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },
  async staffComplete(id: number, body: Record<string, unknown>) {
    await ensureCsrfToken();
    return apiRequest(`/delivery-staff/my-shipments/${id}/complete`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },
  async staffRecordCod(id: number, body: Record<string, unknown>) {
    await ensureCsrfToken();
    return apiRequest(`/delivery-staff/my-shipments/${id}/cod-collection`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  // Admin ERP
  getOverview() {
    return apiRequest<DeliveryOverviewPayload>('/admin/delivery/overview');
  },
  listReadyOrders() {
    return apiRequest<{ items: ReadyOrderRecord[] }>('/admin/delivery/ready-orders');
  },
  listShipments(params?: {
    status?: string;
    courierId?: number;
    staffId?: number;
    zoneId?: number;
    codOnly?: boolean;
    q?: string;
    dateFrom?: string;
    dateTo?: string;
    page?: number;
    pageSize?: number;
  }) {
    return apiRequest<{
      items: ShipmentSummaryRecord[];
      total: number;
      page: number;
      pageSize: number;
    }>(`/admin/delivery/shipments${qs(params || {})}`);
  },
  getShipment(id: number) {
    return apiRequest<ShipmentDetailPayload>(`/admin/delivery/shipments/${id}`);
  },
  async createShipment(body: Record<string, unknown>) {
    await ensureCsrfToken();
    return apiRequest<{ id: number; shipmentNumber: string }>('/admin/delivery/shipments', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },
  async assignStaff(id: number, assignedStaffId: number | null, reason?: string) {
    await ensureCsrfToken();
    return apiRequest(`/admin/delivery/shipments/${id}/assign`, {
      method: 'POST',
      body: JSON.stringify({ assignedStaffId, reason }),
    });
  },
  async scheduleShipment(id: number, body: Record<string, unknown>) {
    await ensureCsrfToken();
    return apiRequest(`/admin/delivery/shipments/${id}/schedule`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },
  async dispatchShipment(id: number, body: Record<string, unknown> = {}) {
    await ensureCsrfToken();
    return apiRequest(`/admin/delivery/shipments/${id}/dispatch`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },
  async updateStatus(id: number, statusKey: string, reason?: string, notes?: string) {
    await ensureCsrfToken();
    return apiRequest(`/admin/delivery/shipments/${id}/status`, {
      method: 'POST',
      body: JSON.stringify({ statusKey, reason, notes }),
    });
  },
  async recordAttempt(id: number, body: Record<string, unknown>) {
    await ensureCsrfToken();
    return apiRequest(`/admin/delivery/shipments/${id}/attempt`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },
  async completeDelivery(id: number, body: Record<string, unknown>) {
    await ensureCsrfToken();
    return apiRequest(`/admin/delivery/shipments/${id}/complete`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },
  async cancelShipment(id: number, reason: string) {
    await ensureCsrfToken();
    return apiRequest(`/admin/delivery/shipments/${id}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },
  async bookCourierManual(id: number, body: Record<string, unknown>) {
    await ensureCsrfToken();
    return apiRequest(`/admin/delivery/shipments/${id}/book-courier`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },
  getLabelHtml(id: number, lang: 'en' | 'bn', format: 'a4' | 'thermal_100x150' | 'compact' = 'a4') {
    return fetchTextDocument(`/admin/delivery/shipments/${id}/label/print?lang=${lang}&format=${format}`);
  },
  getChallanHtml(id: number, lang: 'en' | 'bn', kind: 'challan' | 'packing_slip' | 'pickup_receipt' = 'challan') {
    return fetchTextDocument(`/admin/delivery/shipments/${id}/challan/print?lang=${lang}&kind=${kind}`);
  },
  async uploadEvidence(shipmentId: number, file: File, category: string, notes?: string) {
    const csrf = await ensureCsrfToken();
    const form = new FormData();
    form.append('evidence', file);
    form.append('category', category);
    if (notes) form.append('notes', notes);
    const res = await fetch(`/api/v1/admin/delivery/shipments/${shipmentId}/evidence`, {
      method: 'POST',
      credentials: 'include',
      headers: csrf ? { 'X-CSRF-Token': csrf } : undefined,
      body: form,
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.success) {
      throw new ApiClientError(
        json?.error?.message || `Upload failed (HTTP ${res.status}).`,
        res.status,
        json?.error?.code || 'UPLOAD_FAILED',
      );
    }
    return json.data;
  },

  // Config & Couriers
  listMethods() {
    return apiRequest<{ items: DeliveryMethodRecord[] }>('/admin/delivery/config/methods');
  },
  async upsertMethod(body: Record<string, unknown>) {
    await ensureCsrfToken();
    return apiRequest('/admin/delivery/config/methods', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },
  listZones() {
    return apiRequest<{ items: DeliveryZoneRecord[] }>('/admin/delivery/config/zones');
  },
  async upsertZone(body: Record<string, unknown>) {
    await ensureCsrfToken();
    return apiRequest('/admin/delivery/config/zones', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },
  listPricingRules() {
    return apiRequest<{ items: DeliveryPricingRuleRecord[] }>('/admin/delivery/config/pricing-rules');
  },
  async createPricingRule(body: Record<string, unknown>) {
    await ensureCsrfToken();
    return apiRequest('/admin/delivery/config/pricing-rules', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },
  listFailureReasons() {
    return apiRequest<{ items: DeliveryFailureReasonRecord[] }>('/admin/delivery/config/failure-reasons');
  },
  listCouriers() {
    return apiRequest<{ items: CourierProviderRecord[] }>('/admin/delivery/couriers');
  },
  async upsertCourier(body: Record<string, unknown>) {
    await ensureCsrfToken();
    return apiRequest('/admin/delivery/couriers', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },
  listStaff() {
    return apiRequest<{ items: DeliveryStaffOption[] }>('/admin/delivery/staff');
  },

  // COD & Settlements
  listCodCollections() {
    return apiRequest<{ items: CodCollectionRecord[] }>('/admin/delivery/cod/collections');
  },
  async recordCodCollection(body: Record<string, unknown>) {
    await ensureCsrfToken();
    return apiRequest('/admin/delivery/cod/collections', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },
  async verifyCodCollection(id: number, approve: boolean, rejectionReason?: string) {
    await ensureCsrfToken();
    return apiRequest(`/admin/delivery/cod/collections/${id}/verify`, {
      method: 'POST',
      body: JSON.stringify({ approve, rejectionReason }),
    });
  },
  listStaffHandovers() {
    return apiRequest<{ items: StaffHandoverRecord[] }>('/admin/delivery/cod/handovers');
  },
  async createStaffHandover(body: Record<string, unknown>) {
    await ensureCsrfToken();
    return apiRequest('/admin/delivery/cod/handovers', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },
  listCourierSettlements() {
    return apiRequest<{ items: CourierSettlementRecord[] }>('/admin/delivery/cod/settlements');
  },
  async createCourierSettlement(body: Record<string, unknown>) {
    await ensureCsrfToken();
    return apiRequest('/admin/delivery/cod/settlements', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  // Returns & Incidents
  listReturns() {
    return apiRequest<{ items: ReturnRecord[] }>('/admin/delivery/returns');
  },
  async createReturn(body: Record<string, unknown>) {
    await ensureCsrfToken();
    return apiRequest('/admin/delivery/returns', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },
  async inspectReturn(id: number, body: Record<string, unknown>) {
    await ensureCsrfToken();
    return apiRequest(`/admin/delivery/returns/${id}/inspect`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },
  listIncidents() {
    return apiRequest<{ items: IncidentRecord[] }>('/admin/delivery/incidents');
  },
  async createIncident(body: Record<string, unknown>) {
    await ensureCsrfToken();
    return apiRequest('/admin/delivery/incidents', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  // Reports & Audit
  getReports() {
    return apiRequest<DeliveryReportsPayload>('/admin/delivery/reports');
  },
  exportCsv() {
    return fetchTextDocument('/admin/delivery/reports/export.csv');
  },
  listAuditLogs() {
    return apiRequest<{
      items: Array<{
        id: number;
        shipment_id: number | null;
        action: string;
        actor_type: string;
        created_at: string;
        details_json: unknown;
      }>;
    }>('/admin/delivery/audit-logs');
  },
};
