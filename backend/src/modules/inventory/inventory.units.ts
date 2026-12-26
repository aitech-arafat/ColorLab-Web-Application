import { Decimal } from 'decimal.js';
import type { MeasurementUnitDef, UnitConversionDef, UnitDimensionCategory } from './inventory.types.js';

export interface ConversionContext {
  fromUnit: MeasurementUnitDef;
  toUnit: MeasurementUnitDef;
  itemSpecificConversions?: UnitConversionDef[];
  sheetsPerReam?: number | null;
  sheetsPerPack?: number | null;
  rollWidthMeters?: number | null;
  rollLengthMeters?: number | null;
  densityGPerMl?: number | null;
}

export interface UnitConversionResult {
  factor: number;
  convertedQuantity: number;
  formulaNote: string;
}

const STANDARD_SCALE_TO_BASE: Partial<Record<string, { category: UnitDimensionCategory; baseCode: string; scale: string }>> = {
  pcs: { category: 'count', baseCode: 'pcs', scale: '1' },
  sheet: { category: 'count', baseCode: 'sheet', scale: '1' },
  set: { category: 'count', baseCode: 'set', scale: '1' },
  g: { category: 'weight', baseCode: 'g', scale: '1' },
  kg: { category: 'weight', baseCode: 'g', scale: '1000' },
  ml: { category: 'volume', baseCode: 'ml', scale: '1' },
  ltr: { category: 'volume', baseCode: 'ml', scale: '1000' },
  mm: { category: 'length', baseCode: 'm', scale: '0.001' },
  cm: { category: 'length', baseCode: 'm', scale: '0.01' },
  in: { category: 'length', baseCode: 'm', scale: '0.0254' },
  ft: { category: 'length', baseCode: 'm', scale: '0.3048' },
  m: { category: 'length', baseCode: 'm', scale: '1' },
  sqin: { category: 'area', baseCode: 'sqft', scale: '0.006944444444' },
  sqft: { category: 'area', baseCode: 'sqft', scale: '1' },
  sqm: { category: 'area', baseCode: 'sqft', scale: '10.7639104167' },
};

export function resolveUnitConversionFactor(ctx: ConversionContext): {
  factor: Decimal;
  formulaNote: string;
} {
  const fromCode = ctx.fromUnit.unitCode.toLowerCase();
  const toCode = ctx.toUnit.unitCode.toLowerCase();

  if (fromCode === toCode) {
    return { factor: new Decimal(1), formulaNote: `Identity (${fromCode} -> ${toCode})` };
  }

  // 1. Explicit item-specific conversion rules take highest precedence
  for (const rule of ctx.itemSpecificConversions ?? []) {
    const rf = rule.fromUnitCode.toLowerCase();
    const rt = rule.toUnitCode.toLowerCase();
    if (rf === fromCode && rt === toCode && rule.conversionFactor > 0) {
      return {
        factor: new Decimal(rule.conversionFactor),
        formulaNote: `Item rule (${fromCode} -> ${toCode} × ${rule.conversionFactor})`,
      };
    }
    if (rule.isBidirectional && rt === fromCode && rf === toCode && rule.conversionFactor > 0) {
      return {
        factor: new Decimal(1).div(new Decimal(rule.conversionFactor)),
        formulaNote: `Reverse item rule (${fromCode} -> ${toCode} ÷ ${rule.conversionFactor})`,
      };
    }
  }

  // 2. Printing paper ream/pack <-> sheet conversions (defaults ream=500 sheets unless overridden)
  const reamSheets = ctx.sheetsPerReam && ctx.sheetsPerReam > 0 ? ctx.sheetsPerReam : 500;
  if (fromCode === 'ream' && toCode === 'sheet') {
    return { factor: new Decimal(reamSheets), formulaNote: `1 ream = ${reamSheets} sheets` };
  }
  if (fromCode === 'sheet' && toCode === 'ream') {
    return { factor: new Decimal(1).div(reamSheets), formulaNote: `${reamSheets} sheets = 1 ream` };
  }
  if (ctx.sheetsPerPack && ctx.sheetsPerPack > 0) {
    if (fromCode === 'pkt' && toCode === 'sheet') {
      return { factor: new Decimal(ctx.sheetsPerPack), formulaNote: `1 pkt = ${ctx.sheetsPerPack} sheets` };
    }
    if (fromCode === 'sheet' && toCode === 'pkt') {
      return {
        factor: new Decimal(1).div(ctx.sheetsPerPack),
        formulaNote: `${ctx.sheetsPerPack} sheets = 1 pkt`,
      };
    }
    if (fromCode === 'pkt' && toCode === 'ream') {
      return {
        factor: new Decimal(ctx.sheetsPerPack).div(reamSheets),
        formulaNote: `1 pkt (${ctx.sheetsPerPack} sheets) / ${reamSheets} sheets per ream`,
      };
    }
  }

  // 3. Large-format roll -> area/length conversion when roll dimensions are configured
  if (ctx.rollLengthMeters && ctx.rollLengthMeters > 0) {
    if (fromCode === 'roll' && toCode === 'm') {
      return {
        factor: new Decimal(ctx.rollLengthMeters),
        formulaNote: `1 roll = ${ctx.rollLengthMeters} linear m`,
      };
    }
    if (ctx.rollWidthMeters && ctx.rollWidthMeters > 0) {
      const sqmPerRoll = new Decimal(ctx.rollWidthMeters).mul(ctx.rollLengthMeters);
      if (fromCode === 'roll' && toCode === 'sqm') {
        return {
          factor: sqmPerRoll,
          formulaNote: `1 roll = ${sqmPerRoll.toFixed(4)} sq.m (${ctx.rollWidthMeters}m × ${ctx.rollLengthMeters}m)`,
        };
      }
      if (fromCode === 'roll' && toCode === 'sqft') {
        const sqftPerRoll = sqmPerRoll.mul('10.7639104167');
        return {
          factor: sqftPerRoll,
          formulaNote: `1 roll = ${sqftPerRoll.toFixed(4)} sq.ft`,
        };
      }
    }
  }

  // 4. Ink/chemical density conversion between weight (g/kg) and volume (ml/ltr)
  if (ctx.densityGPerMl && ctx.densityGPerMl > 0) {
    const stdFrom = STANDARD_SCALE_TO_BASE[fromCode];
    const stdTo = STANDARD_SCALE_TO_BASE[toCode];
    if (stdFrom?.category === 'weight' && stdTo?.category === 'volume') {
      // grams / density = ml
      const gramsPerFrom = new Decimal(stdFrom.scale);
      const mlPerTo = new Decimal(stdTo.scale);
      return {
        factor: gramsPerFrom.div(ctx.densityGPerMl).div(mlPerTo),
        formulaNote: `Density ${ctx.densityGPerMl} g/ml weight-to-volume`,
      };
    }
    if (stdFrom?.category === 'volume' && stdTo?.category === 'weight') {
      // ml * density = grams
      const mlPerFrom = new Decimal(stdFrom.scale);
      const gramsPerTo = new Decimal(stdTo.scale);
      return {
        factor: mlPerFrom.mul(ctx.densityGPerMl).div(gramsPerTo),
        formulaNote: `Density ${ctx.densityGPerMl} g/ml volume-to-weight`,
      };
    }
  }

  // 5. Same dimensional family standard scales (weight/volume/length/area)
  const stdFrom = STANDARD_SCALE_TO_BASE[fromCode];
  const stdTo = STANDARD_SCALE_TO_BASE[toCode];
  if (stdFrom && stdTo && stdFrom.baseCode === stdTo.baseCode && stdFrom.category === stdTo.category) {
    return {
      factor: new Decimal(stdFrom.scale).div(stdTo.scale),
      formulaNote: `Standard ${stdFrom.category} conversion (${fromCode} -> ${toCode})`,
    };
  }

  throw new Error(
    `Incompatible or unconfigured unit conversion from '${ctx.fromUnit.unitCode}' (${ctx.fromUnit.dimensionCategory}) to '${ctx.toUnit.unitCode}' (${ctx.toUnit.dimensionCategory}). Define an item-specific conversion factor first.`,
  );
}

export function convertQuantity(quantity: number, ctx: ConversionContext): UnitConversionResult {
  if (!Number.isFinite(quantity) || quantity < 0) {
    throw new Error('Quantity for unit conversion must be a finite non-negative number.');
  }
  const resolved = resolveUnitConversionFactor(ctx);
  const converted = new Decimal(quantity).mul(resolved.factor);
  return {
    factor: Number(resolved.factor.toFixed(6)),
    convertedQuantity: Number(converted.toFixed(4)),
    formulaNote: resolved.formulaNote,
  };
}
