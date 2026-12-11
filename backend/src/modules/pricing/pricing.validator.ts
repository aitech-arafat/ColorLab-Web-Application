import { z } from 'zod';
import {
  LENGTH_UNITS,
  PRICING_METHODS,
  PRINTING_TECHNOLOGIES,
  ROUNDING_MODES,
  SELLING_STRATEGIES,
} from './pricing.types.js';

export const idParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const ruleVersionParamSchema = z.object({
  id: z.coerce.number().int().positive(),
  versionNumber: z.coerce.number().int().positive(),
});

const safeJsonScalarOrArray = z.union([
  z.string().max(300),
  z.number().finite(),
  z.boolean(),
  z.array(z.string().max(120)).max(50),
]);

export const publicCalculatePriceSchema = z.object({
  productSlug: z.string().trim().min(1).max(160).optional(),
  productId: z.coerce.number().int().positive().optional(),
  quantity: z.coerce.number().int().min(1).max(10000000),
  width: z.coerce.number().positive().max(100000).nullable().optional(),
  height: z.coerce.number().positive().max(100000).nullable().optional(),
  dimensionUnit: z.enum(LENGTH_UNITS).optional().default('in'),
  pageCount: z.coerce.number().int().min(1).max(5000).nullable().optional(),
  sideMode: z.enum(['single_side', 'double_side']).optional().default('single_side'),
  colorMode: z
    .enum(['black_white', 'single_color', 'two_color', 'full_color_cmyk'])
    .optional()
    .default('full_color_cmyk'),
  paperTypeId: z.coerce.number().int().positive().nullable().optional(),
  gsm: z.coerce.number().int().min(20).max(2000).nullable().optional(),
  coverPaperTypeId: z.coerce.number().int().positive().nullable().optional(),
  coverGsm: z.coerce.number().int().min(20).max(2000).nullable().optional(),
  finishingOptionIds: z.array(z.coerce.number().int().positive()).max(30).optional().default([]),
  finishingOptionCodes: z.array(z.string().trim().max(64)).max(30).optional().default([]),
  isUrgent: z.boolean().optional().default(false),
  includeDesignService: z.boolean().optional().default(false),
  selections: z.record(z.string().max(80), safeJsonScalarOrArray).optional().default({}),
  saveSnapshot: z.boolean().optional().default(false),
});

export const internalCalculatePriceSchema = publicCalculatePriceSchema.extend({
  machineId: z.coerce.number().int().positive().nullable().optional(),
  customerGroupId: z.coerce.number().int().positive().nullable().optional(),
  selectedAdditionalCostCodes: z.array(z.string().trim().max(64)).max(30).optional().default([]),
  manualPriceOverrideTotal: z.coerce.number().nonnegative().max(1000000000).nullable().optional(),
});

const paperRateBaseSchema = z.object({
  paperTypeId: z.coerce.number().int().positive(),
  gsm: z.coerce.number().int().min(20).max(2000),
  sheetWidthInch: z.coerce.number().positive().max(2000),
  sheetHeightInch: z.coerce.number().positive().max(2000),
  sheetUnit: z.enum(['inch', 'cm', 'mm']).optional().default('inch'),
  purchaseUnit: z.enum(['sheet', 'ream', 'kg', 'pack']).optional().default('sheet'),
  sheetsPerReam: z.coerce.number().int().min(1).max(2000).nullable().optional(),
  conversionFactor: z.coerce.number().positive().max(100000).optional().default(1),
  purchaseRate: z.coerce.number().nonnegative().max(10000000).nullable().optional(),
  costPerSheet: z.coerce.number().nonnegative().max(1000000).optional(),
  wastagePercent: z.coerce.number().min(0).max(100).optional().default(0),
  supplierId: z.coerce.number().int().positive().nullable().optional(),
  effectiveFrom: z.string().trim().max(40).optional(),
  effectiveTo: z.string().trim().max(40).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
  isActive: z.boolean().optional().default(true),
});

export const createPaperRateSchema = paperRateBaseSchema.refine(
  (v) => v.costPerSheet !== undefined || v.purchaseRate !== undefined,
  { message: 'Either costPerSheet or purchaseRate is required.' },
);

export const updatePaperRateSchema = paperRateBaseSchema.partial();

export const createMachineSchema = z.object({
  machineCode: z.string().trim().min(2).max(64),
  name: z.string().trim().min(2).max(150),
  machineType: z.enum(['offset', 'digital', 'large_format', 'sublimation', 'other']),
  printingTechnology: z.enum(PRINTING_TECHNOLOGIES).optional().default('offset'),
  minWidthInch: z.coerce.number().positive().max(500).nullable().optional(),
  minHeightInch: z.coerce.number().positive().max(500).nullable().optional(),
  maxWidthInch: z.coerce.number().positive().max(2000).nullable().optional(),
  maxHeightInch: z.coerce.number().positive().max(2000).nullable().optional(),
  supportedMaterials: z.array(z.string().trim().max(80)).max(50).optional().default([]),
  minGsm: z.coerce.number().int().min(20).max(2000).nullable().optional(),
  maxGsm: z.coerce.number().int().min(20).max(2000).nullable().optional(),
  supportedColors: z
    .array(z.enum(['black_white', 'single_color', 'two_color', 'full_color_cmyk']))
    .optional()
    .default(['full_color_cmyk']),
  supportedSides: z
    .array(z.enum(['single_side', 'double_side']))
    .optional()
    .default(['single_side', 'double_side']),
  plateSetupCost: z.coerce.number().nonnegative().max(1000000).optional().default(0),
  minimumRunCharge: z.coerce.number().nonnegative().max(1000000).optional().default(0),
  hourlyRate: z.coerce.number().nonnegative().max(1000000).optional().default(0),
  capacityPerHour: z.coerce.number().int().positive().max(1000000).nullable().optional(),
  wastagePercent: z.coerce.number().min(0).max(100).optional().default(0),
  notes: z.string().trim().max(500).nullable().optional(),
  isActive: z.boolean().optional().default(true),
});

export const updateMachineSchema = createMachineSchema.partial();

export const createPrintingRateSchema = z.object({
  machineId: z.coerce.number().int().positive(),
  printingTechnology: z.enum(PRINTING_TECHNOLOGIES).optional().default('offset'),
  colorMode: z.enum(['black_white', 'single_color', 'two_color', 'full_color_cmyk']),
  sideMode: z.enum(['single_side', 'double_side']),
  rateBasis: z
    .enum([
      'per_sheet',
      'per_impression',
      'per_side',
      'per_color',
      'per_page',
      'per_unit',
      'per_sqft',
      'per_sqm',
      'per_run',
      'per_hour',
      'flat_setup',
    ])
    .optional()
    .default('per_impression'),
  materialType: z.string().trim().max(80).nullable().optional(),
  paperTypeId: z.coerce.number().int().positive().nullable().optional(),
  minGsm: z.coerce.number().int().min(20).max(2000).nullable().optional(),
  maxGsm: z.coerce.number().int().min(20).max(2000).nullable().optional(),
  minQuantity: z.coerce.number().int().min(1).max(10000000).optional().default(1),
  maxQuantity: z.coerce.number().int().min(1).max(10000000).nullable().optional(),
  categoryId: z.coerce.number().int().positive().nullable().optional(),
  productId: z.coerce.number().int().positive().nullable().optional(),
  rateAmount: z.coerce.number().nonnegative().max(1000000),
  minimumImpressionCharge: z.coerce.number().nonnegative().max(1000000).optional().default(0),
  laborCostPerBatch: z.coerce.number().nonnegative().max(1000000).optional().default(0),
  setupCharge: z.coerce.number().nonnegative().max(1000000).optional().default(0),
  effectiveFrom: z.string().trim().max(40).optional(),
  effectiveTo: z.string().trim().max(40).nullable().optional(),
  priority: z.coerce.number().int().min(1).max(10000).optional().default(100),
  notes: z.string().trim().max(500).nullable().optional(),
  isActive: z.boolean().optional().default(true),
});

export const updatePrintingRateSchema = createPrintingRateSchema.partial();

export const createFinishingRateSchema = z.object({
  finishingOptionId: z.coerce.number().int().positive(),
  chargeBasis: z
    .enum([
      'per_unit',
      'per_sheet',
      'per_page',
      'per_side',
      'per_sqft',
      'per_sqm',
      'flat_batch',
      'fixed_setup',
    ])
    .optional()
    .default('per_unit'),
  rateAmount: z.coerce.number().nonnegative().max(1000000),
  minimumCharge: z.coerce.number().nonnegative().max(1000000).optional().default(0),
  setupCharge: z.coerce.number().nonnegative().max(1000000).optional().default(0),
  wastagePercent: z.coerce.number().min(0).max(100).optional().default(0),
  effectiveFrom: z.string().trim().max(40).optional(),
  effectiveTo: z.string().trim().max(40).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
  isActive: z.boolean().optional().default(true),
});

export const updateFinishingRateSchema = createFinishingRateSchema.partial();

export const createAdditionalCostSchema = z.object({
  costCode: z.string().trim().min(2).max(64),
  nameEn: z.string().trim().min(2).max(150),
  nameBn: z.string().trim().min(1).max(150),
  costCategory: z.enum([
    'design',
    'artwork_prep',
    'plate_prep',
    'machine_setup',
    'labor',
    'packaging',
    'outsourced',
    'handling',
    'urgent',
    'other',
  ]),
  calculationBasis: z.enum(['fixed', 'per_unit', 'per_sheet', 'percentage_of_cost']),
  applicability: z.enum(['always', 'conditional', 'optional']).optional().default('optional'),
  amountOrRate: z.coerce.number().nonnegative().max(10000000),
  productId: z.coerce.number().int().positive().nullable().optional(),
  categoryId: z.coerce.number().int().positive().nullable().optional(),
  isCustomerVisible: z.boolean().optional().default(false),
  isInternalCost: z.boolean().optional().default(true),
  effectiveFrom: z.string().trim().max(40).nullable().optional(),
  effectiveTo: z.string().trim().max(40).nullable().optional(),
  isActive: z.boolean().optional().default(true),
});

export const updateAdditionalCostSchema = createAdditionalCostSchema.partial();

const tierItemSchema = z.object({
  minQuantity: z.coerce.number().int().min(1).max(10000000),
  maxQuantity: z.coerce.number().int().min(1).max(10000000).nullable().optional(),
  calculationMode: z
    .enum(['single_tier', 'graduated', 'rate_replacement'])
    .optional()
    .default('single_tier'),
  unitPriceOverride: z.coerce.number().nonnegative().max(10000000).nullable().optional(),
  discountPercent: z.coerce.number().min(0).max(100).optional().default(0),
  fixedDiscountAmount: z.coerce.number().nonnegative().max(10000000).optional().default(0),
  isActive: z.boolean().optional().default(true),
});

export const createPricingRuleSchema = z
  .object({
    productId: z.coerce.number().int().positive().nullable().optional(),
    categoryId: z.coerce.number().int().positive().nullable().optional(),
    ruleName: z.string().trim().min(2).max(150),
    description: z.string().trim().max(1000).nullable().optional(),
    formulaType: z
      .enum(['sheet_offset', 'digital_click', 'area_sqft', 'unit_tier', 'manual_quote'])
      .optional()
      .default('sheet_offset'),
    pricingMethod: z.enum(PRICING_METHODS),
    defaultMachineId: z.coerce.number().int().positive().nullable().optional(),
    minimumOrderQuantity: z.coerce.number().int().min(1).max(1000000).optional().default(1),
    minimumOrderCharge: z.coerce.number().nonnegative().max(10000000).optional().default(0),
    baseSetupCost: z.coerce.number().nonnegative().max(10000000).optional().default(0),
    designCostDefault: z.coerce.number().nonnegative().max(10000000).optional().default(0),
    packagingCostDefault: z.coerce.number().nonnegative().max(10000000).optional().default(0),
    wastagePercent: z.coerce.number().min(0).max(100).optional().default(0),
    sellingStrategy: z.enum(SELLING_STRATEGIES).optional().default('markup_percent'),
    profitMarginPercent: z.coerce.number().min(0).max(1000).optional().default(0),
    fixedProfitAmount: z.coerce.number().nonnegative().max(10000000).optional().default(0),
    minimumSellingPrice: z.coerce.number().nonnegative().max(10000000).nullable().optional(),
    belowCostProtection: z.boolean().optional().default(true),
    urgentSurchargePercent: z.coerce.number().min(0).max(500).optional().default(0),
    roundingMode: z.enum(ROUNDING_MODES).optional().default('nearest_1'),
    taxRateId: z.coerce.number().int().positive().nullable().optional(),
    isTaxExempt: z.boolean().optional().default(false),
    impositionConfig: z.record(z.string().max(64), z.unknown()).optional().default({}),
    conditions: z
      .array(
        z.object({
          field: z.string().trim().min(1).max(64),
          operator: z.enum(['equals', 'not_equals', 'in', 'gte', 'lte']),
          value: z.union([z.string().max(120), z.number().finite(), z.array(z.string().max(120))]),
        }),
      )
      .max(30)
      .optional()
      .default([]),
    componentsConfig: z.record(z.string().max(64), z.unknown()).optional().default({}),
    priority: z.coerce.number().int().min(1).max(10000).optional().default(100),
    effectiveFrom: z.string().trim().max(40).nullable().optional(),
    effectiveTo: z.string().trim().max(40).nullable().optional(),
    isActive: z.boolean().optional().default(true),
    tiers: z.array(tierItemSchema).max(50).optional().default([]),
    changeNotes: z.string().trim().max(500).nullable().optional(),
  })
  .refine((v) => v.productId !== null || v.categoryId !== null, {
    message: 'Pricing rule must be scoped to a product or category.',
  })
  .refine(
    (v) => v.sellingStrategy !== 'gross_margin_percent' || v.profitMarginPercent < 100,
    { message: 'Gross margin percentage must be strictly less than 100%.' },
  );

export const updatePricingRuleSchema = z
  .object({
    ruleName: z.string().trim().min(2).max(150).optional(),
    description: z.string().trim().max(1000).nullable().optional(),
    pricingMethod: z.enum(PRICING_METHODS).optional(),
    defaultMachineId: z.coerce.number().int().positive().nullable().optional(),
    minimumOrderQuantity: z.coerce.number().int().min(1).max(1000000).optional(),
    minimumOrderCharge: z.coerce.number().nonnegative().max(10000000).optional(),
    baseSetupCost: z.coerce.number().nonnegative().max(10000000).optional(),
    designCostDefault: z.coerce.number().nonnegative().max(10000000).optional(),
    packagingCostDefault: z.coerce.number().nonnegative().max(10000000).optional(),
    wastagePercent: z.coerce.number().min(0).max(100).optional(),
    sellingStrategy: z.enum(SELLING_STRATEGIES).optional(),
    profitMarginPercent: z.coerce.number().min(0).max(1000).optional(),
    fixedProfitAmount: z.coerce.number().nonnegative().max(10000000).optional(),
    minimumSellingPrice: z.coerce.number().nonnegative().max(10000000).nullable().optional(),
    belowCostProtection: z.boolean().optional(),
    urgentSurchargePercent: z.coerce.number().min(0).max(500).optional(),
    roundingMode: z.enum(ROUNDING_MODES).optional(),
    taxRateId: z.coerce.number().int().positive().nullable().optional(),
    isTaxExempt: z.boolean().optional(),
    impositionConfig: z.record(z.string().max(64), z.unknown()).optional(),
    conditions: z
      .array(
        z.object({
          field: z.string().trim().min(1).max(64),
          operator: z.enum(['equals', 'not_equals', 'in', 'gte', 'lte']),
          value: z.union([z.string().max(120), z.number().finite(), z.array(z.string().max(120))]),
        }),
      )
      .max(30)
      .optional(),
    componentsConfig: z.record(z.string().max(64), z.unknown()).optional(),
    priority: z.coerce.number().int().min(1).max(10000).optional(),
    effectiveFrom: z.string().trim().max(40).nullable().optional(),
    effectiveTo: z.string().trim().max(40).nullable().optional(),
    isActive: z.boolean().optional(),
    tiers: z.array(tierItemSchema).max(50).optional(),
    changeNotes: z.string().trim().max(500).nullable().optional(),
  })
  .refine(
    (v) =>
      v.sellingStrategy !== 'gross_margin_percent' ||
      v.profitMarginPercent === undefined ||
      v.profitMarginPercent < 100,
    { message: 'Gross margin percentage must be strictly less than 100%.' },
  );

export const publishRuleSchema = z.object({
  effectiveFrom: z.string().trim().max(40).nullable().optional(),
  effectiveTo: z.string().trim().max(40).nullable().optional(),
  changeNotes: z.string().trim().max(500).nullable().optional(),
});

const discountBaseSchema = z.object({
  nameEn: z.string().trim().min(2).max(150),
  nameBn: z.string().trim().min(1).max(150),
  discountType: z.enum(['percentage', 'fixed_amount']),
  discountValue: z.coerce.number().nonnegative().max(10000000),
  scope: z.enum(['quantity', 'product', 'category', 'customer_group', 'promotional']).optional().default('product'),
  productId: z.coerce.number().int().positive().nullable().optional(),
  categoryId: z.coerce.number().int().positive().nullable().optional(),
  customerGroupId: z.coerce.number().int().positive().nullable().optional(),
  minPurchaseAmount: z.coerce.number().nonnegative().max(10000000).nullable().optional(),
  maxDiscountAmount: z.coerce.number().nonnegative().max(10000000).nullable().optional(),
  stackMode: z.enum(['stackable', 'exclusive']).optional().default('exclusive'),
  priority: z.coerce.number().int().min(1).max(10000).optional().default(100),
  startsAt: z.string().trim().max(40).nullable().optional(),
  endsAt: z.string().trim().max(40).nullable().optional(),
  isActive: z.boolean().optional().default(true),
});

export const createDiscountSchema = discountBaseSchema.refine(
  (v) => v.discountType !== 'percentage' || v.discountValue <= 100,
  { message: 'Percentage discount cannot exceed 100%.' },
);

export const updateDiscountSchema = discountBaseSchema
  .partial()
  .refine(
    (v) => v.discountType !== 'percentage' || v.discountValue === undefined || v.discountValue <= 100,
    { message: 'Percentage discount cannot exceed 100%.' },
  );

export const createTaxRateSchema = z.object({
  code: z.string().trim().min(2).max(40),
  nameEn: z.string().trim().min(2).max(100),
  nameBn: z.string().trim().min(1).max(100),
  ratePercent: z.coerce.number().min(0).max(100),
  isInclusive: z.boolean().optional().default(false),
  isActive: z.boolean().optional().default(true),
  effectiveFrom: z.string().trim().max(40).nullable().optional(),
  effectiveTo: z.string().trim().max(40).nullable().optional(),
  calculationOrder: z.coerce.number().int().min(1).max(1000).optional().default(10),
});

export const updateTaxRateSchema = createTaxRateSchema.partial();
