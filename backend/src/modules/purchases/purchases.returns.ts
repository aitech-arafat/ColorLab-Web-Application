import { Decimal } from 'decimal.js';

export function validatePurchaseReturnLine(params: {
  receivedQty: number;
  alreadyReturnedQty: number;
  attemptReturnQty: number;
  warehouseStockAvailable: number;
  disposition: 'return_from_usable' | 'return_from_quarantine';
  originalReceiptUnitCost: number;
}): { ok: boolean; lineTotal: number; errorMessage?: string } {
  const rec = new Decimal(params.receivedQty);
  const prevRet = new Decimal(params.alreadyReturnedQty);
  const attempt = new Decimal(params.attemptReturnQty);
  const avail = new Decimal(params.warehouseStockAvailable);

  if (attempt.lte(0)) {
    return { ok: false, lineTotal: 0, errorMessage: 'Purchase return quantity must be positive.' };
  }

  const maxFromReceipt = Decimal.max(0, rec.minus(prevRet));
  if (attempt.gt(maxFromReceipt)) {
    return {
      ok: false,
      lineTotal: 0,
      errorMessage: `Return quantity (${attempt.toFixed(4)}) exceeds remaining received quantity (${maxFromReceipt.toFixed(4)}).`,
    };
  }

  if (attempt.gt(avail)) {
    return {
      ok: false,
      lineTotal: 0,
      errorMessage: `Insufficient ${params.disposition === 'return_from_quarantine' ? 'quarantined' : 'usable'} stock (${avail.toFixed(4)}) to process supplier return of ${attempt.toFixed(4)}.`,
    };
  }

  const lineTotal = attempt.mul(params.originalReceiptUnitCost);
  return { ok: true, lineTotal: Number(lineTotal.toFixed(2)) };
}
