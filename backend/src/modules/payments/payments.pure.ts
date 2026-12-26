import crypto from 'node:crypto';
import path from 'node:path';
import { Decimal } from 'decimal.js';
import type {
  GatewayWebhookVerificationResult,
  InvoicePaymentRollup,
  OrderPaymentRollup,
  PaymentAllocationTarget,
  PaymentAllocationValidationResult,
  PaymentStatus,
} from './payments.types.js';

export function roundBdt(value: number | string | Decimal): number {
  return Number(new Decimal(value || 0).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2));
}

export function maskAccountIdentifier(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().replace(/\s+/g, '');
  if (!trimmed) return null;
  if (trimmed.length <= 4) return '*'.repeat(trimmed.length);
  if (trimmed.length <= 7) {
    return `${trimmed.slice(0, 2)}${'*'.repeat(trimmed.length - 4)}${trimmed.slice(-2)}`;
  }
  return `${trimmed.slice(0, 3)}${'*'.repeat(trimmed.length - 6)}${trimmed.slice(-3)}`;
}

export function neutralizeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function resolveSafePaymentPath(rootDir: string, relativePath: string): string {
  const root = path.resolve(rootDir);
  const normalized = relativePath.replace(/\\/g, '/').replace(/^\/+/, '');
  const resolved = path.resolve(root, normalized);
  if (resolved !== root && !resolved.startsWith(`${root}${path.sep}`)) {
    throw new Error('PATH_TRAVERSAL_BLOCKED');
  }
  return resolved;
}

const ALLOWED_EVIDENCE_EXTS = new Set(['.pdf', '.png', '.jpg', '.jpeg', '.webp']);

export function sniffPaymentEvidenceMime(buffer: Buffer, originalName: string): string {
  if (buffer.length < 4) {
    throw new Error('INVALID_EVIDENCE_FILE');
  }
  const ext = path.extname(originalName).toLowerCase();
  if (!ALLOWED_EVIDENCE_EXTS.has(ext)) {
    throw new Error('UNSUPPORTED_EVIDENCE_EXTENSION');
  }

  const hex4 = buffer.subarray(0, 4).toString('hex').toUpperCase();
  const ascii4 = buffer.subarray(0, 4).toString('ascii');

  if (ext === '.pdf') {
    if (ascii4 !== '%PDF') throw new Error('INVALID_FILE_SIGNATURE');
    return 'application/pdf';
  }
  if (ext === '.png') {
    if (hex4 !== '89504E47') throw new Error('INVALID_FILE_SIGNATURE');
    return 'image/png';
  }
  if (ext === '.jpg' || ext === '.jpeg') {
    if (!hex4.startsWith('FFD8FF')) throw new Error('INVALID_FILE_SIGNATURE');
    return 'image/jpeg';
  }
  if (ext === '.webp') {
    const webp = buffer.length >= 12 ? buffer.subarray(8, 12).toString('ascii') : '';
    if (ascii4 !== 'RIFF' || webp !== 'WEBP') throw new Error('INVALID_FILE_SIGNATURE');
    return 'image/webp';
  }
  throw new Error('UNSUPPORTED_EVIDENCE_EXTENSION');
}

export function validatePaymentAllocations(params: {
  paymentAmount: number;
  alreadyAllocatedAmount: number;
  alreadyRefundedAmount: number;
  allocations: Array<PaymentAllocationTarget & { targetRemainingDue?: number }>;
}): PaymentAllocationValidationResult {
  const errors: string[] = [];
  const totalPay = new Decimal(params.paymentAmount || 0);
  const alreadyAlloc = new Decimal(params.alreadyAllocatedAmount || 0);
  const refunded = new Decimal(params.alreadyRefundedAmount || 0);

  if (totalPay.lte(0)) {
    errors.push('Payment amount must be greater than 0.00 BDT.');
  }

  const netAvailable = Decimal.max(0, totalPay.minus(refunded).minus(alreadyAlloc));
  let reqTotal = new Decimal(0);

  const seenTargets = new Set<string>();
  for (const alloc of params.allocations) {
    const amt = new Decimal(alloc.allocatedAmount || 0);
    if (amt.lte(0)) {
      errors.push(`Allocation amount for order #${alloc.orderId} must be positive.`);
      continue;
    }
    const targetKey = `${alloc.orderId}:${alloc.salesInvoiceId ?? 0}`;
    if (seenTargets.has(targetKey)) {
      errors.push(`Duplicate allocation target ${targetKey}.`);
      continue;
    }
    seenTargets.add(targetKey);
    if (
      alloc.targetRemainingDue !== undefined &&
      amt.gt(new Decimal(alloc.targetRemainingDue).plus('0.01'))
    ) {
      errors.push(
        `Allocated amount ৳${amt.toFixed(2)} exceeds remaining due ৳${Number(alloc.targetRemainingDue).toFixed(2)} for order #${alloc.orderId}.`,
      );
    }
    reqTotal = reqTotal.plus(amt);
  }

  if (reqTotal.gt(netAvailable.plus('0.001'))) {
    errors.push(
      `Total allocations ৳${reqTotal.toFixed(2)} exceed available unallocated balance ৳${netAvailable.toFixed(2)}.`,
    );
  }

  const combinedAllocated = alreadyAlloc.plus(reqTotal);
  const unallocated = Decimal.max(0, totalPay.minus(refunded).minus(combinedAllocated));

  return {
    valid: errors.length === 0,
    totalAllocated: roundBdt(reqTotal),
    unallocatedAmount: roundBdt(unallocated),
    errors,
  };
}

export function deriveOrderPaymentRollup(params: {
  orderTotalAmount: number;
  requiredAdvanceAmount: number;
  verifiedAllocatedPaid: number;
  completedRefundsOnOrder: number;
}): OrderPaymentRollup {
  const total = new Decimal(params.orderTotalAmount || 0);
  const grossPaid = new Decimal(params.verifiedAllocatedPaid || 0);
  const refunded = new Decimal(params.completedRefundsOnOrder || 0);
  const netPaid = Decimal.max(0, grossPaid.minus(refunded));
  const due = Decimal.max(0, total.minus(netPaid));

  let paymentStatus: OrderPaymentRollup['paymentStatus'] = 'unpaid';
  if (refunded.gt(0) && netPaid.lte(0)) {
    paymentStatus = 'refunded';
  } else if (refunded.gt(0) && total.gt(0) && netPaid.lt(total)) {
    paymentStatus = 'partially_refunded';
  } else if (total.gt(0) && netPaid.gte(total)) {
    paymentStatus = 'paid';
  } else if (netPaid.gt(0)) {
    paymentStatus = 'partially_paid';
  }

  const advReq = new Decimal(params.requiredAdvanceAmount || 0);
  const advanceCleared = advReq.lte(0) ? true : netPaid.gte(advReq);

  return {
    paidAmount: roundBdt(netPaid),
    dueAmount: roundBdt(due),
    paymentStatus,
    advanceCleared,
  };
}

export function deriveInvoicePaymentRollup(params: {
  invoiceTotalAmount: number;
  paidAmount: number;
  creditNoteAmount: number;
  dueDateIso?: string | null;
  asOfDateIso?: string;
}): InvoicePaymentRollup {
  const total = new Decimal(params.invoiceTotalAmount || 0);
  const paid = new Decimal(params.paidAmount || 0);
  const credit = new Decimal(params.creditNoteAmount || 0);
  const settled = paid.plus(credit);
  const due = Decimal.max(0, total.minus(settled));

  let invoiceStatus: InvoicePaymentRollup['invoiceStatus'] = 'issued';
  if (credit.gte(total) && total.gt(0) && paid.lte(0)) {
    invoiceStatus = 'credited';
  } else if (due.lte('0.01') && total.gt(0)) {
    invoiceStatus = 'paid';
  } else if (paid.gt(0) || credit.gt(0)) {
    invoiceStatus = 'partially_paid';
  }

  if (
    due.gt('0.01') &&
    params.dueDateIso &&
    params.asOfDateIso &&
    params.dueDateIso < params.asOfDateIso
  ) {
    invoiceStatus = 'overdue';
  }

  return {
    paidAmount: roundBdt(paid),
    creditNoteAmount: roundBdt(credit),
    dueAmount: roundBdt(due),
    invoiceStatus,
  };
}

export function validateRefundEligibility(params: {
  paymentStatus: PaymentStatus | null;
  paymentAmount: number;
  alreadyRefundedAmount: number;
  requestedRefundAmount: number;
  refundCreatedBy?: number | null;
  approverUserId?: number | null;
  requireDualControl?: boolean;
}): { ok: boolean; error?: string; nextPaymentStatus?: PaymentStatus } {
  const reqAmt = new Decimal(params.requestedRefundAmount || 0);
  if (reqAmt.lte(0)) {
    return { ok: false, error: 'Refund amount must be greater than 0.00 BDT.' };
  }

  if (params.paymentStatus !== null) {
    if (params.paymentStatus !== 'verified' && params.paymentStatus !== 'partially_refunded') {
      return {
        ok: false,
        error: `Cannot refund a payment in "${params.paymentStatus}" status.`,
      };
    }
    const maxRefundable = Decimal.max(
      0,
      new Decimal(params.paymentAmount || 0).minus(params.alreadyRefundedAmount || 0),
    );
    if (reqAmt.gt(maxRefundable.plus('0.001'))) {
      return {
        ok: false,
        error: `Refund amount ৳${reqAmt.toFixed(2)} exceeds remaining refundable amount ৳${maxRefundable.toFixed(2)}.`,
      };
    }

    const totalAfter = new Decimal(params.alreadyRefundedAmount || 0).plus(reqAmt);
    const nextPaymentStatus: PaymentStatus = totalAfter.gte(
      new Decimal(params.paymentAmount || 0).minus('0.001'),
    )
      ? 'refunded'
      : 'partially_refunded';

    if (
      params.requireDualControl &&
      params.refundCreatedBy &&
      params.approverUserId &&
      params.refundCreatedBy === params.approverUserId
    ) {
      return {
        ok: false,
        error: 'Maker-checker policy prohibits approving a refund you initiated.',
      };
    }

    return { ok: true, nextPaymentStatus };
  }

  if (
    params.requireDualControl &&
    params.refundCreatedBy &&
    params.approverUserId &&
    params.refundCreatedBy === params.approverUserId
  ) {
    return {
      ok: false,
      error: 'Maker-checker policy prohibits approving a refund you initiated.',
    };
  }

  return { ok: true };
}

export function verifyGatewayWebhookHmac(params: {
  rawBody: string;
  signatureHeader: string | undefined;
  secret: string;
}): GatewayWebhookVerificationResult {
  if (!params.secret.trim()) {
    return { valid: false, reason: 'GATEWAY_WEBHOOK_SECRET_NOT_CONFIGURED' };
  }
  if (!params.signatureHeader || !params.signatureHeader.trim()) {
    return { valid: false, reason: 'MISSING_WEBHOOK_SIGNATURE' };
  }
  const cleanHeader = params.signatureHeader.trim().replace(/^sha256=/i, '');
  const expected = crypto.createHmac('sha256', params.secret).update(params.rawBody).digest('hex');

  const bufA = Buffer.from(cleanHeader, 'utf8');
  const bufB = Buffer.from(expected, 'utf8');
  if (bufA.length !== bufB.length) {
    return { valid: false, reason: 'SIGNATURE_LENGTH_MISMATCH' };
  }
  if (!crypto.timingSafeEqual(bufA, bufB)) {
    return { valid: false, reason: 'INVALID_WEBHOOK_SIGNATURE' };
  }
  return { valid: true };
}
