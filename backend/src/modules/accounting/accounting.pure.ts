import { Decimal } from 'decimal.js';
import type {
  AccountRuleMeta,
  AgingBucketSummary,
  AgingEntryInput,
  CustomerCreditEvaluationResult,
  FinancialPeriodSpan,
  JournalLineInput,
  JournalValidationResult,
  NormalBalance,
  TrialBalanceAccountRow,
  TrialBalanceComputedRow,
} from './accounting.types.js';

export function roundMoney(val: number | string | Decimal): number {
  return Number(new Decimal(val || 0).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2));
}

/**
 * Validates double-entry balance, strictly positive single-side lines, COA posting flags,
 * and control-account party discipline. Never creates plug/balancing lines automatically.
 */
export function validateJournalEntryLines(
  lines: JournalLineInput[],
  accountsById?: Map<number, AccountRuleMeta>,
  options?: { allowControlAccounts?: boolean },
): JournalValidationResult {
  const errors: string[] = [];
  if (!Array.isArray(lines) || lines.length < 2) {
    errors.push('A double-entry journal must contain at least 2 lines.');
  }

  let totalDebit = new Decimal(0);
  let totalCredit = new Decimal(0);

  lines.forEach((line, index) => {
    const lineNo = index + 1;
    const dr = new Decimal(line.debitAmount || 0);
    const cr = new Decimal(line.creditAmount || 0);

    if (dr.lt(0) || cr.lt(0)) {
      errors.push(`Line ${lineNo}: debit and credit amounts cannot be negative.`);
      return;
    }
    if (dr.eq(0) && cr.eq(0)) {
      errors.push(`Line ${lineNo}: either debit or credit must be greater than 0.00.`);
      return;
    }
    if (dr.gt(0) && cr.gt(0)) {
      errors.push(`Line ${lineNo}: a single journal line cannot carry both debit and credit.`);
      return;
    }

    if (accountsById) {
      const meta = accountsById.get(line.accountId);
      if (!meta) {
        errors.push(`Line ${lineNo}: GL account #${line.accountId} does not exist.`);
      } else {
        if (!meta.isActive) {
          errors.push(`Line ${lineNo}: GL account ${meta.accountCode} is inactive.`);
        }
        if (!meta.isPostingAllowed) {
          errors.push(`Line ${lineNo}: header GL account ${meta.accountCode} does not allow direct posting.`);
        }
        if (meta.isControlAccount && options?.allowControlAccounts === false) {
          errors.push(
            `Line ${lineNo}: control account ${meta.accountCode} requires sub-ledger document workflows rather than direct manual posting.`,
          );
        }
      }
    }

    totalDebit = totalDebit.plus(dr);
    totalCredit = totalCredit.plus(cr);
  });

  const roundedDr = totalDebit.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const roundedCr = totalCredit.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

  if (roundedDr.lte(0) || roundedCr.lte(0)) {
    errors.push('Total journal debit and credit must be greater than 0.00 BDT.');
  }

  if (!roundedDr.eq(roundedCr)) {
    errors.push(
      `Journal entry is out of balance: Debit ৳${roundedDr.toFixed(2)} != Credit ৳${roundedCr.toFixed(2)}.`,
    );
  }

  return {
    valid: errors.length === 0,
    totalDebit: Number(roundedDr.toFixed(2)),
    totalCredit: Number(roundedCr.toFixed(2)),
    errors,
  };
}

export function wouldCreateAccountCycle(
  accountId: number,
  proposedParentId: number | null,
  parentMap: Map<number, number | null>,
): boolean {
  if (!proposedParentId) return false;
  if (proposedParentId === accountId) return true;
  const visited = new Set<number>([accountId]);
  let curr: number | null | undefined = proposedParentId;
  while (curr) {
    if (visited.has(curr)) return true;
    visited.add(curr);
    curr = parentMap.get(curr);
  }
  return false;
}

export function checkPeriodOverlap(
  candidateStart: string,
  candidateEnd: string,
  existing: FinancialPeriodSpan[],
  ignoreId?: number,
): string | null {
  if (candidateStart > candidateEnd) {
    return 'Period start date must be on or before end date.';
  }
  for (const p of existing) {
    if (ignoreId && p.id === ignoreId) continue;
    if (candidateStart <= p.endDate && candidateEnd >= p.startDate) {
      return `Date range ${candidateStart}..${candidateEnd} overlaps an existing financial period (${p.startDate}..${p.endDate}).`;
    }
  }
  return null;
}

export function findPostingPeriodForDate(
  postingDate: string,
  periods: FinancialPeriodSpan[],
): { allowed: boolean; periodId: number | null; reason?: string } {
  for (const p of periods) {
    if (postingDate >= p.startDate && postingDate <= p.endDate) {
      if (p.status === 'closed' || p.status === 'locked') {
        return {
          allowed: false,
          periodId: p.id ?? null,
          reason: `Financial period (${p.startDate}..${p.endDate}) is ${p.status}. Posting or editing entries in this period is blocked.`,
        };
      }
      return { allowed: true, periodId: p.id ?? null };
    }
  }
  return { allowed: true, periodId: null };
}

export function enforceMakerCheckerApproval(params: {
  createdByUserId: number | null;
  approverUserId: number;
  allowSelfApproval?: boolean;
}): { ok: boolean; error?: string } {
  if (
    !params.allowSelfApproval &&
    params.createdByUserId &&
    params.createdByUserId === params.approverUserId
  ) {
    return {
      ok: false,
      error: 'Maker-checker control blocks approving an entry you created.',
    };
  }
  return { ok: true };
}

export function applyNormalBalanceDelta(params: {
  normalBalance: NormalBalance;
  currentBalance: number;
  debitAmount: number;
  creditAmount: number;
}): number {
  const curr = new Decimal(params.currentBalance || 0);
  const dr = new Decimal(params.debitAmount || 0);
  const cr = new Decimal(params.creditAmount || 0);
  const next =
    params.normalBalance === 'debit'
      ? curr.plus(dr).minus(cr)
      : curr.plus(cr).minus(dr);
  return roundMoney(next);
}

export function computeTrialBalance(rows: TrialBalanceAccountRow[]): {
  rows: TrialBalanceComputedRow[];
  totalOpeningDebit: number;
  totalOpeningCredit: number;
  totalPeriodDebit: number;
  totalPeriodCredit: number;
  totalClosingDebit: number;
  totalClosingCredit: number;
  isBalanced: boolean;
} {
  let openDr = new Decimal(0);
  let openCr = new Decimal(0);
  let perDr = new Decimal(0);
  let perCr = new Decimal(0);
  let closeDr = new Decimal(0);
  let closeCr = new Decimal(0);

  const computed: TrialBalanceComputedRow[] = rows.map((r) => {
    const openSigned = new Decimal(r.openingBalance || 0);
    const dr = new Decimal(r.periodDebit || 0);
    const cr = new Decimal(r.periodCredit || 0);

    if (r.normalBalance === 'debit') {
      if (openSigned.gte(0)) openDr = openDr.plus(openSigned);
      else openCr = openCr.plus(openSigned.abs());
    } else {
      if (openSigned.gte(0)) openCr = openCr.plus(openSigned);
      else openDr = openDr.plus(openSigned.abs());
    }

    perDr = perDr.plus(dr);
    perCr = perCr.plus(cr);

    const netNormal =
      r.normalBalance === 'debit'
        ? openSigned.plus(dr).minus(cr)
        : openSigned.plus(cr).minus(dr);

    let closingDebit = new Decimal(0);
    let closingCredit = new Decimal(0);
    if (r.normalBalance === 'debit') {
      if (netNormal.gte(0)) closingDebit = netNormal;
      else closingCredit = netNormal.abs();
    } else {
      if (netNormal.gte(0)) closingCredit = netNormal;
      else closingDebit = netNormal.abs();
    }

    closeDr = closeDr.plus(closingDebit);
    closeCr = closeCr.plus(closingCredit);

    return {
      ...r,
      closingDebit: roundMoney(closingDebit),
      closingCredit: roundMoney(closingCredit),
      netSignedBalance: roundMoney(netNormal),
    };
  });

  const totDr = roundMoney(closeDr);
  const totCr = roundMoney(closeCr);

  return {
    rows: computed,
    totalOpeningDebit: roundMoney(openDr),
    totalOpeningCredit: roundMoney(openCr),
    totalPeriodDebit: roundMoney(perDr),
    totalPeriodCredit: roundMoney(perCr),
    totalClosingDebit: totDr,
    totalClosingCredit: totCr,
    isBalanced: new Decimal(totDr).minus(totCr).abs().lte('0.01'),
  };
}

export function computeProfitAndLoss(rows: TrialBalanceComputedRow[]): {
  incomeRows: TrialBalanceComputedRow[];
  cogsRows: TrialBalanceComputedRow[];
  operatingExpenseRows: TrialBalanceComputedRow[];
  totalRevenue: number;
  totalDirectCost: number;
  grossProfit: number;
  totalOperatingExpense: number;
  netProfit: number;
} {
  const incomeRows = rows.filter((r) => r.typeKey === 'income');
  const expenseRows = rows.filter((r) => r.typeKey === 'expense');
  const cogsRows = expenseRows.filter((r) => r.accountCode.startsWith('50'));
  const operatingExpenseRows = expenseRows.filter((r) => !r.accountCode.startsWith('50'));

  const sumNet = (list: TrialBalanceComputedRow[]) =>
    list.reduce((acc, item) => acc.plus(item.netSignedBalance), new Decimal(0));

  const totalRev = sumNet(incomeRows);
  const totalDirect = sumNet(cogsRows);
  const gross = totalRev.minus(totalDirect);
  const totalOp = sumNet(operatingExpenseRows);
  const net = gross.minus(totalOp);

  return {
    incomeRows,
    cogsRows,
    operatingExpenseRows,
    totalRevenue: roundMoney(totalRev),
    totalDirectCost: roundMoney(totalDirect),
    grossProfit: roundMoney(gross),
    totalOperatingExpense: roundMoney(totalOp),
    netProfit: roundMoney(net),
  };
}

export function computeBalanceSheet(
  rows: TrialBalanceComputedRow[],
  currentPeriodNetProfit: number,
): {
  assets: TrialBalanceComputedRow[];
  liabilities: TrialBalanceComputedRow[];
  equity: TrialBalanceComputedRow[];
  totalAssets: number;
  totalLiabilities: number;
  totalEquity: number;
  totalLiabilitiesAndEquity: number;
  isBalanced: boolean;
} {
  const assets = rows.filter((r) => r.typeKey === 'asset');
  const liabilities = rows.filter((r) => r.typeKey === 'liability');
  const equity = rows.filter((r) => r.typeKey === 'equity');

  const sumNet = (list: TrialBalanceComputedRow[]) =>
    list.reduce((acc, item) => acc.plus(item.netSignedBalance), new Decimal(0));

  const totAssets = sumNet(assets);
  const totLiab = sumNet(liabilities);
  const totEq = sumNet(equity).plus(currentPeriodNetProfit || 0);
  const totLiabEq = totLiab.plus(totEq);

  return {
    assets,
    liabilities,
    equity,
    totalAssets: roundMoney(totAssets),
    totalLiabilities: roundMoney(totLiab),
    totalEquity: roundMoney(totEq),
    totalLiabilitiesAndEquity: roundMoney(totLiabEq),
    isBalanced: totAssets.minus(totLiabEq).abs().lte('0.01'),
  };
}

export function computeAgingBuckets(
  entries: AgingEntryInput[],
  asOfDateIso: string,
): { parties: AgingBucketSummary[]; totals: Omit<AgingBucketSummary, 'partyId' | 'partyName'> } {
  const asOfMs = Date.parse(`${asOfDateIso}T00:00:00Z`);
  const byParty = new Map<number, AgingBucketSummary>();

  const totals = {
    current: new Decimal(0),
    days1To30: new Decimal(0),
    days31To60: new Decimal(0),
    days61To90: new Decimal(0),
    days90Plus: new Decimal(0),
    totalOutstanding: new Decimal(0),
  };

  for (const e of entries) {
    const out = new Decimal(e.outstandingAmount || 0);
    if (out.lte(0)) continue;

    const refDate = e.dueDate || e.issueDate;
    const refMs = Date.parse(`${refDate}T00:00:00Z`);
    const daysOverdue = Number.isFinite(asOfMs) && Number.isFinite(refMs)
      ? Math.floor((asOfMs - refMs) / 86_400_000)
      : 0;

    let bucket = byParty.get(e.partyId);
    if (!bucket) {
      bucket = {
        partyId: e.partyId,
        partyName: e.partyName,
        current: 0,
        days1To30: 0,
        days31To60: 0,
        days61To90: 0,
        days90Plus: 0,
        totalOutstanding: 0,
      };
      byParty.set(e.partyId, bucket);
    }

    if (daysOverdue <= 0) {
      bucket.current = roundMoney(new Decimal(bucket.current).plus(out));
      totals.current = totals.current.plus(out);
    } else if (daysOverdue <= 30) {
      bucket.days1To30 = roundMoney(new Decimal(bucket.days1To30).plus(out));
      totals.days1To30 = totals.days1To30.plus(out);
    } else if (daysOverdue <= 60) {
      bucket.days31To60 = roundMoney(new Decimal(bucket.days31To60).plus(out));
      totals.days31To60 = totals.days31To60.plus(out);
    } else if (daysOverdue <= 90) {
      bucket.days61To90 = roundMoney(new Decimal(bucket.days61To90).plus(out));
      totals.days61To90 = totals.days61To90.plus(out);
    } else {
      bucket.days90Plus = roundMoney(new Decimal(bucket.days90Plus).plus(out));
      totals.days90Plus = totals.days90Plus.plus(out);
    }

    bucket.totalOutstanding = roundMoney(new Decimal(bucket.totalOutstanding).plus(out));
    totals.totalOutstanding = totals.totalOutstanding.plus(out);
  }

  return {
    parties: Array.from(byParty.values()).sort((a, b) => b.totalOutstanding - a.totalOutstanding),
    totals: {
      current: roundMoney(totals.current),
      days1To30: roundMoney(totals.days1To30),
      days31To60: roundMoney(totals.days31To60),
      days61To90: roundMoney(totals.days61To90),
      days90Plus: roundMoney(totals.days90Plus),
      totalOutstanding: roundMoney(totals.totalOutstanding),
    },
  };
}

export function evaluateAuthoritativeCustomerCredit(input: {
  creditEligible: boolean;
  creditStatus: string;
  creditLimit: number;
  ledgerReceivableBalance: number;
  customerAdvanceCredit: number;
  unbilledConfirmedOrders: number;
  proposedNewOrderExposure?: number;
}): CustomerCreditEvaluationResult {
  const limit = new Decimal(input.creditLimit || 0);
  const arBal = new Decimal(input.ledgerReceivableBalance || 0);
  const adv = new Decimal(input.customerAdvanceCredit || 0);
  const unbilled = new Decimal(input.unbilledConfirmedOrders || 0);
  const proposed = new Decimal(input.proposedNewOrderExposure || 0);

  const exposure = Decimal.max(0, arBal.plus(unbilled).minus(adv)).plus(proposed);
  const approved = input.creditEligible && input.creditStatus === 'approved';
  const available = approved ? Decimal.max(0, limit.minus(exposure)) : new Decimal(0);
  const exceeds = approved ? exposure.gt(limit) : proposed.gt(0);
  const excess = exceeds ? Decimal.max(0, exposure.minus(limit)) : new Decimal(0);

  return {
    creditEligible: input.creditEligible,
    creditStatus: input.creditStatus,
    creditLimit: roundMoney(limit),
    ledgerReceivableBalance: roundMoney(arBal),
    customerAdvanceCredit: roundMoney(adv),
    unbilledConfirmedOrders: roundMoney(unbilled),
    totalExposure: roundMoney(exposure),
    availableCredit: roundMoney(available),
    wouldExceedLimit: exceeds,
    excessAmount: roundMoney(excess),
    authoritativeCreditAvailable: true,
  };
}

export function computeOrderProfitability(input: {
  orderTotalRevenue: number;
  discountAmount: number;
  taxAmount: number;
  directMaterialCost: number;
  wastageCost: number;
  laborCost: number;
  outsourcedCost: number;
  overheadCost: number;
}): {
  netRevenue: number;
  totalProductionCost: number;
  grossMarginAmount: number;
  grossMarginPercent: number | null;
} {
  const netRev = Decimal.max(
    0,
    new Decimal(input.orderTotalRevenue || 0).minus(input.taxAmount || 0),
  );
  const prodCost = new Decimal(input.directMaterialCost || 0)
    .plus(input.wastageCost || 0)
    .plus(input.laborCost || 0)
    .plus(input.outsourcedCost || 0)
    .plus(input.overheadCost || 0);
  const margin = netRev.minus(prodCost);
  const pct = netRev.gt(0) ? Number(margin.div(netRev).mul(100).toFixed(2)) : null;

  return {
    netRevenue: roundMoney(netRev),
    totalProductionCost: roundMoney(prodCost),
    grossMarginAmount: roundMoney(margin),
    grossMarginPercent: pct,
  };
}
