import type { OrderStatusKey } from '../orders/orders.workflow.js';
import { PRODUCTION_STAGES, type ProductionStageKey } from './production.types.js';

export const STAGE_INDEX: Record<ProductionStageKey, number> = {
  pre_press: 0,
  design_approval: 1,
  plate_setup: 2,
  printing: 3,
  cutting: 4,
  lamination: 5,
  binding_finishing: 6,
  quality_check: 7,
  packaging: 8,
  ready_for_dispatch: 9,
};

export const ALLOWED_PRODUCTION_STAGE_TRANSITIONS: Record<
  ProductionStageKey,
  readonly ProductionStageKey[]
> = {
  pre_press: ['design_approval', 'plate_setup', 'printing', 'quality_check'],
  design_approval: ['pre_press', 'plate_setup', 'printing'],
  plate_setup: ['pre_press', 'printing', 'quality_check'],
  printing: ['cutting', 'lamination', 'binding_finishing', 'quality_check', 'pre_press'],
  cutting: ['lamination', 'binding_finishing', 'quality_check', 'packaging', 'printing'],
  lamination: ['cutting', 'binding_finishing', 'quality_check', 'packaging', 'printing'],
  binding_finishing: ['cutting', 'quality_check', 'packaging', 'printing'],
  quality_check: [
    'packaging',
    'ready_for_dispatch',
    'pre_press',
    'plate_setup',
    'printing',
    'cutting',
    'lamination',
    'binding_finishing',
  ],
  packaging: ['ready_for_dispatch', 'quality_check'],
  ready_for_dispatch: ['packaging', 'quality_check'],
};

export const STAGE_LABELS: Record<
  ProductionStageKey,
  { en: string; bn: string; customerEn: string; customerBn: string }
> = {
  pre_press: {
    en: 'Pre-Press Preparation',
    bn: 'প্রি-প্রেস প্রস্তুতি',
    customerEn: 'Pre-Press Preparation',
    customerBn: 'প্রি-প্রেস প্রস্তুতি',
  },
  design_approval: {
    en: 'Design Verification',
    bn: 'ডিজাইন যাচাই',
    customerEn: 'Design Verification',
    customerBn: 'ডিজাইন যাচাই',
  },
  plate_setup: {
    en: 'Plate & Press Setup',
    bn: 'প্লেট ও প্রেস সেটআপ',
    customerEn: 'Press Setup',
    customerBn: 'প্রেস সেটআপ',
  },
  printing: {
    en: 'Printing In Progress',
    bn: 'প্রিন্টিং চলমান',
    customerEn: 'Printing',
    customerBn: 'প্রিন্টিং চলছে',
  },
  cutting: {
    en: 'Cutting & Trimming',
    bn: 'কাটিং ও ট্রিমিং',
    customerEn: 'Cutting & Finishing',
    customerBn: 'কাটিং ও ফিনিশিং',
  },
  lamination: {
    en: 'Lamination & Coating',
    bn: 'ল্যামিনেশন ও কোটিং',
    customerEn: 'Lamination & Coating',
    customerBn: 'ল্যামিনেশন ও কোটিং',
  },
  binding_finishing: {
    en: 'Binding & Finishing',
    bn: 'বাঁধাই ও ফিনিশিং',
    customerEn: 'Binding & Finishing',
    customerBn: 'বাঁধাই ও ফিনিশিং',
  },
  quality_check: {
    en: 'Quality Control Inspection',
    bn: 'মান যাচাই (QC)',
    customerEn: 'Quality Inspection',
    customerBn: 'মান যাচাই চলছে',
  },
  packaging: {
    en: 'Packaging Preparation',
    bn: 'প্যাকেজিং প্রস্তুতি',
    customerEn: 'Packaging',
    customerBn: 'প্যাকেজিং চলছে',
  },
  ready_for_dispatch: {
    en: 'Ready for Dispatch Handover',
    bn: 'ডিসপ্যাচ হ্যান্ডওভারের জন্য প্রস্তুত',
    customerEn: 'Ready for Delivery',
    customerBn: 'ডেলিভারির জন্য প্রস্তুত',
  },
};

export interface StageTransitionCheckInput {
  fromStage: ProductionStageKey;
  toStage: ProductionStageKey;
  isOnHold: boolean;
  requiresArtwork: boolean;
  artworkReady: boolean;
  hasPassedFinalQc: boolean;
  hasOpenCriticalDefects: boolean;
  hasOpenMandatoryRework: boolean;
  pendingMandatoryTasksInStage: number;
  forceOverride?: boolean;
  reason?: string | null;
}

export interface StageTransitionVerdict {
  allowed: boolean;
  code: string;
  messageEn: string;
  messageBn: string;
  isReworkRegression: boolean;
}

export function validateProductionStageTransition(
  input: StageTransitionCheckInput,
): StageTransitionVerdict {
  if (input.fromStage === input.toStage) {
    return {
      allowed: false,
      code: 'SAME_PRODUCTION_STAGE',
      messageEn: 'Job card is already in the selected production stage.',
      messageBn: 'জব কার্ডটি ইতিমধ্যে নির্বাচিত প্রোডাকশন ধাপে রয়েছে।',
      isReworkRegression: false,
    };
  }

  if (input.isOnHold) {
    return {
      allowed: false,
      code: 'JOB_CARD_ON_HOLD',
      messageEn: 'Cannot move stages while the job is on hold. Resume the hold first.',
      messageBn: 'জব স্থগিত (On Hold) থাকা অবস্থায় ধাপ পরিবর্তন করা যাবে না।',
      isReworkRegression: false,
    };
  }

  const allowedTargets = ALLOWED_PRODUCTION_STAGE_TRANSITIONS[input.fromStage] ?? [];
  if (!allowedTargets.includes(input.toStage) && !input.forceOverride) {
    return {
      allowed: false,
      code: 'INVALID_PRODUCTION_STAGE_TRANSITION',
      messageEn: `Direct transition from "${input.fromStage}" to "${input.toStage}" is not permitted.`,
      messageBn: `"${input.fromStage}" থেকে সরাসরি "${input.toStage}" ধাপে যাওয়া অনুমোদিত নয়।`,
      isReworkRegression: false,
    };
  }

  const fromIdx = STAGE_INDEX[input.fromStage];
  const toIdx = STAGE_INDEX[input.toStage];
  const isReworkRegression = toIdx < fromIdx;

  // Artwork Production Release Gate before moving past design_approval into plate_setup/printing/etc.
  if (
    toIdx >= STAGE_INDEX.plate_setup &&
    input.requiresArtwork &&
    !input.artworkReady
  ) {
    return {
      allowed: false,
      code: 'ARTWORK_GATE_REQUIRED',
      messageEn:
        'Approved artwork and verified production files are required before entering press setup or printing.',
      messageBn: 'প্লেট সেটআপ বা প্রিন্টিংয়ের আগে অনুমোদিত আর্টওয়ার্ক ও প্রোডাকশন ফাইল প্রয়োজন।',
      isReworkRegression,
    };
  }

  if (
    !isReworkRegression &&
    input.pendingMandatoryTasksInStage > 0 &&
    !input.forceOverride
  ) {
    return {
      allowed: false,
      code: 'PENDING_STAGE_TASKS',
      messageEn: `Complete or resolve all ${input.pendingMandatoryTasksInStage} mandatory task(s) in "${input.fromStage}" before advancing.`,
      messageBn: `পরবর্তী ধাপে যাওয়ার আগে "${input.fromStage}" ধাপের বাধ্যতামূলক কাজগুলো সম্পন্ন করুন।`,
      isReworkRegression,
    };
  }

  // Quality Release Gate: cannot enter packaging or ready_for_dispatch without cleared QC
  if (toIdx >= STAGE_INDEX.packaging) {
    if (!input.hasPassedFinalQc) {
      return {
        allowed: false,
        code: 'QUALITY_GATE_REQUIRED',
        messageEn: 'Quality Control inspection must be finalized and passed before packaging or completion.',
        messageBn: 'প্যাকেজিং বা সমাপ্তির আগে চূড়ান্ত মান যাচাই (QC) অনুমোদন প্রয়োজন।',
        isReworkRegression,
      };
    }
    if (input.hasOpenCriticalDefects || input.hasOpenMandatoryRework) {
      return {
        allowed: false,
        code: 'OPEN_DEFECTS_OR_REWORK_BLOCKING',
        messageEn: 'Resolve all open rework tasks and critical defects before packaging or dispatch handover.',
        messageBn: 'প্যাকেজিং বা হ্যান্ডওভারের আগে চলমান রিওয়ার্ক এবং গুরুতর ত্রুটি সমাধান করতে হবে।',
        isReworkRegression,
      };
    }
  }

  if (isReworkRegression && (!input.reason || input.reason.trim().length < 5)) {
    return {
      allowed: false,
      code: 'REGRESSION_REASON_REQUIRED',
      messageEn: 'Moving backward to an earlier production stage requires a documented reason.',
      messageBn: 'পূর্ববর্তী প্রোডাকশন ধাপে ফিরিয়ে নিতে হলে কারণ উল্লেখ করা বাধ্যতামূলক।',
      isReworkRegression,
    };
  }

  return {
    allowed: true,
    code: 'ALLOWED',
    messageEn: 'Stage transition allowed.',
    messageBn: 'ধাপ পরিবর্তন অনুমোদিত।',
    isReworkRegression,
  };
}

export function mapProductionStageToOrderStatus(
  stageKey: ProductionStageKey,
  isJobOnHold: boolean,
  hasCompletedHandover: boolean,
): OrderStatusKey | null {
  if (isJobOnHold) return 'on_hold';
  if (hasCompletedHandover || stageKey === 'ready_for_dispatch') {
    return 'ready_for_delivery';
  }
  switch (stageKey) {
    case 'pre_press':
    case 'design_approval':
    case 'plate_setup':
      return 'production_queued';
    case 'printing':
      return 'printing';
    case 'cutting':
    case 'lamination':
    case 'binding_finishing':
      return 'finishing';
    case 'quality_check':
    case 'packaging':
      return 'quality_check';
    default:
      return null;
  }
}

export function computeOverallProductionProgressPercent(
  stageKey: ProductionStageKey,
  status: string,
): number {
  if (status === 'completed') return 100;
  if (status === 'cancelled' || status === 'draft_plan') return 0;
  const idx = STAGE_INDEX[stageKey] ?? 0;
  return Math.min(95, Math.max(5, Math.round(((idx + 1) / PRODUCTION_STAGES.length) * 100)));
}
