import { Decimal } from 'decimal.js';
import type { RoundingMode } from './pricing.types.js';

Decimal.set({
  precision: 24,
  rounding: Decimal.ROUND_HALF_UP,
});

export function d(value: Decimal.Value): Decimal {
  if (typeof value === 'number' && !Number.isFinite(value)) {
    throw new RangeError('Non-finite numeric value is not permitted in pricing calculations.');
  }
  return new Decimal(value);
}

export function round2(value: Decimal.Value): number {
  return d(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber();
}

export function round4(value: Decimal.Value): number {
  return d(value).toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toNumber();
}

export function round6(value: Decimal.Value): number {
  return d(value).toDecimalPlaces(6, Decimal.ROUND_HALF_UP).toNumber();
}

export function clampNonNegative(value: Decimal.Value): Decimal {
  const num = d(value);
  return num.lt(0) ? new Decimal(0) : num;
}

/**
 * Applies rule-configured selling price rounding in BDT without premature rounding of intermediates.
 */
export function applySellingRounding(value: Decimal.Value, mode: RoundingMode): Decimal {
  const dec = clampNonNegative(value);
  switch (mode) {
    case 'none':
      return dec.toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
    case 'decimal_2':
      return dec.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    case 'nearest_1':
      return dec.toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
    case 'ceil_1':
      return dec.ceil();
    case 'nearest_5':
      return dec.div(5).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).mul(5);
    case 'nearest_10':
      return dec.div(10).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).mul(10);
    default:
      return dec.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  }
}

/**
 * Converts purchasing rate (per sheet, per ream, per pack, per kg) to normalized cost per single sheet.
 */
export function computeCostPerSheetFromPurchase(input: {
  purchaseUnit: 'sheet' | 'ream' | 'kg' | 'pack';
  purchaseRate: number;
  sheetsPerReam?: number | null;
  conversionFactor?: number | null;
}): number {
  const rate = d(input.purchaseRate);
  if (rate.lt(0)) {
    throw new RangeError('Purchase rate cannot be negative.');
  }

  if (input.purchaseUnit === 'sheet') {
    return round4(rate);
  }

  if (input.purchaseUnit === 'ream') {
    const sheets = input.sheetsPerReam && input.sheetsPerReam > 0 ? input.sheetsPerReam : 500;
    return round4(rate.div(sheets));
  }

  const divisor = input.conversionFactor && input.conversionFactor > 0 ? input.conversionFactor : 0;
  if (divisor <= 0) {
    throw new RangeError('Conversion factor (sheets per pack or kg) must be greater than zero.');
  }
  return round4(rate.div(divisor));
}

/**
 * Markup vs Gross Margin solver:
 * - markup_percent: Selling = Cost * (1 + r / 100)
 * - gross_margin_percent: Selling = Cost / (1 - r / 100), strictly rejecting r >= 100%
 * - fixed_profit: Selling = Cost + fixedProfit
 */
export function computeSellingPriceFromCost(input: {
  cost: Decimal.Value;
  strategy: 'fixed_profit' | 'markup_percent' | 'gross_margin_percent';
  percentValue?: Decimal.Value;
  fixedProfitAmount?: Decimal.Value;
}): Decimal {
  const costDec = clampNonNegative(input.cost);

  if (input.strategy === 'fixed_profit') {
    return clampNonNegative(costDec.plus(d(input.fixedProfitAmount ?? 0)));
  }

  const pct = d(input.percentValue ?? 0);
  if (pct.lt(0)) {
    throw new RangeError('Profit percentage cannot be negative.');
  }

  if (input.strategy === 'markup_percent') {
    const multiplier = new Decimal(1).plus(pct.div(100));
    return clampNonNegative(costDec.mul(multiplier));
  }

  // Gross margin: Selling = Cost / (1 - marginRate)
  if (pct.gte(100)) {
    throw new RangeError('Gross margin percentage must be strictly less than 100%.');
  }
  const denominator = new Decimal(1).minus(pct.div(100));
  return clampNonNegative(costDec.div(denominator));
}
