import { z } from 'zod';

const positiveId = z.coerce.number().int().positive();
const posMoney = z.coerce.number().positive().max(999_999_999.99);
const nonNegMoney = z.coerce.number().min(0).max(999_999_999.99);

export const idParamSchema = z.object({
  id: positiveId,
});

export const uuidParamSchema = z.object({
  uuid: z.string().trim().min(10).max(64),
});

export const createPaymentAccountSchema = z.object({
  accountCode: z.string().trim().min(2).max(40).regex(/^[A-Za-z0-9._-]+$/),
  accountType: z.enum(['cash_counter', 'bank', 'mobile_wallet', 'gateway_clearing', 'cod_clearing']),
  nameEn: z.string().trim().min(2).max(150),
  nameBn: z.string().trim().min(1).max(150),
  providerName: z.string().trim().max(120).nullable().optional(),
  branchName: z.string().trim().max(120).nullable().optional(),
  accountNumberRaw: z.string().trim().max(64).nullable().optional(),
  routingNumber: z.string().trim().max(40).nullable().optional(),
  paymentMethodId: positiveId.nullable().optional(),
  glAccountId: positiveId,
  publicInstructionsEn: z.string().trim().max(500).nullable().optional(),
  publicInstructionsBn: z.string().trim().max(500).nullable().optional(),
  isCustomerVisible: z.boolean().default(true),
  isDefault: z.boolean().default(false),
});

export const updatePaymentAccountSchema = z.object({
  nameEn: z.string().trim().min(2).max(150).optional(),
  nameBn: z.string().trim().min(1).max(150).optional(),
  providerName: z.string().trim().max(120).nullable().optional(),
  branchName: z.string().trim().max(120).nullable().optional(),
  accountNumberRaw: z.string().trim().max(64).nullable().optional(),
  routingNumber: z.string().trim().max(40).nullable().optional(),
  publicInstructionsEn: z.string().trim().max(500).nullable().optional(),
  publicInstructionsBn: z.string().trim().max(500).nullable().optional(),
  isCustomerVisible: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

export const submitCustomerPaymentSchema = z.object({
  orderId: positiveId.nullable().optional(),
  salesInvoiceId: positiveId.nullable().optional(),
  paymentMethodId: positiveId,
  paymentAccountId: positiveId.nullable().optional(),
  paymentType: z.enum(['advance', 'partial', 'full', 'balance_settlement']).default('advance'),
  amount: posMoney,
  externalReference: z.string().trim().min(2).max(150),
  senderAccount: z.string().trim().max(64).nullable().optional(),
  senderPhone: z.string().trim().max(32).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
  idempotencyKey: z.string().trim().max(128).optional(),
});

export const allocationItemSchema = z.object({
  orderId: positiveId,
  salesInvoiceId: positiveId.nullable().optional(),
  allocatedAmount: posMoney,
});

export const createAdminPaymentSchema = z.object({
  customerId: positiveId,
  orderId: positiveId.nullable().optional(),
  salesInvoiceId: positiveId.nullable().optional(),
  paymentMethodId: positiveId,
  paymentAccountId: positiveId,
  paymentType: z.enum(['advance', 'partial', 'full', 'balance_settlement']).default('partial'),
  isCustomerDeposit: z.boolean().default(false),
  amount: posMoney,
  externalReference: z.string().trim().max(150).nullable().optional(),
  senderAccount: z.string().trim().max(64).nullable().optional(),
  senderPhone: z.string().trim().max(32).nullable().optional(),
  sourceChannel: z.enum(['admin_counter', 'pos_phone', 'cod_settlement']).default('admin_counter'),
  verifyImmediately: z.boolean().default(false),
  notes: z.string().trim().max(500).nullable().optional(),
  idempotencyKey: z.string().trim().max(128).optional(),
  allocations: z.array(allocationItemSchema).default([]),
});

export const verifyPaymentSchema = z.object({
  paymentAccountId: positiveId.nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
  allocations: z.array(allocationItemSchema).default([]),
});

export const rejectPaymentSchema = z.object({
  reason: z.string().trim().min(3).max(500),
});

export const allocatePaymentSchema = z.object({
  allocations: z.array(allocationItemSchema).min(1),
});

export const createRefundSchema = z.object({
  paymentId: positiveId.nullable().optional(),
  orderId: positiveId.nullable().optional(),
  customerId: positiveId,
  salesInvoiceId: positiveId.nullable().optional(),
  creditNoteId: positiveId.nullable().optional(),
  paymentAccountId: positiveId.nullable().optional(),
  refundMode: z.enum(['cash_bank_payout', 'customer_credit_wallet', 'gateway_refund']).default('cash_bank_payout'),
  amount: posMoney,
  reason: z.string().trim().min(3).max(500),
  externalReference: z.string().trim().max(150).nullable().optional(),
});

export const completeRefundSchema = z.object({
  paymentAccountId: positiveId.nullable().optional(),
  externalReference: z.string().trim().max(150).nullable().optional(),
});

export const openCashRegisterSchema = z.object({
  paymentAccountId: positiveId,
  openingCash: nonNegMoney.default(0),
  notes: z.string().trim().max(500).nullable().optional(),
});

export const closeCashRegisterSchema = z.object({
  countedCash: nonNegMoney,
  notes: z.string().trim().max(500).nullable().optional(),
});

export const updateGatewayConfigSchema = z.object({
  environment: z.enum(['sandbox', 'production']).optional(),
  isEnabled: z.boolean().optional(),
  settlementAccountId: positiveId.nullable().optional(),
  feeExpenseAccountId: positiveId.nullable().optional(),
  callbackBaseUrl: z.string().trim().url().max(255).nullable().optional(),
});
