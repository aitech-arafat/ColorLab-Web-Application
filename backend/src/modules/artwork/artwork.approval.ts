import type { ApprovalChannel, ArtworkVersionStatus } from './artwork.types.js';

export const APPROVAL_STATEMENT_VERSION = 'v1.0';

export const CUSTOMER_APPROVAL_TERMS = {
  version: APPROVAL_STATEMENT_VERSION,
  titleEn: 'Artwork Proof Approval Confirmation',
  titleBn: 'আর্টওয়ার্ক প্রুফ অনুমোদনের নিশ্চয়তা',
  statementEn:
    'I confirm that I have carefully reviewed the displayed proof version, including all text spelling, phone numbers, addresses, logos, layout alignment, trim/size specifications, and image placement. I understand that backlit RGB screen displays may differ slightly from physical CMYK/offset printed output on paper stocks.',
  statementBn:
    'আমি নিশ্চিত করছি যে প্রদর্শিত প্রুফ সংস্করণের সকল লেখা, বানান, নাম, ফোন নম্বর, ঠিকানা, লোগো, লেআউট, মাপ এবং ছবির অবস্থান ভালোভাবে যাচাই করেছি। আমি অবগত আছি যে কম্পিউটার বা মোবাইল স্ক্রিনের আলোকিত RGB রঙের সাথে কাগজে বাস্তব CMYK/অফসেট প্রিন্টের রঙে সামান্য তারতম্য হতে পারে।',
};

export interface ValidateApprovalEligibilityInput {
  isOwnerCustomer: boolean;
  isStaffAssisted: boolean;
  hasStaffApprovalPermission: boolean;
  approvalChannel: ApprovalChannel;
  evidenceReference?: string | null;
  versionExists: boolean;
  versionIsWithdrawn: boolean;
  versionIsSuperseded: boolean;
  versionStatus: ArtworkVersionStatus;
  hasProofFiles: boolean;
  alreadyApprovedForVersion: boolean;
  confirmedTerms: boolean;
}

export interface ApprovalValidationResult {
  allowed: boolean;
  code: string;
  messageEn: string;
  messageBn: string;
}

export function validateArtworkApprovalAttempt(
  input: ValidateApprovalEligibilityInput,
): ApprovalValidationResult {
  if (!input.versionExists) {
    return {
      allowed: false,
      code: 'ARTWORK_VERSION_NOT_FOUND',
      messageEn: 'Selected artwork version does not exist.',
      messageBn: 'নির্বাচিত আর্টওয়ার্ক সংস্করণটি পাওয়া যায়নি।',
    };
  }

  if (input.isStaffAssisted) {
    if (!input.hasStaffApprovalPermission) {
      return {
        allowed: false,
        code: 'FORBIDDEN_STAFF_APPROVAL',
        messageEn: 'Permission artwork.record_customer_approval is required to record external customer approval.',
        messageBn: 'গ্রাহকের পক্ষ থেকে অনুমোদন রেকর্ড করার অনুমতি নেই।',
      };
    }
    if (
      ![
        'staff_in_person',
        'staff_telephone',
        'staff_email',
        'staff_whatsapp',
      ].includes(input.approvalChannel)
    ) {
      return {
        allowed: false,
        code: 'INVALID_APPROVAL_CHANNEL',
        messageEn: 'Specify a valid external approval channel (in-person, telephone, email, or WhatsApp).',
        messageBn: 'সঠিক অনুমোদন মাধ্যম (সশরীরে, ফোন, ইমেইল, বা হোয়াটসঅ্যাপ) নির্বাচন করুন।',
      };
    }
    if (!input.evidenceReference || input.evidenceReference.trim().length < 4) {
      return {
        allowed: false,
        code: 'APPROVAL_EVIDENCE_REQUIRED',
        messageEn: 'Verifiable approval evidence/note (e.g., call time, WhatsApp message ref) is required.',
        messageBn: 'অনুমোদনের প্রমাণ বা রেফারেন্স তথ্য (যেমন কল বা বার্তার বিবরণ) উল্লেখ করা আবশ্যক।',
      };
    }
  } else {
    if (!input.isOwnerCustomer) {
      return {
        allowed: false,
        code: 'FORBIDDEN_ARTWORK_OWNER',
        messageEn: 'Customers can only approve artwork belonging to their own orders.',
        messageBn: 'গ্রাহক শুধুমাত্র নিজস্ব অর্ডারের আর্টওয়ার্ক অনুমোদন করতে পারবেন।',
      };
    }
    if (!input.confirmedTerms) {
      return {
        allowed: false,
        code: 'APPROVAL_CONFIRMATION_REQUIRED',
        messageEn: 'Please explicitly confirm the artwork approval checklist statement before approving.',
        messageBn: 'অনুমোদনের আগে অনুগ্রহ করে আর্টওয়ার্ক যাচাইয়ের শর্তাবলী নিশ্চিত করুন।',
      };
    }
  }

  if (input.versionIsWithdrawn || input.versionStatus === 'withdrawn') {
    return {
      allowed: false,
      code: 'WITHDRAWN_VERSION_CANNOT_APPROVE',
      messageEn: 'Withdrawn proofs cannot be approved. Please review the active proof version.',
      messageBn: 'প্রত্যাহার করা প্রুফ অনুমোদন করা যাবে না। সক্রিয় প্রুফটি দেখুন।',
    };
  }

  if (input.versionIsSuperseded || input.versionStatus === 'superseded') {
    return {
      allowed: false,
      code: 'SUPERSEDED_VERSION_CANNOT_APPROVE',
      messageEn: 'This artwork version has been superseded by a newer revision and cannot be approved.',
      messageBn: 'নতুন সংস্করণ তৈরি হওয়ায় এই পুরোনো সংস্করণটি আর অনুমোদন করা যাবে না।',
    };
  }

  if (!input.hasProofFiles) {
    return {
      allowed: false,
      code: 'PROOF_FILES_REQUIRED_FOR_APPROVAL',
      messageEn: 'At least one active proof/artwork file must exist on this version before approval.',
      messageBn: 'অনুমোদনের আগে এই সংস্করণে অন্তত একটি বৈধ প্রুফ/আর্টওয়ার্ক ফাইল থাকতে হবে।',
    };
  }

  if (input.alreadyApprovedForVersion) {
    return {
      allowed: false,
      code: 'DUPLICATE_ARTWORK_APPROVAL',
      messageEn: 'This artwork version already has an active valid approval.',
      messageBn: 'এই আর্টওয়ার্ক সংস্করণটি ইতিমধ্যে বৈধভাবে অনুমোদিত।',
    };
  }

  return {
    allowed: true,
    code: 'ALLOWED',
    messageEn: 'Artwork approval permitted.',
    messageBn: 'আর্টওয়ার্ক অনুমোদনযোগ্য।',
  };
}
