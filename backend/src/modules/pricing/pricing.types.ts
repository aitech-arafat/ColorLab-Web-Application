export const PRICING_METHODS = [
  'fixed',
  'per_unit',
  'quantity_based',
  'quantity_tier',
  'per_sheet',
  'per_page',
  'dimension_based',
  'area_based',
  'material_based',
  'paper_consumption',
  'printing_side_based',
  'color_based',
  'production_setup',
  'finishing_based',
  'manual_quote',
  'hybrid',
] as const;

export type PricingMethod = (typeof PRICING_METHODS)[number];

export const PRINTING_TECHNOLOGIES = [
  'offset',
  'digital',
  'large_format',
  'screen',
  'uv',
  'sublimation',
  'other',
] as const;

export type PrintingTechnology = (typeof PRINTING_TECHNOLOGIES)[number];

export const LENGTH_UNITS = ['mm', 'cm', 'in', 'ft', 'm'] as const;
export type LengthUnit = (typeof LENGTH_UNITS)[number];

export const AREA_UNITS = ['sqin', 'sqft', 'sqm'] as const;
export type AreaUnit = (typeof AREA_UNITS)[number];

export const SELLING_STRATEGIES = [
  'fixed_profit',
  'markup_percent',
  'gross_margin_percent',
] as const;
export type SellingStrategy = (typeof SELLING_STRATEGIES)[number];

export const ROUNDING_MODES = [
  'none',
  'decimal_2',
  'nearest_1',
  'nearest_5',
  'nearest_10',
  'ceil_1',
] as const;
export type RoundingMode = (typeof ROUNDING_MODES)[number];

export const RULE_VERSION_STATUSES = ['draft', 'published', 'scheduled', 'retired'] as const;
export type RuleVersionStatus = (typeof RULE_VERSION_STATUSES)[number];

export type ColorMode = 'black_white' | 'single_color' | 'two_color' | 'full_color_cmyk';
export type SideMode = 'single_side' | 'double_side';

export interface PaperTypeRecord {
  id: number;
  code: string;
  nameEn: string;
  nameBn: string;
  description: string | null;
  isActive: boolean;
}

export interface PaperRateRecord {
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
  supplierId: number | null;
  isActive: boolean;
  effectiveFrom: string;
  effectiveTo: string | null;
  notes: string | null;
}

export interface PrintingMachineRecord {
  id: number;
  machineCode: string;
  name: string;
  machineType: 'offset' | 'digital' | 'large_format' | 'sublimation' | 'other';
  printingTechnology: PrintingTechnology;
  minWidthInch: number | null;
  minHeightInch: number | null;
  maxWidthInch: number | null;
  maxHeightInch: number | null;
  supportedMaterials: string[];
  minGsm: number | null;
  maxGsm: number | null;
  supportedColors: ColorMode[];
  supportedSides: SideMode[];
  plateSetupCost: number;
  minimumRunCharge: number;
  hourlyRate: number;
  capacityPerHour: number | null;
  wastagePercent: number;
  isActive: boolean;
  notes: string | null;
}

export type PrintingRateBasis =
  | 'per_sheet'
  | 'per_impression'
  | 'per_side'
  | 'per_color'
  | 'per_page'
  | 'per_unit'
  | 'per_sqft'
  | 'per_sqm'
  | 'per_run'
  | 'per_hour'
  | 'flat_setup';

export interface PrintingRateRecord {
  id: number;
  machineId: number;
  machineCode?: string;
  machineName?: string;
  printingTechnology: PrintingTechnology;
  colorMode: ColorMode;
  sideMode: SideMode;
  rateBasis: PrintingRateBasis;
  materialType: string | null;
  paperTypeId: number | null;
  minGsm: number | null;
  maxGsm: number | null;
  minQuantity: number;
  maxQuantity: number | null;
  categoryId: number | null;
  productId: number | null;
  ratePerImpression: number;
  rateAmount: number;
  minimumImpressionCharge: number;
  laborCostPerBatch: number;
  setupCharge: number;
  isActive: boolean;
  effectiveFrom: string;
  effectiveTo: string | null;
  priority: number;
  notes: string | null;
}

export type FinishingChargeBasis =
  | 'per_unit'
  | 'per_sheet'
  | 'per_page'
  | 'per_side'
  | 'per_sqft'
  | 'per_sqm'
  | 'flat_batch'
  | 'fixed_setup';

export interface FinishingOptionRecord {
  id: number;
  code: string;
  category: 'lamination' | 'binding' | 'cutting' | 'packaging' | 'design' | 'urgent' | 'other';
  nameEn: string;
  nameBn: string;
  isActive: boolean;
}

export interface FinishingRateRecord {
  id: number;
  finishingOptionId: number;
  finishingCode?: string;
  finishingNameEn?: string;
  finishingNameBn?: string;
  chargeBasis: FinishingChargeBasis;
  rateAmount: number;
  minimumCharge: number;
  setupCharge: number;
  wastagePercent: number;
  isActive: boolean;
  effectiveFrom: string;
  effectiveTo: string | null;
  notes: string | null;
}

export interface AdditionalProductionCostRecord {
  id: number;
  costCode: string;
  nameEn: string;
  nameBn: string;
  costCategory:
    | 'design'
    | 'artwork_prep'
    | 'plate_prep'
    | 'machine_setup'
    | 'labor'
    | 'packaging'
    | 'outsourced'
    | 'handling'
    | 'urgent'
    | 'other';
  calculationBasis: 'fixed' | 'per_unit' | 'per_sheet' | 'percentage_of_cost';
  applicability: 'always' | 'conditional' | 'optional';
  amountOrRate: number;
  productId: number | null;
  categoryId: number | null;
  isCustomerVisible: boolean;
  isInternalCost: boolean;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  isActive: boolean;
}

export interface QuantityTierRecord {
  id?: number;
  pricingRuleId?: number | null;
  productId?: number | null;
  categoryId?: number | null;
  minQuantity: number;
  maxQuantity: number | null;
  calculationMode: 'single_tier' | 'graduated' | 'rate_replacement';
  unitPriceOverride: number | null;
  discountPercent: number;
  fixedDiscountAmount: number;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  isActive: boolean;
}

export interface DiscountRuleRecord {
  id: number;
  nameEn: string;
  nameBn: string;
  discountType: 'percentage' | 'fixed_amount';
  discountValue: number;
  scope: 'quantity' | 'product' | 'category' | 'customer_group' | 'promotional';
  productId: number | null;
  categoryId: number | null;
  customerGroupId: number | null;
  minPurchaseAmount: number | null;
  maxDiscountAmount: number | null;
  stackMode: 'stackable' | 'exclusive';
  priority: number;
  startsAt: string | null;
  endsAt: string | null;
  isActive: boolean;
}

export interface TaxRateRecord {
  id: number;
  code: string;
  nameEn: string;
  nameBn: string;
  ratePercent: number;
  isInclusive: boolean;
  isActive: boolean;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  calculationOrder: number;
}

export interface ImpositionConfig {
  bleedMm?: number;
  gutterXMm?: number;
  gutterYMm?: number;
  gripperMm?: number;
  marginLeftMm?: number;
  marginRightMm?: number;
  marginBottomMm?: number;
  allowRotation?: boolean;
  overrideProductsPerSheet?: number | null;
  duplexPrintsBothSides?: boolean;
  requireManualQuoteOnOverflow?: boolean;
  wasteSetupSheets?: number;
}

export interface DeclarativeRuleCondition {
  field: string;
  operator: 'equals' | 'not_equals' | 'in' | 'gte' | 'lte';
  value: string | number | string[];
}

export interface PricingRuleComponentsConfig {
  baseFixedPrice?: number;
  baseUnitRate?: number;
  perPageRate?: number;
  areaRatePerSqft?: number;
  areaRatePerSqm?: number;
  areaRatePerSqin?: number;
  sideMultiplierSingle?: number;
  sideMultiplierDouble?: number;
  colorMultipliers?: Partial<Record<ColorMode, number>>;
  includePaperCost?: boolean;
  includePrintingCost?: boolean;
  includeFinishingCost?: boolean;
  includeProductionCosts?: boolean;
  wastagePrecedence?: 'rule_only' | 'paper_only' | 'machine_only' | 'highest';
  publicationMode?: {
    enabled?: boolean;
    defaultCoverPaperTypeId?: number | null;
    defaultCoverGsm?: number | null;
    defaultInnerPaperTypeId?: number | null;
    defaultInnerGsm?: number | null;
    pagesPerSignature?: number;
  };
  complexDielineManualQuote?: boolean;
  customOptionAdjustments?: {
    optionCode: string;
    valueCode: string;
    chargeBasis: 'fixed' | 'per_unit' | 'per_sheet' | 'percent_of_base';
    amount: number;
  }[];
}

export interface PricingRuleRecord {
  id: number;
  productId: number | null;
  categoryId: number | null;
  ruleName: string;
  description: string | null;
  formulaType: 'sheet_offset' | 'digital_click' | 'area_sqft' | 'unit_tier' | 'manual_quote';
  pricingMethod: PricingMethod;
  defaultMachineId: number | null;
  minimumOrderQuantity: number;
  minimumOrderCharge: number;
  baseSetupCost: number;
  designCostDefault: number;
  packagingCostDefault: number;
  wastagePercent: number;
  sellingStrategy: SellingStrategy;
  profitMarginPercent: number;
  fixedProfitAmount: number;
  minimumSellingPrice: number | null;
  belowCostProtection: boolean;
  urgentSurchargePercent: number;
  roundingMode: RoundingMode;
  taxRateId: number | null;
  isTaxExempt: boolean;
  impositionConfig: ImpositionConfig;
  conditions: DeclarativeRuleCondition[];
  componentsConfig: PricingRuleComponentsConfig;
  priority: number;
  activeVersionNumber: number;
  versionStatus: RuleVersionStatus;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  isActive: boolean;
  tiers?: QuantityTierRecord[];
}

export interface ImpositionCalculationResult {
  status: 'calculated' | 'manual_quote_required';
  reasonCode: string | null;
  reasonMessageEn: string | null;
  reasonMessageBn: string | null;
  itemWidthInch: number;
  itemHeightInch: number;
  trimmedAreaSqft: number;
  trimmedAreaSqm: number;
  trimmedAreaSqin: number;
  sheetWidthInch: number;
  sheetHeightInch: number;
  usableWidthInch: number;
  usableHeightInch: number;
  colsNormal: number;
  rowsNormal: number;
  yieldNormal: number;
  colsRotated: number;
  rowsRotated: number;
  yieldRotated: number;
  orientation: 'normal' | 'rotated' | 'manual_override' | 'none';
  productsPerSheet: number;
  netSheetsRequired: number;
  wastagePercentApplied: number;
  wastageSource: string;
  setupWastageSheets: number;
  wastageSheets: number;
  totalPhysicalSheets: number;
  impressionsRequired: number;
}

export interface PricingCalculationInput {
  product: {
    id: number;
    slug: string;
    categoryId: number;
    pricingMode: 'calculated' | 'manual_quote' | 'hybrid';
    productType: string;
    minimumQuantity: number;
    maximumQuantity: number | null;
    quantityIncrement: number;
    basePrice: number | null;
    taxRateId: number | null;
    isDiscountEligible: boolean;
    isUrgentEligible: boolean;
    version: number;
    nameEn: string;
    nameBn: string;
  };
  quantity: number;
  width?: number | null;
  height?: number | null;
  dimensionUnit?: LengthUnit;
  pageCount?: number | null;
  sideMode?: SideMode;
  colorMode?: ColorMode;
  paperTypeId?: number | null;
  gsm?: number | null;
  coverPaperTypeId?: number | null;
  coverGsm?: number | null;
  machineId?: number | null;
  finishingOptionIds?: number[];
  finishingOptionCodes?: string[];
  selections?: Record<string, string | number | boolean | string[]>;
  isUrgent?: boolean;
  includeDesignService?: boolean;
  customerGroupId?: number | null;
  selectedAdditionalCostCodes?: string[];
  manualPriceOverrideTotal?: number | null;
  evaluationTime?: Date;
}

export interface PublicPricingLineItem {
  key: string;
  labelEn: string;
  labelBn: string;
  amount: number;
}

export interface InternalCostComponent {
  key: string;
  category: string;
  labelEn: string;
  labelBn: string;
  quantityBasis: string;
  unitCost: number;
  totalCost: number;
}

export interface PricingCalculationOutput {
  status: 'calculated' | 'manual_quote_required' | 'pricing_unavailable';
  reasonCode: string | null;
  reasonMessageEn: string | null;
  reasonMessageBn: string | null;
  currency: 'BDT';
  currencySymbol: '৳';
  pricingMethod: PricingMethod;
  productId: number;
  productVersion: number;
  ruleId: number | null;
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
  belowCostWarning: boolean;
  priceValidUntil: string;
  rateVersions: {
    paperRateId: number | null;
    printingRateId: number | null;
    finishingRateIds: number[];
    taxRateId: number | null;
    discountIds: number[];
  };
  publicBreakdown: PublicPricingLineItem[];
  internalCostBreakdown: {
    rawPaperCost: number;
    paperWastageCost: number;
    printingImpressionCost: number;
    plateAndSetupCost: number;
    finishingCost: number;
    additionalProductionCost: number;
    totalProductionCost: number;
    sellingBeforeDiscountAndTax: number;
    sellingAfterDiscountBeforeTax: number;
    profitAmount: number;
    markupPercentEffective: number;
    grossMarginPercentEffective: number;
    components: InternalCostComponent[];
    imposition: ImpositionCalculationResult | null;
  } | null;
}
