import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileCheck2,
  History,
  Lock,
  MessageSquare,
  Palette,
  Pin,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { useLanguage } from '../../app/LanguageContext';
import { ArtworkPreviewViewer } from '../../components/artwork/ArtworkPreviewViewer';
import { ArtworkStageStepper } from '../../components/artwork/ArtworkStageStepper';
import { Button, StateNotice } from '../../components/ui/Primitives';
import { artworkApi } from '../../services/artworkApi';
import {
  ARTWORK_STAGE_KEYS,
  PREPRESS_18_CHECKLIST_CATALOG,
  type ApprovalChannel,
  type ArtworkAdminSummary,
  type ArtworkComponent,
  type ArtworkDetailView,
  type ArtworkFileView,
  type ArtworkPriority,
  type ArtworkStageKey,
  type ArtworkSummaryItem,
  type CheckOutcome,
  type EligibleDesignerOption,
  type FeedbackCategory,
  type PrepressDecision,
  type ProductionArtworkContract,
} from '../../types/artwork';
import { formatBdt, formatDisplayDate } from '../../utils/formatters';
import { resolveAdminUrl } from '../../applications/shared/adminPath';

type WorkspaceTab =
  | 'overview'
  | 'brief'
  | 'files'
  | 'prepress'
  | 'revisions'
  | 'approvals'
  | 'history';

const OUTCOME_OPTIONS: { value: CheckOutcome; label: string }[] = [
  { value: 'unverified', label: 'Unverified' },
  { value: 'passed', label: 'Passed' },
  { value: 'warning', label: 'Warning' },
  { value: 'failed', label: 'Failed' },
  { value: 'not_applicable', label: 'N/A' },
];

export function ArtworkManagementView() {
  const { language } = useLanguage();
  const isBn = language === 'bn';
  const { user, hasPermission, hasAnyPermission } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedIdParam = searchParams.get('requestId');

  const canAssign = hasPermission('artwork.assign');
  const canScheduleOrHold = hasAnyPermission(
    'artwork.assign',
    'artwork.design_requests_manage',
    'artwork.manage_production',
  );
  const canPrepress = hasAnyPermission('artwork.prepress_review', 'artwork.review');
  const canSubmitProof = hasAnyPermission('artwork.submit_proof', 'artwork.upload_proof');
  const canUploadSource = hasAnyPermission(
    'artwork.upload_proof',
    'artwork.submit_proof',
    'artwork.view_assigned',
  );
  const canManageProduction = hasAnyPermission('artwork.manage_production', 'artwork.approve_final');
  const canManageRevisions = hasAnyPermission(
    'artwork.manage_revisions',
    'artwork.review',
    'artwork.view_assigned',
    'artwork.view_all',
  );
  const canAdjustOrder = hasPermission('orders.adjust');
  const canRecordApproval = hasPermission('artwork.record_customer_approval');
  const canTransitionStage = hasAnyPermission(
    'artwork.design_requests_manage',
    'artwork.prepress_review',
    'artwork.manage_production',
  );
  const canManageStorage = hasPermission('artwork.manage_storage');

  // List & Summary state
  const [summary, setSummary] = useState<ArtworkAdminSummary | null>(null);
  const [designers, setDesigners] = useState<EligibleDesignerOption[]>([]);
  const [requests, setRequests] = useState<ArtworkSummaryItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [filterPreset, setFilterPreset] = useState<string>('all');
  const [workflowFilter, setWorkflowFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Selected request
  const [selectedArtwork, setSelectedArtwork] = useState<ArtworkDetailView | null>(null);
  const [contract, setContract] = useState<ProductionArtworkContract | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  // Selected version/file
  const [selectedVersionId, setSelectedVersionId] = useState<number | null>(null);
  const [selectedFileId, setSelectedFileId] = useState<number | null>(null);

  // Tab 1: Assignment & Schedule/Hold
  const [assignDesignerId, setAssignDesignerId] = useState('');
  const [assignPriority, setAssignPriority] = useState<ArtworkPriority>('normal');
  const [assignDueAt, setAssignDueAt] = useState('');
  const [assignNotes, setAssignNotes] = useState('');
  const [schedPriority, setSchedPriority] = useState<ArtworkPriority>('normal');
  const [schedDueAt, setSchedDueAt] = useState('');
  const [schedRevisionDueAt, setSchedRevisionDueAt] = useState('');
  const [schedRevLimit, setSchedRevLimit] = useState('2');
  const [schedOnHold, setSchedOnHold] = useState(false);
  const [schedHoldReason, setSchedHoldReason] = useState('');
  const [schedInternalNotes, setSchedInternalNotes] = useState('');

  // Tab 3: Proofs, Source, Production files
  const [proofFiles, setProofFiles] = useState<File[]>([]);
  const [proofComponent, setProofComponent] = useState<ArtworkComponent>('print_ready_file');
  const [proofComments, setProofComments] = useState('');
  const [proofInstructions, setProofInstructions] = useState('');
  const [proofCustomerVisible, setProofCustomerVisible] = useState(true);
  const [proofResolvesRevisionId, setProofResolvesRevisionId] = useState('');
  const [proofProgress, setProofProgress] = useState<number | null>(null);
  const proofAbortRef = useRef<AbortController | null>(null);

  const [withdrawReason, setWithdrawReason] = useState('');
  const [extraMode, setExtraMode] = useState<'source-files' | 'production-files'>('source-files');
  const [extraFiles, setExtraFiles] = useState<File[]>([]);
  const [extraComponent, setExtraComponent] = useState<ArtworkComponent>('print_ready_file');
  const [extraComments, setExtraComments] = useState('');
  const [extraProgress, setExtraProgress] = useState<number | null>(null);
  const extraAbortRef = useRef<AbortController | null>(null);

  // Tab 4: Prepress 18-Check Form
  const [prepDecision, setPrepDecision] = useState<PrepressDecision>('passed');
  const [prepWidth, setPrepWidth] = useState('');
  const [prepHeight, setPrepHeight] = useState('');
  const [prepDpi, setPrepDpi] = useState('300');
  const [prepColorMode, setPrepColorMode] = useState('CMYK');
  const [prepPages, setPrepPages] = useState('1');
  const [prepBleed, setPrepBleed] = useState<CheckOutcome>('passed');
  const [prepSafe, setPrepSafe] = useState<CheckOutcome>('passed');
  const [prepFonts, setPrepFonts] = useState<CheckOutcome>('passed');
  const [prepRejection, setPrepRejection] = useState('');
  const [prepWarnings, setPrepWarnings] = useState('');
  const [prepNotes, setPrepNotes] = useState('');
  const [checklistState, setChecklistState] = useState<
    Record<string, { outcome: CheckOutcome; measuredValue: string; notes: string }>
  >(() =>
    Object.fromEntries(
      PREPRESS_18_CHECKLIST_CATALOG.map((item) => [
        item.key,
        { outcome: 'unverified', measuredValue: '', notes: '' },
      ]),
    ),
  );

  // Tab 5: Feedback & Revisions
  const [fbCategory, setFbCategory] = useState<FeedbackCategory>('general');
  const [fbInternal, setFbInternal] = useState(false);
  const [fbComponent, setFbComponent] = useState('');
  const [fbPage, setFbPage] = useState('');
  const [fbComment, setFbComment] = useState('');
  const [pendingPin, setPendingPin] = useState<{ xPct: number; yPct: number } | null>(null);

  const [revTargetId, setRevTargetId] = useState<number | null>(null);
  const [revNextStatus, setRevNextStatus] = useState<
    'in_review' | 'accepted' | 'in_progress' | 'addressed' | 'closed'
  >('in_progress');
  const [revResNotes, setRevResNotes] = useState('');
  const [revResolvedVerId, setRevResolvedVerId] = useState('');
  const [revApplyCharge, setRevApplyCharge] = useState(false);
  const [revChargeAmt, setRevChargeAmt] = useState('');

  // Tab 6: Staff Approval & Stage Transition
  const [staffChannel, setStaffChannel] = useState<
    Exclude<ApprovalChannel, 'customer_portal' | 'internal_technical'>
  >('staff_whatsapp');
  const [staffEvidence, setStaffEvidence] = useState('');
  const [staffComments, setStaffComments] = useState('');
  const [manualStage, setManualStage] = useState<ArtworkStageKey>('designer_review');
  const [manualStageReason, setManualStageReason] = useState('');
  const [manualStageVisible, setManualStageVisible] = useState(true);

  const syncDetailDefaults = useCallback((detail: ArtworkDetailView) => {
    const ver =
      detail.versions.find((v) => v.id === detail.activeProofVersionId && !v.isWithdrawn) ||
      detail.versions.find((v) => v.id === detail.approvedVersionId) ||
      detail.versions[0] ||
      null;
    setSelectedVersionId(ver ? ver.id : null);
    setSelectedFileId(ver?.files[0]?.id ?? detail.files[0]?.id ?? null);
    setPendingPin(null);

    setAssignDesignerId(detail.assignedDesignerId ? String(detail.assignedDesignerId) : '');
    setAssignPriority(detail.priority);
    setAssignDueAt(detail.dueAt ? detail.dueAt.slice(0, 16) : '');
    setSchedPriority(detail.priority);
    setSchedDueAt(detail.dueAt ? detail.dueAt.slice(0, 16) : '');
    setSchedRevisionDueAt(detail.revisionDueAt ? detail.revisionDueAt.slice(0, 16) : '');
    setSchedRevLimit(String(detail.includedRevisionLimit));
    setSchedOnHold(detail.isOnHold);
    setSchedHoldReason(detail.holdReason || '');
    setSchedInternalNotes(detail.internalNotes || '');
    setManualStage(detail.currentStageKey);

    if (detail.artworkRequirements.finishedWidthInch && detail.artworkRequirements.finishedHeightInch) {
      setPrepWidth(String(detail.artworkRequirements.finishedWidthInch));
      setPrepHeight(String(detail.artworkRequirements.finishedHeightInch));
    } else {
      setPrepWidth(detail.widthInch ? String(detail.widthInch) : '');
      setPrepHeight(detail.heightInch ? String(detail.heightInch) : '');
    }
    setPrepDpi(String(detail.artworkRequirements.requiredResolutionDpi ?? 300));
    setPrepColorMode((detail.artworkRequirements.colorModeRequirement || 'CMYK').toUpperCase());
  }, []);

  const fetchDetailAndContract = useCallback(
    async (idOrNumber: string | number) => {
      setDetailLoading(true);
      setActionError(null);
      setActionNotice(null);
      try {
        const res = await artworkApi.getAdminArtwork(idOrNumber);
        setSelectedArtwork(res.artwork);
        syncDetailDefaults(res.artwork);
        setSearchParams(
          (prev) => {
            const next = new URLSearchParams(prev);
            next.set('requestId', String(res.artwork.id));
            return next;
          },
          { replace: true },
        );
        const contractRes = await artworkApi
          .getOrderProductionContract(res.artwork.orderId)
          .catch(() => null);
        setContract(contractRes ? contractRes.contract : null);
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'Unable to load artwork request.');
      } finally {
        setDetailLoading(false);
      }
    },
    [setSearchParams, syncDetailDefaults],
  );

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const stageParam =
        filterPreset !== 'all' && filterPreset !== 'unassigned' && filterPreset !== 'attention'
          ? filterPreset
          : 'all';

      const [sumRes, desRes, listRes] = await Promise.all([
        artworkApi.getAdminSummary().catch(() => null),
        artworkApi.listEligibleDesigners().catch(() => ({ items: [] })),
        artworkApi.listAdminArtwork({
          stage: stageParam,
          workflowType: workflowFilter,
          priority: priorityFilter,
          unassignedOnly: filterPreset === 'unassigned',
          attentionOnly: filterPreset === 'attention',
          q: searchQuery.trim(),
          limit: 60,
        }),
      ]);

      setSummary(sumRes);
      setDesigners(desRes.items);
      setRequests(listRes.items);
      setTotal(listRes.total);

      if (requestedIdParam) {
        await fetchDetailAndContract(requestedIdParam);
      } else if (listRes.items.length > 0 && !selectedArtwork) {
        await fetchDetailAndContract(listRes.items[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load artwork ERP workspace.');
    } finally {
      setLoading(false);
    }
  }, [filterPreset, workflowFilter, priorityFilter, searchQuery, requestedIdParam]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const selectedVersion = useMemo(() => {
    if (!selectedArtwork) return null;
    return (
      selectedArtwork.versions.find((v) => v.id === selectedVersionId) ||
      selectedArtwork.versions[0] ||
      null
    );
  }, [selectedArtwork, selectedVersionId]);

  const selectedFile: ArtworkFileView | null = useMemo(() => {
    if (!selectedArtwork) return null;
    const pool = selectedVersion ? selectedVersion.files : selectedArtwork.files;
    return pool.find((f) => f.id === selectedFileId) || pool[0] || null;
  }, [selectedArtwork, selectedVersion, selectedFileId]);

  const refreshSelectedAndSummary = async (updatedArtwork: ArtworkDetailView) => {
    setSelectedArtwork(updatedArtwork);
    syncDetailDefaults(updatedArtwork);
    const [sumRes, listRes, contractRes] = await Promise.all([
      artworkApi.getAdminSummary().catch(() => null),
      artworkApi
        .listAdminArtwork({
          workflowType: workflowFilter,
          priority: priorityFilter,
          unassignedOnly: filterPreset === 'unassigned',
          attentionOnly: filterPreset === 'attention',
          stage:
            filterPreset !== 'all' && filterPreset !== 'unassigned' && filterPreset !== 'attention'
              ? filterPreset
              : 'all',
          q: searchQuery.trim(),
          limit: 60,
        })
        .catch(() => null),
      artworkApi.getOrderProductionContract(updatedArtwork.orderId).catch(() => null),
    ]);
    if (sumRes) setSummary(sumRes);
    if (listRes) {
      setRequests(listRes.items);
      setTotal(listRes.total);
    }
    if (contractRes) setContract(contractRes.contract);
  };

  const handleCleanupTemp = async () => {
    setActionError(null);
    setActionNotice(null);
    try {
      const res = await artworkApi.cleanupExpiredTempUploads();
      setActionNotice(`Cleaned up ${res.cleanedExpiredTempUploads} expired pre-checkout temp files.`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Temp cleanup failed.');
    }
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedArtwork || !assignDesignerId) return;
    setActionError(null);
    setActionNotice(null);
    try {
      const res = await artworkApi.assignDesigner(selectedArtwork.id, {
        designerUserId: Number(assignDesignerId),
        priority: assignPriority,
        dueAt: assignDueAt ? new Date(assignDueAt).toISOString() : null,
        notes: assignNotes.trim() || null,
      });
      await refreshSelectedAndSummary(res.artwork);
      setAssignNotes('');
      setActionNotice('Designer assigned and notified.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Designer assignment failed.');
    }
  };

  const handleAcceptAssignment = async () => {
    if (!selectedArtwork) return;
    setActionError(null);
    setActionNotice(null);
    try {
      const res = await artworkApi.acceptAssignment(selectedArtwork.id);
      await refreshSelectedAndSummary(res.artwork);
      setActionNotice('Assignment accepted and active.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to accept assignment.');
    }
  };

  const handleScheduleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedArtwork) return;
    setActionError(null);
    setActionNotice(null);
    try {
      const res = await artworkApi.updateScheduleAndHold(selectedArtwork.id, {
        priority: schedPriority,
        dueAt: schedDueAt ? new Date(schedDueAt).toISOString() : null,
        revisionDueAt: schedRevisionDueAt ? new Date(schedRevisionDueAt).toISOString() : null,
        includedRevisionLimit: Number(schedRevLimit) || 2,
        isOnHold: schedOnHold,
        holdReason: schedOnHold ? schedHoldReason.trim() || 'On hold by prepress team' : null,
        internalNotes: schedInternalNotes.trim() || null,
      });
      await refreshSelectedAndSummary(res.artwork);
      setActionNotice('Schedule, revision allowance, and hold status saved.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update schedule/hold.');
    }
  };

  const handleSubmitProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedArtwork || proofFiles.length === 0) {
      setActionError('Select at least one proof file (PNG/JPG/PDF).');
      return;
    }
    setActionError(null);
    setActionNotice(null);
    setProofProgress(0);
    const controller = new AbortController();
    proofAbortRef.current = controller;
    try {
      const res = await artworkApi.submitProofWithProgress(
        selectedArtwork.id,
        proofFiles,
        {
          artworkComponent: proofComponent,
          comments: proofComments.trim() || undefined,
          approvalInstructions: proofInstructions.trim() || undefined,
          isCustomerVisible: proofCustomerVisible,
          resolvesRevisionId: proofResolvesRevisionId ? Number(proofResolvesRevisionId) : null,
        },
        (pct) => setProofProgress(pct),
        controller.signal,
      );
      await refreshSelectedAndSummary(res.artwork);
      setProofFiles([]);
      setProofComments('');
      setProofInstructions('');
      setProofResolvesRevisionId('');
      setActionNotice('New immutable proof version published.');
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        setActionNotice('Proof upload cancelled.');
      } else {
        setActionError(err instanceof Error ? err.message : 'Proof submission failed.');
      }
    } finally {
      proofAbortRef.current = null;
      setProofProgress(null);
    }
  };

  const handleWithdrawProof = async () => {
    if (!selectedArtwork || !selectedVersion) return;
    if (withdrawReason.trim().length < 5) {
      setActionError('Enter a withdrawal reason (min 5 characters).');
      return;
    }
    setActionError(null);
    setActionNotice(null);
    try {
      const res = await artworkApi.withdrawProof(
        selectedArtwork.id,
        selectedVersion.id,
        withdrawReason.trim(),
      );
      await refreshSelectedAndSummary(res.artwork);
      setWithdrawReason('');
      setActionNotice('Proof withdrawn and marked non-approvable.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to withdraw proof.');
    }
  };

  const handleUploadExtraFiles = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedArtwork || extraFiles.length === 0) return;
    setActionError(null);
    setActionNotice(null);
    setExtraProgress(0);
    const controller = new AbortController();
    extraAbortRef.current = controller;
    try {
      const res = await artworkApi.uploadSourceOrProductionWithProgress(
        selectedArtwork.id,
        extraMode,
        extraFiles,
        extraComponent,
        extraComments.trim() || undefined,
        (pct) => setExtraProgress(pct),
        controller.signal,
      );
      await refreshSelectedAndSummary(res.artwork);
      setExtraFiles([]);
      setExtraComments('');
      setActionNotice(
        extraMode === 'production-files'
          ? 'Production master files verified and stored.'
          : 'Editable designer source files uploaded.',
      );
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        setActionNotice('Upload cancelled.');
      } else {
        setActionError(err instanceof Error ? err.message : 'File upload failed.');
      }
    } finally {
      extraAbortRef.current = null;
      setExtraProgress(null);
    }
  };

  const handleFileLifecycle = async (
    fileId: number,
    action: 'quarantine' | 'verify_safe' | 'archive',
  ) => {
    if (!selectedArtwork) return;
    setActionError(null);
    setActionNotice(null);
    try {
      await artworkApi.manageStorageFileLifecycle(
        fileId,
        action,
        action === 'quarantine' ? 'Manual prepress security quarantine' : undefined,
      );
      const res = await artworkApi.getAdminArtwork(selectedArtwork.id);
      await refreshSelectedAndSummary(res.artwork);
      setActionNotice(`File lifecycle updated: ${action}.`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update file status.');
    }
  };

  const handleMarkMandatoryPassed = () => {
    setChecklistState((prev) => {
      const next = { ...prev };
      for (const item of PREPRESS_18_CHECKLIST_CATALOG) {
        if (item.mandatory || next[item.key]?.outcome === 'unverified') {
          next[item.key] = {
            ...next[item.key],
            outcome: item.mandatory ? 'passed' : 'not_applicable',
          };
        }
      }
      return next;
    });
    setPrepBleed('passed');
    setPrepSafe('passed');
    setPrepFonts('passed');
  };

  const handlePrepressSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedArtwork || !selectedVersion) return;

    const checksPayload = PREPRESS_18_CHECKLIST_CATALOG.map((item) => ({
      checkKey: item.key,
      outcome: checklistState[item.key]?.outcome || 'unverified',
      measuredValue: checklistState[item.key]?.measuredValue.trim() || null,
      notes: checklistState[item.key]?.notes.trim() || null,
    }));

    if (prepDecision === 'passed' || prepDecision === 'passed_with_warnings') {
      const blocker = PREPRESS_18_CHECKLIST_CATALOG.find(
        (c) =>
          c.mandatory &&
          (checklistState[c.key]?.outcome === 'unverified' ||
            checklistState[c.key]?.outcome === 'failed'),
      );
      if (blocker) {
        setActionError(
          `Mandatory check "${blocker.labelEn}" must be passed before marking prepress as ${prepDecision}.`,
        );
        return;
      }
      if (prepBleed === 'failed' || prepSafe === 'failed' || prepFonts === 'failed') {
        setActionError('Bleed, safe area, and fonts cannot be failed for a passing review.');
        return;
      }
    } else if (prepRejection.trim().length < 5) {
      setActionError('Rejection / correction reasons (min 5 chars) are required when failing review.');
      return;
    }

    setActionError(null);
    setActionNotice(null);
    try {
      const res = await artworkApi.recordPrepressReview(selectedArtwork.id, {
        artworkVersionId: selectedVersion.id,
        reviewDecision: prepDecision,
        measuredWidth: prepWidth.trim() || null,
        measuredHeight: prepHeight.trim() || null,
        verifiedResolutionDpi: prepDpi ? Number(prepDpi) : null,
        verifiedColorMode: prepColorMode.trim() || null,
        verifiedPageCount: prepPages ? Number(prepPages) : null,
        bleedVerified: prepBleed,
        safeAreaVerified: prepSafe,
        fontsVerified: prepFonts,
        checklistItems: checksPayload,
        rejectionReasons: prepRejection.trim() || null,
        warningsSummary: prepWarnings.trim() || null,
        notes: prepNotes.trim() || null,
      });
      await refreshSelectedAndSummary(res.artwork);
      setActionNotice(`18-point prepress review (${prepDecision}) recorded for ${selectedVersion.versionLabel}.`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to save prepress review.');
    }
  };

  const handleAdminFeedbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedArtwork || !selectedVersion || fbComment.trim().length < 2) return;
    setActionError(null);
    setActionNotice(null);
    try {
      const res = await artworkApi.addAdminFeedback(selectedArtwork.id, {
        artworkVersionId: selectedVersion.id,
        feedbackCategory: fbCategory,
        artworkComponent: fbComponent.trim() || null,
        pageNumber: fbPage ? Number(fbPage) : null,
        annotationXPct: pendingPin ? pendingPin.xPct : null,
        annotationYPct: pendingPin ? pendingPin.yPct : null,
        commentText: fbComment.trim(),
        isInternal: fbInternal,
      });
      await refreshSelectedAndSummary(res.artwork);
      setFbComment('');
      setPendingPin(null);
      setActionNotice(fbInternal ? 'Internal studio note added.' : 'Customer-visible feedback posted.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to post feedback.');
    }
  };

  const handleUpdateRevision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedArtwork || !revTargetId) return;
    setActionError(null);
    setActionNotice(null);
    try {
      const res = await artworkApi.updateRevisionStatus(selectedArtwork.id, revTargetId, {
        status: revNextStatus,
        resolutionNotes: revResNotes.trim() || null,
        resolvedVersionId: revResolvedVerId ? Number(revResolvedVerId) : null,
        applyRevisionCharge: revApplyCharge,
        additionalChargeAmount: revApplyCharge && revChargeAmt ? Number(revChargeAmt) : 0,
      });
      await refreshSelectedAndSummary(res.artwork);
      setRevTargetId(null);
      setRevResNotes('');
      setRevApplyCharge(false);
      setRevChargeAmt('');
      setActionNotice('Revision status updated.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Revision update failed.');
    }
  };

  const handleStaffApprovalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedArtwork || !selectedVersion) return;
    if (staffEvidence.trim().length < 4) {
      setActionError('Enter verifiable approval evidence reference (min 4 characters).');
      return;
    }
    setActionError(null);
    setActionNotice(null);
    try {
      const res = await artworkApi.recordStaffAssistedApproval(selectedArtwork.id, {
        artworkVersionId: selectedVersion.id,
        approvalChannel: staffChannel,
        evidenceReference: staffEvidence.trim(),
        comments: staffComments.trim() || undefined,
      });
      await refreshSelectedAndSummary(res.artwork);
      setStaffEvidence('');
      setStaffComments('');
      setActionNotice('Staff-assisted customer approval recorded with audit channel & evidence.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to record assisted approval.');
    }
  };

  const handleStageTransition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedArtwork) return;
    setActionError(null);
    setActionNotice(null);
    try {
      const res = await artworkApi.transitionStage(selectedArtwork.id, {
        toStageKey: manualStage,
        reason: manualStageReason.trim() || undefined,
        isCustomerVisible: manualStageVisible,
      });
      await refreshSelectedAndSummary(res.artwork);
      setManualStageReason('');
      setActionNotice(`Stage moved to ${manualStage}.`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Stage transition blocked or failed.');
    }
  };

  const handleReleaseProduction = async () => {
    if (!selectedArtwork) return;
    setActionError(null);
    setActionNotice(null);
    try {
      const res = await artworkApi.releaseForProduction(selectedArtwork.id);
      await refreshSelectedAndSummary(res.artwork);
      setActionNotice('Artwork package released to Production (Phase 10 contract ready).');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Production release blocked.');
    }
  };

  const isAssignedToCurrentUser =
    Boolean(selectedArtwork && user && selectedArtwork.assignedDesignerId === user.id);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#142B4A]">
            {isBn ? 'আর্টওয়ার্ক, ডিজাইন ও প্রি-প্রেস ব্যবস্থাপনা' : 'Artwork, Design & Prepress Studio'}
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            {isBn
              ? `মোট ${total}টি রিকোয়েস্ট — ডিজাইনার অ্যাসাইনমেন্ট, ১৮-ধাপের প্রি-প্রেস চেক ও প্রোডাকশন রিলিজ গেট`
              : `Manage designer assignments, 18-point prepress inspection, proofs, revisions, and production release gates across ${total} requests.`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canManageStorage && (
            <button
              type="button"
              onClick={() => void handleCleanupTemp()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#142B4A] cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5 text-[#F28C28]" />
              <span>Clean Expired Temp Files</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadWorkspace()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#142B4A] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{isBn ? 'রিফ্রেশ' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      {summary && (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          {[
            { label: 'Total Requests', value: summary.totalRequests, accent: 'text-[#142B4A]' },
            {
              label: 'Unassigned Design',
              value: summary.unassignedDesignRequests,
              accent: 'text-amber-700',
            },
            { label: 'Active Assigned', value: summary.assignedActive, accent: 'text-sky-800' },
            {
              label: 'Production Ready',
              value: summary.productionReadyCount,
              accent: 'text-emerald-700',
            },
            {
              label: 'Overdue / On Hold',
              value: summary.attentionRequiredCount,
              accent: 'text-red-700',
            },
          ].map((kpi) => (
            <div
              key={kpi.label}
              className="bg-white rounded-xl border border-slate-200 p-4 space-y-1"
            >
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                {kpi.label}
              </div>
              <div className={`text-2xl font-bold tabular-nums ${kpi.accent}`}>{kpi.value}</div>
            </div>
          ))}
        </div>
      )}

      {/* Filter Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {[
            { key: 'all', label: 'All' },
            { key: 'unassigned', label: 'Unassigned Design' },
            { key: 'designer_review', label: 'Prepress Review' },
            { key: 'design_revision', label: 'Revisions' },
            { key: 'customer_preview', label: 'Awaiting Approval' },
            { key: 'customer_approval', label: 'Customer Approved' },
            { key: 'production_approval', label: 'Production Ready' },
            { key: 'attention', label: 'Overdue / On Hold' },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilterPreset(tab.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                filterPreset === tab.key
                  ? 'bg-[#142B4A] text-white border-[#142B4A]'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="grid sm:grid-cols-4 gap-3">
          <div className="relative sm:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search CLP-ART-..., CLP-ORD-..., customer name, phone..."
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-300 text-xs"
            />
          </div>
          <select
            value={workflowFilter}
            onChange={(e) => setWorkflowFilter(e.target.value)}
            className="h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
          >
            <option value="all">All Workflows</option>
            <option value="customer_upload">Customer Upload</option>
            <option value="design_service">Design Service</option>
            <option value="artwork_reuse">Artwork Reuse</option>
            <option value="artwork_modification">Artwork Modification</option>
          </select>
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
          >
            <option value="all">All Priorities</option>
            <option value="urgent">Urgent</option>
            <option value="high">High</option>
            <option value="normal">Normal</option>
            <option value="low">Low</option>
          </select>
        </div>
      </div>

      {error && <StateNotice tone="error" title={error} />}

      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-600">
          Loading artwork ERP queue...
        </div>
      ) : requests.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center space-y-2">
          <FileCheck2 className="w-10 h-10 text-slate-300 mx-auto" />
          <div className="font-bold text-[#142B4A]">No Artwork Requests Match Current Filters</div>
          <p className="text-xs text-slate-600">
            Artwork requests are created automatically when artwork-dependent orders or converted
            quotations enter the system.
          </p>
        </div>
      ) : (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Request List */}
          <div className="lg:col-span-4 space-y-2.5">
            {requests.map((item) => {
              const active = selectedArtwork?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void fetchDetailAndContract(item.id)}
                  className={`w-full text-left bg-white rounded-xl border p-3.5 transition-colors cursor-pointer space-y-1.5 ${
                    active
                      ? 'border-[#F28C28] ring-2 ring-[#F28C28]/20'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-mono text-xs font-bold text-[#142B4A]">
                        {item.requestNumber}
                      </div>
                      <div className="text-sm font-bold text-[#142B4A] truncate">{item.title}</div>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-[#142B4A] text-[10px] font-bold uppercase shrink-0">
                      {item.priority}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600">
                    {item.customerName} · <span className="font-mono">{item.orderNumber}</span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-slate-100 text-[11px]">
                    <span className="font-semibold text-[#142B4A]">
                      {item.stageNameEn}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {item.assignedDesignerName ? (
                        <span className="text-slate-600">{item.assignedDesignerName}</span>
                      ) : (
                        <span className="text-amber-700 font-semibold">Unassigned</span>
                      )}
                      {item.isProductionReady && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold">
                          READY
                        </span>
                      )}
                      {(item.isOnHold || item.isOverdue) && (
                        <span className="px-1.5 py-0.5 rounded bg-red-100 text-red-800 font-bold">
                          {item.isOnHold ? 'HOLD' : 'OVERDUE'}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Tabbed Workspace */}
          <div className="lg:col-span-8">
            {detailLoading ? (
              <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-600">
                Loading artwork details...
              </div>
            ) : selectedArtwork ? (
              <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-5">
                {actionError && <StateNotice tone="error" title={actionError} />}
                {actionNotice && <StateNotice tone="success" title={actionNotice} />}

                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-slate-200 pb-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-[#142B4A] text-white">
                        {selectedArtwork.requestNumber}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[#FFF4E8] border border-[#F28C28]/40 text-[#142B4A] text-xs font-bold">
                        {selectedArtwork.stageNameEn}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] font-semibold uppercase">
                        {selectedArtwork.workflowType.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <h3 className="text-lg font-bold text-[#142B4A]">{selectedArtwork.title}</h3>
                    <div className="text-xs text-slate-600 flex flex-wrap gap-x-3 gap-y-1">
                      <span>
                        Order:{' '}
                        <Link
                          to={resolveAdminUrl('/orders')}
                          className="font-mono font-bold text-[#142B4A] underline"
                        >
                          {selectedArtwork.orderNumber}
                        </Link>{' '}
                        ({selectedArtwork.orderStatusKey.replace(/_/g, ' ')})
                      </span>
                      <span>
                        Customer:{' '}
                        {selectedArtwork.customerId ? (
                          <Link
                            to={resolveAdminUrl(`/customers/${selectedArtwork.customerId}`)}
                            className="font-bold text-[#142B4A] hover:text-[#F28C28] underline decoration-dotted"
                          >
                            {selectedArtwork.customerName}
                          </Link>
                        ) : (
                          <strong>{selectedArtwork.customerName}</strong>
                        )}{' '}
                        ({selectedArtwork.customerPhone})
                      </span>
                      <span>Qty: {selectedArtwork.quantity}</span>
                    </div>
                  </div>
                  <div className="text-xs text-right space-y-0.5">
                    <div>
                      Prepress:{' '}
                      <strong className="uppercase">{selectedArtwork.prepressStatus}</strong>
                    </div>
                    <div>
                      Revisions: {selectedArtwork.revisionCount} /{' '}
                      {selectedArtwork.includedRevisionLimit}
                    </div>
                  </div>
                </div>

                <ArtworkStageStepper
                  currentStageKey={selectedArtwork.currentStageKey}
                  isOnHold={selectedArtwork.isOnHold}
                  isProductionReady={selectedArtwork.isProductionReady}
                />

                {/* Workspace Tabs */}
                <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-3 text-xs">
                  {(
                    [
                      { key: 'overview', label: '1. Overview & Assignment' },
                      { key: 'brief', label: '2. Design Brief & Specs' },
                      { key: 'files', label: '3. Files, Proofs & Master' },
                      { key: 'prepress', label: '4. 18-Check Prepress' },
                      { key: 'revisions', label: '5. Feedback & Revisions' },
                      { key: 'approvals', label: '6. Approvals & Release Gate' },
                      { key: 'history', label: '7. Audit Trail' },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => setActiveTab(t.key)}
                      className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                        activeTab === t.key
                          ? 'bg-[#F28C28] text-white'
                          : 'bg-slate-100 text-[#142B4A] hover:bg-slate-200'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {/* TAB 1: OVERVIEW & ASSIGNMENT */}
                {activeTab === 'overview' && (
                  <div className="grid sm:grid-cols-2 gap-4 text-xs">
                    <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                      <div className="font-bold text-[#142B4A] flex items-center gap-1.5">
                        <UserCheck className="w-4 h-4 text-[#F28C28]" />
                        <span>Designer Assignment</span>
                      </div>
                      <div className="text-slate-600 space-y-0.5">
                        <div>
                          Assigned Designer:{' '}
                          <strong className="text-[#142B4A]">
                            {selectedArtwork.assignedDesignerName || 'Unassigned'}
                          </strong>
                        </div>
                        {selectedArtwork.designerAcceptedAt && (
                          <div className="text-emerald-700 font-semibold">
                            Accepted: {formatDisplayDate(selectedArtwork.designerAcceptedAt)}
                          </div>
                        )}
                      </div>

                      {isAssignedToCurrentUser && !selectedArtwork.designerAcceptedAt && (
                        <Button type="button" variant="primary" onClick={() => void handleAcceptAssignment()}>
                          Accept My Assignment
                        </Button>
                      )}

                      {canAssign && (
                        <form onSubmit={(e) => void handleAssignSubmit(e)} className="space-y-2.5 pt-2 border-t border-slate-200">
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Assign Designer *
                            </label>
                            <select
                              required
                              value={assignDesignerId}
                              onChange={(e) => setAssignDesignerId(e.target.value)}
                              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white"
                            >
                              <option value="">Select eligible designer...</option>
                              {designers.map((d) => (
                                <option key={d.id} value={d.id}>
                                  {d.fullName} ({d.roles.join(', ')} · {d.activeWorkloadCount} active)
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block font-semibold text-slate-700 mb-1">Priority</label>
                              <select
                                value={assignPriority}
                                onChange={(e) => setAssignPriority(e.target.value as ArtworkPriority)}
                                className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white"
                              >
                                <option value="low">Low</option>
                                <option value="normal">Normal</option>
                                <option value="high">High</option>
                                <option value="urgent">Urgent</option>
                              </select>
                            </div>
                            <div>
                              <label className="block font-semibold text-slate-700 mb-1">Due Date</label>
                              <input
                                type="datetime-local"
                                value={assignDueAt}
                                onChange={(e) => setAssignDueAt(e.target.value)}
                                className="w-full h-9 px-2 rounded-lg border border-slate-300"
                              />
                            </div>
                          </div>
                          <input
                            type="text"
                            value={assignNotes}
                            onChange={(e) => setAssignNotes(e.target.value)}
                            placeholder="Handover note for designer..."
                            className="w-full h-9 px-3 rounded-lg border border-slate-300"
                          />
                          <Button type="submit" variant="primary">
                            Save Assignment
                          </Button>
                        </form>
                      )}
                    </div>

                    {canScheduleOrHold && (
                      <form
                        onSubmit={(e) => void handleScheduleSave(e)}
                        className="rounded-xl border border-slate-200 p-4 space-y-2.5"
                      >
                        <div className="font-bold text-[#142B4A] flex items-center gap-1.5">
                          <Clock className="w-4 h-4 text-[#F28C28]" />
                          <span>Schedule, Revision Cap & Hold Control</span>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">Priority</label>
                            <select
                              value={schedPriority}
                              onChange={(e) => setSchedPriority(e.target.value as ArtworkPriority)}
                              className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white"
                            >
                              <option value="low">Low</option>
                              <option value="normal">Normal</option>
                              <option value="high">High</option>
                              <option value="urgent">Urgent</option>
                            </select>
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Included Revisions
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={25}
                              value={schedRevLimit}
                              onChange={(e) => setSchedRevLimit(e.target.value)}
                              className="w-full h-9 px-2.5 rounded-lg border border-slate-300"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">Due At</label>
                            <input
                              type="datetime-local"
                              value={schedDueAt}
                              onChange={(e) => setSchedDueAt(e.target.value)}
                              className="w-full h-9 px-2 rounded-lg border border-slate-300"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Revision Due
                            </label>
                            <input
                              type="datetime-local"
                              value={schedRevisionDueAt}
                              onChange={(e) => setSchedRevisionDueAt(e.target.value)}
                              className="w-full h-9 px-2 rounded-lg border border-slate-300"
                            />
                          </div>
                        </div>
                        <label className="inline-flex items-center gap-2 font-semibold text-red-800 cursor-pointer pt-1">
                          <input
                            type="checkbox"
                            checked={schedOnHold}
                            onChange={(e) => setSchedOnHold(e.target.checked)}
                          />
                          <span>Place Artwork Request On Hold</span>
                        </label>
                        {schedOnHold && (
                          <input
                            type="text"
                            value={schedHoldReason}
                            onChange={(e) => setSchedHoldReason(e.target.value)}
                            placeholder="Reason for hold (e.g., waiting for vector logo)..."
                            className="w-full h-9 px-3 rounded-lg border border-red-300 bg-red-50/40"
                          />
                        )}
                        <textarea
                          rows={2}
                          value={schedInternalNotes}
                          onChange={(e) => setSchedInternalNotes(e.target.value)}
                          placeholder="Internal prepress studio notes..."
                          className="w-full rounded-lg border border-slate-300 p-2"
                        />
                        <Button type="submit" variant="outline">
                          Save Schedule & Hold State
                        </Button>
                      </form>
                    )}
                  </div>
                )}

                {/* TAB 2: DESIGN BRIEF & SPECS */}
                {activeTab === 'brief' && (
                  <div className="space-y-4 text-xs">
                    <div className="rounded-xl border border-slate-200 bg-[#F7F8FA] p-4 space-y-2">
                      <div className="font-bold text-sm text-[#142B4A]">
                        Order Item Print & Prepress Requirements
                      </div>
                      <div className="grid sm:grid-cols-3 gap-3">
                        <div>
                          <span className="text-slate-500">Product:</span>{' '}
                          <strong>{selectedArtwork.productNameEn}</strong>
                        </div>
                        <div>
                          <span className="text-slate-500">Method:</span>{' '}
                          <strong className="uppercase">{selectedArtwork.pricingMethod}</strong>
                        </div>
                        <div>
                          <span className="text-slate-500">Trim Size:</span>{' '}
                          <strong>
                            {selectedArtwork.artworkRequirements.finishedWidthInch ??
                              selectedArtwork.widthInch ??
                              'N/A'}
                            &quot; ×{' '}
                            {selectedArtwork.artworkRequirements.finishedHeightInch ??
                              selectedArtwork.heightInch ??
                              'N/A'}
                            &quot;
                          </strong>
                        </div>
                        <div>
                          <span className="text-slate-500">Bleed / Safe Area:</span>{' '}
                          <strong>
                            {selectedArtwork.artworkRequirements.bleedRequirementMm ?? 3}mm /{' '}
                            {selectedArtwork.artworkRequirements.safeAreaMm ?? 4}mm
                          </strong>
                        </div>
                        <div>
                          <span className="text-slate-500">Min DPI / Color:</span>{' '}
                          <strong>
                            {selectedArtwork.artworkRequirements.requiredResolutionDpi ?? 300} DPI ·{' '}
                            {(selectedArtwork.artworkRequirements.colorModeRequirement || 'CMYK').toUpperCase()}
                          </strong>
                        </div>
                        <div>
                          <span className="text-slate-500">Sides:</span>{' '}
                          <strong>
                            {selectedArtwork.artworkRequirements.sideMode || 'double_side'}
                          </strong>
                        </div>
                      </div>
                      {selectedArtwork.instructions && (
                        <div className="pt-2 border-t border-slate-200">
                          <span className="text-slate-500">Customer Initial Notes:</span>{' '}
                          <span>{selectedArtwork.instructions}</span>
                        </div>
                      )}
                    </div>

                    <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                      <div className="font-bold text-sm text-[#142B4A] flex items-center gap-1.5">
                        <Palette className="w-4 h-4 text-[#F28C28]" />
                        <span>Customer Design Service Brief (12 Fields)</span>
                      </div>
                      {selectedArtwork.designBrief ? (
                        <div className="grid sm:grid-cols-2 gap-3">
                          {Object.entries(selectedArtwork.designBrief).map(([k, v]) => (
                            <div key={k} className="rounded-lg bg-slate-50 border border-slate-200 p-2.5">
                              <div className="text-[10px] font-bold uppercase text-slate-500">
                                {k.replace(/([A-Z])/g, ' $1')}
                              </div>
                              <div className="text-[#142B4A] mt-0.5 whitespace-pre-line">
                                {v ? String(v) : '—'}
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-slate-500">
                          No separate 12-field design brief submitted for this request.
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {/* TAB 3: FILES, PROOFS & PRODUCTION MASTER */}
                {activeTab === 'files' && (
                  <div className="space-y-5 text-xs">
                    {/* Version & File Switcher + Honest Preview */}
                    <div className="space-y-3">
                      {selectedArtwork.versions.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {selectedArtwork.versions.map((ver) => (
                            <button
                              key={ver.id}
                              type="button"
                              onClick={() => {
                                setSelectedVersionId(ver.id);
                                setSelectedFileId(ver.files[0]?.id ?? null);
                              }}
                              className={`px-3 py-1.5 rounded-lg border text-left cursor-pointer ${
                                selectedVersion?.id === ver.id
                                  ? 'bg-[#FFF4E8] border-[#F28C28] text-[#142B4A] font-bold'
                                  : 'bg-white border-slate-200 text-slate-700'
                              }`}
                            >
                              {ver.versionLabel} ({ver.versionType})
                              {ver.isWithdrawn ? ' [WITHDRAWN]' : ''}
                              {ver.id === selectedArtwork.approvedVersionId ? ' [APPROVED]' : ''}
                            </button>
                          ))}
                        </div>
                      )}

                      {selectedVersion && selectedVersion.files.length > 0 && (
                        <div className="space-y-2">
                          <div className="flex flex-wrap gap-2">
                            {selectedVersion.files.map((f) => (
                              <div
                                key={f.id}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1"
                              >
                                <button
                                  type="button"
                                  onClick={() => setSelectedFileId(f.id)}
                                  className={`px-2 py-1 rounded font-semibold cursor-pointer ${
                                    selectedFile?.id === f.id
                                      ? 'bg-[#142B4A] text-white'
                                      : 'text-[#142B4A]'
                                  }`}
                                >
                                  {f.originalFilename} [{f.securityStatus}]
                                </button>
                                {canManageStorage && (
                                  <>
                                    {f.securityStatus !== 'quarantined' ? (
                                      <button
                                        type="button"
                                        title="Quarantine file"
                                        onClick={() => void handleFileLifecycle(f.id, 'quarantine')}
                                        className="p-1 text-red-700 hover:bg-red-50 rounded cursor-pointer"
                                      >
                                        <ShieldAlert className="w-3.5 h-3.5" />
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        title="Verify file safe"
                                        onClick={() => void handleFileLifecycle(f.id, 'verify_safe')}
                                        className="p-1 text-emerald-700 hover:bg-emerald-50 rounded cursor-pointer"
                                      >
                                        <ShieldCheck className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      title="Archive file"
                                      onClick={() => void handleFileLifecycle(f.id, 'archive')}
                                      className="p-1 text-slate-600 hover:bg-slate-200 rounded cursor-pointer"
                                    >
                                      <Archive className="w-3.5 h-3.5" />
                                    </button>
                                  </>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <ArtworkPreviewViewer
                        file={selectedFile}
                        annotations={selectedArtwork.feedback.filter(
                          (f) => f.artworkVersionId === selectedVersion?.id,
                        )}
                        allowAnnotationClick={selectedFile?.previewMode === 'raster_image'}
                        pendingPin={pendingPin}
                        onSelectPin={setPendingPin}
                      />

                      {/* Withdraw Proof */}
                      {canSubmitProof &&
                        selectedVersion &&
                        selectedVersion.versionType === 'proof' &&
                        !selectedVersion.isWithdrawn && (
                          <div className="rounded-lg border border-red-200 bg-red-50/60 p-3 flex flex-col sm:flex-row gap-2 sm:items-center">
                            <input
                              type="text"
                              value={withdrawReason}
                              onChange={(e) => setWithdrawReason(e.target.value)}
                              placeholder="Reason to withdraw active proof (min 5 chars)..."
                              className="h-9 px-3 rounded-lg border border-red-300 bg-white flex-1"
                            />
                            <Button type="button" variant="outline" onClick={() => void handleWithdrawProof()}>
                              Withdraw {selectedVersion.versionLabel}
                            </Button>
                          </div>
                        )}
                    </div>

                    {/* Submit Proof Form */}
                    {canSubmitProof && (
                      <form
                        onSubmit={(e) => void handleSubmitProof(e)}
                        className="rounded-xl border border-slate-200 p-4 space-y-3"
                      >
                        <div className="font-bold text-[#142B4A] flex items-center gap-1.5">
                          <Upload className="w-4 h-4 text-[#F28C28]" />
                          <span>Publish Customer Artwork Proof (New Immutable Version)</span>
                        </div>
                        <div className="grid sm:grid-cols-3 gap-2.5">
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">Component</label>
                            <select
                              value={proofComponent}
                              onChange={(e) => setProofComponent(e.target.value as ArtworkComponent)}
                              className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white"
                            >
                              <option value="print_ready_file">Print-Ready Proof</option>
                              <option value="front_side">Front Side Proof</option>
                              <option value="back_side">Back Side Proof</option>
                              <option value="book_cover">Book Cover Proof</option>
                              <option value="inner_pages">Inner Pages Proof</option>
                              <option value="packaging_dieline">Dieline Proof</option>
                              <option value="mockup">3D / Visual Mockup</option>
                            </select>
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Resolves Revision
                            </label>
                            <select
                              value={proofResolvesRevisionId}
                              onChange={(e) => setProofResolvesRevisionId(e.target.value)}
                              className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white"
                            >
                              <option value="">None / Initial Proof</option>
                              {selectedArtwork.revisions
                                .filter((r) => r.status !== 'closed')
                                .map((r) => (
                                  <option key={r.id} value={r.id}>
                                    #{r.id} ({r.status}): {r.feedbackText.slice(0, 35)}...
                                  </option>
                                ))}
                            </select>
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Proof Files *
                            </label>
                            <input
                              type="file"
                              multiple
                              accept=".pdf,.png,.jpg,.jpeg,.tif,.tiff,.ai,.psd,.cdr"
                              onChange={(e) =>
                                setProofFiles(Array.from(e.target.files || []).slice(0, 5))
                              }
                              className="w-full text-xs"
                            />
                          </div>
                        </div>
                        <div className="grid sm:grid-cols-2 gap-2.5">
                          <input
                            type="text"
                            value={proofInstructions}
                            onChange={(e) => setProofInstructions(e.target.value)}
                            placeholder="Approval instructions for customer (e.g., check phone # & bleed)..."
                            className="h-9 px-3 rounded-lg border border-slate-300"
                          />
                          <input
                            type="text"
                            value={proofComments}
                            onChange={(e) => setProofComments(e.target.value)}
                            placeholder="Designer notes..."
                            className="h-9 px-3 rounded-lg border border-slate-300"
                          />
                        </div>
                        <label className="inline-flex items-center gap-2 cursor-pointer font-semibold text-[#142B4A]">
                          <input
                            type="checkbox"
                            checked={proofCustomerVisible}
                            onChange={(e) => setProofCustomerVisible(e.target.checked)}
                          />
                          <span>Immediately publish proof for customer review & approval</span>
                        </label>
                        {proofProgress !== null && (
                          <div className="flex items-center gap-3">
                            <div className="flex-1 h-2 bg-slate-200 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-[#F28C28]"
                                style={{ width: `${proofProgress}%` }}
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => proofAbortRef.current?.abort()}
                              className="text-red-700 font-semibold cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5 inline" /> Cancel
                            </button>
                          </div>
                        )}
                        <div>
                          <Button type="submit" variant="primary" disabled={proofProgress !== null}>
                            Submit Proof Version
                          </Button>
                        </div>
                      </form>
                    )}

                    {/* Source / Production Master Upload */}
                    {(canUploadSource || canManageProduction) && (
                      <form
                        onSubmit={(e) => void handleUploadExtraFiles(e)}
                        className="rounded-xl border border-slate-200 p-4 space-y-3"
                      >
                        <div className="font-bold text-[#142B4A]">
                          Upload Editable Designer Source or Production Master Package
                        </div>
                        <div className="grid sm:grid-cols-3 gap-2.5">
                          <select
                            value={extraMode}
                            onChange={(e) =>
                              setExtraMode(e.target.value as 'source-files' | 'production-files')
                            }
                            className="h-9 px-2.5 rounded-lg border border-slate-300 bg-white"
                          >
                            {canUploadSource && (
                              <option value="source-files">Editable Designer Source (.ai/.psd/.cdr)</option>
                            )}
                            {canManageProduction && (
                              <option value="production-files">
                                Final Production Master (Press-Ready)
                              </option>
                            )}
                          </select>
                          <select
                            value={extraComponent}
                            onChange={(e) => setExtraComponent(e.target.value as ArtworkComponent)}
                            className="h-9 px-2.5 rounded-lg border border-slate-300 bg-white"
                          >
                            <option value="print_ready_file">Print-Ready File</option>
                            <option value="front_side">Front Side</option>
                            <option value="back_side">Back Side</option>
                            <option value="packaging_dieline">Packaging Dieline</option>
                            <option value="separation_ref">Color Separation</option>
                          </select>
                          <input
                            type="file"
                            multiple
                            onChange={(e) =>
                              setExtraFiles(Array.from(e.target.files || []).slice(0, 5))
                            }
                            className="text-xs"
                          />
                        </div>
                        {extraMode === 'production-files' && (
                          <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded p-2">
                            Production Master upload enforces valid Customer Approval + Passed
                            Prepress Check on the request.
                          </div>
                        )}
                        <input
                          type="text"
                          value={extraComments}
                          onChange={(e) => setExtraComments(e.target.value)}
                          placeholder="Version comment / plate / separation notes..."
                          className="w-full h-9 px-3 rounded-lg border border-slate-300"
                        />
                        {extraProgress !== null && (
                          <div className="flex items-center gap-3">
                            <div className="flex-1 h-2 bg-slate-200 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-[#142B4A]"
                                style={{ width: `${extraProgress}%` }}
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => extraAbortRef.current?.abort()}
                              className="text-red-700 font-semibold cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        )}
                        <Button type="submit" variant="outline" disabled={extraProgress !== null}>
                          Upload {extraMode === 'production-files' ? 'Production Master' : 'Source Files'}
                        </Button>
                      </form>
                    )}
                  </div>
                )}

                {/* TAB 4: 18-CHECK PREPRESS VERIFICATION */}
                {activeTab === 'prepress' && (
                  <div className="space-y-5 text-xs">
                    {/* Automated File Diagnostics vs Manual Prepress Separation */}
                    <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-4 space-y-2">
                      <div className="font-bold text-[#142B4A]">
                        Automated File Metadata Extracted (Read-Only Diagnostics)
                      </div>
                      {selectedFile ? (
                        <div className="grid sm:grid-cols-3 gap-2">
                          <div>File: <strong>{selectedFile.originalFilename}</strong></div>
                          <div>MIME: <strong>{selectedFile.mimeType}</strong></div>
                          <div>Security: <strong className="uppercase">{selectedFile.securityStatus}</strong></div>
                          <div>
                            Pixels:{' '}
                            <strong>
                              {typeof selectedFile.metadata?.widthPx === 'number'
                                ? `${selectedFile.metadata.widthPx}×${selectedFile.metadata.heightPx}px`
                                : 'Non-raster / manual inspect'}
                            </strong>
                          </div>
                          <div>
                            DPI Header:{' '}
                            <strong>
                              {typeof selectedFile.metadata?.dpiX === 'number'
                                ? `${selectedFile.metadata.dpiX} DPI`
                                : 'Unembedded / check in vector app'}
                            </strong>
                          </div>
                          <div>
                            SHA-256:{' '}
                            <span className="font-mono">{selectedFile.sha256Hash.slice(0, 14)}…</span>
                          </div>
                        </div>
                      ) : (
                        <p className="text-slate-600">Select a version/file in Tab 3 to inspect metadata.</p>
                      )}
                    </div>

                    {canPrepress && selectedVersion ? (
                      <form onSubmit={(e) => void handlePrepressSubmit(e)} className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="font-bold text-sm text-[#142B4A] flex items-center gap-1.5">
                            <ClipboardCheck className="w-4 h-4 text-[#F28C28]" />
                            <span>
                              Manual Prepress Verification — {selectedVersion.versionLabel}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={handleMarkMandatoryPassed}
                            className="px-3 py-1 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-900 font-semibold cursor-pointer"
                          >
                            Mark Mandatory Checks Passed
                          </button>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                          <div>
                            <label className="block font-semibold mb-1">Review Decision *</label>
                            <select
                              value={prepDecision}
                              onChange={(e) => setPrepDecision(e.target.value as PrepressDecision)}
                              className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white font-semibold"
                            >
                              <option value="passed">Passed</option>
                              <option value="passed_with_warnings">Passed with Warnings</option>
                              <option value="correction_required">Correction Required</option>
                              <option value="failed">Failed</option>
                            </select>
                          </div>
                          <div>
                            <label className="block font-semibold mb-1">Measured Width</label>
                            <input
                              type="text"
                              value={prepWidth}
                              onChange={(e) => setPrepWidth(e.target.value)}
                              className="w-full h-9 px-2.5 rounded-lg border border-slate-300"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold mb-1">Measured Height</label>
                            <input
                              type="text"
                              value={prepHeight}
                              onChange={(e) => setPrepHeight(e.target.value)}
                              className="w-full h-9 px-2.5 rounded-lg border border-slate-300"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold mb-1">Verified DPI</label>
                            <input
                              type="number"
                              value={prepDpi}
                              onChange={(e) => setPrepDpi(e.target.value)}
                              className="w-full h-9 px-2.5 rounded-lg border border-slate-300"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold mb-1">Color Mode</label>
                            <input
                              type="text"
                              value={prepColorMode}
                              onChange={(e) => setPrepColorMode(e.target.value)}
                              className="w-full h-9 px-2.5 rounded-lg border border-slate-300"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold mb-1">Page Count</label>
                            <input
                              type="number"
                              min={1}
                              value={prepPages}
                              onChange={(e) => setPrepPages(e.target.value)}
                              className="w-full h-9 px-2.5 rounded-lg border border-slate-300"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold mb-1">Bleed Verified</label>
                            <select
                              value={prepBleed}
                              onChange={(e) => setPrepBleed(e.target.value as CheckOutcome)}
                              className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white"
                            >
                              {OUTCOME_OPTIONS.map((o) => (
                                <option key={o.value} value={o.value}>{o.label}</option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block font-semibold mb-1">Safe Area Verified</label>
                            <select
                              value={prepSafe}
                              onChange={(e) => setPrepSafe(e.target.value as CheckOutcome)}
                              className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white"
                            >
                              {OUTCOME_OPTIONS.map((o) => (
                                <option key={o.value} value={o.value}>{o.label}</option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block font-semibold mb-1">Fonts Verified</label>
                            <select
                              value={prepFonts}
                              onChange={(e) => setPrepFonts(e.target.value as CheckOutcome)}
                              className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white"
                            >
                              {OUTCOME_OPTIONS.map((o) => (
                                <option key={o.value} value={o.value}>{o.label}</option>
                              ))}
                            </select>
                          </div>
                        </div>

                        {/* 18-Check Matrix */}
                        <div className="border border-slate-200 rounded-xl overflow-hidden">
                          <div className="bg-[#F7F8FA] px-3 py-2 font-bold text-[#142B4A] border-b border-slate-200">
                            18-Item Commercial Prepress Checklist
                          </div>
                          <div className="divide-y divide-slate-200 max-h-80 overflow-y-auto">
                            {PREPRESS_18_CHECKLIST_CATALOG.map((item, idx) => {
                              const st = checklistState[item.key];
                              return (
                                <div
                                  key={item.key}
                                  className="p-2.5 grid sm:grid-cols-12 gap-2 items-center"
                                >
                                  <div className="sm:col-span-5">
                                    <span className="font-mono text-[10px] text-slate-400 mr-1.5">
                                      {String(idx + 1).padStart(2, '0')}
                                    </span>
                                    <span className="font-semibold text-[#142B4A]">
                                      {item.labelEn}
                                    </span>
                                    {item.mandatory && (
                                      <span className="ml-1.5 text-[10px] font-bold text-red-700">
                                        *REQ
                                      </span>
                                    )}
                                  </div>
                                  <div className="sm:col-span-3">
                                    <select
                                      value={st?.outcome || 'unverified'}
                                      onChange={(e) =>
                                        setChecklistState((prev) => ({
                                          ...prev,
                                          [item.key]: {
                                            ...prev[item.key],
                                            outcome: e.target.value as CheckOutcome,
                                          },
                                        }))
                                      }
                                      className="w-full h-8 px-2 rounded border border-slate-300 bg-white"
                                    >
                                      {OUTCOME_OPTIONS.map((o) => (
                                        <option key={o.value} value={o.value}>
                                          {o.label}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                  <div className="sm:col-span-4">
                                    <input
                                      type="text"
                                      value={st?.notes || ''}
                                      onChange={(e) =>
                                        setChecklistState((prev) => ({
                                          ...prev,
                                          [item.key]: {
                                            ...prev[item.key],
                                            notes: e.target.value,
                                          },
                                        }))
                                      }
                                      placeholder="Measured / inspection note..."
                                      className="w-full h-8 px-2 rounded border border-slate-300"
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        <div className="grid sm:grid-cols-2 gap-2.5">
                          <textarea
                            rows={2}
                            value={prepWarnings}
                            onChange={(e) => setPrepWarnings(e.target.value)}
                            placeholder="Warnings summary (if passed_with_warnings)..."
                            className="w-full rounded-lg border border-slate-300 p-2"
                          />
                          <textarea
                            rows={2}
                            value={prepRejection}
                            onChange={(e) => setPrepRejection(e.target.value)}
                            placeholder="Rejection / correction instructions (required on fail/correction)..."
                            className="w-full rounded-lg border border-slate-300 p-2"
                          />
                        </div>
                        <input
                          type="text"
                          value={prepNotes}
                          onChange={(e) => setPrepNotes(e.target.value)}
                          placeholder="Prepress operator notes..."
                          className="w-full h-9 px-3 rounded-lg border border-slate-300"
                        />
                        <Button type="submit" variant="primary">
                          Record Prepress Review
                        </Button>
                      </form>
                    ) : (
                      <p className="text-slate-500">
                        Select a version (and ensure prepress review permission) to submit verification.
                      </p>
                    )}

                    {/* Past Prepress Reviews */}
                    {selectedArtwork.prepressReviews.length > 0 && (
                      <div className="space-y-2 pt-3 border-t border-slate-200">
                        <div className="font-bold text-[#142B4A]">Logged Prepress Reviews</div>
                        {selectedArtwork.prepressReviews.map((pr) => (
                          <div key={pr.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1">
                            <div className="flex justify-between font-bold text-[#142B4A]">
                              <span className="uppercase">{pr.reviewDecision.replace(/_/g, ' ')}</span>
                              <span>{formatDisplayDate(pr.reviewedAt)}</span>
                            </div>
                            <div className="text-slate-600">
                              Reviewer: {pr.reviewerName || 'Prepress'} · DPI:{' '}
                              {pr.verifiedResolutionDpi ?? '—'} · Color:{' '}
                              {pr.verifiedColorMode ?? '—'} · Bleed: {pr.bleedVerified} · Safe:{' '}
                              {pr.safeAreaVerified} · Fonts: {pr.fontsVerified}
                            </div>
                            {pr.rejectionReasons && (
                              <div className="text-red-800 font-medium">{pr.rejectionReasons}</div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 5: FEEDBACK & REVISIONS */}
                {activeTab === 'revisions' && (
                  <div className="space-y-5 text-xs">
                    {/* Revision Requests Queue */}
                    <div className="space-y-2.5">
                      <div className="font-bold text-sm text-[#142B4A]">
                        Customer Revision Requests ({selectedArtwork.revisions.length})
                      </div>
                      {selectedArtwork.revisions.length === 0 ? (
                        <p className="text-slate-500">No revision requests logged.</p>
                      ) : (
                        selectedArtwork.revisions.map((rev) => (
                          <div
                            key={rev.id}
                            className="rounded-xl border border-slate-200 bg-[#F7F8FA] p-3.5 space-y-2"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-bold text-[#142B4A] uppercase">
                                Rev #{rev.id} · {(rev.revisionCategory || 'general').replace(/_/g, ' ')} ·{' '}
                                {rev.status.replace(/_/g, ' ')}
                              </span>
                              <div className="flex items-center gap-2">
                                {rev.isChargeable && (
                                  <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-bold">
                                    Chargeable +{formatBdt(rev.additionalChargeAmount)}
                                  </span>
                                )}
                                {canManageRevisions && rev.status !== 'closed' && (
                                  <button
                                    type="button"
                                    onClick={() => setRevTargetId(rev.id)}
                                    className="px-2.5 py-1 rounded border border-[#142B4A] text-[#142B4A] font-semibold cursor-pointer bg-white"
                                  >
                                    Manage Revision
                                  </button>
                                )}
                              </div>
                            </div>
                            <p className="text-slate-800">{rev.feedbackText}</p>
                            {rev.resolutionNotes && (
                              <p className="text-emerald-800 font-medium">
                                Resolution: {rev.resolutionNotes}
                              </p>
                            )}

                            {revTargetId === rev.id && (
                              <form
                                onSubmit={(e) => void handleUpdateRevision(e)}
                                className="rounded-lg border border-slate-300 bg-white p-3 space-y-2.5 mt-2"
                              >
                                <div className="grid sm:grid-cols-2 gap-2">
                                  <select
                                    value={revNextStatus}
                                    onChange={(e) =>
                                      setRevNextStatus(e.target.value as typeof revNextStatus)
                                    }
                                    className="h-9 px-2 rounded-lg border border-slate-300 bg-white"
                                  >
                                    <option value="in_review">In Review</option>
                                    <option value="accepted">Accepted</option>
                                    <option value="in_progress">In Progress</option>
                                    <option value="addressed">Addressed</option>
                                    <option value="closed">Closed</option>
                                  </select>
                                  <select
                                    value={revResolvedVerId}
                                    onChange={(e) => setRevResolvedVerId(e.target.value)}
                                    className="h-9 px-2 rounded-lg border border-slate-300 bg-white"
                                  >
                                    <option value="">Resolved Version (optional)</option>
                                    {selectedArtwork.versions.map((v) => (
                                      <option key={v.id} value={v.id}>
                                        {v.versionLabel} ({v.versionType})
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <input
                                  type="text"
                                  value={revResNotes}
                                  onChange={(e) => setRevResNotes(e.target.value)}
                                  placeholder="Designer resolution notes..."
                                  className="w-full h-9 px-3 rounded-lg border border-slate-300"
                                />
                                {canAdjustOrder && (
                                  <div className="flex flex-wrap items-center gap-3">
                                    <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold text-amber-900">
                                      <input
                                        type="checkbox"
                                        checked={revApplyCharge}
                                        onChange={(e) => setRevApplyCharge(e.target.checked)}
                                      />
                                      <span>Apply extra revision surcharge to Order (BDT)</span>
                                    </label>
                                    {revApplyCharge && (
                                      <input
                                        type="number"
                                        min={1}
                                        step="1"
                                        value={revChargeAmt}
                                        onChange={(e) => setRevChargeAmt(e.target.value)}
                                        placeholder="BDT amount"
                                        className="h-8 w-32 px-2 rounded border border-slate-300"
                                      />
                                    )}
                                  </div>
                                )}
                                <div className="flex gap-2">
                                  <Button type="submit" variant="primary">Save Revision Update</Button>
                                  <Button type="button" variant="outline" onClick={() => setRevTargetId(null)}>
                                    Cancel
                                  </Button>
                                </div>
                              </form>
                            )}
                          </div>
                        ))
                      )}
                    </div>

                    {/* Feedback Composer */}
                    {selectedVersion && (
                      <form
                        onSubmit={(e) => void handleAdminFeedbackSubmit(e)}
                        className="rounded-xl border border-slate-200 p-4 space-y-2.5"
                      >
                        <div className="font-bold text-[#142B4A] flex flex-wrap items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5">
                            <MessageSquare className="w-4 h-4 text-[#F28C28]" />
                            <span>Post Feedback / Pin Note on {selectedVersion.versionLabel}</span>
                          </span>
                          {pendingPin && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FFF4E8] border border-[#F28C28] text-[#142B4A]">
                              <Pin className="w-3 h-3 text-[#F28C28]" />
                              Pin ({pendingPin.xPct}%, {pendingPin.yPct}%)
                            </span>
                          )}
                        </div>
                        <div className="grid sm:grid-cols-3 gap-2">
                          <select
                            value={fbCategory}
                            onChange={(e) => setFbCategory(e.target.value as FeedbackCategory)}
                            className="h-9 px-2 rounded-lg border border-slate-300 bg-white"
                          >
                            <option value="general">General</option>
                            <option value="text_correction">Text Correction</option>
                            <option value="color_correction">Color Correction</option>
                            <option value="layout_correction">Layout Correction</option>
                            <option value="image_replacement">Image Replacement</option>
                            <option value="size_correction">Size Correction</option>
                          </select>
                          <input
                            type="text"
                            value={fbComponent}
                            onChange={(e) => setFbComponent(e.target.value)}
                            placeholder="Component (optional)"
                            className="h-9 px-2.5 rounded-lg border border-slate-300"
                          />
                          <input
                            type="number"
                            min={1}
                            value={fbPage}
                            onChange={(e) => setFbPage(e.target.value)}
                            placeholder="Page # (optional)"
                            className="h-9 px-2.5 rounded-lg border border-slate-300"
                          />
                        </div>
                        <textarea
                          rows={2}
                          value={fbComment}
                          onChange={(e) => setFbComment(e.target.value)}
                          placeholder="Feedback note..."
                          className="w-full rounded-lg border border-slate-300 p-2"
                        />
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="inline-flex items-center gap-2 cursor-pointer font-semibold">
                            <input
                              type="checkbox"
                              checked={fbInternal}
                              onChange={(e) => setFbInternal(e.target.checked)}
                            />
                            <span>Internal studio note only (hidden from customer)</span>
                          </label>
                          <Button type="submit" variant="outline">Post Note</Button>
                        </div>
                      </form>
                    )}

                    {/* All Feedback */}
                    {selectedArtwork.feedback.length > 0 && (
                      <div className="space-y-2">
                        {selectedArtwork.feedback.map((fb) => (
                          <div
                            key={fb.id}
                            className={`rounded-lg border p-3 space-y-1 ${
                              fb.isInternal
                                ? 'bg-amber-50/60 border-amber-200'
                                : 'bg-slate-50 border-slate-200'
                            }`}
                          >
                            <div className="flex justify-between text-slate-500">
                              <span>
                                <strong className="text-[#142B4A]">
                                  {fb.authorName || fb.authorRole}
                                </strong>{' '}
                                · {fb.feedbackCategory}
                                {fb.isInternal ? ' · [INTERNAL]' : ''}
                                {fb.annotationXPct !== null
                                  ? ` · Pin (${fb.annotationXPct}%, ${fb.annotationYPct}%)`
                                  : ''}
                              </span>
                              <span>{formatDisplayDate(fb.createdAt)}</span>
                            </div>
                            <p className="text-slate-800">{fb.commentText}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 6: APPROVALS, STAGE & PRODUCTION RELEASE GATE */}
                {activeTab === 'approvals' && (
                  <div className="space-y-5 text-xs">
                    {/* Customer Approval Records */}
                    <div className="space-y-2">
                      <div className="font-bold text-sm text-[#142B4A]">
                        Customer Proof Approval Audit
                      </div>
                      {selectedArtwork.approvals.length === 0 ? (
                        <p className="text-slate-500">No proof approvals recorded yet.</p>
                      ) : (
                        selectedArtwork.approvals.map((app) => (
                          <div
                            key={app.id}
                            className={`rounded-lg border p-3 space-y-1 ${
                              app.isValid
                                ? 'bg-emerald-50 border-emerald-200'
                                : 'bg-slate-50 border-slate-200'
                            }`}
                          >
                            <div className="flex justify-between font-bold">
                              <span>
                                {app.decision.toUpperCase()} · {app.approvalChannel.replace(/_/g, ' ')}{' '}
                                ({app.approvalStatementVersion})
                              </span>
                              <span>{app.isValid ? 'VALID' : 'INVALIDATED'}</span>
                            </div>
                            <div>
                              By: {app.decidedByName || 'Customer'} ·{' '}
                              {formatDisplayDate(app.decidedAt)}
                              {app.evidenceReference ? ` · Ref: ${app.evidenceReference}` : ''}
                            </div>
                            {app.approvedFileChecksum && (
                              <div className="font-mono text-[11px] text-slate-600">
                                Checksum: {app.approvedFileChecksum}
                              </div>
                            )}
                          </div>
                        ))
                      )}
                    </div>

                    <div className="grid sm:grid-cols-2 gap-4">
                      {canRecordApproval && selectedVersion && (
                        <form
                          onSubmit={(e) => void handleStaffApprovalSubmit(e)}
                          className="rounded-xl border border-slate-200 p-4 space-y-2.5"
                        >
                          <div className="font-bold text-[#142B4A]">
                            Staff-Assisted Customer Approval ({selectedVersion.versionLabel})
                          </div>
                          <select
                            value={staffChannel}
                            onChange={(e) =>
                              setStaffChannel(e.target.value as typeof staffChannel)
                            }
                            className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white"
                          >
                            <option value="staff_whatsapp">WhatsApp Verified</option>
                            <option value="staff_telephone">Telephone Verified</option>
                            <option value="staff_in_person">In-Person Counter Sign-off</option>
                            <option value="staff_email">Email Confirmation</option>
                          </select>
                          <input
                            type="text"
                            required
                            value={staffEvidence}
                            onChange={(e) => setStaffEvidence(e.target.value)}
                            placeholder="Evidence Ref (e.g., WhatsApp msg time / counter slip #)..."
                            className="w-full h-9 px-3 rounded-lg border border-slate-300"
                          />
                          <input
                            type="text"
                            value={staffComments}
                            onChange={(e) => setStaffComments(e.target.value)}
                            placeholder="Approval note..."
                            className="w-full h-9 px-3 rounded-lg border border-slate-300"
                          />
                          <Button type="submit" variant="outline">
                            Record Assisted Customer Approval
                          </Button>
                        </form>
                      )}

                      {canTransitionStage && (
                        <form
                          onSubmit={(e) => void handleStageTransition(e)}
                          className="rounded-xl border border-slate-200 p-4 space-y-2.5"
                        >
                          <div className="font-bold text-[#142B4A]">Manual Stage Transition</div>
                          <select
                            value={manualStage}
                            onChange={(e) => setManualStage(e.target.value as ArtworkStageKey)}
                            className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white"
                          >
                            {ARTWORK_STAGE_KEYS.map((s) => (
                              <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
                            ))}
                          </select>
                          <input
                            type="text"
                            value={manualStageReason}
                            onChange={(e) => setManualStageReason(e.target.value)}
                            placeholder="Transition reason..."
                            className="w-full h-9 px-3 rounded-lg border border-slate-300"
                          />
                          <label className="inline-flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={manualStageVisible}
                              onChange={(e) => setManualStageVisible(e.target.checked)}
                            />
                            <span>Visible to customer</span>
                          </label>
                          <div>
                            <Button type="submit" variant="outline">Move Stage</Button>
                          </div>
                        </form>
                      )}
                    </div>

                    {/* Order-Level Production Release Gate & Phase 10 Contract */}
                    <div className="rounded-xl border-2 border-[#142B4A]/20 bg-[#F7F8FA] p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-bold text-sm text-[#142B4A] flex items-center gap-1.5">
                          <Lock className="w-4 h-4 text-[#F28C28]" />
                          <span>Production Release Gate & Phase 10 Contract</span>
                        </div>
                        {contract && (
                          <span
                            className={`px-2.5 py-0.5 rounded text-[11px] font-bold ${
                              contract.allArtworkItemsReady
                                ? 'bg-emerald-100 text-emerald-900'
                                : 'bg-amber-100 text-amber-900'
                            }`}
                          >
                            {contract.allArtworkItemsReady
                              ? 'ALL ORDER ARTWORK READY FOR PHASE 10'
                              : 'ORDER HAS PENDING ARTWORK BLOCKERS'}
                          </span>
                        )}
                      </div>

                      {contract && (
                        <div className="space-y-2">
                          {contract.items.map((ci) => (
                            <div
                              key={ci.orderItemId}
                              className="rounded-lg border border-slate-200 bg-white p-3 space-y-1.5"
                            >
                              <div className="flex justify-between font-bold text-[#142B4A]">
                                <span>
                                  {ci.productNameEn} (Qty: {ci.quantity}) —{' '}
                                  {ci.requestNumber || 'No Request'}
                                </span>
                                <span
                                  className={
                                    ci.productionReady ? 'text-emerald-700' : 'text-amber-700'
                                  }
                                >
                                  {ci.productionReady ? 'READY' : 'BLOCKED'}
                                </span>
                              </div>
                              {ci.readinessBlockers.length > 0 && (
                                <ul className="space-y-1 text-red-800">
                                  {ci.readinessBlockers.map((b) => (
                                    <li key={b.code} className="flex items-center gap-1.5">
                                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                      <span>{b.messageEn}</span>
                                    </li>
                                  ))}
                                </ul>
                              )}
                              {ci.productionFiles.length > 0 && (
                                <div className="text-emerald-800">
                                  Production Files:{' '}
                                  {ci.productionFiles.map((pf) => pf.originalFilename).join(', ')}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      {canManageProduction && !selectedArtwork.isProductionReady && (
                        <Button type="button" variant="primary" onClick={() => void handleReleaseProduction()}>
                          <CheckCircle2 className="w-4 h-4 mr-1.5 inline" />
                          Release This Artwork Request for Production
                        </Button>
                      )}
                    </div>
                  </div>
                )}

                {/* TAB 7: AUDIT & STAGE HISTORY */}
                {activeTab === 'history' && (
                  <div className="space-y-4 text-xs">
                    <div className="font-bold text-sm text-[#142B4A] flex items-center gap-1.5">
                      <History className="w-4 h-4 text-[#F28C28]" />
                      <span>Complete Stage Transition & Assignment Audit Trail</span>
                    </div>
                    <ol className="space-y-2.5 border-l-2 border-slate-200 pl-4 ml-1.5">
                      {selectedArtwork.history.map((h) => (
                        <li key={h.id} className="relative">
                          <span className="w-2.5 h-2.5 rounded-full bg-[#F28C28] absolute -left-[21px] top-1 ring-2 ring-white" />
                          <div className="flex justify-between font-bold text-[#142B4A]">
                            <span>
                              {h.fromStageKey ? `${h.fromStageKey} → ` : ''}
                              {h.toStageNameEn}
                              {!h.isCustomerVisible ? ' [INTERNAL]' : ''}
                            </span>
                            <span className="text-slate-500">{formatDisplayDate(h.createdAt)}</span>
                          </div>
                          <div className="text-slate-600">
                            By: {h.changedByName || 'System'}
                            {h.notes ? ` — ${h.notes}` : ''}
                          </div>
                        </li>
                      ))}
                    </ol>

                    {selectedArtwork.assignments && selectedArtwork.assignments.length > 0 && (
                      <div className="pt-3 border-t border-slate-200 space-y-2">
                        <div className="font-bold text-[#142B4A]">Designer Assignment Log</div>
                        {selectedArtwork.assignments.map((a) => (
                          <div key={a.id} className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                            <strong>{a.actionType.toUpperCase()}</strong> · Designer:{' '}
                            {a.designerName || 'N/A'} · By: {a.assignedByName || 'Admin'} ·{' '}
                            {formatDisplayDate(a.createdAt)}
                            {a.notes ? ` — ${a.notes}` : ''}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
