import type { ArtworkStageKey, ArtworkWorkflowType } from './artwork.types.js';

export interface ArtworkStageDefinition {
  stageKey: ArtworkStageKey;
  nameEn: string;
  nameBn: string;
  customerLabelEn: string;
  customerLabelBn: string;
  sortOrder: number;
}

export const ARTWORK_STAGE_DEFINITIONS: Record<ArtworkStageKey, ArtworkStageDefinition> = {
  customer_upload: {
    stageKey: 'customer_upload',
    nameEn: 'Customer Upload',
    nameBn: 'কাস্টমার আপলোড',
    customerLabelEn: 'Awaiting Artwork / Design Brief',
    customerLabelBn: 'আর্টওয়ার্ক / ডিজাইন তথ্যের অপেক্ষায়',
    sortOrder: 1,
  },
  designer_review: {
    stageKey: 'designer_review',
    nameEn: 'Designer Review',
    nameBn: 'ডিজাইনার পর্যালোচনা',
    customerLabelEn: 'In Prepress & Designer Review',
    customerLabelBn: 'প্রি-প্রেস ও ডিজাইনার পর্যালোচনাধীন',
    sortOrder: 2,
  },
  design_revision: {
    stageKey: 'design_revision',
    nameEn: 'Design Revision',
    nameBn: 'ডিজাইন সংশোধন',
    customerLabelEn: 'Revision / Preparation in Progress',
    customerLabelBn: 'সংশোধন / ডিজাইন প্রস্তুতি চলছে',
    sortOrder: 3,
  },
  customer_preview: {
    stageKey: 'customer_preview',
    nameEn: 'Customer Preview',
    nameBn: 'কাস্টমার প্রিভিউ',
    customerLabelEn: 'Proof Ready for Your Review',
    customerLabelBn: 'আপনার পর্যালোচনার জন্য প্রুফ প্রস্তুত',
    sortOrder: 4,
  },
  customer_approval: {
    stageKey: 'customer_approval',
    nameEn: 'Customer Approval',
    nameBn: 'কাস্টমার অনুমোদন',
    customerLabelEn: 'Customer Approved — Preparing Print Master',
    customerLabelBn: 'কাস্টমার অনুমোদিত — প্রিন্ট ফাইল প্রস্তুত হচ্ছে',
    sortOrder: 5,
  },
  production_approval: {
    stageKey: 'production_approval',
    nameEn: 'Production Approval',
    nameBn: 'প্রোডাকশন অনুমোদন',
    customerLabelEn: 'Print-Ready & Approved for Production',
    customerLabelBn: 'প্রোডাকশনের জন্য চূড়ান্ত অনুমোদিত',
    sortOrder: 6,
  },
};

export const ALLOWED_ARTWORK_STAGE_TRANSITIONS: Record<
  ArtworkStageKey,
  readonly ArtworkStageKey[]
> = {
  customer_upload: ['designer_review', 'design_revision', 'customer_preview'],
  designer_review: ['design_revision', 'customer_preview', 'customer_upload'],
  design_revision: ['designer_review', 'customer_preview', 'customer_upload'],
  customer_preview: ['customer_approval', 'design_revision', 'designer_review'],
  customer_approval: ['production_approval', 'design_revision', 'designer_review'],
  production_approval: ['design_revision', 'designer_review'],
};

export function determineInitialArtworkStage(workflowType: ArtworkWorkflowType): ArtworkStageKey {
  switch (workflowType) {
    case 'design_service':
    case 'artwork_modification':
      // Professional design requests start in customer_upload / brief intake or designer review once brief is filed
      return 'customer_upload';
    case 'artwork_reuse':
      return 'designer_review';
    case 'customer_upload':
    default:
      return 'customer_upload';
  }
}

export interface ArtworkTransitionCheckInput {
  fromStage: ArtworkStageKey;
  toStage: ArtworkStageKey;
  hasActiveFiles: boolean;
  hasPrepressPass: boolean;
  hasActiveProof: boolean;
  hasValidCustomerApproval: boolean;
  hasProductionPackage: boolean;
  hasOpenRevisions: boolean;
  isOnHold: boolean;
  reason?: string | null;
}

export interface ArtworkTransitionVerdict {
  allowed: boolean;
  code: string;
  messageEn: string;
  messageBn: string;
}

export function validateArtworkStageTransition(
  input: ArtworkTransitionCheckInput,
): ArtworkTransitionVerdict {
  if (input.fromStage === input.toStage) {
    return {
      allowed: false,
      code: 'SAME_ARTWORK_STAGE',
      messageEn: 'Artwork request is already at the selected stage.',
      messageBn: 'আর্টওয়ার্কটি ইতিমধ্যে এই ধাপে রয়েছে।',
    };
  }

  const allowedTargets = ALLOWED_ARTWORK_STAGE_TRANSITIONS[input.fromStage] ?? [];
  if (!allowedTargets.includes(input.toStage)) {
    return {
      allowed: false,
      code: 'INVALID_ARTWORK_STAGE_TRANSITION',
      messageEn: `Artwork cannot transition directly from "${input.fromStage}" to "${input.toStage}".`,
      messageBn: `আর্টওয়ার্ক সরাসরি "${input.fromStage}" থেকে "${input.toStage}" ধাপে নেওয়া যাবে না।`,
    };
  }

  if (input.isOnHold && input.toStage === 'production_approval') {
    return {
      allowed: false,
      code: 'ARTWORK_ON_HOLD',
      messageEn: 'Artwork on hold cannot be released to production until hold is cleared.',
      messageBn: 'স্থগিত থাকা আর্টওয়ার্ক হোল্ড অপসারণ না হওয়া পর্যন্ত প্রোডাকশনে পাঠানো যাবে না।',
    };
  }

  if (input.toStage === 'customer_preview' && !input.hasActiveProof) {
    return {
      allowed: false,
      code: 'PROOF_REQUIRED_FOR_PREVIEW',
      messageEn: 'A customer-visible proof version must be submitted before entering Customer Preview.',
      messageBn: 'কাস্টমার প্রিভিউতে পাঠানোর আগে অনুমোদনের জন্য প্রুফ জমা দিতে হবে।',
    };
  }

  if (input.toStage === 'customer_approval') {
    if (!input.hasValidCustomerApproval) {
      return {
        allowed: false,
        code: 'CUSTOMER_APPROVAL_REQUIRED',
        messageEn: 'Explicit customer approval (or authorized channel confirmation) is required.',
        messageBn: 'গ্রাহকের সুস্পষ্ট অনুমোদন ছাড়া এই ধাপে যাওয়া যাবে না।',
      };
    }
  }

  if (input.toStage === 'production_approval') {
    if (!input.hasActiveFiles) {
      return {
        allowed: false,
        code: 'ARTWORK_FILES_MISSING',
        messageEn: 'Artwork files are required before production approval.',
        messageBn: 'প্রোডাকশন অনুমোদনের আগে আর্টওয়ার্ক ফাইল প্রয়োজন।',
      };
    }
    if (!input.hasPrepressPass) {
      return {
        allowed: false,
        code: 'PREPRESS_REVIEW_REQUIRED',
        messageEn: 'Prepress verification checklist must pass before production approval.',
        messageBn: 'প্রোডাকশন অনুমোদনের আগে প্রি-প্রেস যাচাই সম্পন্ন করতে হবে।',
      };
    }
    if (!input.hasValidCustomerApproval) {
      return {
        allowed: false,
        code: 'CUSTOMER_APPROVAL_REQUIRED',
        messageEn: 'Valid customer approval matching the current version is mandatory before production approval.',
        messageBn: 'প্রোডাকশনে পাঠানোর আগে বর্তমান সংস্করণের ওপর কাস্টমারের বৈধ অনুমোদন আবশ্যক।',
      };
    }
    if (input.hasOpenRevisions) {
      return {
        allowed: false,
        code: 'OPEN_REVISION_BLOCKS_PRODUCTION',
        messageEn: 'Unresolved revision requests exist and block production approval.',
        messageBn: 'অমীমাংসিত রিভিশন অনুরোধ থাকায় প্রোডাকশন অনুমোদন করা যাবে না।',
      };
    }
    if (!input.hasProductionPackage) {
      return {
        allowed: false,
        code: 'PRODUCTION_FILES_REQUIRED',
        messageEn: 'Final print-ready production package files must be attached before production release.',
        messageBn: 'প্রোডাকশন রিলিজের আগে চূড়ান্ত প্রিন্ট-রেডি প্রোডাকশন ফাইল সংযুক্ত করতে হবে।',
      };
    }
  }

  if (
    input.fromStage === 'production_approval' &&
    (!input.reason || input.reason.trim().length < 5)
  ) {
    return {
      allowed: false,
      code: 'CHANGE_CONTROL_REASON_REQUIRED',
      messageEn: 'Reopening production-approved artwork requires a documented change-control reason.',
      messageBn: 'প্রোডাকশন অনুমোদিত আর্টওয়ার্ক পুনরায় পরিবর্তন করতে স্পষ্ট কারণ উল্লেখ করা আবশ্যক।',
    };
  }

  return {
    allowed: true,
    code: 'ALLOWED',
    messageEn: 'Stage transition allowed.',
    messageBn: 'ধাপ পরিবর্তন অনুমোদিত।',
  };
}

export function deriveOrderArtworkContractFromRequests(
  stages: { stageKey: ArtworkStageKey; isProductionReady: boolean }[],
): string {
  if (stages.length === 0) return 'not_required';
  if (stages.every((s) => s.stageKey === 'production_approval' && s.isProductionReady)) {
    return 'production_ready';
  }
  if (
    stages.every(
      (s) => s.stageKey === 'customer_approval' || s.stageKey === 'production_approval',
    )
  ) {
    return 'approved';
  }
  if (stages.some((s) => s.stageKey === 'customer_preview')) {
    return 'awaiting_approval';
  }
  if (stages.some((s) => s.stageKey === 'design_revision')) {
    return 'revision_required';
  }
  if (stages.some((s) => s.stageKey === 'designer_review')) {
    return 'in_review';
  }
  return 'pending_upload';
}
