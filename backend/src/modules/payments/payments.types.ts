export type PaymentMethodType = 'cash' | 'bank_transfer' | 'mobile_wallet' | 'gateway' | 'other';

export type PaymentAccountType =
  | 'cash_counter'
  | 'bank'
  | 'mobile_wallet'
  | 'gateway_clearing'
  | 'cod_clearing';

export type PaymentStatus =
  | 'pending'
  | 'submitted'
  | 'verified'
  | 'rejected'
  | 'refunded'
  | 'partially_refunded';

export type PaymentType = 'advance' | 'partial' | 'full' | 'balance_settlement';

export type RefundStatus = 'pending' | 'approved' | 'completed' | 'rejected';

export type RefundMode = 'cash_bank_payout' | 'customer_credit_wallet' | 'gateway_refund';

export type ChequeDirection = 'received' | 'issued';

export type ChequeStatus =
  | 'received'
  | 'issued'
  | 'deposited'
  | 'presented'
  | 'cleared'
  | 'bounced'
  | 'cancelled';

export interface PaymentAllocationTarget {
  orderId: number;
  salesInvoiceId?: number | null;
  allocatedAmount: number;
}

export interface PaymentAllocationValidationResult {
  valid: boolean;
  totalAllocated: number;
  unallocatedAmount: number;
  errors: string[];
}

export interface OrderPaymentRollup {
  paidAmount: number;
  dueAmount: number;
  paymentStatus: 'unpaid' | 'partially_paid' | 'paid' | 'refunded' | 'partially_refunded';
  advanceCleared: boolean;
}

export interface InvoicePaymentRollup {
  paidAmount: number;
  creditNoteAmount: number;
  dueAmount: number;
  invoiceStatus: 'issued' | 'partially_paid' | 'paid' | 'overdue' | 'credited';
}

export interface GatewayWebhookVerificationResult {
  valid: boolean;
  reason?: string;
}
