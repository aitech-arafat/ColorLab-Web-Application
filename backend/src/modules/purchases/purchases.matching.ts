import { Decimal } from 'decimal.js';
import type { InvoiceMatchingStatus } from './purchases.types.js';

export interface ThreeWayMatchLineInput {
  purchaseOrderItemId: number | null;
  description: string;
  poOrderedQty: number;
  grnAcceptedQty: number;
  alreadyInvoicedQty: number;
  poUnitPrice: number;
  invoiceBilledQty: number;
  invoiceUnitPrice: number;
  priceTolerancePercent?: number;
}

export interface ThreeWayMatchResult {
  overallStatus: InvoiceMatchingStatus;
  hasBlockingMismatch: boolean;
  lines: Array<{
    purchaseOrderItemId: number | null;
    description: string;
    discrepancyFlag: 'none' | 'qty_mismatch' | 'price_mismatch' | 'both';
    qtyDeltaVsGrn: number;
    priceDeltaVsPo: number;
  }>;
  summaryNotes: string[];
}

export function evaluateThreeWayMatch(params: {
  lines: ThreeWayMatchLineInput[];
  priceTolerancePercent?: number;
  allowManualOverride?: boolean;
}): ThreeWayMatchResult {
  let hasQtyMismatch = false;
  let hasPriceMismatch = false;
  const notes: string[] = [];

  const results = params.lines.map((line) => {
    const grnRemaining = Decimal.max(
      0,
      new Decimal(line.grnAcceptedQty).minus(line.alreadyInvoicedQty),
    );
    const billed = new Decimal(line.invoiceBilledQty);
    const qtyDelta = billed.minus(grnRemaining);
    const qtyMismatch = qtyDelta.gt('0.0001');

    const poPrice = new Decimal(line.poUnitPrice);
    const invPrice = new Decimal(line.invoiceUnitPrice);
    const tolPercent = line.priceTolerancePercent ?? params.priceTolerancePercent ?? 0;
    const tolFactor = new Decimal(tolPercent).div(100);
    const maxAllowedPrice = poPrice.mul(new Decimal(1).plus(tolFactor));
    const priceDelta = invPrice.minus(poPrice);
    const priceMismatch = poPrice.gt(0)
      ? invPrice.gt(maxAllowedPrice) || invPrice.lt(poPrice.mul(new Decimal(1).minus(tolFactor)))
      : false;

    if (qtyMismatch) {
      hasQtyMismatch = true;
      notes.push(
        `${line.description}: billed qty (${billed.toFixed(4)}) exceeds unbilled GRN accepted qty (${grnRemaining.toFixed(4)}).`,
      );
    }
    if (priceMismatch) {
      hasPriceMismatch = true;
      notes.push(
        `${line.description}: invoice unit price (${invPrice.toFixed(4)}) differs from PO price (${poPrice.toFixed(4)}).`,
      );
    }

    const flag: 'none' | 'qty_mismatch' | 'price_mismatch' | 'both' =
      qtyMismatch && priceMismatch
        ? 'both'
        : qtyMismatch
          ? 'qty_mismatch'
          : priceMismatch
            ? 'price_mismatch'
            : 'none';

    return {
      purchaseOrderItemId: line.purchaseOrderItemId,
      description: line.description,
      discrepancyFlag: flag,
      qtyDeltaVsGrn: Number(qtyDelta.toFixed(4)),
      priceDeltaVsPo: Number(priceDelta.toFixed(4)),
    };
  });

  const anyMismatch = hasQtyMismatch || hasPriceMismatch;
  const overallStatus: InvoiceMatchingStatus = !anyMismatch
    ? 'matched'
    : params.allowManualOverride
      ? 'manual_override'
      : hasQtyMismatch
        ? 'quantity_mismatch'
        : 'price_mismatch';

  return {
    overallStatus,
    hasBlockingMismatch: anyMismatch && !params.allowManualOverride,
    lines: results,
    summaryNotes: notes,
  };
}
