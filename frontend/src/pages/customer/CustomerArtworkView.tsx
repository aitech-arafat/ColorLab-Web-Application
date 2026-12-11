import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileCheck2,
  FilePlus2,
  History,
  Layers,
  MessageSquarePlus,
  Palette,
  Pin,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { useLanguage } from '../../app/LanguageContext';
import { ArtworkPreviewViewer } from '../../components/artwork/ArtworkPreviewViewer';
import { ArtworkStageStepper } from '../../components/artwork/ArtworkStageStepper';
import { Button, StateNotice } from '../../components/ui/Primitives';
import { artworkApi } from '../../services/artworkApi';
import type {
  ArtworkComponent,
  ArtworkDetailView,
  ArtworkFileCategory,
  ArtworkFileView,
  ArtworkSummaryItem,
  DesignBriefPayload,
  FeedbackCategory,
  ReusableArtworkFileItem,
} from '../../types/artwork';
import { formatBdt, formatDisplayDate } from '../../utils/formatters';

const ACTION_REQUIRED_STAGES = new Set(['customer_upload', 'customer_preview', 'design_revision']);

const FEEDBACK_CATEGORIES: { value: FeedbackCategory; en: string; bn: string }[] = [
  { value: 'general', en: 'General Comment', bn: 'সাধারণ মন্তব্য' },
  { value: 'text_correction', en: 'Text / Spelling Correction', bn: 'লেখা / বানান সংশোধন' },
  { value: 'color_correction', en: 'Color / Tone Adjustment', bn: 'রঙ / টোন সমন্বয়' },
  { value: 'layout_correction', en: 'Layout / Alignment Change', bn: 'লেআউট / অ্যালাইনমেন্ট পরিবর্তন' },
  { value: 'image_replacement', en: 'Image Replacement', bn: 'ছবি পরিবর্তন' },
  { value: 'logo_correction', en: 'Logo Placement / Sizing', bn: 'লোগো অবস্থান / সাইজ' },
  { value: 'size_correction', en: 'Trim / Margin Sizing', bn: 'সাইজ / মার্জিন সংশোধন' },
  { value: 'content_update', en: 'Content Update', bn: 'তথ্য হালনাগাদ' },
  { value: 'other', en: 'Other', bn: 'অন্যান্য' },
];

const ARTWORK_COMPONENTS: { value: ArtworkComponent; en: string; bn: string }[] = [
  { value: 'print_ready_file', en: 'Print-Ready Master File', bn: 'প্রিন্ট-রেডি ফাইল' },
  { value: 'front_side', en: 'Front Side', bn: 'সামনের অংশ' },
  { value: 'back_side', en: 'Back Side', bn: 'পিছনের অংশ' },
  { value: 'book_cover', en: 'Book / Catalog Cover', bn: 'বই / ক্যাটালগ কভার' },
  { value: 'inner_pages', en: 'Inner Pages', bn: 'ভিতরের পৃষ্ঠা' },
  { value: 'packaging_dieline', en: 'Packaging Dieline', bn: 'প্যাকেজিং ডাই-লাইন' },
  { value: 'logo_asset', en: 'Logo Asset', bn: 'লোগো ফাইল' },
  { value: 'reference_image', en: 'Reference / Sample Image', bn: 'রেফারেন্স ছবি' },
  { value: 'other', en: 'Supporting Document', bn: 'সহায়ক ফাইল' },
];

function getStageBadgeStyle(stageKey: string, isOnHold: boolean): string {
  if (isOnHold) return 'bg-red-50 text-red-800 border-red-200';
  switch (stageKey) {
    case 'customer_approval':
    case 'production_approval':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'customer_preview':
    case 'customer_upload':
    case 'design_revision':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    default:
      return 'bg-sky-50 text-[#142B4A] border-sky-200';
  }
}

export function CustomerArtworkView() {
  const { language } = useLanguage();
  const isBn = language === 'bn';
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedIdParam = searchParams.get('requestId');

  const [requests, setRequests] = useState<ArtworkSummaryItem[]>([]);
  const [reusableFiles, setReusableFiles] = useState<ReusableArtworkFileItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [bucketFilter, setBucketFilter] = useState<'all' | 'action_required' | 'approved'>('all');
  const [workflowFilter, setWorkflowFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Selected request detail
  const [selectedArtwork, setSelectedArtwork] = useState<ArtworkDetailView | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  // Version & File inspection
  const [selectedVersionId, setSelectedVersionId] = useState<number | null>(null);
  const [selectedFileId, setSelectedFileId] = useState<number | null>(null);

  // Upload state
  const [uploadComponent, setUploadComponent] = useState<ArtworkComponent>('print_ready_file');
  const [uploadCategory, setUploadCategory] = useState<ArtworkFileCategory>('print_ready');
  const [uploadComments, setUploadComments] = useState('');
  const [selectedFilesToUpload, setSelectedFilesToUpload] = useState<File[]>([]);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const uploadAbortRef = useRef<AbortController | null>(null);

  // Reuse state
  const [reuseFileId, setReuseFileId] = useState<string>('');
  const [reuseNotes, setReuseNotes] = useState('');
  const [reusing, setReusing] = useState(false);

  // Design brief editor
  const [showBriefForm, setShowBriefForm] = useState(false);
  const [submittingBrief, setSubmittingBrief] = useState(false);
  const [briefForm, setBriefForm] = useState<DesignBriefPayload>({
    designTitle: '',
    designCategory: '',
    designDescription: '',
    requiredText: '',
    companyName: '',
    brandInformation: '',
    preferredColors: '',
    preferredStyle: '',
    requiredDimensions: '',
    printingSpecifications: '',
    preferredCompletionDate: '',
    additionalInstructions: '',
  });

  // Feedback state
  const [feedbackCategory, setFeedbackCategory] = useState<FeedbackCategory>('general');
  const [feedbackComponent, setFeedbackComponent] = useState('');
  const [feedbackPage, setFeedbackPage] = useState('');
  const [feedbackText, setFeedbackText] = useState('');
  const [pendingPin, setPendingPin] = useState<{ xPct: number; yPct: number } | null>(null);
  const [submittingFeedback, setSubmittingFeedback] = useState(false);

  // Revision state
  const [showRevisionForm, setShowRevisionForm] = useState(false);
  const [revisionCategory, setRevisionCategory] = useState<FeedbackCategory>('text_correction');
  const [revisionText, setRevisionText] = useState('');
  const [submittingRevision, setSubmittingRevision] = useState(false);

  // Approval state
  const [confirmedTerms, setConfirmedTerms] = useState(false);
  const [approvalComments, setApprovalComments] = useState('');
  const [submittingApproval, setSubmittingApproval] = useState(false);

  const syncSelectionDefaults = useCallback((detail: ArtworkDetailView) => {
    const defaultVer =
      detail.versions.find((v) => v.id === detail.activeProofVersionId && !v.isWithdrawn) ||
      detail.versions.find((v) => v.id === detail.approvedVersionId) ||
      detail.versions[0] ||
      null;
    setSelectedVersionId(defaultVer ? defaultVer.id : null);
    const defaultFile = defaultVer?.files[0] || detail.files[0] || null;
    setSelectedFileId(defaultFile ? defaultFile.id : null);

    setConfirmedTerms(false);
    setApprovalComments('');
    setPendingPin(null);

    if (detail.designBrief) {
      setBriefForm({
        designTitle: detail.designBrief.designTitle || detail.title || '',
        designCategory: detail.designBrief.designCategory || '',
        designDescription: detail.designBrief.designDescription || '',
        requiredText: detail.designBrief.requiredText || '',
        companyName: detail.designBrief.companyName || '',
        brandInformation: detail.designBrief.brandInformation || '',
        preferredColors: detail.designBrief.preferredColors || '',
        preferredStyle: detail.designBrief.preferredStyle || '',
        requiredDimensions: detail.designBrief.requiredDimensions || '',
        printingSpecifications: detail.designBrief.printingSpecifications || '',
        preferredCompletionDate: detail.designBrief.preferredCompletionDate || '',
        additionalInstructions: detail.designBrief.additionalInstructions || '',
      });
    } else {
      setBriefForm({
        designTitle: detail.title || '',
        designCategory: detail.designCategory || '',
        designDescription: '',
        requiredText: '',
        companyName: '',
        brandInformation: '',
        preferredColors: '',
        preferredStyle: '',
        requiredDimensions:
          detail.widthInch && detail.heightInch
            ? `${detail.widthInch}" × ${detail.heightInch}"`
            : '',
        printingSpecifications: '',
        preferredCompletionDate: '',
        additionalInstructions: detail.instructions || '',
      });
    }
  }, []);

  const openArtworkDetail = useCallback(
    async (idOrNumber: string | number) => {
      setDetailLoading(true);
      setActionError(null);
      setActionNotice(null);
      setShowBriefForm(false);
      setShowRevisionForm(false);
      try {
        const res = await artworkApi.getCustomerArtwork(idOrNumber);
        setSelectedArtwork(res.artwork);
        syncSelectionDefaults(res.artwork);
        setSearchParams(
          (prev) => {
            const next = new URLSearchParams(prev);
            next.set('tab', 'artwork');
            next.set('requestId', String(res.artwork.id));
            return next;
          },
          { replace: true },
        );
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'Unable to load artwork workspace.');
      } finally {
        setDetailLoading(false);
      }
    },
    [setSearchParams, syncSelectionDefaults],
  );

  const loadList = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [listRes, reuseRes] = await Promise.all([
        artworkApi.listCustomerArtwork({
          workflowType: workflowFilter,
          q: searchQuery.trim(),
          limit: 50,
        }),
        artworkApi.listCustomerReusableFiles().catch(() => ({ items: [] })),
      ]);
      setRequests(listRes.items);
      setTotal(listRes.total);
      setReusableFiles(reuseRes.items);

      if (requestedIdParam) {
        const detail = await artworkApi.getCustomerArtwork(requestedIdParam);
        setSelectedArtwork(detail.artwork);
        syncSelectionDefaults(detail.artwork);
      } else if (listRes.items.length > 0 && !selectedArtwork) {
        const detail = await artworkApi.getCustomerArtwork(listRes.items[0].id);
        setSelectedArtwork(detail.artwork);
        syncSelectionDefaults(detail.artwork);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load artwork requests.');
    } finally {
      setLoading(false);
    }
  }, [workflowFilter, searchQuery, requestedIdParam]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  const filteredRequests = useMemo(() => {
    if (bucketFilter === 'action_required') {
      return requests.filter((r) => ACTION_REQUIRED_STAGES.has(r.currentStageKey));
    }
    if (bucketFilter === 'approved') {
      return requests.filter(
        (r) => r.currentStageKey === 'customer_approval' || r.currentStageKey === 'production_approval',
      );
    }
    return requests;
  }, [requests, bucketFilter]);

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

  const handleVersionSelect = (versionId: number) => {
    setSelectedVersionId(versionId);
    const ver = selectedArtwork?.versions.find((v) => v.id === versionId);
    setSelectedFileId(ver?.files[0]?.id ?? null);
    setPendingPin(null);
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedArtwork || selectedFilesToUpload.length === 0) {
      setActionError(isBn ? 'অনুগ্রহ করে অন্তত একটি ফাইল নির্বাচন করুন।' : 'Select at least one file.');
      return;
    }
    setActionError(null);
    setActionNotice(null);
    setUploadProgress(0);
    const controller = new AbortController();
    uploadAbortRef.current = controller;
    try {
      const res = await artworkApi.uploadCustomerFilesWithProgress(
        selectedArtwork.id,
        selectedFilesToUpload,
        {
          artworkComponent: uploadComponent,
          fileCategory: uploadCategory,
          comments: uploadComments.trim() || undefined,
        },
        (pct) => setUploadProgress(pct),
        controller.signal,
      );
      setSelectedArtwork(res.artwork);
      syncSelectionDefaults(res.artwork);
      setSelectedFilesToUpload([]);
      setUploadComments('');
      setActionNotice(
        isBn
          ? 'আর্টওয়ার্ক ফাইল সফলভাবে আপলোড হয়েছে ও প্রি-প্রেস রিভিউয়ের জন্য জমা হয়েছে।'
          : 'Artwork uploaded and moved into prepress review.',
      );
      await loadList();
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        setActionNotice(isBn ? 'আপলোড বাতিল করা হয়েছে।' : 'File upload cancelled.');
      } else {
        setActionError(err instanceof Error ? err.message : 'Artwork upload failed.');
      }
    } finally {
      uploadAbortRef.current = null;
      setUploadProgress(null);
    }
  };

  const handleReuseSubmit = async (fileIdOverride?: number) => {
    const chosenId = fileIdOverride ?? Number(reuseFileId);
    if (!selectedArtwork || !Number.isInteger(chosenId) || chosenId <= 0) {
      setActionError(
        isBn ? 'পুনঃব্যবহারের জন্য একটি অনুমোদিত ফাইল নির্বাচন করুন।' : 'Select an approved file to reuse.',
      );
      return;
    }
    setReusing(true);
    setActionError(null);
    setActionNotice(null);
    try {
      const res = await artworkApi.reuseCustomerArtwork(
        selectedArtwork.id,
        chosenId,
        reuseNotes.trim() || undefined,
      );
      setSelectedArtwork(res.artwork);
      syncSelectionDefaults(res.artwork);
      setReuseNotes('');
      setActionNotice(
        isBn
          ? 'পূর্ববর্তী অনুমোদিত আর্টওয়ার্ক এই অর্ডারের জন্য যুক্ত হয়েছে।'
          : 'Previous approved artwork linked to this request for prepress check.',
      );
      await loadList();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to reuse artwork.');
    } finally {
      setReusing(false);
    }
  };

  const handleBriefSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedArtwork) return;
    if (briefForm.designTitle.trim().length < 3 || briefForm.designDescription.trim().length < 10) {
      setActionError(
        isBn
          ? 'ডিজাইন শিরোনাম (কমপক্ষে ৩ অক্ষর) এবং বিস্তারিত বিবরণ (কমপক্ষে ১০ অক্ষর) লিখুন।'
          : 'Enter a design title (min 3 chars) and detailed description (min 10 chars).',
      );
      return;
    }
    setSubmittingBrief(true);
    setActionError(null);
    setActionNotice(null);
    try {
      const res = await artworkApi.submitCustomerDesignRequest({
        orderId: selectedArtwork.orderId,
        orderItemId: selectedArtwork.orderItemId,
        ...briefForm,
      });
      setSelectedArtwork(res.artwork);
      syncSelectionDefaults(res.artwork);
      setShowBriefForm(false);
      setActionNotice(
        isBn ? 'ডিজাইন ব্রিফ সংরক্ষিত হয়েছে।' : 'Design service brief saved and logged.',
      );
      await loadList();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to save design brief.');
    } finally {
      setSubmittingBrief(false);
    }
  };

  const handleFeedbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedArtwork || !selectedVersion) return;
    if (feedbackText.trim().length < 2) {
      setActionError(isBn ? 'মন্তব্য লিখুন।' : 'Please enter your feedback comment.');
      return;
    }
    setSubmittingFeedback(true);
    setActionError(null);
    setActionNotice(null);
    try {
      const res = await artworkApi.addCustomerFeedback(selectedArtwork.id, {
        artworkVersionId: selectedVersion.id,
        feedbackCategory,
        artworkComponent: feedbackComponent.trim() || null,
        pageNumber: feedbackPage ? Number(feedbackPage) : null,
        annotationXPct: pendingPin ? pendingPin.xPct : null,
        annotationYPct: pendingPin ? pendingPin.yPct : null,
        commentText: feedbackText.trim(),
      });
      setSelectedArtwork(res.artwork);
      setFeedbackText('');
      setPendingPin(null);
      setActionNotice(isBn ? 'আপনার মন্তব্য যুক্ত হয়েছে।' : 'Feedback comment posted.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to post feedback.');
    } finally {
      setSubmittingFeedback(false);
    }
  };

  const handleRevisionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedArtwork || !selectedVersion) return;
    if (revisionText.trim().length < 5) {
      setActionError(
        isBn
          ? 'সংশোধনের বিবরণ কমপক্ষে ৫ অক্ষরে লিখুন।'
          : 'Describe the requested changes (at least 5 characters).',
      );
      return;
    }
    setSubmittingRevision(true);
    setActionError(null);
    setActionNotice(null);
    try {
      const res = await artworkApi.requestCustomerRevision(selectedArtwork.id, {
        artworkVersionId: selectedVersion.id,
        orderFileId: selectedFile?.id ?? null,
        revisionCategory,
        feedbackText: revisionText.trim(),
      });
      setSelectedArtwork(res.artwork);
      syncSelectionDefaults(res.artwork);
      setRevisionText('');
      setShowRevisionForm(false);
      setActionNotice(
        isBn
          ? 'সংশোধন অনুরোধ জমা হয়েছে। ডিজাইনার টিম আপডেট করলে পুনরায় প্রুফ দেখতে পাবেন।'
          : 'Revision request logged. Any previous approval has been invalidated until the revised proof is approved.',
      );
      await loadList();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to request revision.');
    } finally {
      setSubmittingRevision(false);
    }
  };

  const handleApproveProof = async () => {
    if (!selectedArtwork || !selectedVersion) return;
    if (!confirmedTerms) {
      setActionError(
        isBn
          ? 'অনুমোদনের শর্তাবলী পড়ে চেকবক্সে টিক দিন।'
          : 'Please review and confirm the print approval declaration checkbox.',
      );
      return;
    }
    setSubmittingApproval(true);
    setActionError(null);
    setActionNotice(null);
    try {
      const res = await artworkApi.approveCustomerArtwork(selectedArtwork.id, {
        artworkVersionId: selectedVersion.id,
        confirmedTerms: true,
        comments: approvalComments.trim() || undefined,
      });
      setSelectedArtwork(res.artwork);
      syncSelectionDefaults(res.artwork);
      setActionNotice(
        isBn
          ? 'প্রুফ চূড়ান্তভাবে অনুমোদিত হয়েছে! ফাইনাল প্রোডাকশন রিলিজের জন্য প্রস্তুত।'
          : 'Proof approved for print production with cryptographic file hash verification.',
      );
      await loadList();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Approval submission failed.');
    } finally {
      setSubmittingApproval(false);
    }
  };

  const canCustomerUploadOrReuse =
    selectedArtwork &&
    !selectedArtwork.isProductionReady &&
    selectedArtwork.currentStageKey !== 'customer_approval' &&
    selectedArtwork.currentStageKey !== 'production_approval';

  const canApproveSelectedVersion =
    selectedArtwork &&
    selectedVersion &&
    selectedVersion.versionType === 'proof' &&
    !selectedVersion.isWithdrawn &&
    !selectedVersion.isSuperseded &&
    !selectedArtwork.isProductionReady &&
    !selectedArtwork.approvals.some(
      (a) =>
        a.isValid &&
        a.decision === 'approved' &&
        a.artworkVersionId === selectedVersion.id,
    );

  const canRequestRevision =
    selectedArtwork &&
    selectedVersion &&
    !selectedVersion.isWithdrawn &&
    selectedArtwork.currentStageKey !== 'production_approval';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#142B4A]">
            {isBn ? 'আর্টওয়ার্ক, ডিজাইন ও প্রুফ অনুমোদন' : 'Artwork, Design Briefs & Proof Approvals'}
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            {isBn
              ? `মোট ${total}টি আর্টওয়ার্ক রিকোয়েস্ট — ফাইল আপলোড, প্রুফ যাচাই, সংশোধন এবং প্রিন্ট অনুমোদন`
              : `Upload print files, submit design briefs, annotate proofs, and issue print-ready approvals across ${total} requests.`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadList()}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-[#142B4A] hover:bg-slate-50 cursor-pointer self-start"
        >
          <RefreshCw className="w-4 h-4" />
          <span>{isBn ? 'রিফ্রেশ' : 'Refresh'}</span>
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
        <div className="flex flex-wrap gap-2">
          {[
            { key: 'all' as const, en: 'All Requests', bn: 'সকল রিকোয়েস্ট' },
            { key: 'action_required' as const, en: 'Action Required', bn: 'আপনার করণীয়' },
            { key: 'approved' as const, en: 'Approved / Production Ready', bn: 'অনুমোদিত' },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setBucketFilter(tab.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                bucketFilter === tab.key
                  ? 'bg-[#142B4A] text-white border-[#142B4A]'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              {isBn ? tab.bn : tab.en}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isBn
                  ? 'রিকোয়েস্ট নম্বর (CLP-ART-...) বা অর্ডার নম্বর লিখুন...'
                  : 'Search by CLP-ART-... or CLP-ORD-... or title...'
              }
              aria-label={isBn ? 'আর্টওয়ার্ক খুঁজুন' : 'Search artwork requests'}
              className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#F28C28]"
            />
          </div>
          <select
            value={workflowFilter}
            onChange={(e) => setWorkflowFilter(e.target.value)}
            aria-label={isBn ? 'ওয়ার্কফ্লো ধরন' : 'Workflow type'}
            className="h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-[#142B4A]"
          >
            <option value="all">{isBn ? 'সকল ওয়ার্কফ্লো' : 'All Workflows'}</option>
            <option value="customer_upload">{isBn ? 'গ্রাহক ফাইল আপলোড' : 'Customer Upload'}</option>
            <option value="design_service">{isBn ? 'ডিজাইন সার্ভিস' : 'Design Service'}</option>
            <option value="artwork_reuse">{isBn ? 'পূর্বের ফাইল পুনঃব্যবহার' : 'Artwork Reuse'}</option>
          </select>
        </div>
      </div>

      {error && <StateNotice tone="error" title={error} />}

      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-600">
          {isBn ? 'আর্টওয়ার্ক তালিকা লোড হচ্ছে...' : 'Loading your artwork workspace...'}
        </div>
      ) : filteredRequests.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center space-y-2">
          <FileCheck2 className="w-10 h-10 text-slate-300 mx-auto" />
          <div className="font-bold text-[#142B4A]">
            {isBn ? 'কোনো আর্টওয়ার্ক রিকোয়েস্ট পাওয়া যায়নি' : 'No Artwork Requests Found'}
          </div>
          <p className="text-sm text-slate-600">
            {isBn
              ? 'প্রিন্টিং অর্ডার প্লেস করলে স্বয়ংক্রিয়ভাবে এখানে আর্টওয়ার্ক ওয়ার্কস্পেস তৈরি হবে।'
              : 'When you place a printing order requiring artwork or design service, it appears here automatically.'}
          </p>
        </div>
      ) : (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Left Rail: Requests + Reusable Library */}
          <div className="lg:col-span-4 space-y-4">
            <div className="space-y-2.5">
              {filteredRequests.map((item) => {
                const active = selectedArtwork?.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void openArtworkDetail(item.id)}
                    className={`w-full text-left bg-white rounded-xl border p-4 transition-colors cursor-pointer space-y-2 ${
                      active
                        ? 'border-[#F28C28] ring-2 ring-[#F28C28]/20'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-xs font-mono text-[#142B4A]">
                          {item.requestNumber}
                        </div>
                        <div className="text-sm font-bold text-[#142B4A] truncate">
                          {item.title}
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold border shrink-0 ${getStageBadgeStyle(
                          item.currentStageKey,
                          item.isOnHold,
                        )}`}
                      >
                        {isBn ? item.customerStageLabelBn : item.customerStageLabelEn}
                      </span>
                    </div>

                    <div className="text-xs text-slate-600 flex flex-wrap gap-x-3 gap-y-0.5">
                      <span>
                        {isBn ? 'অর্ডার:' : 'Order:'}{' '}
                        <strong className="font-mono text-slate-800">{item.orderNumber}</strong>
                      </span>
                      <span>Qty: {item.quantity}</span>
                      <span>v{item.currentVersionNumber}</span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 text-[11px]">
                      <span className="text-slate-500 uppercase font-semibold">
                        {item.workflowType.replace(/_/g, ' ')}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {item.revisionCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                            Rev: {item.revisionCount}
                          </span>
                        )}
                        {item.isProductionReady && (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-semibold">
                            {isBn ? 'রেডি' : 'Ready'}
                          </span>
                        )}
                        {item.isOnHold && (
                          <span className="px-1.5 py-0.5 rounded bg-red-100 text-red-800 font-semibold">
                            {isBn ? 'হোল্ড' : 'Hold'}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Approved Reusable Library */}
            {reusableFiles.length > 0 && (
              <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2.5 text-xs">
                <div className="font-bold text-[#142B4A] flex items-center gap-1.5">
                  <Layers className="w-4 h-4 text-[#F28C28]" />
                  <span>
                    {isBn
                      ? 'পূর্বে অনুমোদিত আর্টওয়ার্ক লাইব্রেরি'
                      : 'My Approved Artwork Library'}
                  </span>
                </div>
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {reusableFiles.map((rf) => (
                    <div
                      key={rf.fileId}
                      className="rounded-lg border border-slate-200 bg-[#F7F8FA] p-2.5 space-y-1"
                    >
                      <div className="font-semibold text-[#142B4A] truncate">
                        {rf.originalFilename}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {isBn ? rf.productNameBn : rf.productNameEn} · {rf.orderNumber}
                      </div>
                      {canCustomerUploadOrReuse && (
                        <button
                          type="button"
                          disabled={reusing}
                          onClick={() => void handleReuseSubmit(rf.fileId)}
                          className="text-[11px] font-bold text-[#D97714] hover:underline cursor-pointer"
                        >
                          {isBn ? 'এই অর্ডারে ব্যবহার করুন →' : 'Use for selected order →'}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right Workspace */}
          <div className="lg:col-span-8">
            {detailLoading ? (
              <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-600">
                {isBn ? 'আর্টওয়ার্ক বিস্তারিত লোড হচ্ছে...' : 'Loading artwork workspace...'}
              </div>
            ) : selectedArtwork ? (
              <div className="space-y-5">
                {actionError && <StateNotice tone="error" title={actionError} />}
                {actionNotice && <StateNotice tone="success" title={actionNotice} />}

                {/* Header + 6-Stage Pipeline */}
                <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-slate-200 pb-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-100 text-[#142B4A]">
                          {selectedArtwork.requestNumber}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded text-xs font-semibold border ${getStageBadgeStyle(
                            selectedArtwork.currentStageKey,
                            selectedArtwork.isOnHold,
                          )}`}
                        >
                          {isBn
                            ? selectedArtwork.customerStageLabelBn
                            : selectedArtwork.customerStageLabelEn}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] font-semibold uppercase">
                          {selectedArtwork.workflowType.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <h3 className="text-lg font-bold text-[#142B4A] mt-1.5">
                        {selectedArtwork.title}
                      </h3>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {isBn ? 'অর্ডার:' : 'Order:'}{' '}
                        <strong className="font-mono">{selectedArtwork.orderNumber}</strong> ·{' '}
                        {isBn
                          ? selectedArtwork.productNameBn
                          : selectedArtwork.productNameEn}{' '}
                        (Qty: {selectedArtwork.quantity})
                        {selectedArtwork.assignedDesignerName
                          ? ` · ${isBn ? 'ডিজাইনার:' : 'Designer:'} ${selectedArtwork.assignedDesignerName}`
                          : ''}
                      </p>
                    </div>

                    <div className="text-xs text-right space-y-0.5">
                      <div>
                        {isBn ? 'প্রি-প্রেস স্ট্যাটাস:' : 'Prepress:'}{' '}
                        <strong className="uppercase text-[#142B4A]">
                          {selectedArtwork.prepressStatus.replace(/_/g, ' ')}
                        </strong>
                      </div>
                      <div className="text-slate-500">
                        {isBn ? 'সংশোধন:' : 'Revisions:'} {selectedArtwork.revisionCount} /{' '}
                        {selectedArtwork.includedRevisionLimit} {isBn ? 'অন্তর্ভুক্ত' : 'included'}
                      </div>
                    </div>
                  </div>

                  {selectedArtwork.isOnHold && (
                    <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900 flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <div>
                        <strong>{isBn ? 'রিকোয়েস্ট হোল্ড করা হয়েছে:' : 'Request On Hold:'}</strong>{' '}
                        {selectedArtwork.holdReason ||
                          (isBn ? 'সাপোর্ট টিমের সাথে যোগাযোগ করুন।' : 'Please check notes or contact support.')}
                      </div>
                    </div>
                  )}

                  <ArtworkStageStepper
                    currentStageKey={selectedArtwork.currentStageKey}
                    isOnHold={selectedArtwork.isOnHold}
                    isProductionReady={selectedArtwork.isProductionReady}
                  />
                </div>

                {/* Printing & Prepress Requirements */}
                <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3 text-xs">
                  <div className="font-bold text-sm text-[#142B4A]">
                    {isBn
                      ? 'প্রিন্টিং ও ফাইল স্পেসিফিকেশন নির্দেশিকা'
                      : 'Required Print & Prepress Specifications'}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#F7F8FA] rounded-lg border border-slate-200 p-3">
                    <div>
                      <div className="text-slate-500">{isBn ? 'কাটিং সাইজ' : 'Finished Trim'}</div>
                      <div className="font-bold text-[#142B4A]">
                        {selectedArtwork.artworkRequirements.finishedWidthInch &&
                        selectedArtwork.artworkRequirements.finishedHeightInch
                          ? `${selectedArtwork.artworkRequirements.finishedWidthInch}" × ${selectedArtwork.artworkRequirements.finishedHeightInch}"`
                          : selectedArtwork.widthInch && selectedArtwork.heightInch
                            ? `${selectedArtwork.widthInch}" × ${selectedArtwork.heightInch}"`
                            : 'Custom / Standard'}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">{isBn ? 'ব্লিড ও সেফ এরিয়া' : 'Bleed / Safe Area'}</div>
                      <div className="font-bold text-[#142B4A]">
                        {selectedArtwork.artworkRequirements.bleedRequirementMm ?? 3}mm /{' '}
                        {selectedArtwork.artworkRequirements.safeAreaMm ?? 4}mm
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">{isBn ? 'রেজোলিউশন ও কালার' : 'DPI & Color Mode'}</div>
                      <div className="font-bold text-[#142B4A]">
                        {selectedArtwork.artworkRequirements.requiredResolutionDpi ?? 300} DPI ·{' '}
                        {(selectedArtwork.artworkRequirements.colorModeRequirement || 'CMYK').toUpperCase()}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">{isBn ? 'গ্রহণযোগ্য ফরম্যাট' : 'Accepted Formats'}</div>
                      <div className="font-bold text-[#142B4A]">
                        {(
                          selectedArtwork.artworkRequirements.requiredFileFormats || [
                            'PDF',
                            'AI',
                            'PSD',
                            'CDR',
                            'PNG',
                            'JPG',
                          ]
                        ).join(', ')}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Design Service Brief Card + 12-Field Form */}
                <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-bold text-sm text-[#142B4A] flex items-center gap-1.5">
                      <Palette className="w-4 h-4 text-[#F28C28]" />
                      <span>{isBn ? 'ডিজাইন ব্রিফ ও নির্দেশনা' : 'Design Service Brief & Instructions'}</span>
                    </div>
                    {!selectedArtwork.isProductionReady && (
                      <button
                        type="button"
                        onClick={() => setShowBriefForm((prev) => !prev)}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 font-semibold text-[#142B4A] cursor-pointer"
                      >
                        {showBriefForm
                          ? isBn
                            ? 'বন্ধ করুন'
                            : 'Close Form'
                          : selectedArtwork.designBrief
                            ? isBn
                              ? 'ডিজাইন ব্রিফ হালনাগাদ'
                              : 'Update Design Brief'
                            : isBn
                              ? 'ডিজাইন সার্ভিস ব্রিফ জমা দিন'
                              : 'Submit Design Brief'}
                      </button>
                    )}
                  </div>

                  {selectedArtwork.designBrief && !showBriefForm && (
                    <div className="grid sm:grid-cols-2 gap-3 rounded-lg bg-[#F7F8FA] border border-slate-200 p-3.5">
                      <div>
                        <span className="text-slate-500">{isBn ? 'শিরোনাম:' : 'Design Title:'}</span>{' '}
                        <strong className="text-[#142B4A]">
                          {selectedArtwork.designBrief.designTitle}
                        </strong>
                      </div>
                      {selectedArtwork.designBrief.companyName && (
                        <div>
                          <span className="text-slate-500">{isBn ? 'প্রতিষ্ঠান:' : 'Company:'}</span>{' '}
                          <strong>{selectedArtwork.designBrief.companyName}</strong>
                        </div>
                      )}
                      <div className="sm:col-span-2">
                        <span className="text-slate-500">{isBn ? 'বিস্তারিত বিবরণ:' : 'Description:'}</span>{' '}
                        <span className="text-slate-800">
                          {selectedArtwork.designBrief.designDescription}
                        </span>
                      </div>
                      {selectedArtwork.designBrief.requiredText && (
                        <div className="sm:col-span-2">
                          <span className="text-slate-500">{isBn ? 'মূল লেখা:' : 'Required Text:'}</span>{' '}
                          <span className="text-slate-800 whitespace-pre-line">
                            {selectedArtwork.designBrief.requiredText}
                          </span>
                        </div>
                      )}
                      {selectedArtwork.designBrief.preferredColors && (
                        <div>
                          <span className="text-slate-500">{isBn ? 'পছন্দের রঙ:' : 'Preferred Colors:'}</span>{' '}
                          <span>{selectedArtwork.designBrief.preferredColors}</span>
                        </div>
                      )}
                      {selectedArtwork.designBrief.preferredStyle && (
                        <div>
                          <span className="text-slate-500">{isBn ? 'স্টাইল:' : 'Style:'}</span>{' '}
                          <span>{selectedArtwork.designBrief.preferredStyle}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {showBriefForm && (
                    <form onSubmit={(e) => void handleBriefSubmit(e)} className="grid sm:grid-cols-2 gap-3 pt-2">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          {isBn ? 'ডিজাইন শিরোনাম *' : 'Design Title *'}
                        </label>
                        <input
                          type="text"
                          required
                          value={briefForm.designTitle}
                          onChange={(e) => setBriefForm({ ...briefForm, designTitle: e.target.value })}
                          className="w-full h-9 px-3 rounded-lg border border-slate-300"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          {isBn ? 'ডিজাইন ক্যাটাগরি' : 'Design Category'}
                        </label>
                        <input
                          type="text"
                          value={briefForm.designCategory || ''}
                          onChange={(e) => setBriefForm({ ...briefForm, designCategory: e.target.value })}
                          placeholder="e.g. Corporate Visiting Card, Flyer"
                          className="w-full h-9 px-3 rounded-lg border border-slate-300"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block font-semibold text-slate-700 mb-1">
                          {isBn ? 'ডিজাইনের বিস্তারিত নির্দেশনা *' : 'Design Description & Concept *'}
                        </label>
                        <textarea
                          rows={2}
                          required
                          value={briefForm.designDescription}
                          onChange={(e) =>
                            setBriefForm({ ...briefForm, designDescription: e.target.value })
                          }
                          className="w-full rounded-lg border border-slate-300 p-2.5"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block font-semibold text-slate-700 mb-1">
                          {isBn ? 'প্রিন্টে যা যা লেখা থাকবে' : 'Required Text / Copy'}
                        </label>
                        <textarea
                          rows={2}
                          value={briefForm.requiredText || ''}
                          onChange={(e) => setBriefForm({ ...briefForm, requiredText: e.target.value })}
                          placeholder="Name, phone numbers, address, tagline..."
                          className="w-full rounded-lg border border-slate-300 p-2.5"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          {isBn ? 'প্রতিষ্ঠানের নাম' : 'Company / Brand Name'}
                        </label>
                        <input
                          type="text"
                          value={briefForm.companyName || ''}
                          onChange={(e) => setBriefForm({ ...briefForm, companyName: e.target.value })}
                          className="w-full h-9 px-3 rounded-lg border border-slate-300"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          {isBn ? 'ব্র্যান্ড গাইডলাইন' : 'Brand Information'}
                        </label>
                        <input
                          type="text"
                          value={briefForm.brandInformation || ''}
                          onChange={(e) => setBriefForm({ ...briefForm, brandInformation: e.target.value })}
                          className="w-full h-9 px-3 rounded-lg border border-slate-300"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          {isBn ? 'পছন্দের রঙ' : 'Preferred Colors'}
                        </label>
                        <input
                          type="text"
                          value={briefForm.preferredColors || ''}
                          onChange={(e) => setBriefForm({ ...briefForm, preferredColors: e.target.value })}
                          placeholder="Navy Blue & Orange"
                          className="w-full h-9 px-3 rounded-lg border border-slate-300"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          {isBn ? 'পছন্দের স্টাইল' : 'Preferred Style'}
                        </label>
                        <input
                          type="text"
                          value={briefForm.preferredStyle || ''}
                          onChange={(e) => setBriefForm({ ...briefForm, preferredStyle: e.target.value })}
                          placeholder="Minimal, Bold, Traditional..."
                          className="w-full h-9 px-3 rounded-lg border border-slate-300"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          {isBn ? 'মাপ / ডাইমেনশন' : 'Required Dimensions'}
                        </label>
                        <input
                          type="text"
                          value={briefForm.requiredDimensions || ''}
                          onChange={(e) =>
                            setBriefForm({ ...briefForm, requiredDimensions: e.target.value })
                          }
                          className="w-full h-9 px-3 rounded-lg border border-slate-300"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          {isBn ? 'প্রিন্টিং স্পেসিফিকেশন' : 'Printing Specifications'}
                        </label>
                        <input
                          type="text"
                          value={briefForm.printingSpecifications || ''}
                          onChange={(e) =>
                            setBriefForm({ ...briefForm, printingSpecifications: e.target.value })
                          }
                          className="w-full h-9 px-3 rounded-lg border border-slate-300"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          {isBn ? 'কাঙ্ক্ষিত সম্পন্ন তারিখ' : 'Preferred Completion Date'}
                        </label>
                        <input
                          type="date"
                          value={briefForm.preferredCompletionDate || ''}
                          onChange={(e) =>
                            setBriefForm({ ...briefForm, preferredCompletionDate: e.target.value })
                          }
                          className="w-full h-9 px-3 rounded-lg border border-slate-300"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          {isBn ? 'অতিরিক্ত নির্দেশনা' : 'Additional Instructions'}
                        </label>
                        <input
                          type="text"
                          value={briefForm.additionalInstructions || ''}
                          onChange={(e) =>
                            setBriefForm({ ...briefForm, additionalInstructions: e.target.value })
                          }
                          className="w-full h-9 px-3 rounded-lg border border-slate-300"
                        />
                      </div>
                      <div className="sm:col-span-2 flex gap-2 pt-1">
                        <Button type="submit" variant="primary" disabled={submittingBrief}>
                          {submittingBrief
                            ? isBn
                              ? 'সংরক্ষণ হচ্ছে...'
                              : 'Saving...'
                            : isBn
                              ? 'ডিজাইন ব্রিফ সংরক্ষণ করুন'
                              : 'Save Design Brief'}
                        </Button>
                        <Button type="button" variant="outline" onClick={() => setShowBriefForm(false)}>
                          {isBn ? 'বাতিল' : 'Cancel'}
                        </Button>
                      </div>
                    </form>
                  )}
                </div>

                {/* Upload & Reuse Panel */}
                {canCustomerUploadOrReuse && (
                  <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4 text-xs">
                    <div className="font-bold text-sm text-[#142B4A] flex items-center gap-1.5">
                      <Upload className="w-4 h-4 text-[#F28C28]" />
                      <span>
                        {isBn
                          ? 'আর্টওয়ার্ক ফাইল আপলোড / রেফারেন্স জমা'
                          : 'Upload Artwork, Editable Source, or Reference Files'}
                      </span>
                    </div>

                    <form onSubmit={(e) => void handleUploadSubmit(e)} className="space-y-3">
                      <div className="grid sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            {isBn ? 'কম্পোনেন্ট' : 'Artwork Component'}
                          </label>
                          <select
                            value={uploadComponent}
                            onChange={(e) => setUploadComponent(e.target.value as ArtworkComponent)}
                            className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white"
                          >
                            {ARTWORK_COMPONENTS.map((c) => (
                              <option key={c.value} value={c.value}>
                                {isBn ? c.bn : c.en}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            {isBn ? 'ফাইল ধরন' : 'File Category'}
                          </label>
                          <select
                            value={uploadCategory}
                            onChange={(e) => setUploadCategory(e.target.value as ArtworkFileCategory)}
                            className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white"
                          >
                            <option value="print_ready">{isBn ? 'প্রিন্ট-রেডি ফাইল' : 'Print-Ready Artwork'}</option>
                            <option value="editable_source">{isBn ? 'এডিটেবল সোর্স' : 'Editable Source (AI/PSD/CDR)'}</option>
                            <option value="reference_image">{isBn ? 'রেফারেন্স ছবি / লোগো' : 'Reference Image / Logo'}</option>
                            <option value="supporting_doc">{isBn ? 'সহায়ক ডকুমেন্ট' : 'Supporting Document'}</option>
                          </select>
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            {isBn ? 'ফাইল নির্বাচন (সর্বোচ্চ ৫টি)' : 'Select Files (max 5)'}
                          </label>
                          <input
                            type="file"
                            multiple
                            accept=".pdf,.ai,.cdr,.psd,.eps,.png,.jpg,.jpeg,.tif,.tiff,.svg,.zip"
                            onChange={(e) =>
                              setSelectedFilesToUpload(Array.from(e.target.files || []).slice(0, 5))
                            }
                            className="w-full text-xs file:mr-2 file:px-2.5 file:py-1.5 file:rounded file:border-0 file:bg-[#FFF4E8] file:text-[#142B4A] file:font-semibold"
                          />
                        </div>
                      </div>

                      <input
                        type="text"
                        value={uploadComments}
                        onChange={(e) => setUploadComments(e.target.value)}
                        placeholder={
                          isBn
                            ? 'ডিজাইনারের জন্য মন্তব্য বা ফাইল সংক্রান্ত নোট (ঐচ্ছিক)...'
                            : 'Optional upload comments or font/color notes for our prepress designer...'
                        }
                        className="w-full h-9 px-3 rounded-lg border border-slate-300"
                      />

                      {uploadProgress !== null && (
                        <div className="space-y-1.5 bg-[#FFF4E8] border border-[#F28C28]/40 rounded-lg p-3">
                          <div className="flex items-center justify-between font-semibold text-[#142B4A]">
                            <span>
                              {isBn ? `আপলোড হচ্ছে: ${uploadProgress}%` : `Uploading securely: ${uploadProgress}%`}
                            </span>
                            <button
                              type="button"
                              onClick={() => uploadAbortRef.current?.abort()}
                              className="inline-flex items-center gap-1 text-red-700 hover:underline cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>{isBn ? 'বাতিল' : 'Cancel'}</span>
                            </button>
                          </div>
                          <div className="w-full h-2 rounded-full bg-white overflow-hidden">
                            <div
                              className="h-full bg-[#F28C28] transition-all"
                              style={{ width: `${uploadProgress}%` }}
                            />
                          </div>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-3">
                        <Button
                          type="submit"
                          variant="primary"
                          disabled={uploadProgress !== null || selectedFilesToUpload.length === 0}
                        >
                          <FilePlus2 className="w-4 h-4 mr-1.5 inline" />
                          {isBn ? 'নতুন ভার্সন হিসেবে আপলোড করুন' : 'Upload Artwork Files'}
                        </Button>
                        {selectedFilesToUpload.length > 0 && (
                          <span className="text-slate-600">
                            {selectedFilesToUpload.map((f) => f.name).join(', ')}
                          </span>
                        )}
                      </div>
                    </form>

                    {reusableFiles.length > 0 && (
                      <div className="pt-3 border-t border-slate-200 flex flex-col sm:flex-row gap-2 sm:items-center">
                        <select
                          value={reuseFileId}
                          onChange={(e) => setReuseFileId(e.target.value)}
                          className="h-9 px-2.5 rounded-lg border border-slate-300 bg-white flex-1"
                        >
                          <option value="">
                            {isBn
                              ? '— পূর্ববর্তী অনুমোদিত ফাইল পুনঃব্যবহার করুন —'
                              : '— Or select a previously approved artwork file to reuse —'}
                          </option>
                          {reusableFiles.map((rf) => (
                            <option key={rf.fileId} value={rf.fileId}>
                              {rf.originalFilename} ({rf.orderNumber} · {rf.productNameEn})
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={reuseNotes}
                          onChange={(e) => setReuseNotes(e.target.value)}
                          placeholder={isBn ? 'পরিবর্তনের নোট (যদি থাকে)' : 'Optional modification note'}
                          className="h-9 px-3 rounded-lg border border-slate-300 sm:w-52"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          disabled={!reuseFileId || reusing}
                          onClick={() => void handleReuseSubmit()}
                        >
                          <RotateCcw className="w-3.5 h-3.5 mr-1 inline" />
                          {isBn ? 'পুনঃব্যবহার করুন' : 'Reuse Artwork'}
                        </Button>
                      </div>
                    )}
                  </div>
                )}

                {/* Immutable Versions & Honest Preview Viewer */}
                <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-bold text-sm text-[#142B4A]">
                      {isBn
                        ? 'আর্টওয়ার্ক ভার্সন ও প্রুফ প্রিভিউ'
                        : 'Immutable Versions & Proof Inspection'}
                    </div>
                    {selectedArtwork.versions.length > 0 && (
                      <span className="text-xs text-slate-500">
                        {selectedArtwork.versions.length}{' '}
                        {isBn ? 'টি ভার্সন সংরক্ষিত' : 'versions logged'}
                      </span>
                    )}
                  </div>

                  {selectedArtwork.versions.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-xs text-slate-600">
                      {isBn
                        ? 'এখনো কোনো ফাইল বা প্রুফ ভার্সন যুক্ত হয়নি।'
                        : 'No files or designer proofs have been submitted for this request yet.'}
                    </div>
                  ) : (
                    <>
                      {/* Version Selector */}
                      <div className="flex flex-wrap gap-2">
                        {selectedArtwork.versions.map((ver) => {
                          const isSelected = selectedVersion?.id === ver.id;
                          const isApprovedVer = selectedArtwork.approvals.some(
                            (a) => a.isValid && a.decision === 'approved' && a.artworkVersionId === ver.id,
                          );
                          return (
                            <button
                              key={ver.id}
                              type="button"
                              onClick={() => handleVersionSelect(ver.id)}
                              className={`px-3 py-2 rounded-lg border text-left text-xs cursor-pointer transition-colors ${
                                isSelected
                                  ? 'bg-[#FFF4E8] border-[#F28C28] text-[#142B4A]'
                                  : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                              }`}
                            >
                              <div className="font-bold flex items-center gap-1.5">
                                <span>{ver.versionLabel}</span>
                                <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-slate-100">
                                  {ver.versionType.replace(/_/g, ' ')}
                                </span>
                                {isApprovedVer && (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold">
                                    {isBn ? 'অনুমোদিত' : 'APPROVED'}
                                  </span>
                                )}
                                {ver.isWithdrawn && (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-100 text-red-800 font-bold">
                                    {isBn ? 'প্রত্যাহারকৃত' : 'WITHDRAWN'}
                                  </span>
                                )}
                                {!ver.isWithdrawn && ver.isSuperseded && (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200 text-slate-600">
                                    {isBn ? 'পূর্ববর্তী' : 'SUPERSEDED'}
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                {ver.files.length} {isBn ? 'ফাইল' : 'file(s)'} ·{' '}
                                {formatDisplayDate(ver.createdAt, language)}
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      {selectedVersion?.isWithdrawn && (
                        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900">
                          <strong>{isBn ? 'প্রুফ প্রত্যাহার করা হয়েছে:' : 'Proof Withdrawn:'}</strong>{' '}
                          {selectedVersion.withdrawnReason || 'Superseded by designer'}
                        </div>
                      )}

                      {selectedVersion?.approvalInstructions && (
                        <div className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-xs text-[#142B4A]">
                          <strong>
                            {isBn ? 'ডিজাইনারের প্রুফ নোট:' : 'Designer Proof Instructions:'}
                          </strong>{' '}
                          {selectedVersion.approvalInstructions}
                        </div>
                      )}

                      {/* Files within Version */}
                      {selectedVersion && selectedVersion.files.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {selectedVersion.files.map((f) => (
                            <button
                              key={f.id}
                              type="button"
                              onClick={() => {
                                setSelectedFileId(f.id);
                                setPendingPin(null);
                              }}
                              className={`px-2.5 py-1.5 rounded border text-xs cursor-pointer ${
                                selectedFile?.id === f.id
                                  ? 'bg-[#142B4A] text-white border-[#142B4A]'
                                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              {f.originalFilename} ({f.artworkComponent.replace(/_/g, ' ')})
                            </button>
                          ))}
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
                    </>
                  )}
                </div>

                {/* Explicit Proof Approval Declaration Box */}
                {canApproveSelectedVersion && selectedArtwork.approvalTerms && (
                  <div className="bg-emerald-50/70 rounded-xl border-2 border-emerald-300 p-5 space-y-3 text-xs">
                    <div className="font-bold text-sm text-emerald-950 flex items-center gap-2">
                      <ShieldCheck className="w-5 h-5 text-emerald-700" />
                      <span>
                        {isBn
                          ? selectedArtwork.approvalTerms.titleBn
                          : selectedArtwork.approvalTerms.titleEn}{' '}
                        ({selectedArtwork.approvalTerms.version})
                      </span>
                    </div>
                    <p className="text-emerald-900 leading-relaxed bg-white/80 rounded-lg border border-emerald-200 p-3">
                      {isBn
                        ? selectedArtwork.approvalTerms.statementBn
                        : selectedArtwork.approvalTerms.statementEn}
                    </p>
                    <label className="flex items-start gap-2.5 cursor-pointer font-semibold text-emerald-950">
                      <input
                        type="checkbox"
                        checked={confirmedTerms}
                        onChange={(e) => setConfirmedTerms(e.target.checked)}
                        className="mt-0.5"
                      />
                      <span>
                        {isBn
                          ? `আমি ${selectedVersion?.versionLabel} এর সব লেখা, সাইজ, ও ডিজাইন যাচাই করেছি এবং প্রিন্ট প্রোডাকশনের জন্য চূড়ান্ত অনুমোদন দিচ্ছি।`
                          : `I have carefully verified all text, spelling, sizing, and layout on ${selectedVersion?.versionLabel} and grant final approval for print production.`}
                      </span>
                    </label>
                    <input
                      type="text"
                      value={approvalComments}
                      onChange={(e) => setApprovalComments(e.target.value)}
                      placeholder={
                        isBn
                          ? 'অনুমোদন সংক্রান্ত কোনো চূড়ান্ত মন্তব্য (ঐচ্ছিক)...'
                          : 'Optional final sign-off comment...'
                      }
                      className="w-full h-9 px-3 rounded-lg border border-emerald-300 bg-white"
                    />
                    <div className="flex flex-wrap gap-3">
                      <Button
                        type="button"
                        variant="primary"
                        disabled={!confirmedTerms || submittingApproval}
                        onClick={() => void handleApproveProof()}
                      >
                        <CheckCircle2 className="w-4 h-4 mr-1.5 inline" />
                        {submittingApproval
                          ? isBn
                            ? 'অনুমোদন সংরক্ষণ হচ্ছে...'
                            : 'Recording Approval...'
                          : isBn
                            ? 'প্রিন্ট প্রোডাকশনের জন্য প্রুফ অনুমোদন করুন'
                            : 'Approve Proof for Print Production'}
                      </Button>
                      {canRequestRevision && (
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setShowRevisionForm(true)}
                        >
                          {isBn ? 'সংশোধন প্রয়োজন' : 'Request Changes Instead'}
                        </Button>
                      )}
                    </div>
                  </div>
                )}

                {/* Existing Approvals Audit */}
                {selectedArtwork.approvals.length > 0 && (
                  <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-2.5 text-xs">
                    <div className="font-bold text-sm text-[#142B4A]">
                      {isBn ? 'অনুমোদন রেকর্ড ও অডিট চেকসাম' : 'Approval Audit Records'}
                    </div>
                    {selectedArtwork.approvals.map((app) => (
                      <div
                        key={app.id}
                        className={`rounded-lg border p-3 space-y-1 ${
                          app.isValid
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                            : 'bg-slate-50 border-slate-200 text-slate-600'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
                          <span>
                            {app.decision.toUpperCase()} · {app.approvalChannel.replace(/_/g, ' ')} ·{' '}
                            {app.approvalStatementVersion}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] ${
                              app.isValid
                                ? 'bg-emerald-200 text-emerald-900'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {app.isValid
                              ? isBn
                                ? 'সক্রিয় অনুমোদন'
                                : 'ACTIVE APPROVAL'
                              : isBn
                                ? 'বাতিল/নতুন ভার্সনের কারণে নিষ্ক্রিয়'
                                : 'INVALIDATED'}
                          </span>
                        </div>
                        <div>
                          {app.decidedByName || 'Customer'} ·{' '}
                          {formatDisplayDate(app.decidedAt, language)}
                          {app.approvedFileChecksum && (
                            <span className="font-mono ml-2 text-[11px]">
                              SHA256: {app.approvedFileChecksum.slice(0, 16)}…
                            </span>
                          )}
                        </div>
                        {app.invalidatedReason && (
                          <div className="text-amber-800">{app.invalidatedReason}</div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Revision Requests & Feedback */}
                <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-bold text-sm text-[#142B4A] flex items-center gap-1.5">
                      <MessageSquarePlus className="w-4 h-4 text-[#F28C28]" />
                      <span>
                        {isBn ? 'সংশোধন অনুরোধ ও প্রুফ মন্তব্য' : 'Revision Requests & Proof Feedback'}
                      </span>
                    </div>
                    {canRequestRevision && (
                      <button
                        type="button"
                        onClick={() => setShowRevisionForm((prev) => !prev)}
                        className="px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 font-semibold cursor-pointer"
                      >
                        {showRevisionForm
                          ? isBn
                            ? 'বন্ধ করুন'
                            : 'Close Revision Form'
                          : isBn
                            ? '+ সংশোধনের অনুরোধ পাঠান'
                            : '+ Request Artwork Revision'}
                      </button>
                    )}
                  </div>

                  {showRevisionForm && selectedVersion && (
                    <form
                      onSubmit={(e) => void handleRevisionSubmit(e)}
                      className="rounded-lg border border-amber-200 bg-amber-50 p-4 space-y-3"
                    >
                      <div className="font-bold text-amber-950">
                        {isBn
                          ? `${selectedVersion.versionLabel}-এর ওপর সংশোধন অনুরোধ`
                          : `Request Revision on ${selectedVersion.versionLabel}`}
                      </div>
                      {selectedArtwork.revisionCount >= selectedArtwork.includedRevisionLimit && (
                        <div className="text-amber-900 bg-white/80 rounded border border-amber-300 p-2.5">
                          {isBn
                            ? `সতর্কতা: আপনার অন্তর্ভুক্ত ${selectedArtwork.includedRevisionLimit}টি ফ্রি রিভিশন ব্যবহার হয়েছে। অতিরিক্ত রিভিশনের জন্য আলোচনা সাপেক্ষে চার্জ প্রযোজ্য হতে পারে।`
                            : `Notice: You have used ${selectedArtwork.revisionCount} of ${selectedArtwork.includedRevisionLimit} included revisions. Additional rounds may require an agreed revision fee.`}
                        </div>
                      )}
                      <div className="grid sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block font-semibold text-amber-950 mb-1">
                            {isBn ? 'সংশোধনের ধরন' : 'Revision Category'}
                          </label>
                          <select
                            value={revisionCategory}
                            onChange={(e) => setRevisionCategory(e.target.value as FeedbackCategory)}
                            className="w-full h-9 px-2.5 rounded-lg border border-amber-300 bg-white"
                          >
                            {FEEDBACK_CATEGORIES.map((c) => (
                              <option key={c.value} value={c.value}>
                                {isBn ? c.bn : c.en}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                      <textarea
                        rows={3}
                        required
                        value={revisionText}
                        onChange={(e) => setRevisionText(e.target.value)}
                        placeholder={
                          isBn
                            ? 'কী কী পরিবর্তন প্রয়োজন তা স্পষ্টভাবে লিখুন (কমপক্ষে ৫ অক্ষর)...'
                            : 'Describe exact text, color, layout, or image corrections needed...'
                        }
                        className="w-full rounded-lg border border-amber-300 bg-white p-2.5"
                      />
                      <div className="flex gap-2">
                        <Button type="submit" variant="primary" disabled={submittingRevision}>
                          {submittingRevision
                            ? isBn
                              ? 'জমা হচ্ছে...'
                              : 'Submitting...'
                            : isBn
                              ? 'সংশোধন অনুরোধ পাঠান'
                              : 'Submit Revision Request'}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setShowRevisionForm(false)}
                        >
                          {isBn ? 'বাতিল' : 'Cancel'}
                        </Button>
                      </div>
                    </form>
                  )}

                  {/* Existing Revision Requests */}
                  {selectedArtwork.revisions.length > 0 && (
                    <div className="space-y-2">
                      {selectedArtwork.revisions.map((rev) => (
                        <div
                          key={rev.id}
                          className="rounded-lg border border-slate-200 bg-[#F7F8FA] p-3 space-y-1"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-[#142B4A] uppercase">
                              [{(rev.revisionCategory || 'general').replace(/_/g, ' ')}] ·{' '}
                              {rev.status.replace(/_/g, ' ')}
                            </span>
                            <div className="flex items-center gap-2">
                              {rev.isChargeable && rev.additionalChargeAmount > 0 && (
                                <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-semibold">
                                  +{formatBdt(rev.additionalChargeAmount, language)}
                                </span>
                              )}
                              <span className="text-slate-500">
                                {formatDisplayDate(rev.createdAt, language)}
                              </span>
                            </div>
                          </div>
                          <p className="text-slate-800">{rev.feedbackText}</p>
                          {rev.resolutionNotes && (
                            <p className="text-emerald-800 font-medium">
                              {isBn ? 'সমাধান নোট:' : 'Designer Resolution:'} {rev.resolutionNotes}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Feedback Comment Composer */}
                  {selectedVersion && !selectedArtwork.isProductionReady && (
                    <form
                      onSubmit={(e) => void handleFeedbackSubmit(e)}
                      className="rounded-lg border border-slate-200 p-3.5 space-y-2.5"
                    >
                      <div className="font-semibold text-[#142B4A] flex flex-wrap items-center justify-between gap-2">
                        <span>
                          {isBn
                            ? `${selectedVersion.versionLabel}-এ মন্তব্য বা পিন নোট যুক্ত করুন`
                            : `Add Comment or Pin Annotation on ${selectedVersion.versionLabel}`}
                        </span>
                        {pendingPin && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FFF4E8] border border-[#F28C28] text-[#142B4A]">
                            <Pin className="w-3 h-3 text-[#F28C28]" />
                            Pin ({pendingPin.xPct}%, {pendingPin.yPct}%)
                            <button
                              type="button"
                              onClick={() => setPendingPin(null)}
                              className="ml-1 text-red-700 cursor-pointer"
                            >
                              ×
                            </button>
                          </span>
                        )}
                      </div>
                      <div className="grid sm:grid-cols-3 gap-2">
                        <select
                          value={feedbackCategory}
                          onChange={(e) => setFeedbackCategory(e.target.value as FeedbackCategory)}
                          className="h-9 px-2.5 rounded-lg border border-slate-300 bg-white"
                        >
                          {FEEDBACK_CATEGORIES.map((c) => (
                            <option key={c.value} value={c.value}>
                              {isBn ? c.bn : c.en}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={feedbackComponent}
                          onChange={(e) => setFeedbackComponent(e.target.value)}
                          placeholder={isBn ? 'অংশ (যেমন: Front Side)' : 'Component (optional)'}
                          className="h-9 px-3 rounded-lg border border-slate-300"
                        />
                        <input
                          type="number"
                          min={1}
                          value={feedbackPage}
                          onChange={(e) => setFeedbackPage(e.target.value)}
                          placeholder={isBn ? 'পৃষ্ঠা নম্বর (ঐচ্ছিক)' : 'Page # (optional)'}
                          className="h-9 px-3 rounded-lg border border-slate-300"
                        />
                      </div>
                      <textarea
                        rows={2}
                        value={feedbackText}
                        onChange={(e) => setFeedbackText(e.target.value)}
                        placeholder={
                          isBn
                            ? 'প্রুফ সম্পর্কে আপনার মতামত বা নির্দেশনা লিখুন...'
                            : 'Write your comment or click on a raster proof above to pin a spot...'
                        }
                        className="w-full rounded-lg border border-slate-300 p-2.5"
                      />
                      <Button type="submit" variant="outline" disabled={submittingFeedback}>
                        {submittingFeedback
                          ? isBn
                            ? 'পোস্ট হচ্ছে...'
                            : 'Posting...'
                          : isBn
                            ? 'মন্তব্য পোস্ট করুন'
                            : 'Post Feedback'}
                      </Button>
                    </form>
                  )}

                  {/* Feedback Feed */}
                  {selectedArtwork.feedback.length > 0 && (
                    <div className="space-y-2">
                      {selectedArtwork.feedback.map((fb) => (
                        <div
                          key={fb.id}
                          className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-slate-500">
                            <span>
                              <strong className="text-[#142B4A]">
                                {fb.authorName || fb.authorRole}
                              </strong>{' '}
                              · {fb.feedbackCategory.replace(/_/g, ' ')}
                              {fb.annotationXPct !== null && fb.annotationYPct !== null
                                ? ` · Pin (${fb.annotationXPct}%, ${fb.annotationYPct}%)`
                                : ''}
                            </span>
                            <span>{formatDisplayDate(fb.createdAt, language)}</span>
                          </div>
                          <p className="text-slate-800">{fb.commentText}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Customer-Visible Stage History */}
                {selectedArtwork.history.length > 0 && (
                  <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3 text-xs">
                    <div className="font-bold text-sm text-[#142B4A] flex items-center gap-1.5">
                      <History className="w-4 h-4 text-[#F28C28]" />
                      <span>{isBn ? 'আর্টওয়ার্ক স্ট্যাটাস টাইমলাইন' : 'Artwork Timeline'}</span>
                    </div>
                    <ol className="space-y-2.5 border-l-2 border-slate-200 pl-4 ml-1.5">
                      {selectedArtwork.history.map((h) => (
                        <li key={h.id} className="relative">
                          <span className="w-2.5 h-2.5 rounded-full bg-[#F28C28] absolute -left-[21px] top-1 ring-2 ring-white" />
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-[#142B4A]">
                              {isBn ? h.toStageNameBn : h.toStageNameEn}
                            </span>
                            <span className="text-slate-500">
                              <Clock className="w-3 h-3 inline mr-1" />
                              {formatDisplayDate(h.createdAt, language)}
                            </span>
                          </div>
                          {h.notes && <p className="text-slate-600 mt-0.5">{h.notes}</p>}
                        </li>
                      ))}
                    </ol>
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
