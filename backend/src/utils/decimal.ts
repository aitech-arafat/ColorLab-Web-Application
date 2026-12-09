import { Decimal } from 'decimal.js';

Decimal.set({
  precision: 20,
  rounding: Decimal.ROUND_HALF_UP,
});

export function toMoney(value: string | number | Decimal): string {
  return new Decimal(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
}

export function addMoney(a: string | number | Decimal, b: string | number | Decimal): string {
  return new Decimal(a).plus(new Decimal(b)).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
}

export function multiplyMoney(
  unitValue: string | number | Decimal,
  quantity: string | number | Decimal,
): string {
  return new Decimal(unitValue)
    .times(new Decimal(quantity))
    .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
    .toFixed(2);
}
