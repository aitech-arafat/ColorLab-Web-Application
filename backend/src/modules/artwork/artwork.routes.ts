import { Router } from 'express';
import { env } from '../../config/env.js';
import {
  authenticateOptional,
  requireActiveAccount,
  requireAnyPermission,
  requireAuth,
  requirePermission,
} from '../../middleware/auth.js';
import { csrfProtection } from '../../middleware/csrf.js';
import { createRateLimiter } from '../../middleware/security.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { artworkController } from './artwork.controller.js';
import { artworkStreamUpload } from './artwork.storage.js';

const uploadRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 40,
  keyPrefix: 'artwork-upload',
  keyGenerator: (req) => (req.auth ? `u:${req.auth.user.id}` : req.ip || 'anon'),
});

const fileDownloadRateLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  maxRequests: 120,
  keyPrefix: 'artwork-file-access',
  keyGenerator: (req) => (req.auth ? `u:${req.auth.user.id}` : req.ip || 'anon'),
});

// Pre-checkout temporary staging router (supports authenticated customers & guest cart sessions)
export const artworkTempRouter = Router();
artworkTempRouter.use(authenticateOptional);
artworkTempRouter.post(
  '/',
  uploadRateLimiter,
  csrfProtection,
  artworkStreamUpload.single('file'),
  asyncHandler(artworkController.uploadTempArtwork),
);

// Authorized private artwork streaming & download router
export const privateArtworkFilesRouter = Router();
privateArtworkFilesRouter.use(
  authenticateOptional,
  requireAuth,
  requireActiveAccount,
  fileDownloadRateLimiter,
);
privateArtworkFilesRouter.get(
  '/:fileIdOrUuid/preview',
  asyncHandler(artworkController.previewPrivateFile),
);
privateArtworkFilesRouter.get(
  '/:fileIdOrUuid/download',
  asyncHandler(artworkController.downloadPrivateFile),
);

// Customer Artwork & Design Request Portal router
export const customerArtworkRouter = Router();
customerArtworkRouter.use(authenticateOptional, requireAuth, requireActiveAccount);

customerArtworkRouter.get('/', asyncHandler(artworkController.listCustomerArtwork));
customerArtworkRouter.get(
  '/reusable-files',
  asyncHandler(artworkController.listCustomerReusableFiles),
);
customerArtworkRouter.post(
  '/design-requests',
  csrfProtection,
  asyncHandler(artworkController.submitCustomerDesignRequest),
);
customerArtworkRouter.get('/:id', asyncHandler(artworkController.getCustomerArtwork));
customerArtworkRouter.post(
  '/:id/upload',
  uploadRateLimiter,
  csrfProtection,
  artworkStreamUpload.array('files', env.ARTWORK_MAX_FILES_PER_UPLOAD),
  asyncHandler(artworkController.uploadCustomerArtworkFiles),
);
customerArtworkRouter.post(
  '/:id/reuse',
  csrfProtection,
  asyncHandler(artworkController.reuseCustomerArtwork),
);
customerArtworkRouter.post(
  '/:id/feedback',
  csrfProtection,
  asyncHandler(artworkController.addCustomerFeedback),
);
customerArtworkRouter.post(
  '/:id/revisions',
  csrfProtection,
  asyncHandler(artworkController.requestCustomerRevision),
);
customerArtworkRouter.post(
  '/:id/approve',
  csrfProtection,
  asyncHandler(artworkController.approveCustomerArtwork),
);

// Admin ERP & Designer Workspace router
export const adminArtworkRouter = Router();
adminArtworkRouter.use(authenticateOptional, requireAuth, requireActiveAccount);

const VIEW_ARTWORK_WORKSPACE_PERMS = [
  'artwork.view_all',
  'artwork.view_assigned',
  'artwork.design_requests_manage',
  'artwork.prepress_review',
  'artwork.manage_production',
  'artwork.assign',
  'artwork.review',
] as const;

adminArtworkRouter.get(
  '/summary',
  requireAnyPermission(...VIEW_ARTWORK_WORKSPACE_PERMS),
  asyncHandler(artworkController.getAdminSummary),
);
adminArtworkRouter.get(
  '/designers',
  requireAnyPermission(...VIEW_ARTWORK_WORKSPACE_PERMS),
  asyncHandler(artworkController.listDesigners),
);
adminArtworkRouter.get(
  '/orders/:orderId/production-contract',
  requireAnyPermission(
    'artwork.view_all',
    'artwork.manage_production',
    'production.view_all',
    'orders.view_all',
  ),
  asyncHandler(artworkController.getOrderProductionContract),
);
adminArtworkRouter.post(
  '/storage/cleanup-temp',
  csrfProtection,
  requirePermission('artwork.manage_storage'),
  asyncHandler(artworkController.cleanupExpiredTempUploads),
);
adminArtworkRouter.patch(
  '/files/:fileId/lifecycle',
  csrfProtection,
  requirePermission('artwork.manage_storage'),
  asyncHandler(artworkController.manageStorageFileLifecycle),
);
adminArtworkRouter.get(
  '/',
  requireAnyPermission(...VIEW_ARTWORK_WORKSPACE_PERMS),
  asyncHandler(artworkController.listAdminArtwork),
);
adminArtworkRouter.get(
  '/:id',
  requireAnyPermission(...VIEW_ARTWORK_WORKSPACE_PERMS),
  asyncHandler(artworkController.getAdminArtwork),
);
adminArtworkRouter.post(
  '/:id/assign',
  csrfProtection,
  requirePermission('artwork.assign'),
  asyncHandler(artworkController.assignDesigner),
);
adminArtworkRouter.post(
  '/:id/accept',
  csrfProtection,
  requireAnyPermission('artwork.view_assigned', 'artwork.view_all'),
  asyncHandler(artworkController.acceptAssignment),
);
adminArtworkRouter.patch(
  '/:id/schedule',
  csrfProtection,
  requireAnyPermission(
    'artwork.assign',
    'artwork.design_requests_manage',
    'artwork.manage_production',
  ),
  asyncHandler(artworkController.updateScheduleAndHold),
);
adminArtworkRouter.post(
  '/:id/prepress-review',
  csrfProtection,
  requireAnyPermission('artwork.prepress_review', 'artwork.review'),
  asyncHandler(artworkController.recordPrepressReview),
);
adminArtworkRouter.post(
  '/:id/proofs',
  uploadRateLimiter,
  csrfProtection,
  requireAnyPermission('artwork.submit_proof', 'artwork.upload_proof'),
  artworkStreamUpload.array('files', env.ARTWORK_MAX_FILES_PER_UPLOAD),
  asyncHandler(artworkController.submitProof),
);
adminArtworkRouter.post(
  '/:id/proofs/:versionId/withdraw',
  csrfProtection,
  requireAnyPermission('artwork.submit_proof', 'artwork.upload_proof'),
  asyncHandler(artworkController.withdrawProof),
);
adminArtworkRouter.post(
  '/:id/source-files',
  uploadRateLimiter,
  csrfProtection,
  requireAnyPermission('artwork.upload_proof', 'artwork.submit_proof', 'artwork.view_assigned'),
  artworkStreamUpload.array('files', env.ARTWORK_MAX_FILES_PER_UPLOAD),
  asyncHandler(artworkController.uploadSourceFiles),
);
adminArtworkRouter.post(
  '/:id/production-files',
  uploadRateLimiter,
  csrfProtection,
  requireAnyPermission('artwork.manage_production', 'artwork.approve_final'),
  artworkStreamUpload.array('files', env.ARTWORK_MAX_FILES_PER_UPLOAD),
  asyncHandler(artworkController.uploadProductionFiles),
);
adminArtworkRouter.post(
  '/:id/feedback',
  csrfProtection,
  requireAnyPermission(...VIEW_ARTWORK_WORKSPACE_PERMS),
  asyncHandler(artworkController.addAdminFeedback),
);
adminArtworkRouter.patch(
  '/:id/revisions/:revisionId',
  csrfProtection,
  requireAnyPermission(
    'artwork.manage_revisions',
    'artwork.review',
    'artwork.view_assigned',
    'artwork.view_all',
  ),
  asyncHandler(artworkController.updateRevisionStatus),
);
adminArtworkRouter.post(
  '/:id/staff-approval',
  csrfProtection,
  requirePermission('artwork.record_customer_approval'),
  asyncHandler(artworkController.recordStaffAssistedApproval),
);
adminArtworkRouter.post(
  '/:id/stage',
  csrfProtection,
  requireAnyPermission(
    'artwork.design_requests_manage',
    'artwork.prepress_review',
    'artwork.manage_production',
  ),
  asyncHandler(artworkController.transitionStage),
);
adminArtworkRouter.post(
  '/:id/release-production',
  csrfProtection,
  requireAnyPermission('artwork.manage_production', 'artwork.approve_final'),
  asyncHandler(artworkController.releaseForProduction),
);
