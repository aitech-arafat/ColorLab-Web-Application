import crypto from 'node:crypto';
import { Decimal } from 'decimal.js';
import { computeAreaMetrics } from './pricing.conversion.js';
import {
  applySellingRounding,
  clampNonNegative,
  computeSellingPriceFromCost,
  d,
  round2,
  round4,
} from './pricing.decimal.js';
import { calculateSheetImposition, resolveWastagePercent } from './pricing.imposition.js';
import {
  applyQuantityTierAdjustment,
  calculateTaxAmount,
  isWithinEffectiveWindow,
  resolveDiscounts,
  resolveTaxRate,
  selectActivePricingRule,
  selectFinishingRate,
  selectPaperRate,
  selectPrintingRate,
} from './pricing.rules.js';
import type {
  AdditionalProductionCostRecord,
  DiscountRuleRecord,
  FinishingOptionRecord,
  FinishingRateRecord,
  ImpositionCalculationResult,
  InternalCostComponent,
  PaperRateRecord,
  PricingCalculationInput,
  PricingCalculationOutput,
  PricingMethod,
  PricingRuleRecord,
  PrintingMachineRecord,
  PrintingRateRecord,
  PublicPricingLineItem,
  QuantityTierRecord,
  TaxRateRecord,
} from './pricing.types.js';

export interface PricingEngineDataset {
  rules: PricingRuleRecord[];
  tiers: QuantityTierRecord[];
  paperRates: PaperRateRecord[];
  machines: PrintingMachineRecord[];
  printingRates: PrintingRateRecord[];
  finishingOptions: FinishingOptionRecord[];
  finishingRates: FinishingRateRecord[];
  additionalCosts: AdditionalProductionCostRecord[];
  discounts: DiscountRuleRecord[];
  taxRates: TaxRateRecord[];
  priceValidityHours?: number;
}

function buildFallbackOutput(
  input: PricingCalculationInput,
  status: 'manual_quote_required' | 'pricing_unavailable',
  method: PricingMethod,
  reasonCode: string,
  reasonMessageEn: string,
  reasonMessageBn: string,
  rule: PricingRuleRecord | null,
  validityIso: string,
): PricingCalculationOutput {
  return {
    status,
    reasonCode,
    reasonMessageEn,
    reasonMessageBn,
    currency: 'BDT',
    currencySymbol: '৳',
    pricingMethod: method,
    productId: input.product.id,
    productVersion: input.product.version,
    ruleId: rule?.id ?? null,
    ruleVersionNumber: rule?.activeVersionNumber ?? null,
    quantity: input.quantity,
    unitPrice: 0,
    subtotal: 0,
    customerChargesTotal: 0,
    discountAmount: 0,
    taxableAmount: 0,
    taxAmount: 0,
    isTaxInclusive: false,
    taxCode: null,
    taxRatePercent: 0,
    estimatedTotal: 0,
    minimumOrderChargeApplied: false,
    belowCostWarning: false,
    priceValidUntil: validityIso,
    rateVersions: {
      paperRateId: null,
      printingRateId: null,
      finishingRateIds: [],
      taxRateId: null,
      discountIds: [],
    },
    publicBreakdown: [],
    internalCostBreakdown: null,
  };
}

export function buildSnapshotIntegrityHash(payload: Record<string, unknown>): string {
  const canonical = JSON.stringify(payload);
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

export function calculateDynamicPrice(
  input: PricingCalculationInput,
  dataset: PricingEngineDataset,
): PricingCalculationOutput {
  const now = input.evaluationTime ?? new Date();
  const validityHours = dataset.priceValidityHours ?? 24;
  const validityIso = new Date(now.getTime() + validityHours * 3600 * 1000).toISOString();

  if (!Number.isInteger(input.quantity) || input.quantity < 1) {
    return buildFallbackOutput(
      input,
      'pricing_unavailable',
      'manual_quote',
      'INVALID_QUANTITY',
      'Quantity must be a positive whole number.',
      'পরিমাণ অবশ্যই একটি ধনাত্মক পূর্ণসংখ্যা হতে হবে।',
      null,
      validityIso,
    );
  }

  if (input.quantity < input.product.minimumQuantity) {
    return buildFallbackOutput(
      input,
      'pricing_unavailable',
      'manual_quote',
      'BELOW_MINIMUM_ORDER_QUANTITY',
      `Minimum order quantity for this product is ${input.product.minimumQuantity}.`,
      `এই পণ্যের সর্বনিম্ন অর্ডার পরিমাণ ${input.product.minimumQuantity}।`,
      null,
      validityIso,
    );
  }

  if (input.product.maximumQuantity !== null && input.quantity > input.product.maximumQuantity) {
    return buildFallbackOutput(
      input,
      'manual_quote_required',
      'manual_quote',
      'EXCEEDS_MAXIMUM_ONLINE_QUANTITY',
      'Requested quantity exceeds automated online pricing threshold. Please request a custom quote.',
      'চাহিদাকৃত পরিমাণ অনলাইন অটো-প্রাইসিং সীমার বেশি। অনুগ্রহ করে কাস্টম কোটেশন অনুরোধ করুন।',
      null,
      validityIso,
    );
  }

  if (input.product.pricingMode === 'manual_quote') {
    return buildFallbackOutput(
      input,
      'manual_quote_required',
      'manual_quote',
      'MANUAL_QUOTE_PRODUCT',
      'This custom printing specification requires a tailored quotation from our press estimators.',
      'এই কাস্টম প্রিন্টিং স্পেসিফিকেশনের জন্য আমাদের প্রিন্টিং টিম থেকে কোটেশন প্রয়োজন।',
      null,
      validityIso,
    );
  }

  const ruleSelection = selectActivePricingRule(dataset.rules, input, now);
  if (ruleSelection.conflictError) {
    return buildFallbackOutput(
      input,
      'pricing_unavailable',
      'hybrid',
      'PRICING_RULE_CONFLICT',
      ruleSelection.conflictError,
      'একই অগ্রাধিকারের একাধিক প্রাইসিং নিয়মের মধ্যে বিরোধ রয়েছে।',
      null,
      validityIso,
    );
  }

  const rule = ruleSelection.rule;

  // If product has neither published rule nor numeric basePrice -> pricing unavailable (never return 0 BDT as calculated)
  if (!rule && (input.product.basePrice === null || input.product.basePrice <= 0)) {
    return buildFallbackOutput(
      input,
      input.product.pricingMode === 'hybrid' ? 'manual_quote_required' : 'pricing_unavailable',
      'manual_quote',
      'NO_ACTIVE_PRICING_RULE',
      'No active pricing rule is configured for this product configuration yet.',
      'এই পণ্যের কনফিগারেশনের জন্য এখনো কোনো সক্রিয় প্রাইসিং নিয়ম নির্ধারিত হয়নি।',
      null,
      validityIso,
    );
  }

  const pricingMethod: PricingMethod = rule ? rule.pricingMethod : 'per_unit';
  if (pricingMethod === 'manual_quote') {
    return buildFallbackOutput(
      input,
      'manual_quote_required',
      'manual_quote',
      'MANUAL_QUOTE_RULE',
      'Selected specification routes to custom press estimation.',
      'নির্বাচিত স্পেসিফিকেশনের জন্য কাস্টম কোটেশন প্রয়োজন।',
      rule,
      validityIso,
    );
  }

  const sideMode = input.sideMode ?? 'single_side';
  const colorMode = input.colorMode ?? 'full_color_cmyk';
  const sideFactor = sideMode === 'double_side' ? 2 : 1;
  const compCfg = rule?.componentsConfig ?? {};
  const machineId = input.machineId ?? rule?.defaultMachineId ?? null;
  const machine = machineId ? dataset.machines.find((m) => m.id === machineId && m.isActive) ?? null : null;

  const components: InternalCostComponent[] = [];
  const publicLines: PublicPricingLineItem[] = [];

  let rawPaperCost = new Decimal(0);
  let paperWastageCost = new Decimal(0);
  let printingImpressionCost = new Decimal(0);
  let plateAndSetupCost = new Decimal(0);
  let finishingCost = new Decimal(0);
  let additionalProductionCost = new Decimal(0);
  let baseProductionOrCommercial = new Decimal(0);
  let impositionResult: ImpositionCalculationResult | null = null;
  let paperRateUsed: PaperRateRecord | null = null;
  let printingRateUsed: PrintingRateRecord | null = null;
  const finishingRateIds: number[] = [];

  // 1. Area / Dimension Calculation when needed or provided
  const hasDimensions = Boolean(input.width && input.height && input.width > 0 && input.height > 0);
  let areaMetrics: ReturnType<typeof computeAreaMetrics> | null = null;
  if (hasDimensions) {
    try {
      areaMetrics = computeAreaMetrics(
        Number(input.width),
        Number(input.height),
        input.dimensionUnit ?? 'in',
      );
    } catch {
      return buildFallbackOutput(
        input,
        'pricing_unavailable',
        pricingMethod,
        'INVALID_DIMENSIONS',
        'Dimensions must be valid positive measurements.',
        'প্রদত্ত মাপ অবশ্যই সঠিক ও ধনাত্মক হতে হবে।',
        rule,
        validityIso,
      );
    }
  }

  const needsArea = pricingMethod === 'area_based' || pricingMethod === 'dimension_based';
  if (needsArea && !areaMetrics) {
    return buildFallbackOutput(
      input,
      'pricing_unavailable',
      pricingMethod,
      'DIMENSIONS_REQUIRED',
      'Width and height dimensions are required to compute this product price.',
      'মূল্য হিসাবের জন্য পণ্যের প্রস্থ ও উচ্চতা প্রদান করা আবশ্যক।',
      rule,
      validityIso,
    );
  }

  // 2. Paper Consumption / Sheet Imposition / Material Costs
  const needsPaperConsumption =
    pricingMethod === 'paper_consumption' ||
    pricingMethod === 'per_sheet' ||
    pricingMethod === 'material_based' ||
    Boolean(compCfg.includePaperCost) ||
    Boolean(compCfg.publicationMode?.enabled);

  let effectiveSheetCount = input.quantity;
  let effectiveImpressions = input.quantity * sideFactor;

  if (needsPaperConsumption) {
    // Check Publication (Cover + Inner split)
    if (compCfg.publicationMode?.enabled) {
      const totalPages = input.pageCount ?? 0;
      if (totalPages < 4 || totalPages % 2 !== 0) {
        return buildFallbackOutput(
          input,
          'manual_quote_required',
          pricingMethod,
          'PUBLICATION_PAGE_COUNT_REQUIRED',
          'Publication pricing requires an even page count of at least 4 pages.',
          'প্রকাশনা প্রিন্টিং-এর জন্য কমপক্ষে ৪ পৃষ্ঠার জোড় সংখ্যা প্রয়োজন।',
          rule,
          validityIso,
        );
      }
      const coverPaperId = input.coverPaperTypeId ?? compCfg.publicationMode.defaultCoverPaperTypeId ?? input.paperTypeId;
      const coverGsm = input.coverGsm ?? compCfg.publicationMode.defaultCoverGsm ?? input.gsm;
      const innerPaperId = input.paperTypeId ?? compCfg.publicationMode.defaultInnerPaperTypeId;
      const innerGsm = input.gsm ?? compCfg.publicationMode.defaultInnerGsm;

      const coverRate = selectPaperRate(dataset.paperRates, coverPaperId, coverGsm, now);
      const innerRate = selectPaperRate(dataset.paperRates, innerPaperId, innerGsm, now);
      if (!coverRate || !innerRate || !areaMetrics) {
        return buildFallbackOutput(
          input,
          'pricing_unavailable',
          pricingMethod,
          'PUBLICATION_RATES_OR_SIZE_MISSING',
          'Cover or inner stock rates or trimmed size are not configured for publication calculation.',
          'কভার বা ভেতরের কাগজের দর অথবা মাপ কনফিগার করা নেই।',
          rule,
          validityIso,
        );
      }
      paperRateUsed = innerRate;
      const coverImp = calculateSheetImposition({
        itemWidth: Number(input.width) * 2, // cover spread width
        itemHeight: Number(input.height),
        itemUnit: input.dimensionUnit ?? 'in',
        quantity: input.quantity,
        sideMode: 'double_side',
        sheetWidth: coverRate.sheetWidthInch,
        sheetHeight: coverRate.sheetHeightInch,
        sheetUnit: coverRate.sheetUnit,
        impositionConfig: rule?.impositionConfig,
        wastageRulePercent: rule?.wastagePercent,
        wastagePaperPercent: coverRate.wastagePercent,
        wastageMachinePercent: machine?.wastagePercent,
        wastagePrecedence: compCfg.wastagePrecedence,
        machineMaxWidthInch: machine?.maxWidthInch,
        machineMaxHeightInch: machine?.maxHeightInch,
      });

      // Inner pages: 2 pages per leaf (front + back)
      const innerLeavesTotal = Math.ceil(totalPages / 2) * input.quantity;
      const innerImp = calculateSheetImposition({
        itemWidth: Number(input.width),
        itemHeight: Number(input.height),
        itemUnit: input.dimensionUnit ?? 'in',
        quantity: innerLeavesTotal,
        sideMode: 'double_side',
        sheetWidth: innerRate.sheetWidthInch,
        sheetHeight: innerRate.sheetHeightInch,
        sheetUnit: innerRate.sheetUnit,
        impositionConfig: rule?.impositionConfig,
        wastageRulePercent: rule?.wastagePercent,
        wastagePaperPercent: innerRate.wastagePercent,
        wastageMachinePercent: machine?.wastagePercent,
        wastagePrecedence: compCfg.wastagePrecedence,
        machineMaxWidthInch: machine?.maxWidthInch,
        machineMaxHeightInch: machine?.maxHeightInch,
      });

      if (coverImp.status === 'manual_quote_required' || innerImp.status === 'manual_quote_required') {
        return buildFallbackOutput(
          input,
          'manual_quote_required',
          pricingMethod,
          'PUBLICATION_IMPOSITION_MANUAL_QUOTE',
          coverImp.reasonMessageEn ?? innerImp.reasonMessageEn ?? 'Publication size requires manual layout review.',
          coverImp.reasonMessageBn ?? innerImp.reasonMessageBn ?? 'প্রকাশনার মাপের জন্য ম্যানুয়াল লেআউট যাচাই প্রয়োজন।',
          rule,
          validityIso,
        );
      }

      impositionResult = innerImp;
      const coverRaw = d(coverImp.netSheetsRequired).mul(coverRate.costPerSheet);
      const coverWaste = d(coverImp.wastageSheets).mul(coverRate.costPerSheet);
      const innerRaw = d(innerImp.netSheetsRequired).mul(innerRate.costPerSheet);
      const innerWaste = d(innerImp.wastageSheets).mul(innerRate.costPerSheet);

      rawPaperCost = rawPaperCost.plus(coverRaw).plus(innerRaw);
      paperWastageCost = paperWastageCost.plus(coverWaste).plus(innerWaste);
      effectiveSheetCount = coverImp.totalPhysicalSheets + innerImp.totalPhysicalSheets;
      effectiveImpressions = coverImp.impressionsRequired + innerImp.impressionsRequired;

      components.push(
        {
          key: 'publication_cover_paper',
          category: 'paper',
          labelEn: 'Cover Stock Paper & Spoilage',
          labelBn: 'কভার কাগজ ও ওয়েস্টেজ খরচ',
          quantityBasis: `${coverImp.totalPhysicalSheets} sheets (${coverImp.productsPerSheet}-up)`,
          unitCost: round4(coverRate.costPerSheet),
          totalCost: round2(coverRaw.plus(coverWaste)),
        },
        {
          key: 'publication_inner_paper',
          category: 'paper',
          labelEn: 'Inner Pages Stock & Spoilage',
          labelBn: 'ভেতরের কাগজ ও ওয়েস্টেজ খরচ',
          quantityBasis: `${innerImp.totalPhysicalSheets} sheets (${innerImp.productsPerSheet}-up)`,
          unitCost: round4(innerRate.costPerSheet),
          totalCost: round2(innerRaw.plus(innerWaste)),
        },
      );
    } else if (input.paperTypeId) {
      paperRateUsed = selectPaperRate(dataset.paperRates, input.paperTypeId, input.gsm, now);
      if (!paperRateUsed) {
        return buildFallbackOutput(
          input,
          'pricing_unavailable',
          pricingMethod,
          'PAPER_RATE_NOT_FOUND',
          'No active rate is configured for the selected paper stock and GSM.',
          'নির্বাচিত কাগজ ও জিএসএম-এর জন্য সক্রিয় দর পাওয়া যায়নি।',
          rule,
          validityIso,
        );
      }

      if (areaMetrics && input.width && input.height) {
        impositionResult = calculateSheetImposition({
          itemWidth: Number(input.width),
          itemHeight: Number(input.height),
          itemUnit: input.dimensionUnit ?? 'in',
          quantity: input.quantity,
          sideMode,
          sheetWidth: paperRateUsed.sheetWidthInch,
          sheetHeight: paperRateUsed.sheetHeightInch,
          sheetUnit: paperRateUsed.sheetUnit,
          impositionConfig: rule?.impositionConfig,
          wastageRulePercent: rule?.wastagePercent,
          wastagePaperPercent: paperRateUsed.wastagePercent,
          wastageMachinePercent: machine?.wastagePercent,
          wastagePrecedence: compCfg.wastagePrecedence,
          machineMaxWidthInch: machine?.maxWidthInch,
          machineMaxHeightInch: machine?.maxHeightInch,
          complexDielineManualQuote: compCfg.complexDielineManualQuote,
        });

        if (impositionResult.status === 'manual_quote_required') {
          return buildFallbackOutput(
            input,
            'manual_quote_required',
            pricingMethod,
            impositionResult.reasonCode ?? 'IMPOSITION_MANUAL_QUOTE',
            impositionResult.reasonMessageEn ?? 'Custom size requires press imposition review.',
            impositionResult.reasonMessageBn ?? 'কাস্টম মাপের জন্য ম্যানুয়াল যাচাই প্রয়োজন।',
            rule,
            validityIso,
          );
        }

        const netCost = d(impositionResult.netSheetsRequired).mul(paperRateUsed.costPerSheet);
        const wasteCost = d(impositionResult.wastageSheets).mul(paperRateUsed.costPerSheet);
        rawPaperCost = rawPaperCost.plus(netCost);
        paperWastageCost = paperWastageCost.plus(wasteCost);
        effectiveSheetCount = impositionResult.totalPhysicalSheets;
        effectiveImpressions = impositionResult.impressionsRequired;

        components.push({
          key: 'paper_consumption',
          category: 'paper',
          labelEn: `Paper Stock (${paperRateUsed.gsm} GSM · ${impositionResult.productsPerSheet}-up ${impositionResult.orientation})`,
          labelBn: `কাগজ খরচ (${paperRateUsed.gsm} GSM · প্রতি শিটে ${impositionResult.productsPerSheet}টি)`,
          quantityBasis: `${impositionResult.netSheetsRequired} net + ${impositionResult.wastageSheets} waste = ${impositionResult.totalPhysicalSheets} sheets`,
          unitCost: round4(paperRateUsed.costPerSheet),
          totalCost: round2(netCost.plus(wasteCost)),
        });
      } else {
        // Sheet-direct calculation without custom trim imposition
        const wastageInfo = resolveWastagePercent({
          rulePercent: rule?.wastagePercent,
          paperPercent: paperRateUsed.wastagePercent,
          machinePercent: machine?.wastagePercent,
          precedence: compCfg.wastagePrecedence,
        });
        const wasteSheets = wastageInfo.percent > 0 ? Math.ceil((input.quantity * wastageInfo.percent) / 100) : 0;
        const netCost = d(input.quantity).mul(paperRateUsed.costPerSheet);
        const wasteCost = d(wasteSheets).mul(paperRateUsed.costPerSheet);
        rawPaperCost = rawPaperCost.plus(netCost);
        paperWastageCost = paperWastageCost.plus(wasteCost);
        effectiveSheetCount = input.quantity + wasteSheets;
        effectiveImpressions = effectiveSheetCount * sideFactor;
        components.push({
          key: 'paper_sheet_direct',
          category: 'paper',
          labelEn: `Paper Stock (${paperRateUsed.gsm} GSM)`,
          labelBn: `কাগজ খরচ (${paperRateUsed.gsm} GSM)`,
          quantityBasis: `${effectiveSheetCount} sheets`,
          unitCost: round4(paperRateUsed.costPerSheet),
          totalCost: round2(netCost.plus(wasteCost)),
        });
      }
    } else if (pricingMethod === 'paper_consumption' || pricingMethod === 'per_sheet') {
      return buildFallbackOutput(
        input,
        'pricing_unavailable',
        pricingMethod,
        'PAPER_SELECTION_REQUIRED',
        'Please select a paper stock and GSM to calculate paper consumption.',
        'কাগজ ব্যবহারের মূল্য হিসাবের জন্য কাগজের ধরন ও জিএসএম নির্বাচন করুন।',
        rule,
        validityIso,
      );
    }
  }

  // 3. Base / Method-specific Printing & Commercial Pricing
  const needsPrintingRate =
    pricingMethod === 'paper_consumption' ||
    pricingMethod === 'printing_side_based' ||
    pricingMethod === 'color_based' ||
    Boolean(compCfg.includePrintingCost);

  if (needsPrintingRate) {
    const prLookup = selectPrintingRate(dataset.printingRates, {
      machineId,
      colorMode,
      sideMode,
      paperTypeId: input.paperTypeId ?? null,
      gsm: input.gsm ?? null,
      quantity: input.quantity,
      categoryId: input.product.categoryId,
      productId: input.product.id,
      now,
    });
    if (prLookup.conflictError) {
      return buildFallbackOutput(
        input,
        'pricing_unavailable',
        pricingMethod,
        'PRINTING_RATE_CONFLICT',
        prLookup.conflictError,
        'একই স্পেসিফিকেশনের একাধিক প্রিন্টিং রেটে বিরোধ রয়েছে।',
        rule,
        validityIso,
      );
    }
    if (prLookup.rate) {
      printingRateUsed = prLookup.rate;
      const rateVal =
        prLookup.rate.rateAmount > 0 ? d(prLookup.rate.rateAmount) : d(prLookup.rate.ratePerImpression);
      let runCost = new Decimal(0);
      let basisCount = effectiveImpressions;

      switch (prLookup.rate.rateBasis) {
        case 'per_sheet':
          basisCount = effectiveSheetCount;
          runCost = rateVal.mul(effectiveSheetCount);
          break;
        case 'per_unit':
          basisCount = input.quantity;
          runCost = rateVal.mul(input.quantity);
          break;
        case 'per_page':
          basisCount = (input.pageCount ?? 1) * input.quantity;
          runCost = rateVal.mul(basisCount);
          break;
        case 'per_side':
          basisCount = effectiveSheetCount * sideFactor;
          runCost = rateVal.mul(basisCount);
          break;
        case 'per_sqft':
          if (!areaMetrics) break;
          basisCount = areaMetrics.areaSqft * input.quantity;
          runCost = rateVal.mul(basisCount);
          break;
        case 'per_sqm':
          if (!areaMetrics) break;
          basisCount = areaMetrics.areaSqm * input.quantity;
          runCost = rateVal.mul(basisCount);
          break;
        case 'per_run':
        case 'flat_setup':
          basisCount = 1;
          runCost = rateVal;
          break;
        default:
          basisCount = effectiveImpressions;
          runCost = rateVal.mul(effectiveImpressions);
          break;
      }

      if (prLookup.rate.minimumImpressionCharge > 0) {
        runCost = Decimal.max(runCost, d(prLookup.rate.minimumImpressionCharge));
      }
      printingImpressionCost = printingImpressionCost.plus(runCost);

      const batchSetup = d(prLookup.rate.laborCostPerBatch).plus(d(prLookup.rate.setupCharge));
      if (batchSetup.gt(0)) {
        plateAndSetupCost = plateAndSetupCost.plus(batchSetup);
      }

      components.push({
        key: 'printing_press_run',
        category: 'printing',
        labelEn: `Press Run (${prLookup.rate.printingTechnology} · ${colorMode} · ${sideMode})`,
        labelBn: `প্রিন্টিং রান (${prLookup.rate.printingTechnology})`,
        quantityBasis: `${round4(basisCount)} (${prLookup.rate.rateBasis})`,
        unitCost: round4(rateVal),
        totalCost: round2(runCost),
      });
    } else if (pricingMethod === 'paper_consumption' || compCfg.includePrintingCost) {
      return buildFallbackOutput(
        input,
        'pricing_unavailable',
        pricingMethod,
        'PRINTING_RATE_NOT_FOUND',
        'No active printing rate matches the selected machine, color mode, and side configuration.',
        'নির্বাচিত মেশিন, কালার ও সাইডের জন্য কোনো প্রিন্টিং দর নির্ধারিত নেই।',
        rule,
        validityIso,
      );
    }
  }

  // Machine plate/minimum setup charges (only when printing press run or production setup applies)
  if (machine && (needsPrintingRate || pricingMethod === 'production_setup')) {
    const colorPlateMultiplier =
      machine.printingTechnology === 'offset'
        ? (colorMode === 'full_color_cmyk' ? 4 : colorMode === 'two_color' ? 2 : 1) * sideFactor
        : 1;
    const plateTotal = d(machine.plateSetupCost).mul(colorPlateMultiplier);
    if (plateTotal.gt(0)) {
      plateAndSetupCost = plateAndSetupCost.plus(plateTotal);
      components.push({
        key: 'machine_plate_setup',
        category: 'setup',
        labelEn: `Machine Plate / Setup (${machine.name})`,
        labelBn: `মেশিন ও প্লেট সেটআপ (${machine.name})`,
        quantityBasis: `${colorPlateMultiplier} plate(s) / run setup`,
        unitCost: round4(machine.plateSetupCost),
        totalCost: round2(plateTotal),
      });
    }
  }

  // Method-specific direct commercial rates when configured on the rule or product
  if (pricingMethod === 'fixed') {
    const fixedAmt = d(compCfg.baseFixedPrice ?? input.product.basePrice ?? 0);
    baseProductionOrCommercial = baseProductionOrCommercial.plus(fixedAmt);
    components.push({
      key: 'fixed_package',
      category: 'base',
      labelEn: 'Fixed Print Package Base',
      labelBn: 'নির্ধারিত প্যাকেজ ভিত্তিক মূল্য',
      quantityBasis: `1 package (${input.quantity} units)`,
      unitCost: round4(fixedAmt),
      totalCost: round2(fixedAmt),
    });
  } else if (
    pricingMethod === 'per_unit' ||
    pricingMethod === 'quantity_based' ||
    pricingMethod === 'quantity_tier'
  ) {
    const unitAmt = d(compCfg.baseUnitRate ?? input.product.basePrice ?? 0);
    const line = unitAmt.mul(input.quantity);
    baseProductionOrCommercial = baseProductionOrCommercial.plus(line);
    if (line.gt(0)) {
      components.push({
        key: 'unit_base',
        category: 'base',
        labelEn: 'Base Unit Print Charge',
        labelBn: 'ইউনিট ভিত্তিক মূল চার্জ',
        quantityBasis: `${input.quantity} units`,
        unitCost: round4(unitAmt),
        totalCost: round2(line),
      });
    }
  } else if (pricingMethod === 'per_page') {
    const pages = input.pageCount ?? 1;
    const ratePerPage = d(compCfg.perPageRate ?? compCfg.baseUnitRate ?? 0);
    const line = ratePerPage.mul(pages).mul(input.quantity);
    baseProductionOrCommercial = baseProductionOrCommercial.plus(line);
    components.push({
      key: 'per_page_charge',
      category: 'base',
      labelEn: 'Per-Page Printing Charge',
      labelBn: 'পৃষ্ঠা প্রতি প্রিন্টিং চার্জ',
      quantityBasis: `${pages} pages × ${input.quantity} copies`,
      unitCost: round4(ratePerPage),
      totalCost: round2(line),
    });
  } else if ((pricingMethod === 'area_based' || pricingMethod === 'dimension_based') && areaMetrics) {
    let areaRate = new Decimal(0);
    let areaQty = new Decimal(0);
    let areaLabel = 'sq.ft';
    if (compCfg.areaRatePerSqm && compCfg.areaRatePerSqm > 0) {
      areaRate = d(compCfg.areaRatePerSqm);
      areaQty = d(areaMetrics.areaSqm).mul(input.quantity);
      areaLabel = 'sq.m';
    } else if (compCfg.areaRatePerSqin && compCfg.areaRatePerSqin > 0) {
      areaRate = d(compCfg.areaRatePerSqin);
      areaQty = d(areaMetrics.areaSqin).mul(input.quantity);
      areaLabel = 'sq.in';
    } else {
      areaRate = d(compCfg.areaRatePerSqft ?? input.product.basePrice ?? 0);
      areaQty = d(areaMetrics.areaSqft).mul(input.quantity);
    }
    const areaLine = areaRate.mul(areaQty);
    baseProductionOrCommercial = baseProductionOrCommercial.plus(areaLine);
    components.push({
      key: 'area_dimension_charge',
      category: 'area',
      labelEn: `Area Printing (${round4(areaQty)} ${areaLabel})`,
      labelBn: `আয়তন ভিত্তিক প্রিন্টিং (${round4(areaQty)} ${areaLabel})`,
      quantityBasis: `${round4(areaQty)} ${areaLabel}`,
      unitCost: round4(areaRate),
      totalCost: round2(areaLine),
    });
  } else if (pricingMethod === 'printing_side_based') {
    const unitAmt = d(compCfg.baseUnitRate ?? input.product.basePrice ?? 0);
    const sideMult =
      sideMode === 'double_side'
        ? d(compCfg.sideMultiplierDouble ?? 2)
        : d(compCfg.sideMultiplierSingle ?? 1);
    const line = unitAmt.mul(sideMult).mul(input.quantity);
    baseProductionOrCommercial = baseProductionOrCommercial.plus(line);
    components.push({
      key: 'side_based_base',
      category: 'base',
      labelEn: `Side-Based Print Rate (${sideMode})`,
      labelBn: `সাইড ভিত্তিক প্রিন্ট রেট`,
      quantityBasis: `${input.quantity} units × ${sideMult.toString()}x`,
      unitCost: round4(unitAmt.mul(sideMult)),
      totalCost: round2(line),
    });
  } else if (pricingMethod === 'color_based') {
    const unitAmt = d(compCfg.baseUnitRate ?? input.product.basePrice ?? 0);
    const colorMult = d(compCfg.colorMultipliers?.[colorMode] ?? 1);
    const line = unitAmt.mul(colorMult).mul(input.quantity);
    baseProductionOrCommercial = baseProductionOrCommercial.plus(line);
    components.push({
      key: 'color_based_base',
      category: 'base',
      labelEn: `Color Mode Print Rate (${colorMode})`,
      labelBn: `কালার মোড প্রিন্ট রেট (${colorMode})`,
      quantityBasis: `${input.quantity} units × ${colorMult.toString()}x`,
      unitCost: round4(unitAmt.mul(colorMult)),
      totalCost: round2(line),
    });
  } else if (pricingMethod === 'production_setup') {
    const setupBase = d(rule?.baseSetupCost ?? 0);
    const unitAmt = d(compCfg.baseUnitRate ?? 0).mul(input.quantity);
    baseProductionOrCommercial = baseProductionOrCommercial.plus(unitAmt);
    plateAndSetupCost = plateAndSetupCost.plus(setupBase);
  } else if (pricingMethod === 'hybrid' && compCfg.baseUnitRate && compCfg.baseUnitRate > 0) {
    const line = d(compCfg.baseUnitRate).mul(input.quantity);
    baseProductionOrCommercial = baseProductionOrCommercial.plus(line);
    components.push({
      key: 'hybrid_base',
      category: 'base',
      labelEn: 'Hybrid Specification Base',
      labelBn: 'হাইব্রিড প্রিন্টিং ভিত্তি মূল্য',
      quantityBasis: `${input.quantity} units`,
      unitCost: round4(compCfg.baseUnitRate),
      totalCost: round2(line),
    });
  }

  // Rule base setup + packaging defaults
  if (rule) {
    if (rule.baseSetupCost > 0) {
      plateAndSetupCost = plateAndSetupCost.plus(d(rule.baseSetupCost));
      components.push({
        key: 'rule_base_setup',
        category: 'setup',
        labelEn: 'Job Setup & Plate Preparation',
        labelBn: 'জব ও প্লেট প্রস্তুতি চার্জ',
        quantityBasis: '1 job',
        unitCost: round4(rule.baseSetupCost),
        totalCost: round2(rule.baseSetupCost),
      });
    }
    if (rule.packagingCostDefault > 0) {
      additionalProductionCost = additionalProductionCost.plus(d(rule.packagingCostDefault));
      components.push({
        key: 'rule_packaging_default',
        category: 'packaging',
        labelEn: 'Packaging & Bundling',
        labelBn: 'প্যাকেজিং চার্জ',
        quantityBasis: '1 job',
        unitCost: round4(rule.packagingCostDefault),
        totalCost: round2(rule.packagingCostDefault),
      });
    }
    if (input.includeDesignService && rule.designCostDefault > 0) {
      additionalProductionCost = additionalProductionCost.plus(d(rule.designCostDefault));
      components.push({
        key: 'rule_design_default',
        category: 'design',
        labelEn: 'Design & Pre-Press Formatting',
        labelBn: 'ডিজাইন ও প্রি-প্রেস সেবা',
        quantityBasis: '1 layout',
        unitCost: round4(rule.designCostDefault),
        totalCost: round2(rule.designCostDefault),
      });
    }
  }

  // Custom option adjustments inside declarative components_json
  if (compCfg.customOptionAdjustments?.length && input.selections) {
    for (const adj of compCfg.customOptionAdjustments) {
      const sel = input.selections[adj.optionCode];
      const matches = Array.isArray(sel) ? sel.includes(adj.valueCode) : String(sel ?? '') === adj.valueCode;
      if (!matches) continue;
      let amt = d(adj.amount);
      if (adj.chargeBasis === 'per_unit') {
        amt = amt.mul(input.quantity);
      } else if (adj.chargeBasis === 'per_sheet') {
        amt = amt.mul(effectiveSheetCount);
      } else if (adj.chargeBasis === 'percent_of_base') {
        amt = baseProductionOrCommercial.plus(rawPaperCost).mul(amt.div(100));
      }
      baseProductionOrCommercial = baseProductionOrCommercial.plus(amt);
      components.push({
        key: `opt_adj_${adj.optionCode}_${adj.valueCode}`,
        category: 'option',
        labelEn: `Option Upgrade (${adj.optionCode}: ${adj.valueCode})`,
        labelBn: `অপশন সংযোজন (${adj.valueCode})`,
        quantityBasis: adj.chargeBasis,
        unitCost: round4(adj.amount),
        totalCost: round2(amt),
      });
    }
  }

  // 4. Finishing Rates
  const requestedFinishIds = new Set<number>(input.finishingOptionIds ?? []);
  if (input.finishingOptionCodes?.length) {
    for (const code of input.finishingOptionCodes) {
      const opt = dataset.finishingOptions.find((f) => f.code === code && f.isActive);
      if (opt) requestedFinishIds.add(opt.id);
    }
  }

  for (const finishOptId of requestedFinishIds) {
    const fRate = selectFinishingRate(dataset.finishingRates, finishOptId, now);
    const fOpt = dataset.finishingOptions.find((f) => f.id === finishOptId);
    if (!fRate) {
      if (pricingMethod === 'finishing_based') {
        return buildFallbackOutput(
          input,
          'pricing_unavailable',
          pricingMethod,
          'FINISHING_RATE_NOT_FOUND',
          `No active rate found for finishing option "${fOpt?.nameEn ?? finishOptId}".`,
          `নির্বাচিত ফিনিশিং অপশন "${fOpt?.nameBn ?? finishOptId}"-এর দর নির্ধারিত নেই।`,
          rule,
          validityIso,
        );
      }
      continue;
    }

    finishingRateIds.push(fRate.id);
    let amt = d(fRate.rateAmount);
    switch (fRate.chargeBasis) {
      case 'per_unit':
        amt = amt.mul(input.quantity);
        break;
      case 'per_sheet':
        amt = amt.mul(effectiveSheetCount);
        break;
      case 'per_page':
        amt = amt.mul((input.pageCount ?? 1) * input.quantity);
        break;
      case 'per_side':
        amt = amt.mul(input.quantity * sideFactor);
        break;
      case 'per_sqft':
        amt = areaMetrics ? amt.mul(areaMetrics.areaSqft).mul(input.quantity) : amt.mul(input.quantity);
        break;
      case 'per_sqm':
        amt = areaMetrics ? amt.mul(areaMetrics.areaSqm).mul(input.quantity) : amt.mul(input.quantity);
        break;
      case 'flat_batch':
      case 'fixed_setup':
        break;
    }

    if (fRate.minimumCharge > 0) {
      amt = Decimal.max(amt, d(fRate.minimumCharge));
    }
    if (fRate.setupCharge > 0) {
      amt = amt.plus(d(fRate.setupCharge));
    }
    if (fRate.wastagePercent > 0) {
      amt = amt.mul(new Decimal(1).plus(d(fRate.wastagePercent).div(100)));
    }

    finishingCost = finishingCost.plus(amt);
    components.push({
      key: `finishing_${fRate.id}`,
      category: 'finishing',
      labelEn: fOpt?.nameEn ?? `Finishing #${finishOptId}`,
      labelBn: fOpt?.nameBn ?? `ফিনিশিং #${finishOptId}`,
      quantityBasis: fRate.chargeBasis,
      unitCost: round4(fRate.rateAmount),
      totalCost: round2(amt),
    });
  }

  // 5. Additional Production Costs (Separated clearly from raw material/press impressions)
  const coreDirectCost = rawPaperCost
    .plus(paperWastageCost)
    .plus(printingImpressionCost)
    .plus(plateAndSetupCost)
    .plus(finishingCost)
    .plus(baseProductionOrCommercial);

  for (const extra of dataset.additionalCosts) {
    if (!extra.isActive) continue;
    if (!isWithinEffectiveWindow(extra.effectiveFrom, extra.effectiveTo, now)) continue;
    if (extra.productId !== null && extra.productId !== input.product.id) continue;
    if (extra.categoryId !== null && extra.categoryId !== input.product.categoryId) continue;

    const selectedByCode = input.selectedAdditionalCostCodes?.includes(extra.costCode) ?? false;
    const shouldInclude =
      extra.applicability === 'always' ||
      selectedByCode ||
      (extra.costCategory === 'urgent' && Boolean(input.isUrgent)) ||
      (extra.costCategory === 'design' && Boolean(input.includeDesignService));

    if (!shouldInclude) continue;

    let amt = d(extra.amountOrRate);
    switch (extra.calculationBasis) {
      case 'per_unit':
        amt = amt.mul(input.quantity);
        break;
      case 'per_sheet':
        amt = amt.mul(effectiveSheetCount);
        break;
      case 'percentage_of_cost':
        amt = coreDirectCost.mul(amt.div(100));
        break;
      case 'fixed':
        break;
    }

    additionalProductionCost = additionalProductionCost.plus(amt);
    components.push({
      key: `add_cost_${extra.costCode}`,
      category: extra.costCategory,
      labelEn: extra.nameEn,
      labelBn: extra.nameBn,
      quantityBasis: extra.calculationBasis,
      unitCost: round4(extra.amountOrRate),
      totalCost: round2(amt),
    });
  }

  const totalProductionCost = coreDirectCost.plus(additionalProductionCost);
  if (totalProductionCost.lte(0)) {
    return buildFallbackOutput(
      input,
      'pricing_unavailable',
      pricingMethod,
      'ZERO_RATE_OR_COST',
      'Calculated price cannot be zero when required production rates are not configured.',
      'প্রয়োজনীয় উৎপাদন দর নির্ধারিত না থাকায় মূল্য হিসাব করা সম্ভব হয়নি।',
      rule,
      validityIso,
    );
  }

  // 6. Quantity Tiers Adjustment before Profit/Markup (or unit override)
  const matchingTiers = dataset.tiers.filter(
    (t) =>
      (rule && t.pricingRuleId === rule.id) ||
      t.productId === input.product.id ||
      t.categoryId === input.product.categoryId,
  );
  const tierOutcome = applyQuantityTierAdjustment({
    baseTotalBeforeTier: totalProductionCost,
    quantity: input.quantity,
    tiers: matchingTiers,
    now,
  });
  const adjustedCostOrBase = tierOutcome.adjustedTotal;

  // 7. Profit / Markup / Gross Margin Strategy
  let sellingPreUrgent: Decimal;
  if (rule) {
    try {
      sellingPreUrgent = computeSellingPriceFromCost({
        cost: adjustedCostOrBase,
        strategy: rule.sellingStrategy,
        percentValue: rule.profitMarginPercent,
        fixedProfitAmount: rule.fixedProfitAmount,
      });
    } catch (err) {
      return buildFallbackOutput(
        input,
        'pricing_unavailable',
        pricingMethod,
        'INVALID_MARGIN_CONFIGURATION',
        err instanceof Error ? err.message : 'Invalid margin configuration.',
        'মার্জিন কনফিগারেশন সঠিক নয়।',
        rule,
        validityIso,
      );
    }
  } else {
    sellingPreUrgent = adjustedCostOrBase;
  }

  // Urgent production surcharge (percentage)
  let urgentSurcharge = new Decimal(0);
  if (input.isUrgent && input.product.isUrgentEligible && rule && rule.urgentSurchargePercent > 0) {
    urgentSurcharge = sellingPreUrgent.mul(d(rule.urgentSurchargePercent).div(100));
  }

  let sellingRaw = sellingPreUrgent.plus(urgentSurcharge);

  // Minimum order charge floor
  let minimumOrderChargeApplied = false;
  if (rule && rule.minimumOrderCharge > 0 && sellingRaw.lt(d(rule.minimumOrderCharge))) {
    sellingRaw = d(rule.minimumOrderCharge);
    minimumOrderChargeApplied = true;
  }
  if (rule && rule.minimumSellingPrice && sellingRaw.lt(d(rule.minimumSellingPrice))) {
    sellingRaw = d(rule.minimumSellingPrice);
  }

  // Manual internal price override (only allowed when authorized caller supplies it in internal mode)
  if (input.manualPriceOverrideTotal !== null && input.manualPriceOverrideTotal !== undefined) {
    sellingRaw = clampNonNegative(d(input.manualPriceOverrideTotal));
  }

  // Apply BDT Rounding Rule
  const roundedSelling = applySellingRounding(sellingRaw, rule?.roundingMode ?? 'decimal_2');

  const belowCostWarning =
    rule?.belowCostProtection !== false && roundedSelling.lt(totalProductionCost);

  // 8. Discounts (after subtotal, before tax, non-negative clamped)
  const discountResolution = resolveDiscounts({
    discounts: dataset.discounts,
    subtotal: roundedSelling,
    isDiscountEligible: input.product.isDiscountEligible,
    productId: input.product.id,
    categoryId: input.product.categoryId,
    customerGroupId: input.customerGroupId ?? null,
    now,
  });

  const discountedSubtotal = clampNonNegative(roundedSelling.minus(d(discountResolution.totalDiscount)));

  // 9. Tax Calculation (Inclusive vs Exclusive vs Tax Exempt)
  const taxRate = resolveTaxRate(
    dataset.taxRates,
    rule?.taxRateId ?? input.product.taxRateId,
    Boolean(rule?.isTaxExempt),
    now,
  );
  const taxOutcome = calculateTaxAmount({
    taxableBase: discountedSubtotal,
    taxRate,
  });

  const estimatedTotal = round2(taxOutcome.totalWithTax);
  const subtotalNum = round2(roundedSelling);
  const unitPrice = round4(d(taxOutcome.netBeforeTax).div(input.quantity));

  // Public customer-safe line items (NEVER expose raw paper cost, supplier rate, spoilage cost, or internal margin %)
  publicLines.push({
    key: 'print_production',
    labelEn: `Custom Print & Materials (${input.quantity} pcs)`,
    labelBn: `প্রিন্টিং ও উপকরণ মূল্য (${input.quantity} পিস)`,
    amount: round2(sellingPreUrgent),
  });
  if (urgentSurcharge.gt(0)) {
    publicLines.push({
      key: 'urgent_surcharge',
      labelEn: 'Urgent Priority Production',
      labelBn: 'জরুরি প্রোডাকশন চার্জ',
      amount: round2(urgentSurcharge),
    });
  }
  if (minimumOrderChargeApplied) {
    publicLines.push({
      key: 'minimum_order_adjustment',
      labelEn: 'Minimum Press Run Adjustment',
      labelBn: 'সর্বনিম্ন অর্ডার সমন্বয়',
      amount: round2(roundedSelling.minus(sellingPreUrgent.plus(urgentSurcharge))),
    });
  }

  const profitAmount = clampNonNegative(d(taxOutcome.netBeforeTax).minus(totalProductionCost));
  const markupEffective = totalProductionCost.gt(0)
    ? round2(profitAmount.div(totalProductionCost).mul(100))
    : 0;
  const grossMarginEffective = d(taxOutcome.netBeforeTax).gt(0)
    ? round2(profitAmount.div(d(taxOutcome.netBeforeTax)).mul(100))
    : 0;

  return {
    status: 'calculated',
    reasonCode: null,
    reasonMessageEn: null,
    reasonMessageBn: null,
    currency: 'BDT',
    currencySymbol: '৳',
    pricingMethod,
    productId: input.product.id,
    productVersion: input.product.version,
    ruleId: rule?.id ?? null,
    ruleVersionNumber: rule?.activeVersionNumber ?? null,
    quantity: input.quantity,
    unitPrice,
    subtotal: subtotalNum,
    customerChargesTotal: round2(urgentSurcharge),
    discountAmount: discountResolution.totalDiscount,
    taxableAmount: taxOutcome.netBeforeTax,
    taxAmount: taxOutcome.taxAmount,
    isTaxInclusive: taxOutcome.isInclusive,
    taxCode: taxOutcome.taxCode,
    taxRatePercent: taxOutcome.ratePercent,
    estimatedTotal,
    minimumOrderChargeApplied,
    belowCostWarning,
    priceValidUntil: validityIso,
    rateVersions: {
      paperRateId: paperRateUsed?.id ?? null,
      printingRateId: printingRateUsed?.id ?? null,
      finishingRateIds,
      taxRateId: taxRate?.id ?? null,
      discountIds: discountResolution.appliedDiscountIds,
    },
    publicBreakdown: publicLines,
    internalCostBreakdown: {
      rawPaperCost: round2(rawPaperCost),
      paperWastageCost: round2(paperWastageCost),
      printingImpressionCost: round2(printingImpressionCost),
      plateAndSetupCost: round2(plateAndSetupCost),
      finishingCost: round2(finishingCost),
      additionalProductionCost: round2(additionalProductionCost),
      totalProductionCost: round2(totalProductionCost),
      sellingBeforeDiscountAndTax: subtotalNum,
      sellingAfterDiscountBeforeTax: round2(discountedSubtotal),
      profitAmount: round2(profitAmount),
      markupPercentEffective: markupEffective,
      grossMarginPercentEffective: grossMarginEffective,
      components,
      imposition: impositionResult,
    },
  };
}
