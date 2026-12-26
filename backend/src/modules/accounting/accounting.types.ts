export type AccountTypeKey = 'asset' | 'liability' | 'equity' | 'income' | 'expense';

export type NormalBalance = 'debit' | 'credit';

export type VoucherType =
  | 'journal'
  | 'receipt'
  | 'payment'
  | 'contra'
  | 'sales'
  | 'purchase'
  | 'credit_note'
  | 'debit_note'
  | 'inventory'
  | 'production'
  | 'opening'
  | 'closing';

export type JournalStatus =
  | 'draft'
  | 'pending_approval'
  | 'approved'
  | 'posted'
  | 'rejected'
  | 'reversed';

export type PartyType = 'customer' | 'supplier' | 'staff' | 'none';

export interface JournalLineInput {
  accountId: number;
  accountCode?: string;
  debitAmount: number;
  creditAmount: number;
  memo?: string | null;
  partyType?: PartyType;
  partyId?: number | null;
  costCenter?: string | null;
  productionJobId?: number | null;
  orderId?: number | null;
}

export interface JournalValidationResult {
  valid: boolean;
  totalDebit: number;
  totalCredit: number;
  errors: string[];
}

export interface AccountRuleMeta {
  id: number;
  accountCode: string;
  isActive: boolean;
  isPostingAllowed: boolean;
  isControlAccount?: boolean;
  parentAccountId?: number | null;
}

export interface FinancialPeriodSpan {
  id?: number;
  startDate: string;
  endDate: string;
  status: 'open' | 'closed' | 'locked';
}

export interface TrialBalanceAccountRow {
  accountId: number;
  accountCode: string;
  nameEn: string;
  nameBn: string;
  typeKey: AccountTypeKey;
  normalBalance: NormalBalance;
  openingBalance: number;
  periodDebit: number;
  periodCredit: number;
}

export interface TrialBalanceComputedRow extends TrialBalanceAccountRow {
  closingDebit: number;
  closingCredit: number;
  netSignedBalance: number;
}

export interface AgingEntryInput {
  id: number;
  documentNumber: string;
  partyId: number;
  partyName: string;
  issueDate: string;
  dueDate: string | null;
  outstandingAmount: number;
}

export interface AgingBucketSummary {
  partyId: number;
  partyName: string;
  current: number;
  days1To30: number;
  days31To60: number;
  days61To90: number;
  days90Plus: number;
  totalOutstanding: number;
}

export interface CustomerCreditEvaluationResult {
  creditEligible: boolean;
  creditStatus: string;
  creditLimit: number;
  ledgerReceivableBalance: number;
  customerAdvanceCredit: number;
  unbilledConfirmedOrders: number;
  totalExposure: number;
  availableCredit: number;
  wouldExceedLimit: boolean;
  excessAmount: number;
  authoritativeCreditAvailable: boolean;
}
