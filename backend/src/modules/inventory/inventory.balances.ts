import { Decimal } from 'decimal.js';
import type { StockBalanceSnapshot } from './inventory.types.js';

export interface StockAvailabilityBreakdown {
  onHand: number;
  reserved: number;
  quarantined: number;
  damaged: number;
  inTransit: number;
  available: number;
  belowZeroWarning: boolean;
}

export function computeStockAvailability(bal: StockBalanceSnapshot): StockAvailabilityBreakdown {
  const onHand = new Decimal(bal.onHand ?? 0);
  const reserved = new Decimal(bal.reserved ?? 0);
  const quarantined = new Decimal(bal.quarantined ?? 0);
  const damaged = new Decimal(bal.damaged ?? 0);
  const inTransit = new Decimal(bal.inTransit ?? 0);

  // Quarantined stock is already excluded from usable on-hand when received into quarantine,
  // or tracked distinctly when quarantined after receipt; keep usable available strictly:
  // available = onHand - reserved - damaged
  // (quarantined stock tracked separately and never counted as available!)
  const rawAvailable = onHand.minus(reserved).minus(damaged);
  const available = rawAvailable.lt(0) ? new Decimal(0) : rawAvailable;

  return {
    onHand: Number(onHand.toFixed(4)),
    reserved: Number(reserved.toFixed(4)),
    quarantined: Number(quarantined.toFixed(4)),
    damaged: Number(damaged.toFixed(4)),
    inTransit: Number(inTransit.toFixed(4)),
    available: Number(available.toFixed(4)),
    belowZeroWarning: rawAvailable.lt(0),
  };
}

export function validateReservationQuantity(params: {
  availableQty: number;
  requestedQty: number;
}): { ok: boolean; errorMessage?: string } {
  const avail = new Decimal(params.availableQty);
  const req = new Decimal(params.requestedQty);
  if (req.lte(0)) {
    return { ok: false, errorMessage: 'Reservation quantity must be greater than zero.' };
  }
  if (req.gt(avail)) {
    return {
      ok: false,
      errorMessage: `Insufficient usable stock to reserve. Available: ${avail.toFixed(4)}, Requested: ${req.toFixed(4)}.`,
    };
  }
  return { ok: true };
}

export function computeReorderStatus(params: {
  usableAvailable: number;
  reorderLevel: number;
  minStockLevel: number;
  safetyStock: number;
}): {
  status: 'out_of_stock' | 'critical_below_safety' | 'low_reorder' | 'healthy';
  shortageToReorder: number;
} {
  const avail = new Decimal(params.usableAvailable);
  const reorder = new Decimal(params.reorderLevel);
  const safety = new Decimal(params.safetyStock);
  const threshold = Decimal.max(reorder, new Decimal(params.minStockLevel));

  if (avail.lte(0)) {
    return {
      status: 'out_of_stock',
      shortageToReorder: Number(threshold.gt(0) ? threshold.toFixed(4) : '0'),
    };
  }
  if (safety.gt(0) && avail.lt(safety)) {
    return {
      status: 'critical_below_safety',
      shortageToReorder: Number(Decimal.max(0, threshold.minus(avail)).toFixed(4)),
    };
  }
  if (threshold.gt(0) && avail.lte(threshold)) {
    return {
      status: 'low_reorder',
      shortageToReorder: Number(Decimal.max(0, threshold.minus(avail)).toFixed(4)),
    };
  }
  return { status: 'healthy', shortageToReorder: 0 };
}
