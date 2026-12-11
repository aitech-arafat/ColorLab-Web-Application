import assert from 'node:assert/strict';
import test from 'node:test';
import { computeAreaMetrics, convertArea, convertLength } from '../src/modules/pricing/pricing.conversion.js';
import {
  applySellingRounding,
  computeCostPerSheetFromPurchase,
  computeSellingPriceFromCost,
} from '../src/modules/pricing/pricing.decimal.js';
import { calculateDynamicPrice, type PricingEngineDataset } from '../src/modules/pricing/pricing.engine.js';
import { calculateSheetImposition, resolveWastagePercent } from '../src/modules/pricing/pricing.imposition.js';
import { validateTierOverlaps } from '../src/modules/pricing/pricing.rules.js';
import { stripConfidentialPricingFields } from '../src/modules/pricing/pricing.service.js';
import type { PricingCalculationInput, PricingMethod } from '../src/modules/pricing/pricing.types.js';

function makeFixtureDataset(override: Partial<PricingEngineDataset> = {}): PricingEngineDataset {
  return {
    rules: [
      {
        id: 10,
        productId: 101,
        categoryId: 1,
        ruleName: 'Business Card Sheet Offset Rule',
        description: null,
        formulaType: 'sheet_offset',
        pricingMethod: 'paper_consumption',
        defaultMachineId: 1,
        minimumOrderQuantity: 100,
        minimumOrderCharge: 400,
        baseSetupCost: 150,
        designCostDefault: 200,
        packagingCostDefault: 50,
        wastagePercent: 5,
        sellingStrategy: 'markup_percent',
        profitMarginPercent: 30,
        fixedProfitAmount: 0,
        minimumSellingPrice: null,
        belowCostProtection: true,
        urgentSurchargePercent: 20,
        roundingMode: 'nearest_1',
        taxRateId: 1,
        isTaxExempt: false,
        impositionConfig: {
          bleedMm: 3,
          gutterXMm: 3,
          gutterYMm: 3,
          gripperMm: 10,
          allowRotation: true,
          wasteSetupSheets: 10,
        },
        conditions: [],
        componentsConfig: {
          includePaperCost: true,
          includePrintingCost: true,
          wastagePrecedence: 'highest',
        },
        priority: 10,
        activeVersionNumber: 1,
        versionStatus: 'published',
        effectiveFrom: null,
        effectiveTo: null,
        isActive: true,
        tiers: [],
      },
    ],
    tiers: [],
    paperRates: [
      {
        id: 21,
        paperTypeId: 2,
        paperCode: 'art_card',
        paperNameEn: 'Art Card',
        paperNameBn: 'আর্ট কার্ড',
        gsm: 300,
        sheetWidthInch: 23,
        sheetHeightInch: 36,
        sheetUnit: 'inch',
        purchaseUnit: 'ream',
        sheetsPerReam: 500,
        conversionFactor: 1,
        purchaseRate: 6000,
        costPerSheet: 12,
        wastagePercent: 4,
        supplierId: null,
        isActive: true,
        effectiveFrom: '2026-01-01T00:00:00.000Z',
        effectiveTo: null,
        notes: null,
      },
    ],
    machines: [
      {
        id: 1,
        machineCode: 'HEIDELBERG-4C',
        name: '4-Color Offset Press',
        machineType: 'offset',
        printingTechnology: 'offset',
        minWidthInch: 8,
        minHeightInch: 10,
        maxWidthInch: 28,
        maxHeightInch: 40,
        supportedMaterials: ['art_card', 'art_paper'],
        minGsm: 60,
        maxGsm: 400,
        supportedColors: ['full_color_cmyk', 'two_color'],
        supportedSides: ['single_side', 'double_side'],
        plateSetupCost: 100,
        minimumRunCharge: 0,
        hourlyRate: 0,
        capacityPerHour: 8000,
        wastagePercent: 3,
        isActive: true,
        notes: null,
      },
    ],
    printingRates: [
      {
        id: 31,
        machineId: 1,
        printingTechnology: 'offset',
        colorMode: 'full_color_cmyk',
        sideMode: 'double_side',
        rateBasis: 'per_impression',
        materialType: null,
        paperTypeId: null,
        minGsm: null,
        maxGsm: null,
        minQuantity: 1,
        maxQuantity: null,
        categoryId: null,
        productId: null,
        ratePerImpression: 2,
        rateAmount: 2,
        minimumImpressionCharge: 200,
        laborCostPerBatch: 100,
        setupCharge: 0,
        isActive: true,
        effectiveFrom: '2026-01-01T00:00:00.000Z',
        effectiveTo: null,
        priority: 10,
        notes: null,
      },
    ],
    finishingOptions: [
      {
        id: 5,
        code: 'matte_lamination',
        category: 'lamination',
        nameEn: 'Matte Lamination',
        nameBn: 'ম্যাট ল্যামিনেশন',
        isActive: true,
      },
    ],
    finishingRates: [
      {
        id: 41,
        finishingOptionId: 5,
        chargeBasis: 'per_unit',
        rateAmount: 0.5,
        minimumCharge: 150,
        setupCharge: 0,
        wastagePercent: 0,
        isActive: true,
        effectiveFrom: '2026-01-01T00:00:00.000Z',
        effectiveTo: null,
        notes: null,
      },
    ],
    additionalCosts: [],
    discounts: [],
    taxRates: [
      {
        id: 1,
        code: 'VAT-5',
        nameEn: 'Commercial Print VAT',
        nameBn: 'ভ্যাট ৫%',
        ratePercent: 5,
        isInclusive: false,
        isActive: true,
        effectiveFrom: null,
        effectiveTo: null,
        calculationOrder: 10,
      },
    ],
    ...override,
  };
}

const sampleProduct: PricingCalculationInput['product'] = {
  id: 101,
  slug: 'business-card-300gsm',
  categoryId: 1,
  pricingMode: 'calculated',
  productType: 'standard_print',
  minimumQuantity: 100,
  maximumQuantity: 50000,
  quantityIncrement: 100,
  basePrice: null,
  taxRateId: 1,
  isDiscountEligible: true,
  isUrgentEligible: true,
  version: 1,
  nameEn: 'Premium Business Card',
  nameBn: 'প্রিমিয়াম বিজনেস কার্ড',
};

test('Decimal precision: purchasing unit conversion, BDT rounding, and markup vs gross margin math', () => {
  assert.equal(
    computeCostPerSheetFromPurchase({ purchaseUnit: 'ream', purchaseRate: 4500, sheetsPerReam: 500 }),
    9,
  );
  assert.equal(
    computeCostPerSheetFromPurchase({ purchaseUnit: 'ream', purchaseRate: 4000, sheetsPerReam: 400 }),
    10,
  );

  assert.equal(computeSellingPriceFromCost({ cost: 1000, strategy: 'markup_percent', percentValue: 25 }).toNumber(), 1250);
  // Gross margin 20%: 1000 / (1 - 0.2) = 1250
  assert.equal(computeSellingPriceFromCost({ cost: 1000, strategy: 'gross_margin_percent', percentValue: 20 }).toNumber(), 1250);
  assert.throws(() =>
    computeSellingPriceFromCost({ cost: 1000, strategy: 'gross_margin_percent', percentValue: 100 }),
  );

  assert.equal(applySellingRounding(1234.4, 'nearest_5').toNumber(), 1235);
  assert.equal(applySellingRounding(1234.1, 'ceil_1').toNumber(), 1235);
});

test('Measurement conversion engine converts mm, cm, in, ft, m and rejects invalid dimensions', () => {
  assert.equal(convertLength(25.4, 'mm', 'in'), 1);
  assert.equal(convertLength(3, 'ft', 'in'), 36);
  const bannerArea = computeAreaMetrics(4, 3, 'ft');
  assert.equal(bannerArea.areaSqft, 12);
  assert.equal(convertArea(1, 'sqft', 'sqin'), 144);
  assert.throws(() => computeAreaMetrics(0, 10, 'in'));
  assert.throws(() => computeAreaMetrics(-5, 10, 'in'));
});

test('Sheet imposition selects optimal rotation yield, rounds sheets upward, and prevents wastage double-counting', () => {
  const imp = calculateSheetImposition({
    itemWidth: 3.5,
    itemHeight: 2.0,
    itemUnit: 'in',
    quantity: 1000,
    sideMode: 'double_side',
    sheetWidth: 23,
    sheetHeight: 36,
    impositionConfig: {
      bleedMm: 3,
      gutterXMm: 2,
      gutterYMm: 2,
      gripperMm: 10,
      allowRotation: true,
      wasteSetupSheets: 5,
    },
    wastageRulePercent: 5,
    wastagePaperPercent: 4,
    wastageMachinePercent: 3,
    wastagePrecedence: 'highest',
  });

  assert.equal(imp.status, 'calculated');
  assert.ok(imp.productsPerSheet >= 70);
  assert.equal(imp.netSheetsRequired, Math.ceil(1000 / imp.productsPerSheet));
  assert.equal(imp.wastagePercentApplied, 5); // highest single source, NOT 5+4+3=12
  assert.equal(imp.wastageSource, 'rule');
  assert.equal(imp.impressionsRequired, imp.totalPhysicalSheets * 2);

  // Oversized item triggers manual quote
  const oversized = calculateSheetImposition({
    itemWidth: 40,
    itemHeight: 50,
    itemUnit: 'in',
    quantity: 10,
    sideMode: 'single_side',
    sheetWidth: 23,
    sheetHeight: 36,
  });
  assert.equal(oversized.status, 'manual_quote_required');
  assert.equal(oversized.reasonCode, 'ITEM_EXCEEDS_USABLE_SHEET');

  const resolvedWaste = resolveWastagePercent({ rulePercent: 6, paperPercent: 4, machinePercent: 3, precedence: 'paper_only' });
  assert.equal(resolvedWaste.percent, 4);
  assert.equal(resolvedWaste.source, 'paper_rate');
});

test('All 16 pricing methods calculate cleanly or fall back safely to manual_quote_required', () => {
  const ds = makeFixtureDataset();

  // Test paper_consumption full flow
  const full = calculateDynamicPrice(
    {
      product: sampleProduct,
      quantity: 1000,
      width: 3.5,
      height: 2.0,
      dimensionUnit: 'in',
      sideMode: 'double_side',
      colorMode: 'full_color_cmyk',
      paperTypeId: 2,
      gsm: 300,
      finishingOptionCodes: ['matte_lamination'],
    },
    ds,
  );
  assert.equal(full.status, 'calculated');
  assert.ok(full.estimatedTotal > 0);
  assert.ok(full.internalCostBreakdown !== null);

  // Verify public response stripper completely hides confidential fields
  const publicSafe = stripConfidentialPricingFields(full, 'uuid-123');
  assert.equal('internalCostBreakdown' in publicSafe, false);
  assert.equal('belowCostWarning' in publicSafe, false);
  assert.equal(publicSafe.estimatedTotal, full.estimatedTotal);

  // Verify each of the other 15 methods executes cleanly
  const methodsToVerify: PricingMethod[] = [
    'fixed',
    'per_unit',
    'quantity_based',
    'quantity_tier',
    'per_sheet',
    'per_page',
    'dimension_based',
    'area_based',
    'material_based',
    'printing_side_based',
    'color_based',
    'production_setup',
    'finishing_based',
    'hybrid',
    'manual_quote',
  ];

  for (const method of methodsToVerify) {
    const customDs = makeFixtureDataset({
      rules: [
        {
          ...ds.rules[0],
          pricingMethod: method,
          minimumOrderCharge: 0,
          componentsConfig: {
            baseFixedPrice: 1200,
            baseUnitRate: 5,
            perPageRate: 2,
            areaRatePerSqft: 35,
            sideMultiplierSingle: 1,
            sideMultiplierDouble: 1.8,
            colorMultipliers: { full_color_cmyk: 1.5 },
            includePaperCost: method === 'material_based' || method === 'per_sheet',
            includePrintingCost: false,
          },
          tiers:
            method === 'quantity_tier'
              ? [
                  {
                    minQuantity: 500,
                    maxQuantity: 2000,
                    calculationMode: 'single_tier',
                    unitPriceOverride: null,
                    discountPercent: 10,
                    fixedDiscountAmount: 0,
                    effectiveFrom: null,
                    effectiveTo: null,
                    isActive: true,
                  },
                ]
              : [],
        },
      ],
    });
    const isLargeFormatMethod = method === 'area_based' || method === 'dimension_based';
    const out = calculateDynamicPrice(
      {
        product: sampleProduct,
        quantity: 500,
        width: isLargeFormatMethod ? 4 : 3.5,
        height: isLargeFormatMethod ? 3 : 2,
        dimensionUnit: isLargeFormatMethod ? 'ft' : 'in',
        pageCount: 16,
        paperTypeId: 2,
        gsm: 300,
        finishingOptionIds: [5],
      },
      customDs,
    );
    if (method === 'manual_quote') {
      assert.equal(out.status, 'manual_quote_required');
    } else {
      assert.equal(out.status, 'calculated', `Method ${method} failed: ${out.reasonMessageEn}`);
      assert.ok(out.estimatedTotal > 0, `Method ${method} produced non-positive total`);
    }
  }
});

test('Discount precedence clamps cleanly without negative totals and supports inclusive vs exclusive tax', () => {
  const ds = makeFixtureDataset({
    rules: [
      {
        ...makeFixtureDataset().rules[0],
        pricingMethod: 'fixed',
        profitMarginPercent: 0,
        minimumOrderCharge: 0,
        baseSetupCost: 0,
        packagingCostDefault: 0,
        componentsConfig: { baseFixedPrice: 500 },
      },
    ],
    discounts: [
      {
        id: 1,
        nameEn: 'Mega Promo',
        nameBn: 'মেগা ছাড়',
        discountType: 'fixed_amount',
        discountValue: 1200, // exceeds subtotal 500 -> must clamp to 500, never negative total
        scope: 'product',
        productId: 101,
        categoryId: null,
        customerGroupId: null,
        minPurchaseAmount: null,
        maxDiscountAmount: null,
        stackMode: 'exclusive',
        priority: 1,
        startsAt: null,
        endsAt: null,
        isActive: true,
      },
    ],
  });

  const out = calculateDynamicPrice({ product: sampleProduct, quantity: 100 }, ds);
  assert.equal(out.status, 'calculated');
  assert.equal(out.discountAmount, 500);
  assert.equal(out.estimatedTotal, 0);

  // Inclusive Tax 15% on 1150 BDT => net 1000, tax 150, total 1150
  const inclusiveDs = makeFixtureDataset({
    rules: [
      {
        ...makeFixtureDataset().rules[0],
        pricingMethod: 'fixed',
        profitMarginPercent: 0,
        minimumOrderCharge: 0,
        baseSetupCost: 0,
        packagingCostDefault: 0,
        componentsConfig: { baseFixedPrice: 1150 },
        roundingMode: 'decimal_2',
      },
    ],
    taxRates: [
      {
        id: 1,
        code: 'VAT-INCL',
        nameEn: 'Inclusive VAT',
        nameBn: 'অন্তর্ভুক্ত ভ্যাট',
        ratePercent: 15,
        isInclusive: true,
        isActive: true,
        effectiveFrom: null,
        effectiveTo: null,
        calculationOrder: 10,
      },
    ],
  });

  const inclOut = calculateDynamicPrice({ product: sampleProduct, quantity: 100 }, inclusiveDs);
  assert.equal(inclOut.isTaxInclusive, true);
  assert.equal(inclOut.taxableAmount, 1000);
  assert.equal(inclOut.taxAmount, 150);
  assert.equal(inclOut.estimatedTotal, 1150);
});

test('Quantity tier overlap validation flags overlapping ranges', () => {
  const overlaps = validateTierOverlaps([
    {
      minQuantity: 100,
      maxQuantity: 500,
      calculationMode: 'single_tier',
      unitPriceOverride: null,
      discountPercent: 5,
      fixedDiscountAmount: 0,
      effectiveFrom: null,
      effectiveTo: null,
      isActive: true,
    },
    {
      minQuantity: 450,
      maxQuantity: 1000,
      calculationMode: 'single_tier',
      unitPriceOverride: null,
      discountPercent: 10,
      fixedDiscountAmount: 0,
      effectiveFrom: null,
      effectiveTo: null,
      isActive: true,
    },
  ]);
  assert.ok(overlaps.length > 0);
});
