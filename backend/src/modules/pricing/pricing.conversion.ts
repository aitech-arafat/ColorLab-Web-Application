import { Decimal } from 'decimal.js';
import { d, round4, round6 } from './pricing.decimal.js';
import type { AreaUnit, LengthUnit } from './pricing.types.js';

const MM_PER_UNIT: Record<LengthUnit, Decimal> = {
  mm: new Decimal(1),
  cm: new Decimal(10),
  in: new Decimal('25.4'),
  ft: new Decimal('304.8'),
  m: new Decimal(1000),
};

export function assertPositiveDimension(value: number, label = 'Dimension'): Decimal {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${label} must be a finite number greater than zero.`);
  }
  if (value > 100000) {
    throw new RangeError(`${label} exceeds safe calculation bounds.`);
  }
  return d(value);
}

export function convertLength(value: number, from: LengthUnit, to: LengthUnit): number {
  const dec = assertPositiveDimension(value, 'Length');
  const fromFactor = MM_PER_UNIT[from];
  const toFactor = MM_PER_UNIT[to];
  if (!fromFactor || !toFactor) {
    throw new RangeError(`Unsupported measurement unit conversion (${from} -> ${to}).`);
  }
  if (from === to) return round6(dec);
  return round6(dec.mul(fromFactor).div(toFactor));
}

export function convertLengthDecimal(value: Decimal.Value, from: LengthUnit, to: LengthUnit): Decimal {
  const dec = d(value);
  if (dec.lte(0)) {
    throw new RangeError('Length must be greater than zero.');
  }
  const fromFactor = MM_PER_UNIT[from];
  const toFactor = MM_PER_UNIT[to];
  if (!fromFactor || !toFactor) {
    throw new RangeError(`Unsupported measurement unit conversion (${from} -> ${to}).`);
  }
  if (from === to) return dec;
  return dec.mul(fromFactor).div(toFactor);
}

export function computeAreaMetrics(
  width: number,
  height: number,
  unit: LengthUnit,
): {
  widthInch: number;
  heightInch: number;
  areaSqin: number;
  areaSqft: number;
  areaSqm: number;
} {
  const wDec = assertPositiveDimension(width, 'Width');
  const hDec = assertPositiveDimension(height, 'Height');

  const wInch = convertLengthDecimal(wDec, unit, 'in');
  const hInch = convertLengthDecimal(hDec, unit, 'in');
  const wM = convertLengthDecimal(wDec, unit, 'm');
  const hM = convertLengthDecimal(hDec, unit, 'm');

  const sqin = wInch.mul(hInch);
  const sqft = sqin.div(144);
  const sqm = wM.mul(hM);

  return {
    widthInch: round4(wInch),
    heightInch: round4(hInch),
    areaSqin: round4(sqin),
    areaSqft: round4(sqft),
    areaSqm: round4(sqm),
  };
}

export function convertArea(value: number, from: AreaUnit, to: AreaUnit): number {
  const dec = assertPositiveDimension(value, 'Area');
  if (from === to) return round6(dec);

  const sqinPerUnit: Record<AreaUnit, Decimal> = {
    sqin: new Decimal(1),
    sqft: new Decimal(144),
    sqm: new Decimal('1550.0031000062'),
  };

  const inSqin = dec.mul(sqinPerUnit[from]);
  return round6(inSqin.div(sqinPerUnit[to]));
}
