import { Decimal } from 'decimal.js';
import {
  CANONICAL_STOCK_MOVEMENT_TYPES,
  type CanonicalStockMovementType,
} from './inventory.types.js';

export type TransactionReasonKey =
  | 'opening_stock'
  | 'purchase_grn'
  | 'production_issue'
  | 'material_return_usable'
  | 'production_wastage'
  | 'transfer_out'
  | 'transfer_in'
  | 'adjustment_positive'
  | 'adjustment_negative'
  | 'stock_count_gain'
  | 'stock_count_loss'
  | 'quarantine_release'
  | 'quarantine_disposal'
  | 'purchase_return_out'
  | 'finished_goods_receipt'
  | 'reversal';

export interface MovementEvaluationInput {
  movementTypeKey: CanonicalStockMovementType;
  transactionReason: TransactionReasonKey;
  direction: 'in' | 'out';
  quantity: number;
  currentOnHand: number;
  allowNegativeStock: boolean;
  unitCost: number;
}

export interface EvaluatedStockMovement {
  movementTypeKey: CanonicalStockMovementType;
  quantityDelta: number;
  balanceAfter: number;
  totalCost: number;
}

export function evaluateStockMovement(input: MovementEvaluationInput): EvaluatedStockMovement {
  if (!CANONICAL_STOCK_MOVEMENT_TYPES.includes(input.movementTypeKey)) {
    throw new Error(`Unsupported canonical stock movement type: ${input.movementTypeKey}`);
  }

  const qty = new Decimal(input.quantity);
  if (!qty.isFinite() || qty.lte(0)) {
    throw new Error('Stock movement quantity must be strictly positive.');
  }

  const current = new Decimal(input.currentOnHand);
  const delta = input.direction === 'in' ? qty : qty.negated();
  const nextBalance = current.plus(delta);

  if (input.direction === 'out' && nextBalance.lt(0) && !input.allowNegativeStock) {
    throw new Error(
      `Negative stock blocked. Available on hand: ${current.toFixed(4)}, Attempted deduction: ${qty.toFixed(4)}.`,
    );
  }

  const unitCost = new Decimal(input.unitCost ?? 0);
  if (unitCost.lt(0)) {
    throw new Error('Unit cost cannot be negative.');
  }

  const totalCost = qty.mul(unitCost);

  return {
    movementTypeKey: input.movementTypeKey,
    quantityDelta: Number(delta.toFixed(4)),
    balanceAfter: Number(nextBalance.toFixed(4)),
    totalCost: Number(totalCost.toFixed(2)),
  };
}

export function mapTransactionReasonToCanonicalType(
  reason: TransactionReasonKey,
): { movementTypeKey: CanonicalStockMovementType; direction: 'in' | 'out' } {
  switch (reason) {
    case 'opening_stock':
    case 'purchase_grn':
    case 'quarantine_release':
    case 'finished_goods_receipt':
      return { movementTypeKey: 'purchase_in', direction: 'in' };
    case 'production_issue':
      return { movementTypeKey: 'production_consumption', direction: 'out' };
    case 'material_return_usable':
      return { movementTypeKey: 'return', direction: 'in' };
    case 'purchase_return_out':
      return { movementTypeKey: 'return', direction: 'out' };
    case 'production_wastage':
    case 'quarantine_disposal':
      return { movementTypeKey: 'wastage', direction: 'out' };
    case 'transfer_out':
      return { movementTypeKey: 'transfer', direction: 'out' };
    case 'transfer_in':
      return { movementTypeKey: 'transfer', direction: 'in' };
    case 'adjustment_positive':
    case 'stock_count_gain':
      return { movementTypeKey: 'stock_adjustment', direction: 'in' };
    case 'adjustment_negative':
    case 'stock_count_loss':
      return { movementTypeKey: 'stock_adjustment', direction: 'out' };
    case 'reversal':
      return { movementTypeKey: 'stock_adjustment', direction: 'in' };
  }
}

export interface BatchCandidateForIssue {
  id: number;
  batchNumber: string;
  remainingQty: number;
  reservedQty: number;
  expiryDate: string | null;
  qualityStatus: string;
}

export function selectFefoOrFifoBatches(params: {
  batches: BatchCandidateForIssue[];
  requiredQty: number;
}): Array<{ batchId: number; batchNumber: string; allocateQty: number }> {
  const usable = params.batches
    .filter((b) => b.qualityStatus === 'released' && b.remainingQty > 0)
    .sort((a, b) => {
      if (a.expiryDate && b.expiryDate) {
        return a.expiryDate.localeCompare(b.expiryDate);
      }
      if (a.expiryDate && !b.expiryDate) return -1;
      if (!a.expiryDate && b.expiryDate) return 1;
      return a.id - b.id;
    });

  let remaining = new Decimal(params.requiredQty);
  const allocations: Array<{ batchId: number; batchNumber: string; allocateQty: number }> = [];

  for (const batch of usable) {
    if (remaining.lte(0)) break;
    const batchAvailable = Decimal.max(
      0,
      new Decimal(batch.remainingQty).minus(batch.reservedQty),
    );
    if (batchAvailable.lte(0)) continue;
    const take = Decimal.min(remaining, batchAvailable);
    allocations.push({
      batchId: batch.id,
      batchNumber: batch.batchNumber,
      allocateQty: Number(take.toFixed(4)),
    });
    remaining = remaining.minus(take);
  }

  if (remaining.gt(0)) {
    throw new Error(
      `Insufficient released batch quantity. Short by ${remaining.toFixed(4)}.`,
    );
  }

  return allocations;
}
