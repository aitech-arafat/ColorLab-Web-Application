import { ApiClientError, apiRequest, ensureCsrfToken } from './authApi';
import type {
  CartView,
  CheckoutOptionsView,
  CheckoutPreviewView,
  CouponView,
  CustomerAddressView,
  OrderDetailView,
  OrderSummaryView,
  PlacedOrderReceipt,
  QuotationDetailView,
  QuotationSummaryView,
} from '../types/commerce';

export const commerceApi = {
  // Cart
  getCart() {
    return apiRequest<CartView>('/cart');
  },

  addCartItem(body: {
    productSlug?: string;
    productId?: number;
    quantity: number;
    width?: number | null;
    height?: number | null;
    dimensionUnit?: 'mm' | 'cm' | 'in' | 'ft' | 'm';
    pageCount?: number | null;
    sideMode?: 'single_side' | 'double_side';
    colorMode?: 'black_white' | 'single_color' | 'two_color' | 'full_color_cmyk';
    paperTypeId?: number | null;
    gsm?: number | null;
    finishingOptionCodes?: string[];
    isUrgent?: boolean;
    includeDesignService?: boolean;
    selections?: Record<string, string | number | boolean | string[]>;
    notes?: string | null;
    artworkChoice?: 'upload_now' | 'upload_later' | 'design_service' | 'artwork_reuse';
    tempUploadUuids?: string[];
    designBriefNotes?: string | null;
    reusedSourceFileId?: number | null;
  }) {
    return apiRequest<CartView>('/cart/items', { method: 'POST', body });
  },

  updateCartItem(
    itemId: number,
    body: {
      quantity?: number;
      sideMode?: 'single_side' | 'double_side';
      isUrgent?: boolean;
      includeDesignService?: boolean;
      finishingOptionCodes?: string[];
      selections?: Record<string, string | number | boolean | string[]>;
      notes?: string | null;
      artworkChoice?: 'upload_now' | 'upload_later' | 'design_service' | 'artwork_reuse';
      tempUploadUuids?: string[];
      designBriefNotes?: string | null;
      reusedSourceFileId?: number | null;
    },
  ) {
    return apiRequest<CartView>(`/cart/items/${itemId}`, { method: 'PATCH', body });
  },

  removeCartItem(itemId: number) {
    return apiRequest<CartView>(`/cart/items/${itemId}`, { method: 'DELETE' });
  },

  clearCart() {
    return apiRequest<CartView>('/cart/clear', { method: 'POST' });
  },

  applyCoupon(code: string) {
    return apiRequest<CartView>('/cart/coupon', { method: 'POST', body: { code } });
  },

  removeCoupon() {
    return apiRequest<CartView>('/cart/coupon', { method: 'DELETE' });
  },

  // Customer BD Addresses
  listAddresses() {
    return apiRequest<{ addresses: CustomerAddressView[] }>('/customer/addresses');
  },

  createAddress(body: {
    addressType: 'billing' | 'shipping' | 'both';
    label: string;
    recipientName: string;
    recipientPhone: string;
    alternativePhone?: string | null;
    companyName?: string | null;
    addressLine1: string;
    addressLine2?: string | null;
    division: string;
    district: string;
    upazilaThana: string;
    postalCode?: string | null;
    deliveryInstructions?: string | null;
    isDefaultBilling?: boolean;
    isDefaultDelivery?: boolean;
  }) {
    return apiRequest<{ address: CustomerAddressView }>('/customer/addresses', {
      method: 'POST',
      body,
    });
  },

  updateAddress(id: number, body: Record<string, unknown>) {
    return apiRequest<{ address: CustomerAddressView }>(`/customer/addresses/${id}`, {
      method: 'PATCH',
      body,
    });
  },

  deleteAddress(id: number) {
    return apiRequest<{ success?: boolean }>(`/customer/addresses/${id}`, { method: 'DELETE' });
  },

  // Checkout
  getCheckoutOptions() {
    return apiRequest<CheckoutOptionsView>('/checkout/options');
  },

  previewCheckout(body: {
    deliveryMethodId?: number | null;
    deliveryZoneId?: number | null;
    paymentMethodId?: number | null;
  }) {
    return apiRequest<{ preview: CheckoutPreviewView }>('/checkout/preview', {
      method: 'POST',
      body,
    });
  },

  placeOrder(body: {
    idempotencyKey: string;
    customerName?: string;
    customerPhone?: string;
    customerEmail?: string | null;
    deliveryMethodId: number;
    deliveryZoneId?: number | null;
    paymentMethodId: number;
    shippingAddressId?: number | null;
    billingAddressId?: number | null;
    sameAsShipping: boolean;
    shippingAddress?: Record<string, unknown>;
    billingAddress?: Record<string, unknown>;
    customerNotes?: string | null;
    termsAccepted: true;
  }) {
    return apiRequest<PlacedOrderReceipt>('/checkout/place-order', { method: 'POST', body });
  },

  // Customer Orders
  listCustomerOrders(params: { status?: string; q?: string; page?: number; limit?: number } = {}) {
    const q = new URLSearchParams();
    if (params.status && params.status !== 'all') q.set('status', params.status);
    if (params.q) q.set('q', params.q);
    if (params.page) q.set('page', String(params.page));
    if (params.limit) q.set('limit', String(params.limit));
    return apiRequest<{ items: OrderSummaryView[]; total: number }>(`/customer/orders?${q.toString()}`);
  },

  getCustomerOrder(idOrNumber: string | number) {
    return apiRequest<{ order: OrderDetailView }>(
      `/customer/orders/${encodeURIComponent(String(idOrNumber))}`,
    );
  },

  async fetchOrderDocumentHtml(scope: 'customer' | 'admin', id: number, lang: 'en' | 'bn') {
    const res = await fetch(`/api/v1/${scope}/orders/${id}/document?lang=${lang}`, {
      credentials: 'include',
    });
    if (!res.ok) {
      throw new ApiClientError('Could not load printable document.', res.status, 'DOCUMENT_FAILED');
    }
    return res.text();
  },

  requestCancellation(orderId: number, reason: string) {
    return apiRequest<{ order: OrderDetailView }>(`/customer/orders/${orderId}/cancel-request`, {
      method: 'POST',
      body: { reason },
    });
  },

  reorderOrder(orderId: number) {
    return apiRequest<{
      cart: CartView;
      addedItems: string[];
      skippedItems: { productName: string; reason: string }[];
    }>(`/customer/orders/${orderId}/reorder`, { method: 'POST' });
  },

  // Public & Customer Quotations
  submitQuotation(body: {
    contactName: string;
    contactPhone: string;
    contactEmail?: string | null;
    companyName?: string | null;
    categoryId?: number | null;
    productId?: number | null;
    itemTitle: string;
    quantity: number;
    width?: number | null;
    height?: number | null;
    dimensionUnit?: 'mm' | 'cm' | 'in' | 'ft' | 'm';
    paperStock?: string | null;
    finishingSummary?: string | null;
    deliveryLocation?: string | null;
    expectedTimeline?: string | null;
    notes?: string | null;
  }) {
    return apiRequest<{ quoteId: number; quoteNumber: string; uploadToken: string }>('/quotations', {
      method: 'POST',
      body,
    });
  },

  async uploadQuoteAttachment(quoteId: number, file: File, uploadToken?: string) {
    const csrf = await ensureCsrfToken();
    const form = new FormData();
    form.append('file', file);
    if (uploadToken) form.append('uploadToken', uploadToken);

    const headers: Record<string, string> = {
      'X-CSRF-Token': csrf,
    };
    if (uploadToken) headers['X-Quote-Upload-Token'] = uploadToken;

    const res = await fetch(`/api/v1/quotations/${quoteId}/attachments`, {
      method: 'POST',
      credentials: 'include',
      headers,
      body: form,
    });
    const json = (await res.json().catch(() => null)) as {
      success?: boolean;
      error?: { message?: string; code?: string };
      data?: unknown;
    } | null;
    if (!res.ok || !json?.success) {
      throw new ApiClientError(
        json?.error?.message || 'Attachment upload failed.',
        res.status,
        json?.error?.code || 'UPLOAD_FAILED',
      );
    }
    return json.data;
  },

  listCustomerQuotations(params: { status?: string; q?: string; page?: number; limit?: number } = {}) {
    const q = new URLSearchParams();
    if (params.status && params.status !== 'all') q.set('status', params.status);
    if (params.q) q.set('q', params.q);
    if (params.page) q.set('page', String(params.page));
    if (params.limit) q.set('limit', String(params.limit));
    return apiRequest<{ items: QuotationSummaryView[]; total: number }>(
      `/customer/quotations?${q.toString()}`,
    );
  },

  getCustomerQuotation(idOrNumber: string | number) {
    return apiRequest<{ quotation: QuotationDetailView }>(
      `/customer/quotations/${encodeURIComponent(String(idOrNumber))}`,
    );
  },

  async fetchQuotationDocumentHtml(scope: 'customer' | 'admin', id: number, lang: 'en' | 'bn') {
    const res = await fetch(`/api/v1/${scope}/quotations/${id}/document?lang=${lang}`, {
      credentials: 'include',
    });
    if (!res.ok) {
      throw new ApiClientError('Could not load quotation document.', res.status, 'DOCUMENT_FAILED');
    }
    return res.text();
  },

  customerQuotationDecision(
    id: number,
    decision: 'accept' | 'reject' | 'request_revision',
    note?: string,
  ) {
    return apiRequest<{ quotation: QuotationDetailView }>(`/customer/quotations/${id}/decision`, {
      method: 'POST',
      body: { decision, note },
    });
  },

  convertCustomerQuotation(id: number, body: Record<string, unknown> = {}) {
    return apiRequest<{ orderId: number; orderNumber: string; trackingId: string }>(
      `/customer/quotations/${id}/convert`,
      { method: 'POST', body },
    );
  },

  // Admin Orders
  getAdminOrderSummary() {
    return apiRequest<{
      totalOrders: number;
      statusCounts: Record<string, number>;
      pendingCancellations: number;
      unpaidTotalBdt: number;
    }>('/admin/orders/summary');
  },

  listAdminOrders(
    params: {
      status?: string;
      channel?: string;
      source?: string;
      paymentStatus?: string;
      q?: string;
      page?: number;
      limit?: number;
    } = {},
  ) {
    const q = new URLSearchParams();
    if (params.status && params.status !== 'all') q.set('status', params.status);
    if (params.channel && params.channel !== 'all') q.set('channel', params.channel);
    if (params.source && params.source !== 'all') q.set('source', params.source);
    if (params.paymentStatus && params.paymentStatus !== 'all')
      q.set('paymentStatus', params.paymentStatus);
    if (params.q) q.set('q', params.q);
    if (params.page) q.set('page', String(params.page));
    if (params.limit) q.set('limit', String(params.limit));
    return apiRequest<{ items: OrderSummaryView[]; total: number }>(`/admin/orders?${q.toString()}`);
  },

  getAdminOrder(idOrNumber: string | number) {
    return apiRequest<{ order: OrderDetailView }>(
      `/admin/orders/${encodeURIComponent(String(idOrNumber))}`,
    );
  },

  updateAdminOrderStatus(
    id: number,
    body: { statusKey: string; notes?: string; isCustomerVisible?: boolean; forceOverride?: boolean },
  ) {
    return apiRequest<{ order: OrderDetailView }>(`/admin/orders/${id}/status`, {
      method: 'PATCH',
      body,
    });
  },

  addAdminOrderNote(id: number, body: { noteType: 'internal' | 'customer_visible'; noteText: string }) {
    return apiRequest<{ order: OrderDetailView }>(`/admin/orders/${id}/notes`, {
      method: 'POST',
      body,
    });
  },

  addAdminOrderAdjustment(
    id: number,
    body: { adjustmentType: 'surcharge' | 'discount' | 'correction'; amount: number; reason: string },
  ) {
    return apiRequest<{ order: OrderDetailView }>(`/admin/orders/${id}/adjustments`, {
      method: 'POST',
      body,
    });
  },

  assignAdminOrderStaff(id: number, salesExecutiveId: number | null) {
    return apiRequest<{ order: OrderDetailView }>(`/admin/orders/${id}/assign`, {
      method: 'PATCH',
      body: { salesExecutiveId },
    });
  },

  reviewAdminCancellation(
    orderId: number,
    cancelId: number,
    body: { decision: 'approved' | 'rejected'; decisionNote: string; refundRequired?: boolean },
  ) {
    return apiRequest<{ order: OrderDetailView }>(
      `/admin/orders/${orderId}/cancellations/${cancelId}/decision`,
      { method: 'POST', body },
    );
  },

  createManualOrder(body: Record<string, unknown>) {
    return apiRequest<{ order: OrderDetailView }>('/admin/orders', { method: 'POST', body });
  },

  // Admin Quotations
  listAdminQuotations(params: { status?: string; q?: string; page?: number; limit?: number } = {}) {
    const q = new URLSearchParams();
    if (params.status && params.status !== 'all') q.set('status', params.status);
    if (params.q) q.set('q', params.q);
    if (params.page) q.set('page', String(params.page));
    if (params.limit) q.set('limit', String(params.limit));
    return apiRequest<{ items: QuotationSummaryView[]; total: number }>(
      `/admin/quotations?${q.toString()}`,
    );
  },

  getAdminQuotation(idOrNumber: string | number) {
    return apiRequest<{ quotation: QuotationDetailView }>(
      `/admin/quotations/${encodeURIComponent(String(idOrNumber))}`,
    );
  },

  createAdminQuotation(body: Record<string, unknown>) {
    return apiRequest<{ quotation: QuotationDetailView }>('/admin/quotations', {
      method: 'POST',
      body,
    });
  },

  updateAdminQuotation(id: number, body: Record<string, unknown>) {
    return apiRequest<{ quotation: QuotationDetailView }>(`/admin/quotations/${id}`, {
      method: 'PATCH',
      body,
    });
  },

  convertAdminQuotation(id: number, body: Record<string, unknown> = {}) {
    return apiRequest<{ orderId: number; orderNumber: string; trackingId: string }>(
      `/admin/quotations/${id}/convert`,
      { method: 'POST', body },
    );
  },

  // Admin Coupons
  listAdminCoupons(params: { status?: string; q?: string; page?: number; limit?: number } = {}) {
    const q = new URLSearchParams();
    if (params.status) q.set('status', params.status);
    if (params.q) q.set('q', params.q);
    if (params.page) q.set('page', String(params.page));
    if (params.limit) q.set('limit', String(params.limit));
    return apiRequest<{ items: CouponView[]; total: number }>(`/admin/coupons?${q.toString()}`);
  },

  createAdminCoupon(body: Record<string, unknown>) {
    return apiRequest<{ coupon: CouponView }>('/admin/coupons', { method: 'POST', body });
  },

  updateAdminCoupon(id: number, body: Record<string, unknown>) {
    return apiRequest<{ coupon: CouponView }>(`/admin/coupons/${id}`, { method: 'PATCH', body });
  },

  listAdminCouponRedemptions(couponId?: number) {
    const qs = couponId ? `?couponId=${couponId}` : '';
    return apiRequest<{
      items: {
        id: number;
        couponId: number;
        couponCode: string;
        orderId: number;
        orderNumber: string;
        customerId: number | null;
        customerName: string | null;
        discountAmount: number;
        redeemedAt: string;
      }[];
    }>(`/admin/coupons/redemptions${qs}`);
  },
};
