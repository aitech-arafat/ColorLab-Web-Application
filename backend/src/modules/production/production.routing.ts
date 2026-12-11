import type { ProductionStageKey, ProductionTaskStatus } from './production.types.js';

export interface RoutingOperationBlueprint {
  operationType: string;
  stageKey: ProductionStageKey;
  nameEn: string;
  nameBn: string;
  sequenceOrder: number;
  isMandatory: boolean;
  isParallelAllowed: boolean;
  dependsOnPrevious: boolean;
  completionRequirements: string;
}

export interface RoutingTemplateInput {
  printingTechnology?: string | null;
  categorySlug?: string | null;
  productNameEn: string;
  finishingOptionCodes: string[];
  requiresArtwork: boolean;
  isOutsourced?: boolean;
  dbTemplateOperations?: Array<{
    operationType: string;
    stageKey: ProductionStageKey;
    nameEn: string;
    nameBn?: string;
    conditionalOnFinishing?: string;
    mandatory?: boolean;
  }> | null;
}

const FINISHING_OPERATION_CATALOG: Record<
  string,
  {
    operationType: string;
    stageKey: ProductionStageKey;
    nameEn: string;
    nameBn: string;
    completionRequirements: string;
  }
> = {
  lamination: {
    operationType: 'lamination',
    stageKey: 'lamination',
    nameEn: 'Lamination / Protective Coating',
    nameBn: 'ল্যামিনেশন ও প্রোটেক্টিভ কোটিং',
    completionRequirements: 'Verify uniform film adhesion without bubbles or edge peeling.',
  },
  spot_uv: {
    operationType: 'uv_coating',
    stageKey: 'lamination',
    nameEn: 'Spot UV / UV Coating',
    nameBn: 'স্পট ইউভি ও কোটিং',
    completionRequirements: 'Verify UV registration alignment and curing gloss.',
  },
  foiling: {
    operationType: 'foiling',
    stageKey: 'binding_finishing',
    nameEn: 'Hot Foil Stamping',
    nameBn: 'হট ফয়েল স্ট্যাম্পিং',
    completionRequirements: 'Verify foil transfer sharpness and registration.',
  },
  embossing: {
    operationType: 'embossing',
    stageKey: 'binding_finishing',
    nameEn: 'Embossing / Debossing',
    nameBn: 'এমবসিং ও ডিবসিং',
    completionRequirements: 'Verify clean impression depth without paper cracking.',
  },
  die_cutting: {
    operationType: 'die_cutting',
    stageKey: 'cutting',
    nameEn: 'Die Cutting & Creasing',
    nameBn: 'ডাই-কাটিং ও ক্রিজিং',
    completionRequirements: 'Verify exact dieline registration and fold crease quality.',
  },
  binding: {
    operationType: 'binding',
    stageKey: 'binding_finishing',
    nameEn: 'Book Binding & Spine Finishing',
    nameBn: 'বই বাঁধাই ও স্পাইন ফিনিশিং',
    completionRequirements: 'Verify spine strength, page sequence, and trim alignment.',
  },
  folding: {
    operationType: 'folding',
    stageKey: 'binding_finishing',
    nameEn: 'Folding & Creasing',
    nameBn: 'ফোল্ডিং ও ক্রিজিং',
    completionRequirements: 'Verify fold registration and clean edges.',
  },
  numbering_perforation: {
    operationType: 'numbering_perforation',
    stageKey: 'binding_finishing',
    nameEn: 'Sequential Numbering / Perforation',
    nameBn: 'নাম্বারিং ও পারফোরেশন',
    completionRequirements: 'Verify continuous sequence numbering without skipped numbers.',
  },
  eyelets: {
    operationType: 'eyelets',
    stageKey: 'cutting',
    nameEn: 'Banner Hemming & Eyelets',
    nameBn: 'ব্যানার হেমিং ও আইলেট',
    completionRequirements: 'Verify eyelet spacing, perimeter welding, and tension finish.',
  },
};

export function inferRoutingProfileKey(input: {
  printingTechnology?: string | null;
  categorySlug?: string | null;
  productNameEn: string;
}): 'TPL-LARGE-FORMAT' | 'TPL-DIGITAL-PRINT' | 'TPL-PUBLICATION-BOOK' | 'TPL-PACKAGING-BOX' | 'TPL-BUSINESS-CARD' {
  const slug = (input.categorySlug ?? '').toLowerCase();
  const name = input.productNameEn.toLowerCase();
  const tech = (input.printingTechnology ?? '').toLowerCase();

  if (
    tech === 'large_format' ||
    tech === 'area_based' ||
    slug.includes('large') ||
    slug.includes('banner') ||
    slug.includes('sign') ||
    name.includes('banner') ||
    name.includes('pvc') ||
    name.includes('sticker')
  ) {
    return 'TPL-LARGE-FORMAT';
  }
  if (
    slug.includes('book') ||
    slug.includes('publication') ||
    slug.includes('magazine') ||
    slug.includes('catalog') ||
    name.includes('book') ||
    name.includes('magazine')
  ) {
    return 'TPL-PUBLICATION-BOOK';
  }
  if (
    slug.includes('packag') ||
    slug.includes('box') ||
    slug.includes('bag') ||
    slug.includes('label') ||
    name.includes('box') ||
    name.includes('shopping bag')
  ) {
    return 'TPL-PACKAGING-BOX';
  }
  if (tech === 'digital') {
    return 'TPL-DIGITAL-PRINT';
  }
  return 'TPL-BUSINESS-CARD';
}

export function buildProductionRoutingOperations(
  input: RoutingTemplateInput,
): RoutingOperationBlueprint[] {
  const finishingLower = input.finishingOptionCodes.map((c) => c.toLowerCase());
  const ops: RoutingOperationBlueprint[] = [];
  const seenTypes = new Set<string>();

  const pushOp = (op: Omit<RoutingOperationBlueprint, 'sequenceOrder'>) => {
    if (seenTypes.has(op.operationType)) return;
    seenTypes.add(op.operationType);
    ops.push({ ...op, sequenceOrder: ops.length + 1 });
  };

  if (input.requiresArtwork) {
    pushOp({
      operationType: 'artwork_verification',
      stageKey: 'design_approval',
      nameEn: 'Approved Artwork & Prepress File Verification',
      nameBn: 'অনুমোদিত আর্টওয়ার্ক ও প্রি-প্রেস ফাইল যাচাই',
      isMandatory: true,
      isParallelAllowed: false,
      dependsOnPrevious: false,
      completionRequirements: 'Confirm approved artwork version checksum matches active production package.',
    });
  }

  if (input.dbTemplateOperations && input.dbTemplateOperations.length > 0) {
    for (const tplOp of input.dbTemplateOperations) {
      if (tplOp.conditionalOnFinishing) {
        const cond = tplOp.conditionalOnFinishing.toLowerCase();
        const hasMatch = finishingLower.some((f) => f.includes(cond));
        if (!hasMatch) continue;
      }
      pushOp({
        operationType: tplOp.operationType,
        stageKey: tplOp.stageKey,
        nameEn: tplOp.nameEn,
        nameBn: tplOp.nameBn || tplOp.nameEn,
        isMandatory: tplOp.mandatory ?? true,
        isParallelAllowed: false,
        dependsOnPrevious: ops.length > 0,
        completionRequirements: `Complete ${tplOp.nameEn} matching job card specifications.`,
      });
    }
  } else {
    const tech = (input.printingTechnology ?? 'offset').toLowerCase();
    pushOp({
      operationType: 'paper_preparation',
      stageKey: 'pre_press',
      nameEn: tech === 'large_format' ? 'Media Roll & RIP Setup' : 'Paper & Sheet Preparation',
      nameBn: tech === 'large_format' ? 'মিডিয়া রোল ও রিপ সেটআপ' : 'কাগজ ও শিট প্রস্তুতি',
      isMandatory: true,
      isParallelAllowed: false,
      dependsOnPrevious: ops.length > 0,
      completionRequirements: 'Verify substrate GSM, sheet/roll size, and prepress imposition.',
    });

    if (tech === 'offset') {
      pushOp({
        operationType: 'plate_preparation',
        stageKey: 'plate_setup',
        nameEn: 'CTP Plate & Press Setup',
        nameBn: 'সিটিপি প্লেট ও প্রেস সেটআপ',
        isMandatory: true,
        isParallelAllowed: false,
        dependsOnPrevious: true,
        completionRequirements: 'Verify CMYK/spot plates burned cleanly and press ink density calibrated.',
      });
    }

    pushOp({
      operationType:
        tech === 'large_format'
          ? 'large_format_printing'
          : tech === 'digital'
            ? 'digital_printing'
            : 'offset_printing',
      stageKey: 'printing',
      nameEn: 'Press Printing Execution',
      nameBn: 'প্রিন্টিং সম্পাদন',
      isMandatory: true,
      isParallelAllowed: false,
      dependsOnPrevious: true,
      completionRequirements: 'Record processed, accepted, and wasted quantities matching press sheets.',
    });

    pushOp({
      operationType: 'cutting',
      stageKey: 'cutting',
      nameEn: 'Cutting & Precision Trimming',
      nameBn: 'কাটিং ও নিখুঁত ট্রিমিং',
      isMandatory: true,
      isParallelAllowed: false,
      dependsOnPrevious: true,
      completionRequirements: 'Verify finished trim dimensions match job card.',
    });

    pushOp({
      operationType: 'quality_inspection',
      stageKey: 'quality_check',
      nameEn: 'Final Quality Inspection',
      nameBn: 'চূড়ান্ত মান যাচাই (QC)',
      isMandatory: true,
      isParallelAllowed: false,
      dependsOnPrevious: true,
      completionRequirements: 'Finalize QC checklist and clear Quality Release Gate.',
    });

    pushOp({
      operationType: 'packaging',
      stageKey: 'packaging',
      nameEn: 'Packaging & Dispatch Preparation',
      nameBn: 'প্যাকেজিং ও ডিসপ্যাচ প্রস্তুতি',
      isMandatory: true,
      isParallelAllowed: false,
      dependsOnPrevious: true,
      completionRequirements: 'Pack verified units, generate package code, and confirm handover readiness.',
    });
  }

  // Ensure any explicit finishing options requested on the order are inserted before quality_inspection
  for (const code of finishingLower) {
    const matchedKey = Object.keys(FINISHING_OPERATION_CATALOG).find((k) => code.includes(k));
    if (!matchedKey) continue;
    const catOp = FINISHING_OPERATION_CATALOG[matchedKey];
    if (seenTypes.has(catOp.operationType)) continue;
    seenTypes.add(catOp.operationType);
    const qcIndex = ops.findIndex((o) => o.stageKey === 'quality_check');
    const insertAt = qcIndex >= 0 ? qcIndex : ops.length;
    ops.splice(insertAt, 0, {
      ...catOp,
      sequenceOrder: insertAt + 1,
      isMandatory: true,
      isParallelAllowed: false,
      dependsOnPrevious: insertAt > 0,
    });
  }

  // Re-number sequences cleanly
  return ops.map((op, idx) => ({
    ...op,
    sequenceOrder: idx + 1,
    dependsOnPrevious: idx > 0,
  }));
}

export const ALLOWED_TASK_STATUS_TRANSITIONS: Record<
  ProductionTaskStatus,
  readonly ProductionTaskStatus[]
> = {
  pending: ['ready', 'in_progress', 'blocked', 'on_hold', 'cancelled'],
  ready: ['in_progress', 'blocked', 'on_hold', 'cancelled'],
  in_progress: ['paused', 'completed', 'exception', 'on_hold', 'blocked', 'cancelled'],
  paused: ['in_progress', 'completed', 'exception', 'on_hold', 'cancelled'],
  blocked: ['ready', 'in_progress', 'on_hold', 'cancelled'],
  on_hold: ['ready', 'in_progress', 'paused', 'cancelled'],
  exception: ['in_progress', 'paused', 'completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

export function validateTaskAction(params: {
  currentStatus: ProductionTaskStatus;
  action: 'start' | 'pause' | 'resume' | 'log_progress' | 'complete' | 'flag_exception' | 'cancel';
  jobIsOnHold: boolean;
  dependencyStatus: ProductionTaskStatus | null;
  isParallelAllowed: boolean;
}): { allowed: boolean; targetStatus: ProductionTaskStatus; code: string; messageEn: string } {
  if (params.jobIsOnHold && params.action !== 'cancel') {
    return {
      allowed: false,
      targetStatus: params.currentStatus,
      code: 'JOB_ON_HOLD',
      messageEn: 'Cannot execute tasks while the parent job card is on hold.',
    };
  }

  if (params.currentStatus === 'completed' || params.currentStatus === 'cancelled') {
    return {
      allowed: false,
      targetStatus: params.currentStatus,
      code: 'TASK_ALREADY_TERMINAL',
      messageEn: `Task is already ${params.currentStatus} and cannot be modified.`,
    };
  }

  if (
    (params.action === 'start' || params.action === 'complete') &&
    !params.isParallelAllowed &&
    params.dependencyStatus &&
    params.dependencyStatus !== 'completed' &&
    params.dependencyStatus !== 'cancelled'
  ) {
    return {
      allowed: false,
      targetStatus: params.currentStatus,
      code: 'TASK_DEPENDENCY_INCOMPLETE',
      messageEn: `Prerequisite task must be completed before starting or completing this operation (currently ${params.dependencyStatus}).`,
    };
  }

  const targetByAction: Record<typeof params.action, ProductionTaskStatus> = {
    start: 'in_progress',
    pause: 'paused',
    resume: 'in_progress',
    log_progress: params.currentStatus === 'pending' || params.currentStatus === 'ready' ? 'in_progress' : params.currentStatus,
    complete: 'completed',
    flag_exception: 'exception',
    cancel: 'cancelled',
  };

  const targetStatus = targetByAction[params.action];
  if (
    targetStatus !== params.currentStatus &&
    !ALLOWED_TASK_STATUS_TRANSITIONS[params.currentStatus].includes(targetStatus)
  ) {
    return {
      allowed: false,
      targetStatus,
      code: 'INVALID_TASK_ACTION',
      messageEn: `Cannot perform "${params.action}" when task is "${params.currentStatus}".`,
    };
  }

  return {
    allowed: true,
    targetStatus,
    code: 'ALLOWED',
    messageEn: 'Task action permitted.',
  };
}
