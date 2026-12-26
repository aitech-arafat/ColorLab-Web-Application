import { Decimal } from 'decimal.js';
import type { PurchaseOrderStatus } from './purchases.types.js';

export function validatePoApprovalAuthority(params: {
  createdBy: number | null;
  approverUserId: number;
  allowSelfApproval?: boolean;
}): { ok: boolean; errorMessage?: string } {
  if (
    !params.allowSelfApproval &&
    params.createdBy !== null &&
    params.createdBy === params.approverUserId
  ) {
    return {
      ok: false,
      errorMessage: 'Dual-control rule: the creator of a Purchase Order cannot approve their own order unless overridden by Super Admin.',
    };
  }
  return { ok: true };
}

export function canIssueOrReceivePo(params: {
  status: PurchaseOrderStatus;
  approvalStatus: 'not_required' | 'pending_approval' | 'approved' | 'rejected';
}): { ok: boolean; reason?: string } {
  if (params.status === 'cancelled' || params.status === 'closed') {
    return { ok: false, reason: `Purchase order is ${params.status} and cannot receive goods.` };
  }
  if (params.approvalStatus === 'pending_approval' || params.approvalStatus === 'rejected') {
    return {
      ok: false,
      reason: `Purchase order approval status is '${params.approvalStatus}'. Approval is required before issuing/receiving.`,
    };
  }
  if (params.status === 'draft') {
    return { ok: false, reason: 'Draft purchase orders must be ordered/approved before receiving goods.' };
  }
  return { ok: true };
}

export function evaluateGrnReceiptAgainstPo(params: {
  orderedQty: number;
  alreadyReceivedQty: number;
  attemptReceiveQty: number;
  tolerancePercent: number;
  hasOverReceiptOverride: boolean;
}): {
  ok: boolean;
  isOverReceipt: boolean;
  maxAllowedQty: number;
  resultingReceivedQty: number;
  errorMessage?: string;
} {
  const ordered = new Decimal(params.orderedQty);
  const already = new Decimal(params.alreadyReceivedQty);
  const attempt = new Decimal(params.attemptReceiveQty);
  if (attempt.lte(0)) {
    return {
      ok: false,
      isOverReceipt: false,
      maxAllowedQty: 0,
      resultingReceivedQty: Number(already.toFixed(4)),
      errorMessage: 'GRN received quantity must be positive.',
    };
  }

  const nextTotal = already.plus(attempt);
  const toleranceFactor = new Decimal(1).plus(new Decimal(params.tolerancePercent).div(100));
  const maxAllowed = ordered.mul(toleranceFactor);
  const isOverReceipt = nextTotal.gt(maxAllowed);

  if (isOverReceipt && !params.hasOverReceiptOverride) {
    return {
      ok: false,
      isOverReceipt: true,
      maxAllowedQty: Number(maxAllowed.toFixed(4)),
      resultingReceivedQty: Number(nextTotal.toFixed(4)),
      errorMessage: `Over-receipt blocked: total received (${nextTotal.toFixed(4)}) exceeds PO allowed limit (${maxAllowed.toFixed(4)}). Requires purchases.approve_over_receipt permission.`,
    };
  }

  return {
    ok: true,
    isOverReceipt,
    maxAllowedQty: Number(maxAllowed.toFixed(4)),
    resultingReceivedQty: Number(nextTotal.toFixed(4)),
  };
}

export function derivePoReceivingState(
  lines: Array<{ orderedQty: number; receivedQty: number }>,
): {
  poStatus: PurchaseOrderStatus;
  receivingStatus: 'not_received' | 'partially_received' | 'fully_received' | 'over_received';
} {
  if (lines.length === 0) {
    return { poStatus: 'ordered', receivingStatus: 'not_received' };
  }
  const allZero = lines.every((l) => l.receivedQty <= 0);
  if (allZero) {
    return { poStatus: 'ordered', receivingStatus: 'not_received' };
  }
  const anyOver = lines.some((l) => new Decimal(l.receivedQty).gt(l.orderedQty));
  const allMet = lines.every((l) => new Decimal(l.receivedQty).gte(l.orderedQty));

  if (anyOver && allMet) {
    return { poStatus: 'received', receivingStatus: 'over_received' };
  }
  if (allMet) {
    return { poStatus: 'received', receivingStatus: 'fully_received' };
  }
  return { poStatus: 'partially_received', receivingStatus: 'partially_received' };
}

export interface SupplierQuotationComparisonCandidate {
  quotationId: number;
  supplierId: number;
  supplierName: string;
  unitPrice: number;
  conversionToBaseFactor: number;
  taxPercent: number;
  freightAllocatedPerUnit: number;
  leadTimeDays: number;
}

export function compareSupplierQuotationsNormalized(
  candidates: SupplierQuotationComparisonCandidate[],
) {
  return candidates
    .map((c) => {
      const baseUnitPrice = new Decimal(c.unitPrice).div(
        c.conversionToBaseFactor > 0 ? c.conversionToBaseFactor : 1,
      );
      const withTax = baseUnitPrice.mul(new Decimal(1).plus(new Decimal(c.taxPercent).div(100)));
      const effectiveLandedUnit = withTax.plus(c.freightAllocatedPerUnit);
      return {
        ...c,
        normalizedBaseUnitPrice: Number(baseUnitPrice.toFixed(4)),
        effectiveLandedUnitPrice: Number(effectiveLandedUnit.toFixed(4)),
      };
    })
    .sort((a, b) => a.effectiveLandedUnitPrice - b.effectiveLandedUnitPrice);
}
