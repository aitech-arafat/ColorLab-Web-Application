import multer from 'multer';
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
import { asyncHandler } from '../../utils/asyncHandler.js';
import { quotationsController } from './quotations.controller.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.MAX_QUOTE_ATTACHMENT_BYTES,
  },
});

export const publicQuotationsRouter = Router();
publicQuotationsRouter.use(authenticateOptional);

publicQuotationsRouter.post(
  '/',
  csrfProtection,
  asyncHandler(quotationsController.submitPublicQuotation),
);
publicQuotationsRouter.post(
  '/:id/attachments',
  csrfProtection,
  upload.single('file'),
  asyncHandler(quotationsController.uploadAttachment),
);
publicQuotationsRouter.get(
  '/attachments/:attachmentId',
  requireAuth,
  requireActiveAccount,
  asyncHandler(quotationsController.downloadAttachment),
);

export const customerQuotationsRouter = Router();
customerQuotationsRouter.use(authenticateOptional, requireAuth, requireActiveAccount);

customerQuotationsRouter.get('/', asyncHandler(quotationsController.listCustomerQuotations));
customerQuotationsRouter.get('/:id', asyncHandler(quotationsController.getCustomerQuotation));
customerQuotationsRouter.get(
  '/:id/document',
  asyncHandler(quotationsController.getCustomerQuotationDocument),
);
customerQuotationsRouter.post(
  '/:id/decision',
  csrfProtection,
  asyncHandler(quotationsController.customerDecision),
);
customerQuotationsRouter.post(
  '/:id/convert',
  csrfProtection,
  asyncHandler(quotationsController.convertCustomerQuotation),
);

export const adminQuotationsRouter = Router();
adminQuotationsRouter.use(authenticateOptional, requireAuth, requireActiveAccount);

adminQuotationsRouter.get(
  '/',
  requirePermission('quotations.view_all'),
  asyncHandler(quotationsController.listAdminQuotations),
);
adminQuotationsRouter.post(
  '/',
  csrfProtection,
  requirePermission('quotations.create'),
  asyncHandler(quotationsController.createAdminQuotation),
);
adminQuotationsRouter.get(
  '/:id',
  requirePermission('quotations.view_all'),
  asyncHandler(quotationsController.getAdminQuotation),
);
adminQuotationsRouter.get(
  '/:id/document',
  requirePermission('quotations.view_all'),
  asyncHandler(quotationsController.getAdminQuotationDocument),
);
adminQuotationsRouter.patch(
  '/:id',
  csrfProtection,
  requireAnyPermission('quotations.edit', 'quotations.publish'),
  asyncHandler(quotationsController.updateAdminQuotation),
);
adminQuotationsRouter.post(
  '/:id/convert',
  csrfProtection,
  requirePermission('quotations.convert'),
  asyncHandler(quotationsController.convertAdminQuotation),
);
