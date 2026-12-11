import { Decimal } from 'decimal.js';
import { clampNonNegative, d, round2 } from './pricing.decimal.js';
import type {
  DeclarativeRuleCondition,
  DiscountRuleRecord,
  FinishingRateRecord,
  PaperRateRecord,
  PricingCalculationInput,
  PricingRuleRecord,
  PrintingRateRecord,
  QuantityTierRecord,
  TaxRateRecord,
} from './pricing.types.js';

export function isWithinEffectiveWindow(
  effectiveFrom: string | null | undefined,
  effectiveTo: string | null | undefined,
  now: Date,
): boolean {
  if (effectiveFrom) {
    const start = new Date(effectiveFrom);
    if (!Number.isNaN(start.getTime()) && now < start) {
      return false;
    }
  }
  if (effectiveTo) {
    const end = new Date(effectiveTo);
    if (!Number.isNaN(end.getTime()) && now > end) {
      return false;
    }
  }
  return true;
}

export function evaluateDeclarativeCondition(
  cond: DeclarativeRuleCondition,
  input: PricingCalculationInput,
): boolean {
  let actual: unknown = input.selections?.[cond.field];
  if (actual === undefined) {
    switch (cond.field) {
      case 'quantity':
        actual = input.quantity;
        break;
      case 'sideMode':
        actual = input.sideMode ?? 'single_side';
        break;
      case 'colorMode':
        actual = input.colorMode ?? 'full_color_cmyk';
        break;
      case 'gsm':
        actual = input.gsm ?? null;
        break;
      case 'paperTypeId':
        actual = input.paperTypeId ?? null;
        break;
      case 'isUrgent':
        actual = Boolean(input.isUrgent);
        break;
      default:
        break;
    }
  }

  const normalizedActual = actual !== null && actual !== undefined ? String(actual) : '';

  switch (cond.operator) {
    case 'equals':
      return normalizedActual === String(cond.value);
    case 'not_equals':
      return normalizedActual !== String(cond.value);
    case 'in': {
      const list = Array.isArray(cond.value) ? cond.value.map(String) : [String(cond.value)];
      if (Array.isArray(actual)) {
        return actual.some((v) => list.includes(String(v)));
      }
      return list.includes(normalizedActual);
    }
    case 'gte': {
      const numA = Number(actual);
      const numB = Number(cond.value);
      return Number.isFinite(numA) && Number.isFinite(numB) && numA >= numB;
    }
    case 'lte': {
      const numA = Number(actual);
      const numB = Number(cond.value);
      return Number.isFinite(numA) && Number.isFinite(numB) && numA <= numB;
    }
    default:
      return false;
  }
}

export function selectActivePricingRule(
  rules: PricingRuleRecord[],
  input: PricingCalculationInput,
  now: Date,
): { rule: PricingRuleRecord | null; conflictError: string | null } {
  const candidates = rules.filter((r) => {
    if (!r.isActive) return false;
    if (r.versionStatus !== 'published' && r.versionStatus !== 'scheduled') return false;
    if (!isWithinEffectiveWindow(r.effectiveFrom, r.effectiveTo, now)) return false;

    const productMatch = r.productId === null || r.productId === input.product.id;
    const categoryMatch = r.categoryId === null || r.categoryId === input.product.categoryId;
    if (!productMatch || !categoryMatch) return false;

    if (r.productId === null && r.categoryId === null) {
      return false;
    }
    if (input.quantity < r.minimumOrderQuantity) return false;

    if (r.conditions.length > 0) {
      return r.conditions.every((c) => evaluateDeclarativeCondition(c, input));
    }
    return true;
  });

  if (candidates.length === 0) {
    return { rule: null, conflictError: null };
  }

  const scored = candidates
    .map((rule) => {
      const specificity = rule.productId !== null ? 2 : rule.categoryId !== null ? 1 : 0;
      return { rule, specificity };
    })
    .sort((a, b) => {
      if (b.specificity !== a.specificity) return b.specificity - a.specificity;
      if (a.rule.priority !== b.rule.priority) return a.rule.priority - b.rule.priority;
      return b.rule.id - a.rule.id;
    });

  // Detect true same-scope, same-priority, conditionless conflict
  if (scored.length >= 2) {
    const first = scored[0];
    const second = scored[1];
    if (
      first.specificity === second.specificity &&
      first.rule.priority === second.rule.priority &&
      first.rule.conditions.length === 0 &&
      second.rule.conditions.length === 0
    ) {
      return {
        rule: null,
        conflictError: `Conflicting active pricing rules (${first.rule.ruleName} & ${second.rule.ruleName}) share identical scope and priority.`,
      };
    }
  }

  return { rule: scored[0].rule, conflictError: null };
}

export function selectPaperRate(
  rates: PaperRateRecord[],
  paperTypeId: number | null | undefined,
  gsm: number | null | undefined,
  now: Date,
): PaperRateRecord | null {
  if (!paperTypeId) return null;
  const matching = rates.filter((r) => {
    if (!r.isActive) return false;
    if (!isWithinEffectiveWindow(r.effectiveFrom, r.effectiveTo, now)) return false;
    if (r.paperTypeId !== paperTypeId) return false;
    if (gsm && r.gsm !== gsm) return false;
    return true;
  });

  if (matching.length === 0) return null;
  matching.sort((a, b) => {
    const effA = new Date(a.effectiveFrom).getTime();
    const effB = new Date(b.effectiveFrom).getTime();
    if (effB !== effA) return effB - effA;
    return b.id - a.id;
  });
  return matching[0];
}

export function selectPrintingRate(
  rates: PrintingRateRecord[],
  params: {
    machineId: number | null;
    colorMode: string;
    sideMode: string;
    paperTypeId: number | null;
    gsm: number | null;
    quantity: number;
    categoryId: number;
    productId: number;
    now: Date;
  },
): { rate: PrintingRateRecord | null; conflictError: string | null } {
  const candidates = rates.filter((r) => {
    if (!r.isActive) return false;
    if (!isWithinEffectiveWindow(r.effectiveFrom, r.effectiveTo, params.now)) return false;
    if (params.machineId && r.machineId !== params.machineId) return false;
    if (r.colorMode !== params.colorMode) return false;
    if (r.sideMode !== params.sideMode) return false;
    if (r.productId !== null && r.productId !== params.productId) return false;
    if (r.categoryId !== null && r.categoryId !== params.categoryId) return false;
    if (r.paperTypeId !== null && params.paperTypeId !== null && r.paperTypeId !== params.paperTypeId) {
      return false;
    }
    if (params.gsm !== null) {
      if (r.minGsm !== null && params.gsm < r.minGsm) return false;
      if (r.maxGsm !== null && params.gsm > r.maxGsm) return false;
    }
    if (params.quantity < r.minQuantity) return false;
    if (r.maxQuantity !== null && params.quantity > r.maxQuantity) return false;
    return true;
  });

  if (candidates.length === 0) return { rate: null, conflictError: null };

  const scored = candidates
    .map((rate) => {
      const specificity =
        (rate.productId !== null ? 8 : 0) +
        (rate.categoryId !== null ? 4 : 0) +
        (rate.paperTypeId !== null ? 2 : 0) +
        (rate.minGsm !== null || rate.maxGsm !== null ? 1 : 0);
      return { rate, specificity };
    })
    .sort((a, b) => {
      if (b.specificity !== a.specificity) return b.specificity - a.specificity;
      if (a.rate.priority !== b.rate.priority) return a.rate.priority - b.rate.priority;
      return b.rate.id - a.rate.id;
    });

  if (scored.length >= 2) {
    const a = scored[0];
    const b = scored[1];
    if (
      a.specificity === b.specificity &&
      a.rate.priority === b.rate.priority &&
      a.rate.machineId === b.rate.machineId &&
      a.rate.minQuantity === b.rate.minQuantity &&
      a.rate.maxQuantity === b.rate.maxQuantity
    ) {
      return {
        rate: null,
        conflictError: `Ambiguous printing rates (${a.rate.id} & ${b.rate.id}) match identically with equal priority.`,
      };
    }
  }

  return { rate: scored[0].rate, conflictError: null };
}

export function selectFinishingRate(
  rates: FinishingRateRecord[],
  finishingOptionId: number,
  now: Date,
): FinishingRateRecord | null {
  const matching = rates.filter(
    (r) =>
      r.isActive &&
      r.finishingOptionId === finishingOptionId &&
      isWithinEffectiveWindow(r.effectiveFrom, r.effectiveTo, now),
  );
  if (matching.length === 0) return null;
  matching.sort((a, b) => b.id - a.id);
  return matching[0];
}

export function validateTierOverlaps(tiers: QuantityTierRecord[]): string[] {
  const active = tiers
    .filter((t) => t.isActive)
    .sort((a, b) => a.minQuantity - b.minQuantity);

  const errors: string[] = [];
  for (let i = 0; i < active.length; i += 1) {
    const curr = active[i];
    if (curr.minQuantity < 1) {
      errors.push(`Tier starting at ${curr.minQuantity} must be >= 1.`);
    }
    if (curr.maxQuantity !== null && curr.maxQuantity < curr.minQuantity) {
      errors.push(`Tier ${curr.minQuantity}–${curr.maxQuantity} has maxQuantity < minQuantity.`);
    }
    if (i > 0) {
      const prev = active[i - 1];
      if (prev.maxQuantity === null || curr.minQuantity <= prev.maxQuantity) {
        errors.push(
          `Quantity tiers overlap between [${prev.minQuantity}..${prev.maxQuantity ?? '∞'}] and [${curr.minQuantity}..${curr.maxQuantity ?? '∞'}].`,
        );
      }
    }
  }
  return errors;
}

/**
 * Applies Quantity Tier pricing (single_tier, graduated, or rate_replacement).
 */
export function applyQuantityTierAdjustment(input: {
  baseTotalBeforeTier: Decimal;
  quantity: number;
  tiers: QuantityTierRecord[];
  now: Date;
}): {
  adjustedTotal: Decimal;
  tierApplied: QuantityTierRecord | null;
  modeUsed: 'none' | 'single_tier' | 'graduated' | 'rate_replacement';
} {
  const activeTiers = input.tiers
    .filter((t) => t.isActive && isWithinEffectiveWindow(t.effectiveFrom, t.effectiveTo, input.now))
    .sort((a, b) => a.minQuantity - b.minQuantity);

  if (activeTiers.length === 0 || input.quantity <= 0) {
    return { adjustedTotal: input.baseTotalBeforeTier, tierApplied: null, modeUsed: 'none' };
  }

  const baseUnit = input.baseTotalBeforeTier.div(input.quantity);

  // Check if rule uses graduated tiered calculation across brackets
  const isGraduated = activeTiers.some((t) => t.calculationMode === 'graduated');
  if (isGraduated) {
    let remaining = input.quantity;
    let total = new Decimal(0);
    let lastTier: QuantityTierRecord | null = null;

    for (const tier of activeTiers) {
      if (remaining <= 0) break;
      if (input.quantity < tier.minQuantity) break;
      const bandStart = tier.minQuantity;
      const bandEnd = tier.maxQuantity ?? Number.MAX_SAFE_INTEGER;
      const bandCap = bandEnd - bandStart + 1;
      const bandUnits = Math.min(remaining, Math.max(0, Math.min(input.quantity, bandEnd) - bandStart + 1));
      if (bandUnits <= 0) continue;

      let bracketUnit = baseUnit;
      if (tier.unitPriceOverride !== null && tier.unitPriceOverride >= 0) {
        bracketUnit = d(tier.unitPriceOverride);
      } else if (tier.discountPercent > 0) {
        bracketUnit = baseUnit.mul(new Decimal(1).minus(d(tier.discountPercent).div(100)));
      }
      total = total.plus(bracketUnit.mul(Math.min(bandCap, bandUnits)));
      remaining -= bandUnits;
      lastTier = tier;
    }

    if (remaining > 0) {
      total = total.plus(baseUnit.mul(remaining));
    }
    return {
      adjustedTotal: clampNonNegative(total),
      tierApplied: lastTier,
      modeUsed: 'graduated',
    };
  }

  // Single matching tier / rate replacement
  const matched = activeTiers.find(
    (t) => input.quantity >= t.minQuantity && (t.maxQuantity === null || input.quantity <= t.maxQuantity),
  );
  if (!matched) {
    return { adjustedTotal: input.baseTotalBeforeTier, tierApplied: null, modeUsed: 'none' };
  }

  if (matched.unitPriceOverride !== null && matched.unitPriceOverride >= 0) {
    return {
      adjustedTotal: clampNonNegative(d(matched.unitPriceOverride).mul(input.quantity)),
      tierApplied: matched,
      modeUsed: matched.calculationMode === 'rate_replacement' ? 'rate_replacement' : 'single_tier',
    };
  }

  let adjusted = input.baseTotalBeforeTier;
  if (matched.discountPercent > 0) {
    adjusted = adjusted.mul(new Decimal(1).minus(d(matched.discountPercent).div(100)));
  }
  if (matched.fixedDiscountAmount > 0) {
    adjusted = adjusted.minus(d(matched.fixedDiscountAmount));
  }

  return {
    adjustedTotal: clampNonNegative(adjusted),
    tierApplied: matched,
    modeUsed: matched.calculationMode,
  };
}

/**
 * Resolves eligible automatic discounts with deterministic priority and non-negative clamping.
 */
export function resolveDiscounts(input: {
  discounts: DiscountRuleRecord[];
  subtotal: Decimal;
  isDiscountEligible: boolean;
  productId: number;
  categoryId: number;
  customerGroupId: number | null;
  now: Date;
}): { totalDiscount: number; appliedDiscountIds: number[] } {
  if (!input.isDiscountEligible || input.subtotal.lte(0)) {
    return { totalDiscount: 0, appliedDiscountIds: [] };
  }

  const eligible = input.discounts.filter((disc) => {
    if (!disc.isActive) return false;
    if (!isWithinEffectiveWindow(disc.startsAt, disc.endsAt, input.now)) return false;
    if (disc.minPurchaseAmount !== null && input.subtotal.lt(d(disc.minPurchaseAmount))) return false;
    if (disc.productId !== null && disc.productId !== input.productId) return false;
    if (disc.categoryId !== null && disc.categoryId !== input.categoryId) return false;
    if (disc.customerGroupId !== null && disc.customerGroupId !== input.customerGroupId) return false;
    return true;
  });

  if (eligible.length === 0) {
    return { totalDiscount: 0, appliedDiscountIds: [] };
  }

  const computeAmount = (disc: DiscountRuleRecord, base: Decimal): Decimal => {
    let amt =
      disc.discountType === 'percentage'
        ? base.mul(d(disc.discountValue).div(100))
        : d(disc.discountValue);
    if (disc.maxDiscountAmount !== null) {
      amt = Decimal.min(amt, d(disc.maxDiscountAmount));
    }
    return clampNonNegative(amt);
  };

  const exclusives = eligible.filter((e) => e.stackMode === 'exclusive');
  const stackables = eligible
    .filter((e) => e.stackMode === 'stackable')
    .sort((a, b) => a.priority - b.priority || a.id - b.id);

  // Best exclusive discount vs combined stackables
  let bestExclusive: { rule: DiscountRuleRecord; amount: Decimal } | null = null;
  for (const ex of exclusives) {
    const amt = computeAmount(ex, input.subtotal);
    if (!bestExclusive || amt.gt(bestExclusive.amount)) {
      bestExclusive = { rule: ex, amount: amt };
    }
  }

  let stackSum = new Decimal(0);
  let remainingBase = input.subtotal;
  const stackIds: number[] = [];
  for (const st of stackables) {
    const amt = Decimal.min(remainingBase, computeAmount(st, remainingBase));
    if (amt.gt(0)) {
      stackSum = stackSum.plus(amt);
      remainingBase = remainingBase.minus(amt);
      stackIds.push(st.id);
    }
  }

  if (bestExclusive && bestExclusive.amount.gte(stackSum)) {
    const capped = Decimal.min(input.subtotal, bestExclusive.amount);
    return {
      totalDiscount: round2(capped),
      appliedDiscountIds: [bestExclusive.rule.id],
    };
  }

  const cappedStack = Decimal.min(input.subtotal, stackSum);
  return {
    totalDiscount: round2(cappedStack),
    appliedDiscountIds: stackIds,
  };
}

export function resolveTaxRate(
  taxRates: TaxRateRecord[],
  preferredTaxRateId: number | null,
  isTaxExempt: boolean,
  now: Date,
): TaxRateRecord | null {
  if (isTaxExempt) return null;
  const active = taxRates.filter(
    (t) => t.isActive && isWithinEffectiveWindow(t.effectiveFrom, t.effectiveTo, now),
  );
  if (preferredTaxRateId) {
    const exact = active.find((t) => t.id === preferredTaxRateId);
    if (exact) return exact;
  }
  active.sort((a, b) => a.calculationOrder - b.calculationOrder || a.id - b.id);
  return active[0] ?? null;
}

export function calculateTaxAmount(input: {
  taxableBase: Decimal;
  taxRate: TaxRateRecord | null;
}): {
  taxAmount: number;
  taxCode: string | null;
  ratePercent: number;
  isInclusive: boolean;
  netBeforeTax: number;
  totalWithTax: number;
} {
  const base = clampNonNegative(input.taxableBase);
  if (!input.taxRate || input.taxRate.ratePercent <= 0) {
    return {
      taxAmount: 0,
      taxCode: input.taxRate?.code ?? null,
      ratePercent: 0,
      isInclusive: false,
      netBeforeTax: round2(base),
      totalWithTax: round2(base),
    };
  }

  const rateDec = d(input.taxRate.ratePercent).div(100);
  if (input.taxRate.isInclusive) {
    const net = base.div(new Decimal(1).plus(rateDec));
    const tax = base.minus(net);
    return {
      taxAmount: round2(tax),
      taxCode: input.taxRate.code,
      ratePercent: input.taxRate.ratePercent,
      isInclusive: true,
      netBeforeTax: round2(net),
      totalWithTax: round2(base),
    };
  }

  const tax = base.mul(rateDec);
  return {
    taxAmount: round2(tax),
    taxCode: input.taxRate.code,
    ratePercent: input.taxRate.ratePercent,
    isInclusive: false,
    netBeforeTax: round2(base),
    totalWithTax: round2(base.plus(tax)),
  };
}
