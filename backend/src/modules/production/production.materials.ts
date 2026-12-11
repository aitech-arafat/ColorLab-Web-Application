import { Decimal } from 'decimal.js';
import { computeAreaMetrics } from '../pricing/pricing.conversion.js';
import { calculateSheetImposition } from '../pricing/pricing.imposition.js';
import type { LengthUnit, SideMode } from '../pricing/pricing.types.js';
import type { MaterialCategory } from './production.types.js';

export interface PlannedMaterialLine {
  materialCode: string;
  materialName: string;
  materialCategory: MaterialCategory;
  measurementUnitCode: string;
  netRequiredQuantity: number;
  plannedWastageQuantity: number;
  setupWastageQuantity: number;
  plannedQuantity: number;
  sourceCalculationRef: string;
  impositionSummary: Record<string, unknown> | null;
}

export const PHASE_11_MOVEMENT_TYPE_MAP = {
  reserve: 'issue',
  release_reservation: 'return',
  issue: 'issue',
  additional_issue: 'issue',
  return: 'return',
  consumption_confirm: 'issue',
  wastage: 'wastage',
} as const;

export function calculateJobMaterialRequirements(params: {
  quantity: number;
  productNameEn: string;
  printingMethod: string;
  specSnapshot: Record<string, unknown>;
  widthInch: number | null;
  heightInch: number | null;
  finishingOptionCodes: string[];
}): {
  lines: PlannedMaterialLine[];
  impositionSummary: Record<string, unknown> | null;
  plateCountRequired: number;
} {
  const lines: PlannedMaterialLine[] = [];
  const qty = Math.max(1, Math.floor(params.quantity));
  const method = (params.printingMethod || 'hybrid').toLowerCase();
  const unit: LengthUnit =
    params.specSnapshot.dimensionUnit === 'mm' ||
    params.specSnapshot.dimensionUnit === 'cm' ||
    params.specSnapshot.dimensionUnit === 'ft' ||
    params.specSnapshot.dimensionUnit === 'm'
      ? (params.specSnapshot.dimensionUnit as LengthUnit)
      : 'in';

  const sideMode: SideMode =
    params.specSnapshot.sideMode === 'single_side' ? 'single_side' : 'double_side';

  const paperLabel =
    String(
      params.specSnapshot.paperTypeName ||
        params.specSnapshot.paperCode ||
        params.specSnapshot.materialName ||
        'Standard Commercial Paper',
    ) + (params.specSnapshot.gsm ? ` (${params.specSnapshot.gsm} GSM)` : '');

  let impositionSummary: Record<string, unknown> | null = null;
  let plateCountRequired = 0;

  if (method === 'area_based' || method === 'large_format') {
    const w = Number(params.specSnapshot.width ?? params.widthInch ?? 36);
    const h = Number(params.specSnapshot.height ?? params.heightInch ?? 24);
    const metrics = computeAreaMetrics(Math.max(1, w), Math.max(1, h), unit);
    const netSqft = new Decimal(metrics.areaSqft).mul(qty);
    const plannedWastageSqft = netSqft.mul('0.05').toDecimalPlaces(4);
    const setupWastageSqft = new Decimal('2.0000');
    const totalSqft = netSqft.plus(plannedWastageSqft).plus(setupWastageSqft).toDecimalPlaces(4);

    lines.push({
      materialCode: 'MAT-LARGE-FORMAT-ROLL',
      materialName: paperLabel,
      materialCategory: 'printing_material',
      measurementUnitCode: 'sqft',
      netRequiredQuantity: Number(netSqft.toFixed(4)),
      plannedWastageQuantity: Number(plannedWastageSqft.toFixed(4)),
      setupWastageQuantity: Number(setupWastageSqft.toFixed(4)),
      plannedQuantity: Number(totalSqft.toFixed(4)),
      sourceCalculationRef: 'phase06_area_sqft_conversion',
      impositionSummary: {
        mode: 'roll_area',
        trimmedAreaSqft: metrics.areaSqft,
        netSqft: Number(netSqft.toFixed(4)),
      },
    });
  } else {
    const itemW = Number(params.widthInch || params.specSnapshot.width || 3.5);
    const itemH = Number(params.heightInch || params.specSnapshot.height || 2.0);
    const sheetW = Number(params.specSnapshot.sheetWidthInch || 23);
    const sheetH = Number(params.specSnapshot.sheetHeightInch || 36);

    const imp = calculateSheetImposition({
      itemWidth: Math.max(0.5, itemW),
      itemHeight: Math.max(0.5, itemH),
      itemUnit: 'in',
      quantity: qty,
      sideMode,
      sheetWidth: sheetW,
      sheetHeight: sheetH,
      sheetUnit: 'inch',
      wastageRulePercent: 5,
      impositionConfig: {
        bleedMm: 3,
        gutterXMm: 4,
        gutterYMm: 4,
        gripperMm: 12,
        wasteSetupSheets: method === 'offset' ? 25 : 5,
      },
    });

    if (imp.status === 'calculated') {
      impositionSummary = {
        mode: 'sheet_imposition',
        orientation: imp.orientation,
        productsPerSheet: imp.productsPerSheet,
        sheetWidthInch: imp.sheetWidthInch,
        sheetHeightInch: imp.sheetHeightInch,
        netSheetsRequired: imp.netSheetsRequired,
        setupWastageSheets: imp.setupWastageSheets,
        wastageSheets: imp.wastageSheets,
        totalPhysicalSheets: imp.totalPhysicalSheets,
        impressionsRequired: imp.impressionsRequired,
      };
      const percentWaste = Math.max(0, imp.wastageSheets - imp.setupWastageSheets);
      lines.push({
        materialCode: String(params.specSnapshot.paperCode || 'MAT-SHEET-STOCK'),
        materialName: paperLabel,
        materialCategory: Number(params.specSnapshot.gsm || 0) >= 250 ? 'cardstock' : 'paper',
        measurementUnitCode: 'sheet',
        netRequiredQuantity: imp.netSheetsRequired,
        plannedWastageQuantity: percentWaste,
        setupWastageQuantity: imp.setupWastageSheets,
        plannedQuantity: imp.totalPhysicalSheets,
        sourceCalculationRef: 'phase06_sheet_imposition',
        impositionSummary,
      });
    } else {
      lines.push({
        materialCode: String(params.specSnapshot.paperCode || 'MAT-CUSTOM-STOCK'),
        materialName: paperLabel,
        materialCategory: 'paper',
        measurementUnitCode: 'piece',
        netRequiredQuantity: qty,
        plannedWastageQuantity: Math.ceil(qty * 0.05),
        setupWastageQuantity: 10,
        plannedQuantity: qty + Math.ceil(qty * 0.05) + 10,
        sourceCalculationRef: 'manual_sheet_review_fallback',
        impositionSummary: { mode: 'manual_quote_required', reason: imp.reasonCode },
      });
    }

    if (method === 'offset') {
      const colorsPerSide = Number(params.specSnapshot.colorCount ?? 4);
      plateCountRequired = sideMode === 'double_side' ? colorsPerSide * 2 : colorsPerSide;
      lines.push({
        materialCode: 'MAT-CTP-PLATE',
        materialName: 'CTP Offset Aluminum Printing Plates',
        materialCategory: 'plate',
        measurementUnitCode: 'plate',
        netRequiredQuantity: plateCountRequired,
        plannedWastageQuantity: 0,
        setupWastageQuantity: 0,
        plannedQuantity: plateCountRequired,
        sourceCalculationRef: 'offset_plate_formula',
        impositionSummary: null,
      });
    }
  }

  if (params.finishingOptionCodes.some((c) => c.toLowerCase().includes('lamination'))) {
    const netFilmUnits = lines[0]?.netRequiredQuantity ?? qty;
    const setupWaste = 2;
    lines.push({
      materialCode: 'MAT-LAMINATION-FILM',
      materialName: 'Thermal Lamination Film',
      materialCategory: 'lamination_film',
      measurementUnitCode: method === 'area_based' ? 'sqft' : 'sheet',
      netRequiredQuantity: netFilmUnits,
      plannedWastageQuantity: Number(new Decimal(netFilmUnits).mul('0.03').toFixed(4)),
      setupWastageQuantity: setupWaste,
      plannedQuantity: Number(
        new Decimal(netFilmUnits)
          .plus(new Decimal(netFilmUnits).mul('0.03'))
          .plus(setupWaste)
          .toFixed(4),
      ),
      sourceCalculationRef: 'finishing_lamination_estimate',
      impositionSummary: null,
    });
  }

  return { lines, impositionSummary, plateCountRequired };
}
