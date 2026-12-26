import { Decimal } from 'decimal.js';

/**
 * Production Material Accounting Policy (ColorLab Printers):
 * - Issue decrements physical warehouse stock once (stock_movements: production_consumption, out).
 * - Production consumption & wastage allocate from already-issued floor stock (do NOT decrement warehouse again).
 * - Material Return (usable) re-credits physical warehouse stock (stock_movements: return, in) and reduces held floor balance.
 */
export interface ProductionMaterialBalanceState {
  plannedQty: number;
  reservedQty: number;
  issuedQty: number;
  consumedGoodQty: number;
  wastedQty: number;
  returnedQty: number;
}

export interface ReconciledMaterialBalance {
  issuedQty: number;
  consumedGoodQty: number;
  wastedQty: number;
  returnedQty: number;
  remainingFloorHeldQty: number;
  netUsedFromStoreQty: number;
  varianceAgainstPlannedQty: number;
  isFullyReconciled: boolean;
  requiresWarehouseStockDecrementOnUsageLog: false;
}

export function reconcileProductionMaterial(
  state: ProductionMaterialBalanceState,
): ReconciledMaterialBalance {
  const issued = new Decimal(state.issuedQty);
  const consumed = new Decimal(state.consumedGoodQty);
  const wasted = new Decimal(state.wastedQty);
  const returned = new Decimal(state.returnedQty);
  const planned = new Decimal(state.plannedQty);

  const accountedOut = consumed.plus(wasted).plus(returned);
  if (accountedOut.gt(issued)) {
    throw new Error(
      `Accounted consumption (${consumed.toFixed(4)}) + wastage (${wasted.toFixed(4)}) + returned (${returned.toFixed(4)}) = ${accountedOut.toFixed(4)} cannot exceed issued quantity (${issued.toFixed(4)}). Issue additional material first.`,
    );
  }

  const remainingFloor = issued.minus(accountedOut);
  const netUsed = issued.minus(returned);
  const variance = netUsed.minus(planned);

  return {
    issuedQty: Number(issued.toFixed(4)),
    consumedGoodQty: Number(consumed.toFixed(4)),
    wastedQty: Number(wasted.toFixed(4)),
    returnedQty: Number(returned.toFixed(4)),
    remainingFloorHeldQty: Number(remainingFloor.toFixed(4)),
    netUsedFromStoreQty: Number(netUsed.toFixed(4)),
    varianceAgainstPlannedQty: Number(variance.toFixed(4)),
    isFullyReconciled: remainingFloor.eq(0),
    requiresWarehouseStockDecrementOnUsageLog: false,
  };
}

export function validateReturnQuantityAgainstIssued(params: {
  issuedQty: number;
  consumedGoodQty: number;
  wastedQty: number;
  alreadyReturnedQty: number;
  attemptReturnQty: number;
}): { ok: boolean; maxReturnable: number; errorMessage?: string } {
  const issued = new Decimal(params.issuedQty);
  const used = new Decimal(params.consumedGoodQty)
    .plus(params.wastedQty)
    .plus(params.alreadyReturnedQty);
  const maxReturnable = Decimal.max(0, issued.minus(used));
  const attempt = new Decimal(params.attemptReturnQty);

  if (attempt.lte(0)) {
    return {
      ok: false,
      maxReturnable: Number(maxReturnable.toFixed(4)),
      errorMessage: 'Return quantity must be positive.',
    };
  }
  if (attempt.gt(maxReturnable)) {
    return {
      ok: false,
      maxReturnable: Number(maxReturnable.toFixed(4)),
      errorMessage: `Cannot return ${attempt.toFixed(4)}; maximum unconsumed issued material available to return is ${maxReturnable.toFixed(4)}.`,
    };
  }
  return { ok: true, maxReturnable: Number(maxReturnable.toFixed(4)) };
}

export function computeStockCountVariance(params: {
  systemQty: number;
  countedQty: number;
  unitCost: number;
}): {
  varianceQty: number;
  varianceValue: number;
  direction: 'gain' | 'loss' | 'matched';
} {
  const sys = new Decimal(params.systemQty);
  const cnt = new Decimal(params.countedQty);
  if (cnt.lt(0)) throw new Error('Counted physical quantity cannot be negative.');
  const diff = cnt.minus(sys);
  const val = diff.mul(params.unitCost ?? 0);
  return {
    varianceQty: Number(diff.toFixed(4)),
    varianceValue: Number(val.toFixed(2)),
    direction: diff.gt(0) ? 'gain' : diff.lt(0) ? 'loss' : 'matched',
  };
}
