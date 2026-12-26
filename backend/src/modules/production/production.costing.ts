import { Decimal } from 'decimal.js';
import type { CostCategory, CostStage, ProductionCostSummary } from './production.types.js';

export interface ProductionCostRecordRow {
  id: number;
  costStage: CostStage;
  costCategory: CostCategory;
  description: string;
  amount: number | null;
  valuationStatus: string;
  sourceRef: string | null;
  recordedByName: string | null;
  createdAt: string;
}

export function buildProductionCostSummary(params: {
  canViewCosts: boolean;
  records: ProductionCostRecordRow[];
}): ProductionCostSummary {
  if (!params.canViewCosts) {
    return {
      visible: false,
      currencyCode: 'BDT',
      quotedEstimatedTotal: null,
      plannedTotal: null,
      recordedOperationalTotal: null,
      varianceAmount: null,
      variancePercent: null,
      costCompletenessStatus: 'incomplete_pending_phase11_12',
      limitationNoteEn: 'Production cost figures are restricted to authorized finance and production management roles.',
      limitationNoteBn: 'উৎপাদন ব্যয়ের তথ্য শুধুমাত্র অনুমোদিত ব্যবস্থাপনা ও হিসাবরক্ষক ভূমিকার জন্য সংরক্ষিত।',
      records: [],
    };
  }

  let quotedSum = new Decimal(0);
  let plannedSum = new Decimal(0);
  let recordedSum = new Decimal(0);
  let hasQuoted = false;
  let hasPlanned = false;
  let hasRecorded = false;
  let hasUnverifiedPhase11 = true; // Phase 11 inventory & Phase 12 GL are not yet activated

  for (const r of params.records) {
    if (r.amount === null || r.amount === undefined) continue;
    const dec = new Decimal(r.amount);
    if (r.costStage === 'quoted_estimated') {
      quotedSum = quotedSum.plus(dec);
      hasQuoted = true;
    } else if (r.costStage === 'planned') {
      plannedSum = plannedSum.plus(dec);
      hasPlanned = true;
    } else if (r.costStage === 'recorded_operational') {
      recordedSum = recordedSum.plus(dec);
      hasRecorded = true;
      if (r.valuationStatus === 'verified') {
        hasUnverifiedPhase11 = false;
      }
    }
  }

  const quotedEstimatedTotal = hasQuoted ? Number(quotedSum.toFixed(2)) : null;
  const plannedTotal = hasPlanned ? Number(plannedSum.toFixed(2)) : null;
  const recordedOperationalTotal = hasRecorded ? Number(recordedSum.toFixed(2)) : null;

  let varianceAmount: number | null = null;
  let variancePercent: number | null = null;
  const baseline = plannedSum.gt(0) ? plannedSum : quotedSum.gt(0) ? quotedSum : null;
  if (hasRecorded && baseline && baseline.gt(0)) {
    const diff = recordedSum.minus(baseline);
    varianceAmount = Number(diff.toFixed(2));
    variancePercent = Number(diff.div(baseline).mul(100).toFixed(2));
  }

  return {
    visible: true,
    currencyCode: 'BDT',
    quotedEstimatedTotal,
    plannedTotal,
    recordedOperationalTotal,
    varianceAmount,
    variancePercent,
    costCompletenessStatus: hasUnverifiedPhase11
      ? 'incomplete_pending_phase11_12'
      : 'complete',
    limitationNoteEn: hasUnverifiedPhase11
      ? 'Operational production costs reflect planned pricing inputs and manual/recorded entries. Configure an inventory valuation method and issue materials via Inventory to verify operational material costs and post WIP double-entry journals in Accounting.'
      : 'Operational material costs include verified Inventory batch/weighted-average issues linked to Phase 12 double-entry WIP and Finished Goods journals.',
    limitationNoteBn: hasUnverifiedPhase11
      ? 'অপারেশনাল উৎপাদন খরচ পরিকল্পিত প্রাইসিং ও রেকর্ডকৃত এন্ট্রির ওপর ভিত্তি করে প্রদর্শিত; যাচাইকৃত ম্যাটেরিয়াল খরচ ও ডাবল-এন্ট্রি ডব্লিউআইপি জিএল পোস্টিংয়ের জন্য ইনভেন্টরি ভ্যালুয়েশন মেথড কনফিগার করে স্টক ইস্যু করুন।'
      : 'অপারেশনাল ম্যাটেরিয়াল খরচে যাচাইকৃত ইনভেন্টরি ইস্যু মূল্য এবং Phase 12 ডাবল-এন্ট্রি ডব্লিউআইপি ও ফিনিশড গুডস জিএল পোস্টিং অন্তর্ভুক্ত রয়েছে।',
    records: params.records,
  };
}
