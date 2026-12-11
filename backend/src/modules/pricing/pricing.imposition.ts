import { Decimal } from 'decimal.js';
import { computeAreaMetrics, convertLengthDecimal } from './pricing.conversion.js';
import { d, round4 } from './pricing.decimal.js';
import type {
  ImpositionCalculationResult,
  ImpositionConfig,
  LengthUnit,
  SideMode,
} from './pricing.types.js';

export interface ImpositionInput {
  itemWidth: number;
  itemHeight: number;
  itemUnit: LengthUnit;
  quantity: number;
  sideMode: SideMode;
  sheetWidth: number;
  sheetHeight: number;
  sheetUnit?: 'inch' | 'cm' | 'mm';
  impositionConfig?: ImpositionConfig;
  wastageRulePercent?: number;
  wastagePaperPercent?: number;
  wastageMachinePercent?: number;
  wastagePrecedence?: 'rule_only' | 'paper_only' | 'machine_only' | 'highest';
  machineMaxWidthInch?: number | null;
  machineMaxHeightInch?: number | null;
  complexDielineManualQuote?: boolean;
}

function mapSheetUnit(unit: 'inch' | 'cm' | 'mm' = 'inch'): LengthUnit {
  return unit === 'inch' ? 'in' : unit;
}

export function resolveWastagePercent(input: {
  rulePercent?: number;
  paperPercent?: number;
  machinePercent?: number;
  precedence?: 'rule_only' | 'paper_only' | 'machine_only' | 'highest';
}): { percent: number; source: string } {
  const rulePct = Math.max(0, input.rulePercent ?? 0);
  const paperPct = Math.max(0, input.paperPercent ?? 0);
  const machinePct = Math.max(0, input.machinePercent ?? 0);
  const mode = input.precedence ?? 'highest';

  if (mode === 'rule_only') {
    return { percent: rulePct, source: 'rule' };
  }
  if (mode === 'paper_only') {
    return { percent: paperPct, source: 'paper_rate' };
  }
  if (mode === 'machine_only') {
    return { percent: machinePct, source: 'machine' };
  }

  // Deterministic precedence preventing double-counting: rule > paper > machine when picking highest, with explicit fallback order
  if (rulePct >= paperPct && rulePct >= machinePct) {
    return { percent: rulePct, source: rulePct > 0 ? 'rule' : 'none' };
  }
  if (paperPct >= machinePct) {
    return { percent: paperPct, source: 'paper_rate' };
  }
  return { percent: machinePct, source: 'machine' };
}

export function calculateSheetImposition(input: ImpositionInput): ImpositionCalculationResult {
  const cfg = input.impositionConfig ?? {};
  const bleedInch = cfg.bleedMm && cfg.bleedMm > 0 ? convertLengthDecimal(cfg.bleedMm, 'mm', 'in') : new Decimal(0);
  const gutterXInch =
    cfg.gutterXMm && cfg.gutterXMm > 0 ? convertLengthDecimal(cfg.gutterXMm, 'mm', 'in') : new Decimal(0);
  const gutterYInch =
    cfg.gutterYMm && cfg.gutterYMm > 0 ? convertLengthDecimal(cfg.gutterYMm, 'mm', 'in') : new Decimal(0);
  const gripperInch =
    cfg.gripperMm && cfg.gripperMm > 0 ? convertLengthDecimal(cfg.gripperMm, 'mm', 'in') : new Decimal(0);
  const marginLeftInch =
    cfg.marginLeftMm && cfg.marginLeftMm > 0 ? convertLengthDecimal(cfg.marginLeftMm, 'mm', 'in') : new Decimal(0);
  const marginRightInch =
    cfg.marginRightMm && cfg.marginRightMm > 0 ? convertLengthDecimal(cfg.marginRightMm, 'mm', 'in') : new Decimal(0);
  const marginBottomInch =
    cfg.marginBottomMm && cfg.marginBottomMm > 0 ? convertLengthDecimal(cfg.marginBottomMm, 'mm', 'in') : new Decimal(0);

  const area = computeAreaMetrics(input.itemWidth, input.itemHeight, input.itemUnit);
  const sheetLenUnit = mapSheetUnit(input.sheetUnit);
  const rawSheetW = convertLengthDecimal(input.sheetWidth, sheetLenUnit, 'in');
  const rawSheetH = convertLengthDecimal(input.sheetHeight, sheetLenUnit, 'in');

  // If machine bounds are defined, verify sheet compatibility
  const sheetShortSide = Decimal.min(rawSheetW, rawSheetH);
  const sheetLongSide = Decimal.max(rawSheetW, rawSheetH);
  if (input.machineMaxWidthInch && input.machineMaxHeightInch) {
    const machShort = Decimal.min(d(input.machineMaxWidthInch), d(input.machineMaxHeightInch));
    const machLong = Decimal.max(d(input.machineMaxWidthInch), d(input.machineMaxHeightInch));
    if (sheetShortSide.gt(machShort) || sheetLongSide.gt(machLong)) {
      return {
        status: 'manual_quote_required',
        reasonCode: 'SHEET_EXCEEDS_MACHINE_CAPACITY',
        reasonMessageEn:
          'Selected parent sheet size exceeds the configured printing machine capacity. Manual estimation is required.',
        reasonMessageBn:
          'নির্বাচিত শিট সাইজ প্রিন্টিং মেশিনের সর্বোচ্চ ধারণক্ষমতার চেয়ে বড়। ম্যানুয়াল কোটেশন প্রয়োজন।',
        itemWidthInch: area.widthInch,
        itemHeightInch: area.heightInch,
        trimmedAreaSqft: area.areaSqft,
        trimmedAreaSqm: area.areaSqm,
        trimmedAreaSqin: area.areaSqin,
        sheetWidthInch: round4(rawSheetW),
        sheetHeightInch: round4(rawSheetH),
        usableWidthInch: 0,
        usableHeightInch: 0,
        colsNormal: 0,
        rowsNormal: 0,
        yieldNormal: 0,
        colsRotated: 0,
        rowsRotated: 0,
        yieldRotated: 0,
        orientation: 'none',
        productsPerSheet: 0,
        netSheetsRequired: 0,
        wastagePercentApplied: 0,
        wastageSource: 'none',
        setupWastageSheets: 0,
        wastageSheets: 0,
        totalPhysicalSheets: 0,
        impressionsRequired: 0,
      };
    }
  }

  const usableW = Decimal.max(0, rawSheetW.minus(marginLeftInch).minus(marginRightInch));
  const usableH = Decimal.max(0, rawSheetH.minus(gripperInch).minus(marginBottomInch));

  if (input.complexDielineManualQuote && !cfg.overrideProductsPerSheet) {
    return {
      status: 'manual_quote_required',
      reasonCode: 'COMPLEX_DIELINE_REQUIRES_MANUAL_QUOTE',
      reasonMessageEn:
        'This custom packaging or dieline configuration requires press nesting review before final pricing.',
      reasonMessageBn:
        'এই কাস্টম প্যাকেজিং বা ডাইলাইন বিন্যাসের চূড়ান্ত মূল্যের জন্য ম্যানুয়াল যাচাই প্রয়োজন।',
      itemWidthInch: area.widthInch,
      itemHeightInch: area.heightInch,
      trimmedAreaSqft: area.areaSqft,
      trimmedAreaSqm: area.areaSqm,
      trimmedAreaSqin: area.areaSqin,
      sheetWidthInch: round4(rawSheetW),
      sheetHeightInch: round4(rawSheetH),
      usableWidthInch: round4(usableW),
      usableHeightInch: round4(usableH),
      colsNormal: 0,
      rowsNormal: 0,
      yieldNormal: 0,
      colsRotated: 0,
      rowsRotated: 0,
      yieldRotated: 0,
      orientation: 'none',
      productsPerSheet: 0,
      netSheetsRequired: 0,
      wastagePercentApplied: 0,
      wastageSource: 'none',
      setupWastageSheets: 0,
      wastageSheets: 0,
      totalPhysicalSheets: 0,
      impressionsRequired: 0,
    };
  }

  const slotW = d(area.widthInch).plus(bleedInch.mul(2));
  const slotH = d(area.heightInch).plus(bleedInch.mul(2));

  const fitCount = (usableSpan: Decimal, itemSpan: Decimal, gutter: Decimal): number => {
    if (usableSpan.lte(0) || itemSpan.lte(0) || itemSpan.gt(usableSpan)) return 0;
    // n * itemSpan + (n - 1) * gutter <= usableSpan  =>  n <= (usableSpan + gutter) / (itemSpan + gutter)
    return usableSpan.plus(gutter).div(itemSpan.plus(gutter)).floor().toNumber();
  };

  const colsNormal = fitCount(usableW, slotW, gutterXInch);
  const rowsNormal = fitCount(usableH, slotH, gutterYInch);
  const yieldNormal = colsNormal * rowsNormal;

  const allowRotation = cfg.allowRotation !== false;
  const colsRotated = allowRotation ? fitCount(usableW, slotH, gutterXInch) : 0;
  const rowsRotated = allowRotation ? fitCount(usableH, slotW, gutterYInch) : 0;
  const yieldRotated = colsRotated * rowsRotated;

  let productsPerSheet = 0;
  let orientation: ImpositionCalculationResult['orientation'] = 'none';

  if (cfg.overrideProductsPerSheet && cfg.overrideProductsPerSheet > 0) {
    productsPerSheet = Math.floor(cfg.overrideProductsPerSheet);
    orientation = 'manual_override';
  } else if (yieldNormal === 0 && yieldRotated === 0) {
    return {
      status: 'manual_quote_required',
      reasonCode: 'ITEM_EXCEEDS_USABLE_SHEET',
      reasonMessageEn:
        'Configured dimensions with bleed do not fit on the available press sheet. Request a custom quote.',
      reasonMessageBn:
        'নির্ধারিত মাপ ও ব্লিড উপলব্ধ প্রিন্টিং শিটে ধরে না। অনুগ্রহ করে কাস্টম কোটেশন অনুরোধ করুন।',
      itemWidthInch: area.widthInch,
      itemHeightInch: area.heightInch,
      trimmedAreaSqft: area.areaSqft,
      trimmedAreaSqm: area.areaSqm,
      trimmedAreaSqin: area.areaSqin,
      sheetWidthInch: round4(rawSheetW),
      sheetHeightInch: round4(rawSheetH),
      usableWidthInch: round4(usableW),
      usableHeightInch: round4(usableH),
      colsNormal,
      rowsNormal,
      yieldNormal,
      colsRotated,
      rowsRotated,
      yieldRotated,
      orientation: 'none',
      productsPerSheet: 0,
      netSheetsRequired: 0,
      wastagePercentApplied: 0,
      wastageSource: 'none',
      setupWastageSheets: 0,
      wastageSheets: 0,
      totalPhysicalSheets: 0,
      impressionsRequired: 0,
    };
  } else if (yieldRotated > yieldNormal) {
    productsPerSheet = yieldRotated;
    orientation = 'rotated';
  } else {
    productsPerSheet = yieldNormal;
    orientation = 'normal';
  }

  const netSheetsRequired = Math.ceil(input.quantity / productsPerSheet);
  const wastage = resolveWastagePercent({
    rulePercent: input.wastageRulePercent,
    paperPercent: input.wastagePaperPercent,
    machinePercent: input.wastageMachinePercent,
    precedence: input.wastagePrecedence,
  });

  const setupWastageSheets = Math.max(0, Math.floor(cfg.wasteSetupSheets ?? 0));
  const percentWastageSheets =
    wastage.percent > 0 ? Math.ceil(d(netSheetsRequired).mul(wastage.percent).div(100).toNumber()) : 0;
  const wastageSheets = setupWastageSheets + percentWastageSheets;
  const totalPhysicalSheets = netSheetsRequired + wastageSheets;

  const sideFactor = input.sideMode === 'double_side' ? 2 : 1;
  const impressionsRequired = totalPhysicalSheets * sideFactor;

  return {
    status: 'calculated',
    reasonCode: null,
    reasonMessageEn: null,
    reasonMessageBn: null,
    itemWidthInch: area.widthInch,
    itemHeightInch: area.heightInch,
    trimmedAreaSqft: area.areaSqft,
    trimmedAreaSqm: area.areaSqm,
    trimmedAreaSqin: area.areaSqin,
    sheetWidthInch: round4(rawSheetW),
    sheetHeightInch: round4(rawSheetH),
    usableWidthInch: round4(usableW),
    usableHeightInch: round4(usableH),
    colsNormal,
    rowsNormal,
    yieldNormal,
    colsRotated,
    rowsRotated,
    yieldRotated,
    orientation,
    productsPerSheet,
    netSheetsRequired,
    wastagePercentApplied: wastage.percent,
    wastageSource: wastage.source,
    setupWastageSheets,
    wastageSheets,
    totalPhysicalSheets,
    impressionsRequired,
  };
}
