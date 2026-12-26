import { Decimal } from 'decimal.js';
import type { CostLayerInput, InventoryValuationMethod } from './inventory.types.js';

export interface WeightedAverageIncomingResult {
  newTotalQuantity: number;
  newAverageUnitCost: number;
  newTotalValuation: number;
}

export function computeWeightedAverageOnReceipt(params: {
  existingQty: number;
  existingTotalValuation: number;
  incomingQty: number;
  incomingUnitCost: number;
}): WeightedAverageIncomingResult {
  const eq = new Decimal(params.existingQty);
  const ev = new Decimal(params.existingTotalValuation);
  const iq = new Decimal(params.incomingQty);
  const iu = new Decimal(params.incomingUnitCost);

  if (iq.lte(0)) throw new Error('Incoming quantity must be positive.');
  if (iu.lt(0)) throw new Error('Incoming unit cost cannot be negative.');

  const newQty = eq.plus(iq);
  const incomingVal = iq.mul(iu);
  const newVal = eq.lte(0) ? incomingVal : ev.plus(incomingVal);
  const newAvg = newQty.gt(0) ? newVal.div(newQty) : iu;

  return {
    newTotalQuantity: Number(newQty.toFixed(4)),
    newAverageUnitCost: Number(newAvg.toFixed(4)),
    newTotalValuation: Number(newVal.toFixed(2)),
  };
}

export interface FifoConsumptionResult {
  totalCost: number;
  effectiveUnitCost: number;
  allocations: Array<{
    layerId: number;
    consumedQty: number;
    unitCost: number;
    lineCost: number;
  }>;
}

export function consumeFifoLayers(params: {
  layers: CostLayerInput[];
  consumeQty: number;
  fallbackUnitCost?: number;
}): FifoConsumptionResult {
  const target = new Decimal(params.consumeQty);
  if (target.lte(0)) throw new Error('Consumption quantity must be positive.');

  const sorted = [...params.layers]
    .filter((l) => l.remainingQty > 0)
    .sort((a, b) => {
      const cmp = a.receivedAt.localeCompare(b.receivedAt);
      return cmp !== 0 ? cmp : a.id - b.id;
    });

  let remaining = target;
  let totalCost = new Decimal(0);
  const allocations: FifoConsumptionResult['allocations'] = [];

  for (const layer of sorted) {
    if (remaining.lte(0)) break;
    const avail = new Decimal(layer.remainingQty);
    const take = Decimal.min(remaining, avail);
    const lineCost = take.mul(layer.unitCost);
    allocations.push({
      layerId: layer.id,
      consumedQty: Number(take.toFixed(4)),
      unitCost: Number(new Decimal(layer.unitCost).toFixed(4)),
      lineCost: Number(lineCost.toFixed(2)),
    });
    totalCost = totalCost.plus(lineCost);
    remaining = remaining.minus(take);
  }

  if (remaining.gt(0)) {
    if (params.fallbackUnitCost !== undefined && params.fallbackUnitCost >= 0) {
      const fbCost = remaining.mul(params.fallbackUnitCost);
      totalCost = totalCost.plus(fbCost);
    } else {
      throw new Error(`Insufficient FIFO cost layers to cover ${target.toFixed(4)}.`);
    }
  }

  return {
    totalCost: Number(totalCost.toFixed(2)),
    effectiveUnitCost: Number(totalCost.div(target).toFixed(4)),
    allocations,
  };
}

export interface LandedCostAllocationLine {
  lineId: number;
  quantity: number;
  baseUnitCost: number;
}

export interface AllocatedLandedCostLine {
  lineId: number;
  allocatedAmount: number;
  adjustedUnitCost: number;
}

export function allocateLandedCost(params: {
  lines: LandedCostAllocationLine[];
  totalLandedCost: number;
  method: 'by_value' | 'by_quantity';
}): AllocatedLandedCostLine[] {
  const totalAdd = new Decimal(params.totalLandedCost);
  if (totalAdd.lt(0)) throw new Error('Landed cost cannot be negative.');
  if (params.lines.length === 0) return [];

  const weights = params.lines.map((l) => {
    const q = new Decimal(l.quantity);
    if (params.method === 'by_value') {
      return q.mul(l.baseUnitCost);
    }
    return q;
  });

  const weightSum = weights.reduce((acc, w) => acc.plus(w), new Decimal(0));
  if (weightSum.lte(0)) {
    throw new Error('Cannot allocate landed cost across zero-weight receipt lines.');
  }

  let runningAllocated = new Decimal(0);
  const rawResults = params.lines.map((line, idx) => {
    const isLast = idx === params.lines.length - 1;
    const allocated = isLast
      ? totalAdd.minus(runningAllocated)
      : totalAdd.mul(weights[idx]).div(weightSum).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    if (!isLast) {
      runningAllocated = runningAllocated.plus(allocated);
    }
    const qty = new Decimal(line.quantity);
    const addedPerUnit = qty.gt(0) ? allocated.div(qty) : new Decimal(0);
    return {
      lineId: line.lineId,
      allocatedAmount: Number(allocated.toFixed(2)),
      adjustedUnitCost: Number(new Decimal(line.baseUnitCost).plus(addedPerUnit).toFixed(4)),
    };
  });

  return rawResults;
}

export function resolveEffectiveValuationMethod(params: {
  itemMethod: InventoryValuationMethod;
  globalMethod: 'weighted_average' | 'fifo' | 'unconfigured';
}): 'weighted_average' | 'fifo' | 'unconfigured' {
  if (params.itemMethod !== 'inherit') return params.itemMethod;
  return params.globalMethod;
}
