import type { QcResult } from './production.types.js';

export interface QualityChecklistTemplateItem {
  itemKey: string;
  labelEn: string;
  labelBn: string;
}

export const STANDARD_QC_CHECKLIST_CATALOG: QualityChecklistTemplateItem[] = [
  { itemKey: 'correct_dimensions', labelEn: 'Finished Trim Dimensions Accurate', labelBn: 'চূড়ান্ত মাপ সঠিক' },
  { itemKey: 'correct_material', labelEn: 'Paper / Material Matches Job Card', labelBn: 'কাগজ বা উপাদান সঠিক' },
  { itemKey: 'correct_gsm', labelEn: 'Substrate GSM / Thickness Verified', labelBn: 'কাগজের জিএসএম যাচাইকৃত' },
  { itemKey: 'correct_artwork_version', labelEn: 'Approved Artwork Version Used', labelBn: 'অনুমোদিত আর্টওয়ার্ক সংস্করণ ব্যবহৃত' },
  { itemKey: 'print_clarity', labelEn: 'Print Sharpness & Registration Clean', labelBn: 'প্রিন্টের স্পষ্টতা ও রেজিস্ট্রেশন সঠিক' },
  { itemKey: 'color_consistency', labelEn: 'Color Consistency Across Run', labelBn: 'রঙের সামঞ্জস্য সঠিক' },
  { itemKey: 'cutting_accuracy', labelEn: 'Cutting & Bleed Trim Clean', labelBn: 'কাটিং ও ট্রিমিং নিখুঁত' },
  { itemKey: 'lamination_quality', labelEn: 'Lamination / UV Coating Clean', labelBn: 'ল্যামিনেশন বা কোটিং মানসম্মত' },
  { itemKey: 'folding_accuracy', labelEn: 'Creasing & Folding Alignment', labelBn: 'ভাজ ও ক্রিজিং সঠিক' },
  { itemKey: 'binding_quality', labelEn: 'Binding & Spine Strength Verified', labelBn: 'বাঁধাই ও স্পাইন মজবুত' },
  { itemKey: 'dieline_accuracy', labelEn: 'Packaging Dieline & Fit Accurate', labelBn: 'প্যাকেজিং ডাইলাইন সঠিক' },
  { itemKey: 'page_sequence', labelEn: 'Page Sequence & Order Verified', labelBn: 'পৃষ্ঠার ক্রম সঠিক' },
  { itemKey: 'page_count', labelEn: 'Total Page Count Verified', labelBn: 'মোট পৃষ্ঠা সংখ্যা সঠিক' },
  { itemKey: 'quantity_accuracy', labelEn: 'Accepted Output Quantity Counted', labelBn: 'সঠিক পরিমাণ গণনাকৃত' },
  { itemKey: 'packaging_quality', labelEn: 'Carton / Bundle Packaging Protected', labelBn: 'নিরাপদ প্যাকেজিং সম্পন্ন' },
];

export interface QualityReleaseGateInput {
  finalizedQcRecords: Array<{
    result: QcResult;
    inspectionType: string;
    acceptedQuantity: number;
  }>;
  openCriticalDefectsCount: number;
  openReworkCount: number;
  isOnHold: boolean;
  requiresArtwork: boolean;
  artworkReady: boolean;
  quantityTarget: number;
  quantityCompleted: number;
  quantityPackaged: number;
}

export interface QualityReleaseGateResult {
  qcGateCleared: boolean;
  completionGateCleared: boolean;
  blockers: Array<{ code: string; messageEn: string; messageBn: string }>;
}

export function evaluateQualityAndCompletionGate(
  input: QualityReleaseGateInput,
): QualityReleaseGateResult {
  const blockers: Array<{ code: string; messageEn: string; messageBn: string }> = [];

  if (input.isOnHold) {
    blockers.push({
      code: 'JOB_ON_HOLD',
      messageEn: 'Job is currently on hold.',
      messageBn: 'জব বর্তমানে স্থগিত রয়েছে।',
    });
  }

  if (input.requiresArtwork && !input.artworkReady) {
    blockers.push({
      code: 'ARTWORK_GATE_INVALIDATED',
      messageEn: 'Approved artwork contract is no longer valid for production.',
      messageBn: 'অনুমোদিত আর্টওয়ার্ক চুক্তি আর বৈধ নয়।',
    });
  }

  const passedQc = input.finalizedQcRecords.filter(
    (r) =>
      (r.result === 'passed' || r.result === 'conditional_pass') &&
      (r.inspectionType === 'final_quality' ||
        r.inspectionType === 'rework' ||
        r.inspectionType === 'batch'),
  );
  if (passedQc.length === 0) {
    blockers.push({
      code: 'FINAL_QC_PASS_REQUIRED',
      messageEn: 'A finalized passing Quality Control inspection is required before completion.',
      messageBn: 'সমাপ্তির আগে অনুমোদিত চূড়ান্ত মান যাচাই (QC) সম্পন্ন করা বাধ্যতামূলক।',
    });
  }

  if (input.openCriticalDefectsCount > 0) {
    blockers.push({
      code: 'OPEN_CRITICAL_DEFECTS',
      messageEn: `${input.openCriticalDefectsCount} open critical quality defect(s) must be resolved.`,
      messageBn: `${input.openCriticalDefectsCount}টি অমীমাংসিত গুরুতর মান-ত্রুটি সমাধান করতে হবে।`,
    });
  }

  if (input.openReworkCount > 0) {
    blockers.push({
      code: 'OPEN_REWORK_TASKS',
      messageEn: `${input.openReworkCount} active rework record(s) must be completed before handover.`,
      messageBn: `${input.openReworkCount}টি চলমান রিওয়ার্ক কাজ সম্পন্ন করতে হবে।`,
    });
  }

  const qcGateCleared = blockers.length === 0;

  if (input.quantityCompleted <= 0) {
    blockers.push({
      code: 'ZERO_COMPLETED_QUANTITY',
      messageEn: 'Completed accepted output quantity must be greater than zero.',
      messageBn: 'সমাপ্ত গৃহীত পরিমাণ শূন্যের চেয়ে বেশি হতে হবে।',
    });
  }

  if (input.quantityPackaged < input.quantityCompleted || input.quantityPackaged <= 0) {
    blockers.push({
      code: 'PACKAGING_INCOMPLETE',
      messageEn: 'Packaging preparation must cover the completed accepted units before dispatch handover.',
      messageBn: 'হ্যান্ডওভারের আগে সকল সমাপ্ত ইউনিটের প্যাকেজিং সম্পন্ন করতে হবে।',
    });
  }

  return {
    qcGateCleared,
    completionGateCleared: blockers.length === 0,
    blockers,
  };
}
