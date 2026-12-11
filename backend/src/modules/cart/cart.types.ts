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
    normalizedSummary: {
      optionCode: string;
      optionNameEn: string;
      optionNameBn: string;
      valueDisplayEn: string;
      valueDisplayBn: string;
    }[];
    width: number | null;
    height: number | null;
    dimensionUnit: string;
    pageCount: number | null;
    colorMode: string;
    paperTypeId: number | null;
    gsm: number | null;
    finishingOptionCodes: string[];
    artworkChoice?: 'customer_upload' | 'design_service' | 'submit_after_order' | 'artwork_reuse';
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
  currencyCode: 'BDT';
  currencySymbol: '৳';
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
