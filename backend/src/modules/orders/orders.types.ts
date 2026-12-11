import type { OrderStatusKey } from './orders.workflow.js';

export interface OrderAddressSnapshot {
  label?: string;
  recipientName: string;
  recipientPhone: string;
  alternativePhone?: string | null;
  companyName?: string | null;
  addressLine1: string;
  addressLine2?: string | null;
  areaThana?: string | null;
  upazilaThana?: string | null;
  district: string;
  division?: string | null;
  postalCode?: string | null;
  country?: string;
  deliveryInstructions?: string | null;
}

export interface OrderItemOptionView {
  id?: number;
  optionCode: string;
  optionNameEn: string;
  optionNameBn: string;
  valueCode: string;
  valueLabelEn: string;
  valueLabelBn: string;
  priceImpact: number;
}

export interface OrderItemView {
  id: number;
  productId: number | null;
  productSlug: string | null;
  productVariantId: number | null;
  skuSnapshot: string | null;
  productNameEn: string;
  productNameBn: string;
  pricingMethod: string;
  pricingRuleVersion: number | null;
  quantity: number;
  widthInch: number | null;
  heightInch: number | null;
  specHash: string;
  unitPrice: number;
  subtotalAmount: number;
  discountAmount: number;
  taxAmount: number;
  lineTotal: number;
  specSnapshot: Record<string, unknown>;
  pricingSnapshot: unknown;
  artworkRequirements: Record<string, unknown> | null;
  internalCostSnapshot?: Record<string, unknown> | null;
  artwork?: {
    designRequestId: number;
    requestNumber: string;
    workflowType: string;
    stageKey: string;
    isProductionReady: boolean;
    prepressStatus: string;
    revisionCount: number;
  } | null;
  options: OrderItemOptionView[];
}

export interface OrderStatusHistoryView {
  id: number;
  fromStatusKey: string | null;
  toStatusKey: string;
  changedBy: number | null;
  changedByName: string | null;
  notes: string | null;
  isCustomerVisible: boolean;
  createdAt: string;
}

export interface OrderNoteView {
  id: number;
  authorUserId: number | null;
  authorName: string | null;
  noteType: 'internal' | 'customer_visible';
  noteText: string;
  createdAt: string;
}

export interface OrderAdjustmentView {
  id: number;
  adjustmentType: 'surcharge' | 'discount' | 'correction';
  amount: number;
  reason: string;
  createdBy: number | null;
  createdByName: string | null;
  createdAt: string;
}

export interface OrderCancellationView {
  id: number;
  requestedBy: number | null;
  requestedByName: string | null;
  requestedByRole: 'customer' | 'staff';
  reason: string;
  refundRequired: boolean;
  status: 'pending' | 'approved' | 'rejected';
  reviewedBy: number | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  decisionNote: string | null;
  cancelledAt: string;
}

export interface OrderSummaryView {
  id: number;
  orderNumber: string;
  trackingId: string;
  customerId: number | null;
  salesExecutiveId: number | null;
  salesExecutiveName: string | null;
  sourceQuoteId: number | null;
  couponId: number | null;
  couponCodeSnapshot: string | null;
  orderSource: 'web_storefront' | 'admin_manual' | 'quotation_converted';
  orderChannel: 'website' | 'walk_in' | 'telephone' | 'whatsapp' | 'corporate' | 'institutional';
  isGuestOrder: boolean;
  statusKey: OrderStatusKey;
  statusNameEn: string;
  statusNameBn: string;
  paymentStatus: 'unpaid' | 'partial' | 'paid' | 'refunded';
  currencyCode: string;
  subtotalAmount: number;
  discountAmount: number;
  deliveryCharge: number;
  taxAmount: number;
  adjustmentAmount: number;
  totalAmount: number;
  paidAmount: number;
  dueAmount: number;
  requiredAdvanceAmount: number;
  customerNameSnapshot: string;
  customerPhoneSnapshot: string;
  customerEmailSnapshot: string | null;
  requiresArtwork: boolean;
  artworkStatusContract: string;
  productionStatusContract: string;
  deliveryStatusContract: string;
  deliveryMethodId: number | null;
  deliveryMethodNameEn: string | null;
  deliveryMethodNameBn: string | null;
  paymentMethodId: number | null;
  paymentMethodNameEn: string | null;
  paymentMethodNameBn: string | null;
  expectedDeliveryDate: string | null;
  itemCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface OrderDetailView extends OrderSummaryView {
  billingAddressSnapshot: OrderAddressSnapshot;
  shippingAddressSnapshot: OrderAddressSnapshot;
  advancePolicySnapshot: Record<string, unknown> | null;
  taxRateSnapshot: Record<string, unknown> | null;
  customerNotes: string | null;
  confirmedAt: string | null;
  completedAt: string | null;
  termsAcceptedAt: string | null;
  items: OrderItemView[];
  statusHistory: OrderStatusHistoryView[];
  notes: OrderNoteView[];
  adjustments: OrderAdjustmentView[];
  cancellations: OrderCancellationView[];
}

export interface CreateOrderItemTxInput {
  productId: number | null;
  productVariantId: number | null;
  skuSnapshot: string | null;
  productNameEn: string;
  productNameBn: string;
  pricingMethod: string;
  pricingRuleVersion: number | null;
  quantity: number;
  widthInch: number | null;
  heightInch: number | null;
  specHash: string;
  unitPrice: number;
  subtotalAmount: number;
  discountAmount: number;
  taxAmount: number;
  lineTotal: number;
  specSnapshot: Record<string, unknown>;
  pricingSnapshot: unknown;
  internalCostSnapshot: Record<string, unknown> | null;
  artworkRequirements: Record<string, unknown> | null;
  options: OrderItemOptionView[];
}

export interface CreateOrderTxInput {
  customerId: number;
  customerUserId?: number | null;
  salesExecutiveId?: number | null;
  createdByUserId?: number | null;
  sourceQuoteId?: number | null;
  couponId?: number | null;
  couponCodeSnapshot?: string | null;
  couponDiscountApplied?: number;
  idempotencyKey?: string | null;
  orderSource: 'web_storefront' | 'admin_manual' | 'quotation_converted';
  orderChannel: 'website' | 'walk_in' | 'telephone' | 'whatsapp' | 'corporate' | 'institutional';
  isGuestOrder?: boolean;
  statusKey: OrderStatusKey;
  subtotalAmount: number;
  discountAmount: number;
  deliveryCharge: number;
  taxAmount: number;
  adjustmentAmount?: number;
  totalAmount: number;
  requiredAdvanceAmount: number;
  advancePolicySnapshot?: Record<string, unknown> | null;
  taxRateSnapshot?: Record<string, unknown> | null;
  deliveryMethodId: number | null;
  deliveryZoneId: number | null;
  paymentMethodId: number | null;
  customerNameSnapshot: string;
  customerPhoneSnapshot: string;
  customerEmailSnapshot: string | null;
  billingAddressSnapshot: OrderAddressSnapshot;
  shippingAddressSnapshot: OrderAddressSnapshot;
  customerNotes: string | null;
  requiresArtwork: boolean;
  expectedDeliveryDate?: string | null;
  termsAcceptedAt?: Date | null;
  items: CreateOrderItemTxInput[];
  initialHistoryNote?: string;
}
