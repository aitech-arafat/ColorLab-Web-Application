export interface CartSpecSummaryLine {
  optionCode: string;
  optionNameEn: string;
  optionNameBn: string;
  valueDisplayEn: string;
  valueDisplayBn: string;
}

export interface CartItemView {
  id: number;
  cartId: number;
  productId: number;
  productSlug: string;
  productSku: string;
  productNameEn: string;
  productNameBn: string;
  categoryId: number;
  categoryNameEn: string;
  categoryNameBn: string;
  primaryImagePath: string | null;
  productVariantId: number | null;
  quantity: number;
  widthInch: number | null;
  heightInch: number | null;
  sideMode: 'single_side' | 'double_side';
  isUrgent: boolean;
  includeDesignService: boolean;
  requiresArtwork: boolean;
  pricingMethod: string;
  pricingRuleVersion: number | null;
  pricingStatus: 'calculated' | 'manual_quote_required' | 'pricing_unavailable';
  isManualQuote: boolean;
  unitPrice: number;
  discountAmount: number;
  taxAmount: number;
  lineTotal: number;
  priceValidUntil: string | null;
  notes: string | null;
  specSnapshot: {
    selections: Record<string, string | number | boolean | string[]>;
    normalizedSummary: CartSpecSummaryLine[];
    width: number | null;
    height: number | null;
    dimensionUnit: string;
    pageCount: number | null;
    colorMode: string;
    paperTypeId: number | null;
    gsm: number | null;
    finishingOptionCodes: string[];
    artworkChoice?: 'upload_now' | 'upload_later' | 'design_service' | 'artwork_reuse';
    tempUploadUuids?: string[];
    designBriefNotes?: string | null;
    reusedSourceFileId?: number | null;
  };
  pricingBreakdown: {
    key: string;
    labelEn: string;
    labelBn: string;
    amount: number;
  }[];
  priceChangedSinceAdded?: boolean;
}

export interface CartView {
  cartReady: boolean;
  cartUuid: string | null;
  itemCount: number;
  totalUnits: number;
  currencyCode: string;
  currencySymbol: string;
  coupon: {
    id: number;
    code: string;
    description: string | null;
    discountAmount: number;
  } | null;
  subtotalAmount: number;
  itemDiscountAmount: number;
  couponDiscountAmount: number;
  discountAmount: number;
  deliveryEstimateAmount: number;
  taxAmount: number;
  totalAmount: number;
  hasManualQuoteItems: boolean;
  hasUnavailablePricingItems: boolean;
  lastCalculatedAt: string | null;
  items: CartItemView[];
}

export interface CustomerAddressView {
  id: number;
  customerId: number;
  addressType: 'billing' | 'shipping' | 'both';
  label: string;
  recipientName: string;
  recipientPhone: string;
  alternativePhone: string | null;
  companyName: string | null;
  addressLine1: string;
  addressLine2: string | null;
  division: string | null;
  district: string;
  upazilaThana: string | null;
  areaThana: string | null;
  postalCode: string | null;
  country: string;
  deliveryInstructions: string | null;
  isDefault: boolean;
  isDefaultBilling: boolean;
  isDefaultDelivery: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DeliveryMethodOption {
  id: number;
  code: string;
  nameEn: string;
  nameBn: string;
  methodType: 'in_house_rider' | 'courier' | 'store_pickup' | 'transport';
}

export interface DeliveryZoneOption {
  id: number;
  zoneCode: string;
  nameEn: string;
  nameBn: string;
  baseCharge: number;
  estimatedDays: string | null;
}

export interface PaymentMethodOption {
  id: number;
  methodKey: string;
  nameEn: string;
  nameBn: string;
  methodType: 'cash' | 'bank_transfer' | 'mobile_wallet' | 'gateway' | 'other';
  instructionsEn: string | null;
  instructionsBn: string | null;
  requiresManualVerification: boolean;
}

export interface CheckoutOptionsView {
  checkoutReady: boolean;
  guestCheckoutEnabled: boolean;
  divisions: string[];
  districts: string[];
  deliveryMethods: DeliveryMethodOption[];
  deliveryZones: DeliveryZoneOption[];
  paymentMethods: PaymentMethodOption[];
  savedAddresses: CustomerAddressView[];
  customerProfile: {
    customerId: number;
    displayName: string;
    phone: string;
    email: string | null;
    companyName: string | null;
  } | null;
}

export interface CheckoutPreviewView {
  canPlaceOrder: boolean;
  blockers: { code: string; messageEn: string; messageBn: string }[];
  deliveryMethod: DeliveryMethodOption | null;
  deliveryZone: DeliveryZoneOption | null;
  deliveryFeeStatus: 'confirmed' | 'to_be_confirmed' | 'not_selected';
  paymentMethod: PaymentMethodOption | null;
  subtotalAmount: number;
  itemDiscountAmount: number;
  couponDiscountAmount: number;
  totalDiscountAmount: number;
  deliveryCharge: number;
  taxAmount: number;
  grandTotal: number;
  requiredAdvanceAmount: number;
  advancePolicySnapshot: {
    policyId: number | null;
    policyName: string;
    advanceType: 'none' | 'fixed' | 'percentage' | 'full';
    advanceValue: number;
  };
  requiresArtwork: boolean;
}

export interface PlacedOrderReceipt {
  orderId: number;
  orderNumber: string;
  trackingId: string;
  statusKey: string;
  paymentStatus: string;
  totalAmount: number;
  requiredAdvanceAmount: number;
  currencyCode: string;
  deliveryMethodNameEn: string;
  paymentMethodNameEn: string;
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
  statusKey: string;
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
  billingAddressSnapshot: {
    recipientName: string;
    recipientPhone: string;
    addressLine1: string;
    addressLine2?: string | null;
    division?: string | null;
    district: string;
    upazilaThana?: string | null;
    areaThana?: string | null;
    postalCode?: string | null;
  };
  shippingAddressSnapshot: {
    recipientName: string;
    recipientPhone: string;
    addressLine1: string;
    addressLine2?: string | null;
    division?: string | null;
    district: string;
    upazilaThana?: string | null;
    areaThana?: string | null;
    postalCode?: string | null;
    deliveryInstructions?: string | null;
  };
  advancePolicySnapshot: Record<string, unknown> | null;
  customerNotes: string | null;
  confirmedAt: string | null;
  completedAt: string | null;
  items: {
    id: number;
    productId: number | null;
    productSlug: string | null;
    skuSnapshot: string | null;
    productNameEn: string;
    productNameBn: string;
    pricingMethod: string;
    quantity: number;
    widthInch: number | null;
    heightInch: number | null;
    unitPrice: number;
    subtotalAmount: number;
    discountAmount: number;
    taxAmount: number;
    lineTotal: number;
    specSnapshot: Record<string, unknown>;
    pricingSnapshot: unknown;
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
    options: {
      optionCode: string;
      optionNameEn: string;
      optionNameBn: string;
      valueLabelEn: string;
      valueLabelBn: string;
    }[];
  }[];
  statusHistory: {
    id: number;
    fromStatusKey: string | null;
    toStatusKey: string;
    changedByName: string | null;
    notes: string | null;
    isCustomerVisible: boolean;
    createdAt: string;
  }[];
  notes: {
    id: number;
    authorName: string | null;
    noteType: 'internal' | 'customer_visible';
    noteText: string;
    createdAt: string;
  }[];
  adjustments: {
    id: number;
    adjustmentType: 'surcharge' | 'discount' | 'correction';
    amount: number;
    reason: string;
    createdByName: string | null;
    createdAt: string;
  }[];
  cancellations: {
    id: number;
    requestedByName: string | null;
    requestedByRole: 'customer' | 'staff';
    reason: string;
    refundRequired: boolean;
    status: 'pending' | 'approved' | 'rejected';
    reviewedByName: string | null;
    reviewedAt: string | null;
    decisionNote: string | null;
    cancelledAt: string;
  }[];
}

export type QuotationStatus =
  | 'requested'
  | 'in_review'
  | 'quoted'
  | 'accepted'
  | 'rejected'
  | 'expired'
  | 'converted';

export interface QuotationSummaryView {
  id: number;
  quoteNumber: string;
  customerId: number | null;
  contactName: string;
  contactPhone: string;
  contactEmail: string | null;
  companyName: string | null;
  categoryId: number | null;
  productId: number | null;
  status: QuotationStatus;
  activeVersionNumber: number;
  validUntil: string | null;
  isExpired: boolean;
  subtotalAmount: number;
  discountAmount: number;
  deliveryCharge: number;
  taxAmount: number;
  totalAmount: number;
  requiredAdvanceAmount: number;
  convertedOrderId: number | null;
  convertedOrderNumber: string | null;
  assignedTo: number | null;
  assignedToName: string | null;
  itemCount: number;
  attachmentCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface QuotationItemView {
  id: number;
  productId: number | null;
  skuSnapshot: string | null;
  itemTitle: string;
  quantity: number;
  widthInch: number | null;
  heightInch: number | null;
  pricingMethod: string;
  specSnapshot: Record<string, unknown>;
  unitPrice: number;
  discountAmount: number;
  taxAmount: number;
  lineTotal: number;
  isManualOverride: boolean;
  notes: string | null;
}

export interface QuotationDetailView extends QuotationSummaryView {
  deliveryMethodId: number | null;
  deliveryZoneId: number | null;
  paymentTerms: string | null;
  termsText: string | null;
  notes: string | null;
  revisionNotes: string | null;
  customerDecisionNote: string | null;
  acceptedAt: string | null;
  acceptedVersion: number | null;
  items: QuotationItemView[];
  versions: {
    id: number;
    versionNumber: number;
    statusAtVersion: QuotationStatus;
    totalAmount: number;
    requiredAdvanceAmount: number;
    validUntil: string | null;
    changeSummary: string | null;
    createdByName: string | null;
    createdAt: string;
  }[];
  attachments: {
    id: number;
    quoteId: number;
    originalFilename: string;
    mimeType: string;
    fileSizeBytes: number;
    createdAt: string;
  }[];
}

export interface CouponView {
  id: number;
  code: string;
  description: string | null;
  scope: 'all_orders' | 'product' | 'category' | 'customer_group';
  applicableProductIds: number[];
  applicableCategoryIds: number[];
  applicableGroupIds: number[];
  discountType: 'percentage' | 'fixed_amount';
  discountValue: number;
  minOrderAmount: number;
  maxDiscountAmount: number | null;
  usageLimit: number | null;
  usageCount: number;
  perCustomerLimit: number | null;
  stackMode: 'stackable' | 'exclusive';
  startsAt: string | null;
  expiresAt: string | null;
  isActive: boolean;
  isArchived: boolean;
  createdAt: string;
}
