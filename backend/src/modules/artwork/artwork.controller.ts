import fs from 'node:fs';
import type { Request, Response } from 'express';
import { getRequestMeta } from '../../middleware/security.js';
import { CART_COOKIE_NAME } from '../cart/cart.service.js';
import { artworkService, type StagedMulterFile } from './artwork.service.js';
import {
  ARTWORK_COMPONENT_ENUM,
  artworkFeedbackSchema,
  assignDesignerSchema,
  createDesignRequestSchema,
  customerApprovalSchema,
  customerUploadFileMetaSchema,
  listAdminArtworkQuerySchema,
  prepressReviewSchema,
  requestRevisionSchema,
  reuseArtworkSchema,
  revisionActionSchema,
  staffAssistedApprovalSchema,
  storageFileActionSchema,
  submitProofSchema,
  transitionStageSchema,
  updateScheduleSchema,
  withdrawProofSchema,
} from './artwork.validator.js';

function sendPrivateFileStream(
  res: Response,
  info: {
    absPath: string;
    originalFilename: string;
    mimeType: string;
    fileSizeBytes: number;
    disposition: 'inline' | 'attachment';
  },
) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  res.setHeader('Content-Type', info.mimeType || 'application/octet-stream');
  res.setHeader('Content-Length', String(info.fileSizeBytes));
  res.setHeader(
    'Content-Disposition',
    `${info.disposition}; filename*=UTF-8''${encodeURIComponent(info.originalFilename)}`,
  );

  const stream = fs.createReadStream(info.absPath);
  stream.on('error', () => {
    if (!res.headersSent) {
      res.status(500).json({
        success: false,
        error: { code: 'FILE_STREAM_ERROR', message: 'Failed to stream private artwork file.' },
      });
    } else {
      res.destroy();
    }
  });
  stream.pipe(res);
}

export const artworkController = {
  // ==================== PRE-CHECKOUT TEMP UPLOAD ====================
  async uploadTempArtwork(req: Request, res: Response) {
    const file = req.file as StagedMulterFile | undefined;
    if (!file) {
      res.status(422).json({
        success: false,
        error: { code: 'FILE_REQUIRED', message: 'Please attach an artwork file.' },
      });
      return;
    }
    const artworkComponent = ARTWORK_COMPONENT_ENUM.optional()
      .default('print_ready_file')
      .parse(req.body?.artworkComponent);
    const description =
      typeof req.body?.description === 'string' ? req.body.description : undefined;
    const guestCookieRaw = req.cookies?.[CART_COOKIE_NAME];

    const result = await artworkService.uploadPreCheckoutTempFile({
      auth: req.auth,
      guestCartToken: typeof guestCookieRaw === 'string' ? guestCookieRaw.slice(0, 64) : null,
      file,
      artworkComponent,
      description,
    });

    res.status(201).json({
      success: true,
      message: 'Artwork file validated and staged for checkout.',
      data: result,
    });
  },

  // ==================== PRIVATE FILE STREAMING ====================
  async previewPrivateFile(req: Request, res: Response) {
    const info = await artworkService.authorizeAndLocatePrivateFile({
      auth: req.auth!,
      fileIdOrUuid: String(req.params.fileIdOrUuid),
      mode: 'preview',
      meta: getRequestMeta(req),
    });
    sendPrivateFileStream(res, info);
  },

  async downloadPrivateFile(req: Request, res: Response) {
    const info = await artworkService.authorizeAndLocatePrivateFile({
      auth: req.auth!,
      fileIdOrUuid: String(req.params.fileIdOrUuid),
      mode: 'download',
      meta: getRequestMeta(req),
    });
    sendPrivateFileStream(res, info);
  },

  // ==================== CUSTOMER PORTAL ====================
  async listCustomerArtwork(req: Request, res: Response) {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20)));
    const data = await artworkService.listCustomerArtwork(req.auth!, {
      stage: typeof req.query.stage === 'string' ? req.query.stage : undefined,
      workflowType: typeof req.query.workflowType === 'string' ? req.query.workflowType : undefined,
      q: typeof req.query.q === 'string' ? req.query.q : undefined,
      page,
      limit,
    });
    res.json({ success: true, data });
  },

  async listCustomerReusableFiles(req: Request, res: Response) {
    const items = await artworkService.listCustomerReusableFiles(req.auth!);
    res.json({ success: true, data: { items } });
  },

  async getCustomerArtwork(req: Request, res: Response) {
    const artwork = await artworkService.getCustomerArtwork(req.auth!, String(req.params.id));
    res.json({ success: true, data: { artwork } });
  },

  async submitCustomerDesignRequest(req: Request, res: Response) {
    const body = createDesignRequestSchema.parse(req.body);
    const artwork = await artworkService.submitCustomerDesignRequest({
      auth: req.auth!,
      input: body,
      meta: getRequestMeta(req),
    });
    res.status(201).json({
      success: true,
      message: 'Professional design request brief submitted.',
      data: { artwork },
    });
  },

  async uploadCustomerArtworkFiles(req: Request, res: Response) {
    const metaBody = customerUploadFileMetaSchema.parse(req.body ?? {});
    const files = ((req.files as StagedMulterFile[] | undefined) ?? []).slice();
    const artwork = await artworkService.uploadCustomerArtworkFiles({
      auth: req.auth!,
      idOrNumber: String(req.params.id),
      files,
      artworkComponent: metaBody.artworkComponent,
      fileCategory: metaBody.fileCategory,
      description: metaBody.description,
      comments: metaBody.comments,
      meta: getRequestMeta(req),
    });
    res.status(201).json({
      success: true,
      message: 'Artwork files uploaded and queued for prepress review.',
      data: { artwork },
    });
  },

  async reuseCustomerArtwork(req: Request, res: Response) {
    const body = reuseArtworkSchema.parse(req.body);
    const artwork = await artworkService.reuseCustomerArtwork({
      auth: req.auth!,
      idOrNumber: String(req.params.id),
      sourceOrderFileId: body.sourceOrderFileId,
      notes: body.notes,
      meta: getRequestMeta(req),
    });
    res.json({
      success: true,
      message: 'Previous artwork linked for prepress verification and approval.',
      data: { artwork },
    });
  },

  async addCustomerFeedback(req: Request, res: Response) {
    const body = artworkFeedbackSchema.parse(req.body);
    const artwork = await artworkService.addFeedback({
      auth: req.auth!,
      idOrNumber: String(req.params.id),
      isCustomerActor: true,
      input: {
        ...body,
        isInternal: false,
      },
    });
    res.status(201).json({
      success: true,
      message: 'Feedback recorded.',
      data: { artwork },
    });
  },

  async requestCustomerRevision(req: Request, res: Response) {
    const body = requestRevisionSchema.parse(req.body);
    const artwork = await artworkService.requestCustomerRevision({
      auth: req.auth!,
      idOrNumber: String(req.params.id),
      input: body,
      meta: getRequestMeta(req),
    });
    res.status(201).json({
      success: true,
      message: 'Revision request submitted to our design team.',
      data: { artwork },
    });
  },

  async approveCustomerArtwork(req: Request, res: Response) {
    const body = customerApprovalSchema.parse(req.body);
    const artwork = await artworkService.approveArtwork({
      auth: req.auth!,
      idOrNumber: String(req.params.id),
      isStaffAssisted: false,
      artworkVersionId: body.artworkVersionId,
      approvalChannel: 'customer_portal',
      confirmedTerms: body.confirmedTerms,
      comments: body.comments,
      meta: getRequestMeta(req),
    });
    res.json({
      success: true,
      message: 'Artwork approved for final print preparation.',
      data: { artwork },
    });
  },

  // ==================== ADMIN & DESIGNER WORKSPACE ====================
  async getAdminSummary(req: Request, res: Response) {
    const summary = await artworkService.getAdminSummary(req.auth!);
    res.json({ success: true, data: summary });
  },

  async listDesigners(_req: Request, res: Response) {
    const items = await artworkService.listEligibleDesigners();
    res.json({ success: true, data: { items } });
  },

  async listAdminArtwork(req: Request, res: Response) {
    const query = listAdminArtworkQuerySchema.parse(req.query);
    const data = await artworkService.listAdminArtwork(req.auth!, {
      stage: query.stage,
      workflowType: query.workflowType,
      priority: query.priority,
      designerId: query.designerId,
      unassignedOnly: query.unassignedOnly === 'true' || query.unassignedOnly === '1',
      attentionOnly: query.attentionOnly === 'true' || query.attentionOnly === '1',
      orderId: query.orderId,
      customerId: query.customerId,
      q: query.q,
      dateFrom: query.dateFrom,
      dateTo: query.dateTo,
      sortBy: query.sortBy,
      sortDir: query.sortDir,
      page: query.page,
      limit: query.limit,
    });
    res.json({ success: true, data });
  },

  async getAdminArtwork(req: Request, res: Response) {
    const artwork = await artworkService.getAdminArtwork(req.auth!, String(req.params.id));
    res.json({ success: true, data: { artwork } });
  },

  async getOrderProductionContract(req: Request, res: Response) {
    const contract = await artworkService.getOrderProductionContract(Number(req.params.orderId));
    res.json({ success: true, data: { contract } });
  },

  async assignDesigner(req: Request, res: Response) {
    const body = assignDesignerSchema.parse(req.body);
    const artwork = await artworkService.assignDesigner({
      auth: req.auth!,
      idOrNumber: String(req.params.id),
      designerUserId: body.designerUserId,
      priority: body.priority,
      dueAt: body.dueAt,
      notes: body.notes,
      meta: getRequestMeta(req),
    });
    res.json({
      success: true,
      message: 'Designer assignment saved.',
      data: { artwork },
    });
  },

  async acceptAssignment(req: Request, res: Response) {
    const artwork = await artworkService.acceptDesignerAssignment(req.auth!, String(req.params.id));
    res.json({
      success: true,
      message: 'Assignment accepted.',
      data: { artwork },
    });
  },

  async updateScheduleAndHold(req: Request, res: Response) {
    const body = updateScheduleSchema.parse(req.body);
    const artwork = await artworkService.updateScheduleAndHold(req.auth!, String(req.params.id), body);
    res.json({
      success: true,
      message: 'Artwork schedule & hold settings updated.',
      data: { artwork },
    });
  },

  async recordPrepressReview(req: Request, res: Response) {
    const body = prepressReviewSchema.parse(req.body);
    const artwork = await artworkService.recordPrepressReview({
      auth: req.auth!,
      idOrNumber: String(req.params.id),
      input: body,
      meta: getRequestMeta(req),
    });
    res.status(201).json({
      success: true,
      message: 'Prepress verification checklist recorded.',
      data: { artwork },
    });
  },

  async submitProof(req: Request, res: Response) {
    const body = submitProofSchema.parse(req.body ?? {});
    const files = ((req.files as StagedMulterFile[] | undefined) ?? []).slice();
    const artwork = await artworkService.submitProof({
      auth: req.auth!,
      idOrNumber: String(req.params.id),
      files,
      comments: body.comments,
      approvalInstructions: body.approvalInstructions,
      artworkComponent: body.artworkComponent,
      isCustomerVisible: body.isCustomerVisible,
      resolvesRevisionId: body.resolvesRevisionId,
      meta: getRequestMeta(req),
    });
    res.status(201).json({
      success: true,
      message: 'Artwork proof submitted.',
      data: { artwork },
    });
  },

  async withdrawProof(req: Request, res: Response) {
    const body = withdrawProofSchema.parse(req.body);
    const artwork = await artworkService.withdrawProof({
      auth: req.auth!,
      idOrNumber: String(req.params.id),
      versionId: Number(req.params.versionId),
      reason: body.reason,
      meta: getRequestMeta(req),
    });
    res.json({
      success: true,
      message: 'Proof version withdrawn.',
      data: { artwork },
    });
  },

  async uploadSourceFiles(req: Request, res: Response) {
    const files = ((req.files as StagedMulterFile[] | undefined) ?? []).slice();
    const artworkComponent = ARTWORK_COMPONENT_ENUM.optional()
      .default('print_ready_file')
      .parse(req.body?.artworkComponent);
    const comments = typeof req.body?.comments === 'string' ? req.body.comments : undefined;
    const artwork = await artworkService.uploadDesignerSourceOrProductionFiles({
      auth: req.auth!,
      idOrNumber: String(req.params.id),
      files,
      mode: 'editable_source',
      artworkComponent,
      comments,
      meta: getRequestMeta(req),
    });
    res.status(201).json({
      success: true,
      message: 'Editable designer source files archived.',
      data: { artwork },
    });
  },

  async uploadProductionFiles(req: Request, res: Response) {
    const files = ((req.files as StagedMulterFile[] | undefined) ?? []).slice();
    const artworkComponent = ARTWORK_COMPONENT_ENUM.optional()
      .default('print_ready_file')
      .parse(req.body?.artworkComponent);
    const comments = typeof req.body?.comments === 'string' ? req.body.comments : undefined;
    const artwork = await artworkService.uploadDesignerSourceOrProductionFiles({
      auth: req.auth!,
      idOrNumber: String(req.params.id),
      files,
      mode: 'production_master',
      artworkComponent,
      comments,
      meta: getRequestMeta(req),
    });
    res.status(201).json({
      success: true,
      message: 'Final production master package prepared.',
      data: { artwork },
    });
  },

  async addAdminFeedback(req: Request, res: Response) {
    const body = artworkFeedbackSchema.parse(req.body);
    const artwork = await artworkService.addFeedback({
      auth: req.auth!,
      idOrNumber: String(req.params.id),
      isCustomerActor: false,
      input: body,
    });
    res.status(201).json({
      success: true,
      message: body.isInternal ? 'Internal design note saved.' : 'Feedback posted.',
      data: { artwork },
    });
  },

  async updateRevisionStatus(req: Request, res: Response) {
    const body = revisionActionSchema.parse(req.body);
    const artwork = await artworkService.updateRevisionStatus({
      auth: req.auth!,
      idOrNumber: String(req.params.id),
      revisionId: Number(req.params.revisionId),
      input: body,
      meta: getRequestMeta(req),
    });
    res.json({
      success: true,
      message: 'Revision status updated.',
      data: { artwork },
    });
  },

  async recordStaffAssistedApproval(req: Request, res: Response) {
    const body = staffAssistedApprovalSchema.parse(req.body);
    const artwork = await artworkService.approveArtwork({
      auth: req.auth!,
      idOrNumber: String(req.params.id),
      isStaffAssisted: true,
      artworkVersionId: body.artworkVersionId,
      approvalChannel: body.approvalChannel,
      confirmedTerms: true,
      evidenceReference: body.evidenceReference,
      comments: body.comments,
      meta: getRequestMeta(req),
    });
    res.json({
      success: true,
      message: 'Staff-assisted customer approval recorded with verification reference.',
      data: { artwork },
    });
  },

  async transitionStage(req: Request, res: Response) {
    const body = transitionStageSchema.parse(req.body);
    const artwork = await artworkService.transitionStage({
      auth: req.auth!,
      idOrNumber: String(req.params.id),
      toStageKey: body.toStageKey,
      reason: body.reason,
      isCustomerVisible: body.isCustomerVisible,
      meta: getRequestMeta(req),
    });
    res.json({
      success: true,
      message: 'Artwork workflow stage updated.',
      data: { artwork },
    });
  },

  async releaseForProduction(req: Request, res: Response) {
    const artwork = await artworkService.releaseForProduction({
      auth: req.auth!,
      idOrNumber: String(req.params.id),
      meta: getRequestMeta(req),
    });
    res.json({
      success: true,
      message: 'Artwork released for print production.',
      data: { artwork },
    });
  },

  async manageStorageFileLifecycle(req: Request, res: Response) {
    const body = storageFileActionSchema.parse(req.body);
    const result = await artworkService.manageFileLifecycle({
      auth: req.auth!,
      fileId: Number(req.params.fileId),
      action: body.action,
      reason: body.reason,
      meta: getRequestMeta(req),
    });
    res.json({
      success: true,
      message: `File #${result.fileId} marked ${result.action}.`,
      data: result,
    });
  },

  async cleanupExpiredTempUploads(req: Request, res: Response) {
    const result = await artworkService.cleanupExpiredTempUploads(req.auth!, getRequestMeta(req));
    res.json({
      success: true,
      message: `Cleaned ${result.cleanedExpiredTempUploads} expired temporary upload(s).`,
      data: result,
    });
  },
};
