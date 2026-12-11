export type PricingMethod =
  | 'fixed'
  | 'per_unit'
  | 'quantity_based'
  | 'quantity_tier'
  | 'per_sheet'
  | 'per_page'
  | 'dimension_based'
  | 'area_based'
  | 'material_based'
  | 'paper_consumption'
  | 'printing_side_based'
  | 'color_based'
  | 'production_setup'
  | 'finishing_based'
  | 'manual_quote'
  | 'hybrid';

export type LengthUnit = 'mm' | 'cm' | 'in' | 'ft' | 'm';

export interface PublicPriceCalculationResult {
  status: 'calculated' | 'manual_quote_required' | 'pricing_unavailable';
  reasonCode: string | null;
  reasonMessageEn: string | null;
  reasonMessageBn: string | null;
  currency: 'BDT';
  currencySymbol: '৳';
  pricingMethod: PricingMethod;
  productId: number;
  productVersion: number;
  ruleVersionNumber: number | null;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  customerChargesTotal: number;
  discountAmount: number;
  taxableAmount: number;
  taxAmount: number;
  isTaxInclusive: boolean;
  taxCode: string | null;
  taxRatePercent: number;
  estimatedTotal: number;
  minimumOrderChargeApplied: boolean;
  priceValidUntil: string;
  publicBreakdown: {
    key: string;
    labelEn: string;
    labelBn: string;
    amount: number;
  }[];
  snapshotUuid?: string;
}

export interface InternalPriceCalculationResult extends PublicPriceCalculationResult {
  belowCostWarning?: boolean;
  internalCostBreakdown?: {
    rawPaperCost?: number;
    paperWastageCost?: number;
    printingImpressionCost?: number;
    plateAndSetupCost?: number;
    finishingCost?: number;
    additionalProductionCost?: number;
    totalProductionCost?: number;
    sellingBeforeDiscountAndTax: number;
    sellingAfterDiscountBeforeTax: number;
    profitAmount?: number;
    markupPercentEffective?: number;
    grossMarginPercentEffective?: number;
    components: {
      key: string;
      category: string;
      labelEn: string;
      labelBn: string;
      quantityBasis: string;
      unitCost: number;
      totalCost: number;
    }[];
    imposition: {
      status: string;
      productsPerSheet: number;
      orientation: string;
      netSheetsRequired: number;
      wastageSheets: number;
      totalPhysicalSheets: number;
      impressionsRequired: number;
      wastagePercentApplied: number;
      wastageSource: string;
      sheetWidthInch: number;
      sheetHeightInch: number;
      usableWidthInch: number;
      usableHeightInch: number;
    } | null;
  } | null;
}

export interface PaperTypeItem {
  id: number;
  code: string;
  nameEn: string;
  nameBn: string;
  description: string | null;
  isActive: boolean;
}

export interface PaperRateItem {
  id: number;
  paperTypeId: number;
  paperCode?: string;
  paperNameEn?: string;
  paperNameBn?: string;
  gsm: number;
  sheetWidthInch: number;
  sheetHeightInch: number;
  sheetUnit: 'inch' | 'cm' | 'mm';
  purchaseUnit: 'sheet' | 'ream' | 'kg' | 'pack';
  sheetsPerReam: number | null;
  conversionFactor: number;
  purchaseRate: number | null;
  costPerSheet: number;
  wastagePercent: number;
  isActive: boolean;
  effectiveFrom: string;
  effectiveTo: string | null;
  notes: string | null;
}

export interface PrintingMachineItem {
  id: number;
  machineCode: string;
  name: string;
  machineType: string;
  printingTechnology: string;
  minWidthInch: number | null;
  minHeightInch: number | null;
  maxWidthInch: number | null;
  maxHeightInch: number | null;
  minGsm: number | null;
  maxGsm: number | null;
  plateSetupCost: number;
  minimumRunCharge: number;
  hourlyRate: number;
  capacityPerHour: number | null;
  wastagePercent: number;
  notes?: string | null;
  isActive: boolean;
}

export interface PrintingRateItem {
  id: number;
  machineId: number;
  machineName?: string;
  printingTechnology: string;
  colorMode: string;
  sideMode: string;
  rateBasis: string;
  minGsm?: number | null;
  maxGsm?: number | null;
  minQuantity: number;
  maxQuantity: number | null;
  rateAmount: number;
  minimumImpressionCharge: number;
  laborCostPerBatch: number;
  setupCharge: number;
  priority: number;
  notes?: string | null;
  isActive: boolean;
}

export interface FinishingOptionItem {
  id: number;
  code: string;
  category: string;
  nameEn: string;
  nameBn: string;
  isActive: boolean;
}

export interface FinishingRateItem {
  id: number;
  finishingOptionId: number;
  finishingCode?: string;
  finishingNameEn?: string;
  finishingNameBn?: string;
  chargeBasis: string;
  rateAmount: number;
  minimumCharge: number;
  setupCharge: number;
  wastagePercent: number;
  notes?: string | null;
  isActive: boolean;
}

export interface AdditionalCostItem {
  id: number;
  costCode: string;
  nameEn: string;
  nameBn: string;
  costCategory: string;
  calculationBasis: string;
  applicability: string;
  amountOrRate: number;
  isCustomerVisible: boolean;
  isInternalCost: boolean;
  isActive: boolean;
}

export interface PricingRuleItem {
  id: number;
  productId: number | null;
  categoryId: number | null;
  ruleName: string;
  description: string | null;
  pricingMethod: PricingMethod;
  defaultMachineId: number | null;
  minimumOrderQuantity: number;
  minimumOrderCharge: number;
  baseSetupCost: number;
  designCostDefault: number;
  packagingCostDefault: number;
  wastagePercent: number;
  sellingStrategy: 'fixed_profit' | 'markup_percent' | 'gross_margin_percent';
  profitMarginPercent: number;
  fixedProfitAmount: number;
  minimumSellingPrice: number | null;
  belowCostProtection: boolean;
  urgentSurchargePercent: number;
  roundingMode: string;
  taxRateId: number | null;
  isTaxExempt: boolean;
  impositionConfig?: Record<string, unknown>;
  conditions?: { field: string; operator: string; value: string | number | string[] }[];
  componentsConfig?: Record<string, unknown>;
  priority: number;
  activeVersionNumber: number;
  versionStatus: 'draft' | 'published' | 'scheduled' | 'retired';
  effectiveFrom: string | null;
  effectiveTo: string | null;
  isActive: boolean;
  tiers?: {
    id?: number;
    minQuantity: number;
    maxQuantity: number | null;
    calculationMode: string;
    unitPriceOverride: number | null;
    discountPercent: number;
    fixedDiscountAmount: number;
    isActive: boolean;
  }[];
}

export interface DiscountItem {
  id: number;
  nameEn: string;
  nameBn: string;
  discountType: 'percentage' | 'fixed_amount';
  discountValue: number;
  scope: string;
  productId: number | null;
  categoryId: number | null;
  stackMode: 'stackable' | 'exclusive';
  priority: number;
  startsAt: string | null;
  endsAt: string | null;
  isActive: boolean;
}

export interface TaxRateItem {
  id: number;
  code: string;
  nameEn: string;
  nameBn: string;
  ratePercent: number;
  isInclusive: boolean;
  isActive: boolean;
  calculationOrder: number;
}

export interface PricingOverviewPayload {
  counts: {
    paperTypes: number;
    activePaperRates: number;
    machines: number;
    activePrintingRates: number;
    finishingOptions: number;
    activeFinishingRates: number;
    additionalCosts: number;
    publishedRules: number;
    draftRules: number;
    activeDiscounts: number;
    activeTaxRates: number;
    snapshotsCount: number;
  };
  paperTypes: PaperTypeItem[];
  finishingOptions: FinishingOptionItem[];
  paperRates: PaperRateItem[];
  machines: PrintingMachineItem[];
  printingRates: PrintingRateItem[];
  finishingRates: FinishingRateItem[];
  additionalCosts: AdditionalCostItem[];
  rules: PricingRuleItem[];
  discounts: DiscountItem[];
  taxRates: TaxRateItem[];
}
