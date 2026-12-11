import { ApiClientError, apiRequest, ensureCsrfToken } from './authApi';
import type {
  ApprovalChannel,
  ArtworkAdminSummary,
  ArtworkComponent,
  ArtworkDetailView,
  ArtworkFileCategory,
  ArtworkPriority,
  ArtworkStageKey,
  ArtworkSummaryItem,
  CheckOutcome,
  DesignBriefPayload,
  EligibleDesignerOption,
  FeedbackCategory,
  PrepressDecision,
  ProductionArtworkContract,
  ReusableArtworkFileItem,
  TempUploadResult,
} from '../types/artwork';

async function uploadMultipartWithProgress<T>(params: {
  url: string;
  formData: FormData;
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
}): Promise<T> {
  const csrf = await ensureCsrfToken();

  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', params.url, true);
    xhr.withCredentials = true;
    xhr.setRequestHeader('Accept', 'application/json');
    xhr.setRequestHeader('X-CSRF-Token', csrf);

    if (params.signal) {
      if (params.signal.aborted) {
        reject(new DOMException('Upload aborted by user.', 'AbortError'));
        return;
      }
      params.signal.addEventListener(
        'abort',
        () => {
          xhr.abort();
          reject(new DOMException('Upload aborted by user.', 'AbortError'));
        },
        { once: true },
      );
    }

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && params.onProgress) {
        const pct = Math.min(100, Math.round((evt.loaded / evt.total) * 100));
        params.onProgress(pct);
      }
    };

    xhr.onload = () => {
      let json: { success?: boolean; data?: T; error?: { code?: string; message?: string } } | null = null;
      try {
        json = JSON.parse(xhr.responseText);
      } catch {
        json = null;
      }
      if (xhr.status >= 200 && xhr.status < 300 && json?.success) {
        resolve(json.data as T);
      } else {
        reject(
          new ApiClientError(
            json?.error?.message || `Upload failed (${xhr.status})`,
            xhr.status,
            json?.error?.code || 'UPLOAD_FAILED',
          ),
        );
      }
    };

    xhr.onerror = () => {
      reject(new ApiClientError('Network error during artwork upload.', 0, 'NETWORK_ERROR'));
    };

    xhr.send(params.formData);
  });
}

export const artworkApi = {
  getPrivatePreviewUrl(fileIdOrUuid: string | number): string {
    return `/api/v1/artwork/files/${encodeURIComponent(String(fileIdOrUuid))}/preview`;
  },

  getPrivateDownloadUrl(fileIdOrUuid: string | number): string {
    return `/api/v1/artwork/files/${encodeURIComponent(String(fileIdOrUuid))}/download`;
  },

  async uploadTempArtworkWithProgress(
    file: File,
    artworkComponent: ArtworkComponent = 'print_ready_file',
    description?: string,
    onProgress?: (percent: number) => void,
    signal?: AbortSignal,
  ): Promise<TempUploadResult> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('artworkComponent', artworkComponent);
    if (description) formData.append('description', description);

    return uploadMultipartWithProgress<TempUploadResult>({
      url: '/api/v1/artwork/temp',
      formData,
      onProgress,
      signal,
    });
  },

  // Customer Portal
  listCustomerArtwork(
    params: { stage?: string; workflowType?: string; q?: string; page?: number; limit?: number } = {},
  ) {
    const q = new URLSearchParams();
    if (params.stage && params.stage !== 'all') q.set('stage', params.stage);
    if (params.workflowType && params.workflowType !== 'all') q.set('workflowType', params.workflowType);
    if (params.q) q.set('q', params.q);
    if (params.page) q.set('page', String(params.page));
    if (params.limit) q.set('limit', String(params.limit));
    return apiRequest<{ items: ArtworkSummaryItem[]; total: number }>(
      `/customer/artwork?${q.toString()}`,
    );
  },

  getCustomerArtwork(idOrNumber: string | number) {
    return apiRequest<{ artwork: ArtworkDetailView }>(
      `/customer/artwork/${encodeURIComponent(String(idOrNumber))}`,
    );
  },

  listCustomerReusableFiles() {
    return apiRequest<{ items: ReusableArtworkFileItem[] }>('/customer/artwork/reusable-files');
  },

  submitCustomerDesignRequest(body: DesignBriefPayload & { orderId: number; orderItemId: number }) {
    return apiRequest<{ artwork: ArtworkDetailView }>('/customer/artwork/design-requests', {
      method: 'POST',
      body,
    });
  },

  async uploadCustomerFilesWithProgress(
    requestId: number,
    files: File[],
    meta: {
      artworkComponent: ArtworkComponent;
      fileCategory: ArtworkFileCategory;
      description?: string;
      comments?: string;
    },
    onProgress?: (percent: number) => void,
    signal?: AbortSignal,
  ): Promise<{ artwork: ArtworkDetailView }> {
    const formData = new FormData();
    for (const file of files) {
      formData.append('files', file);
    }
    formData.append('artworkComponent', meta.artworkComponent);
    formData.append('fileCategory', meta.fileCategory);
    if (meta.description) formData.append('description', meta.description);
    if (meta.comments) formData.append('comments', meta.comments);

    return uploadMultipartWithProgress<{ artwork: ArtworkDetailView }>({
      url: `/api/v1/customer/artwork/${requestId}/upload`,
      formData,
      onProgress,
      signal,
    });
  },

  reuseCustomerArtwork(requestId: number, sourceOrderFileId: number, notes?: string) {
    return apiRequest<{ artwork: ArtworkDetailView }>(`/customer/artwork/${requestId}/reuse`, {
      method: 'POST',
      body: { sourceOrderFileId, notes },
    });
  },

  addCustomerFeedback(
    requestId: number,
    body: {
      artworkVersionId: number;
      feedbackCategory: FeedbackCategory;
      artworkComponent?: string | null;
      pageNumber?: number | null;
      annotationXPct?: number | null;
      annotationYPct?: number | null;
      commentText: string;
    },
  ) {
    return apiRequest<{ artwork: ArtworkDetailView }>(`/customer/artwork/${requestId}/feedback`, {
      method: 'POST',
      body,
    });
  },

  requestCustomerRevision(
    requestId: number,
    body: {
      artworkVersionId: number;
      orderFileId?: number | null;
      revisionCategory: FeedbackCategory;
      feedbackText: string;
    },
  ) {
    return apiRequest<{ artwork: ArtworkDetailView }>(`/customer/artwork/${requestId}/revisions`, {
      method: 'POST',
      body,
    });
  },

  approveCustomerArtwork(
    requestId: number,
    body: { artworkVersionId: number; confirmedTerms: true; comments?: string },
  ) {
    return apiRequest<{ artwork: ArtworkDetailView }>(`/customer/artwork/${requestId}/approve`, {
      method: 'POST',
      body,
    });
  },

  // Admin & Designer Workspace
  getAdminSummary() {
    return apiRequest<ArtworkAdminSummary>('/admin/artwork/summary');
  },

  listEligibleDesigners() {
    return apiRequest<{ items: EligibleDesignerOption[] }>('/admin/artwork/designers');
  },

  listAdminArtwork(
    params: {
      stage?: string;
      workflowType?: string;
      priority?: string;
      designerId?: string;
      unassignedOnly?: boolean;
      attentionOnly?: boolean;
      orderId?: number;
      q?: string;
      sortBy?: string;
      sortDir?: string;
      page?: number;
      limit?: number;
    } = {},
  ) {
    const q = new URLSearchParams();
    if (params.stage && params.stage !== 'all') q.set('stage', params.stage);
    if (params.workflowType && params.workflowType !== 'all') q.set('workflowType', params.workflowType);
    if (params.priority && params.priority !== 'all') q.set('priority', params.priority);
    if (params.designerId && params.designerId !== 'all') q.set('designerId', params.designerId);
    if (params.unassignedOnly) q.set('unassignedOnly', 'true');
    if (params.attentionOnly) q.set('attentionOnly', 'true');
    if (params.orderId) q.set('orderId', String(params.orderId));
    if (params.q) q.set('q', params.q);
    if (params.sortBy) q.set('sortBy', params.sortBy);
    if (params.sortDir) q.set('sortDir', params.sortDir);
    if (params.page) q.set('page', String(params.page));
    if (params.limit) q.set('limit', String(params.limit));
    return apiRequest<{ items: ArtworkSummaryItem[]; total: number }>(`/admin/artwork?${q.toString()}`);
  },

  getAdminArtwork(idOrNumber: string | number) {
    return apiRequest<{ artwork: ArtworkDetailView }>(
      `/admin/artwork/${encodeURIComponent(String(idOrNumber))}`,
    );
  },

  getOrderProductionContract(orderId: number) {
    return apiRequest<{ contract: ProductionArtworkContract }>(
      `/admin/artwork/orders/${orderId}/production-contract`,
    );
  },

  assignDesigner(
    requestId: number,
    body: {
      designerUserId: number;
      priority: ArtworkPriority;
      dueAt?: string | null;
      notes?: string | null;
    },
  ) {
    return apiRequest<{ artwork: ArtworkDetailView }>(`/admin/artwork/${requestId}/assign`, {
      method: 'POST',
      body,
    });
  },

  acceptAssignment(requestId: number) {
    return apiRequest<{ artwork: ArtworkDetailView }>(`/admin/artwork/${requestId}/accept`, {
      method: 'POST',
    });
  },

  updateScheduleAndHold(
    requestId: number,
    body: {
      priority?: ArtworkPriority;
      dueAt?: string | null;
      revisionDueAt?: string | null;
      includedRevisionLimit?: number;
      isOnHold?: boolean;
      holdReason?: string | null;
      internalNotes?: string | null;
    },
  ) {
    return apiRequest<{ artwork: ArtworkDetailView }>(`/admin/artwork/${requestId}/schedule`, {
      method: 'PATCH',
      body,
    });
  },

  recordPrepressReview(
    requestId: number,
    body: {
      artworkVersionId: number;
      reviewDecision: PrepressDecision;
      measuredWidth?: string | null;
      measuredHeight?: string | null;
      verifiedResolutionDpi?: number | null;
      verifiedColorMode?: string | null;
      verifiedPageCount?: number | null;
      bleedVerified: CheckOutcome;
      safeAreaVerified: CheckOutcome;
      fontsVerified: CheckOutcome;
      checklistItems: {
        checkKey: string;
        outcome: CheckOutcome;
        measuredValue?: string | null;
        notes?: string | null;
      }[];
      rejectionReasons?: string | null;
      warningsSummary?: string | null;
      notes?: string | null;
    },
  ) {
    return apiRequest<{ artwork: ArtworkDetailView }>(`/admin/artwork/${requestId}/prepress-review`, {
      method: 'POST',
      body,
    });
  },

  async submitProofWithProgress(
    requestId: number,
    files: File[],
    meta: {
      artworkComponent: ArtworkComponent;
      comments?: string;
      approvalInstructions?: string;
      isCustomerVisible: boolean;
      resolvesRevisionId?: number | null;
    },
    onProgress?: (percent: number) => void,
    signal?: AbortSignal,
  ) {
    const formData = new FormData();
    for (const file of files) {
      formData.append('files', file);
    }
    formData.append('artworkComponent', meta.artworkComponent);
    formData.append('isCustomerVisible', meta.isCustomerVisible ? 'true' : 'false');
    if (meta.comments) formData.append('comments', meta.comments);
    if (meta.approvalInstructions) formData.append('approvalInstructions', meta.approvalInstructions);
    if (meta.resolvesRevisionId) formData.append('resolvesRevisionId', String(meta.resolvesRevisionId));

    return uploadMultipartWithProgress<{ artwork: ArtworkDetailView }>({
      url: `/api/v1/admin/artwork/${requestId}/proofs`,
      formData,
      onProgress,
      signal,
    });
  },

  withdrawProof(requestId: number, versionId: number, reason: string) {
    return apiRequest<{ artwork: ArtworkDetailView }>(
      `/admin/artwork/${requestId}/proofs/${versionId}/withdraw`,
      { method: 'POST', body: { reason } },
    );
  },

  async uploadSourceOrProductionWithProgress(
    requestId: number,
    mode: 'source-files' | 'production-files',
    files: File[],
    artworkComponent: ArtworkComponent,
    comments?: string,
    onProgress?: (percent: number) => void,
    signal?: AbortSignal,
  ) {
    const formData = new FormData();
    for (const file of files) {
      formData.append('files', file);
    }
    formData.append('artworkComponent', artworkComponent);
    if (comments) formData.append('comments', comments);

    return uploadMultipartWithProgress<{ artwork: ArtworkDetailView }>({
      url: `/api/v1/admin/artwork/${requestId}/${mode}`,
      formData,
      onProgress,
      signal,
    });
  },

  addAdminFeedback(
    requestId: number,
    body: {
      artworkVersionId: number;
      feedbackCategory: FeedbackCategory;
      artworkComponent?: string | null;
      pageNumber?: number | null;
      annotationXPct?: number | null;
      annotationYPct?: number | null;
      commentText: string;
      isInternal: boolean;
    },
  ) {
    return apiRequest<{ artwork: ArtworkDetailView }>(`/admin/artwork/${requestId}/feedback`, {
      method: 'POST',
      body,
    });
  },

  updateRevisionStatus(
    requestId: number,
    revisionId: number,
    body: {
      status: 'in_review' | 'accepted' | 'in_progress' | 'addressed' | 'closed';
      resolutionNotes?: string | null;
      resolvedVersionId?: number | null;
      applyRevisionCharge?: boolean;
      additionalChargeAmount?: number;
    },
  ) {
    return apiRequest<{ artwork: ArtworkDetailView }>(
      `/admin/artwork/${requestId}/revisions/${revisionId}`,
      { method: 'PATCH', body },
    );
  },

  recordStaffAssistedApproval(
    requestId: number,
    body: {
      artworkVersionId: number;
      approvalChannel: Exclude<ApprovalChannel, 'customer_portal' | 'internal_technical'>;
      evidenceReference: string;
      comments?: string;
    },
  ) {
    return apiRequest<{ artwork: ArtworkDetailView }>(`/admin/artwork/${requestId}/staff-approval`, {
      method: 'POST',
      body,
    });
  },

  transitionStage(
    requestId: number,
    body: { toStageKey: ArtworkStageKey; reason?: string; isCustomerVisible?: boolean },
  ) {
    return apiRequest<{ artwork: ArtworkDetailView }>(`/admin/artwork/${requestId}/stage`, {
      method: 'POST',
      body,
    });
  },

  releaseForProduction(requestId: number) {
    return apiRequest<{ artwork: ArtworkDetailView }>(
      `/admin/artwork/${requestId}/release-production`,
      { method: 'POST' },
    );
  },

  manageStorageFileLifecycle(
    fileId: number,
    action: 'quarantine' | 'verify_safe' | 'archive',
    reason?: string,
  ) {
    return apiRequest<{ fileId: number; action: string }>(`/admin/artwork/files/${fileId}/lifecycle`, {
      method: 'PATCH',
      body: { action, reason },
    });
  },

  cleanupExpiredTempUploads() {
    return apiRequest<{ cleanedExpiredTempUploads: number }>(
      '/admin/artwork/storage/cleanup-temp',
      { method: 'POST' },
    );
  },
};
