import type {
  ArtworkReadinessResult,
  ArtworkStageKey,
  PrepressDecision,
} from './artwork.types.js';

export interface EvaluateArtworkReadinessInput {
  designRequestId: number;
  orderItemId: number;
  requiresArtwork: boolean;
  currentStageKey: ArtworkStageKey;
  isOnHold: boolean;
  holdReason?: string | null;
  activeFilesCount: number;
  quarantinedOrRejectedFilesCount: number;
  prepressDecision: PrepressDecision | null;
  prepressVersionId: number | null;
  currentVersionId: number | null;
  approvedVersionId: number | null;
  hasValidCustomerApproval: boolean;
  openBlockingRevisionCount: number;
  hasProductionPackage: boolean;
  productionPackageMatchesApprovedVersion: boolean;
}

export function evaluateArtworkReadiness(
  input: EvaluateArtworkReadinessInput,
): ArtworkReadinessResult {
  if (!input.requiresArtwork) {
    return {
      ready: true,
      designRequestId: input.designRequestId,
      orderItemId: input.orderItemId,
      currentStageKey: input.currentStageKey,
      blockers: [],
      summary: {
        hasFiles: true,
        allFilesSecurityCleared: true,
        prepressPassed: true,
        hasValidCustomerApproval: true,
        approvalMatchesCurrentVersion: true,
        hasProductionPackage: true,
        noOpenBlockingRevisions: true,
        notOnHold: !input.isOnHold,
      },
    };
  }

  const blockers: ArtworkReadinessResult['blockers'] = [];

  const hasFiles = input.activeFilesCount > 0;
  if (!hasFiles) {
    blockers.push({
      code: 'ARTWORK_FILES_REQUIRED',
      messageEn: 'No active artwork files exist for this order item.',
      messageBn: 'এই অর্ডার আইটেমের জন্য কোনো সক্রিয় আর্টওয়ার্ক ফাইল নেই।',
    });
  }

  const allFilesSecurityCleared = input.quarantinedOrRejectedFilesCount === 0;
  if (!allFilesSecurityCleared) {
    blockers.push({
      code: 'SECURITY_QUARANTINE_BLOCKER',
      messageEn: 'One or more artwork files are quarantined or pending security clearance.',
      messageBn: 'এক বা একাধিক আর্টওয়ার্ক ফাইল কোয়ারেন্টাইন বা নিরাপত্তা পর্যালোচনাধীন রয়েছে।',
    });
  }

  const prepressPassed =
    input.prepressDecision === 'passed' || input.prepressDecision === 'passed_with_warnings';
  if (!prepressPassed) {
    blockers.push({
      code: 'PREPRESS_NOT_PASSED',
      messageEn: 'Prepress verification checklist has not passed for this artwork.',
      messageBn: 'এই আর্টওয়ার্কের প্রি-প্রেস যাচাইকরণ এখনো উত্তীর্ণ হয়নি।',
    });
  }

  const hasValidCustomerApproval = input.hasValidCustomerApproval && input.approvedVersionId !== null;
  if (!hasValidCustomerApproval) {
    blockers.push({
      code: 'CUSTOMER_APPROVAL_MISSING',
      messageEn: 'Valid customer artwork approval has not been recorded.',
      messageBn: 'কাস্টমারের বৈধ আর্টওয়ার্ক অনুমোদন এখনো সম্পন্ন হয়নি।',
    });
  }

  const approvalMatchesCurrentVersion =
    input.approvedVersionId !== null &&
    (input.currentVersionId === null || input.approvedVersionId === input.currentVersionId || input.hasProductionPackage);
  if (hasValidCustomerApproval && !approvalMatchesCurrentVersion) {
    blockers.push({
      code: 'APPROVAL_VERSION_MISMATCH',
      messageEn: 'Current artwork version was modified after approval and requires renewed customer approval.',
      messageBn: 'অনুমোদনের পর আর্টওয়ার্ক পরিবর্তন করা হয়েছে; পুনরায় কাস্টমারের অনুমোদন প্রয়োজন।',
    });
  }

  const noOpenBlockingRevisions = input.openBlockingRevisionCount === 0;
  if (!noOpenBlockingRevisions) {
    blockers.push({
      code: 'OPEN_REVISIONS_REMAIN',
      messageEn: `${input.openBlockingRevisionCount} unresolved revision request(s) must be closed first.`,
      messageBn: `${input.openBlockingRevisionCount}টি অমীমাংসিত রিভিশন অনুরোধ আগে সমাধান করতে হবে।`,
    });
  }

  const hasProductionPackage =
    input.hasProductionPackage && input.productionPackageMatchesApprovedVersion;
  if (!hasProductionPackage) {
    blockers.push({
      code: 'PRODUCTION_PACKAGE_MISSING',
      messageEn: 'Final production-ready artwork package linked to the approved version is not prepared.',
      messageBn: 'অনুমোদিত সংস্করণের সাথে যুক্ত চূড়ান্ত প্রোডাকশন ফাইল প্যাকেজ এখনো প্রস্তুত নয়।',
    });
  }

  const notOnHold = !input.isOnHold;
  if (!notOnHold) {
    blockers.push({
      code: 'ARTWORK_ON_HOLD',
      messageEn: input.holdReason
        ? `Artwork is on hold: ${input.holdReason}`
        : 'Artwork request is currently on hold.',
      messageBn: 'আর্টওয়ার্ক অনুরোধটি বর্তমানে স্থগিত রয়েছে।',
    });
  }

  return {
    ready: blockers.length === 0,
    designRequestId: input.designRequestId,
    orderItemId: input.orderItemId,
    currentStageKey: input.currentStageKey,
    blockers,
    summary: {
      hasFiles,
      allFilesSecurityCleared,
      prepressPassed,
      hasValidCustomerApproval,
      approvalMatchesCurrentVersion,
      hasProductionPackage,
      noOpenBlockingRevisions,
      notOnHold,
    },
  };
}

export function evaluateOrderProductionGate(
  items: ArtworkReadinessResult[],
): {
  canReleaseOrderToProduction: boolean;
  readyCount: number;
  totalArtworkItems: number;
  blockers: ArtworkReadinessResult['blockers'];
} {
  const readyCount = items.filter((i) => i.ready).length;
  const blockers = items.flatMap((i) => i.blockers);
  return {
    canReleaseOrderToProduction: items.length === 0 || readyCount === items.length,
    readyCount,
    totalArtworkItems: items.length,
    blockers,
  };
}
