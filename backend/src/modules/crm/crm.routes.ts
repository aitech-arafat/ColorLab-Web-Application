import { Router } from 'express';
import multer from 'multer';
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
import { crmController } from './crm.controller.js';

const docUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.CUSTOMER_DOC_MAX_BYTES },
});

export const adminCrmRouter = Router();
adminCrmRouter.use(authenticateOptional, requireAuth, requireActiveAccount);

adminCrmRouter.get(
  '/workspace',
  requireAnyPermission(
    'dashboard.view',
    'customers.view',
    'customers.view_all',
    'customers.manage_inquiries',
    'customers.manage_follow_ups',
  ),
  asyncHandler((req, res) => crmController.workspaceSummary(req, res)),
);

adminCrmRouter.get(
  '/inquiries',
  requireAnyPermission('customers.manage_inquiries', 'customers.view_all', 'customers.view'),
  asyncHandler((req, res) => crmController.listInquiries(req, res)),
);
adminCrmRouter.post(
  '/inquiries',
  csrfProtection,
  requirePermission('customers.manage_inquiries'),
  asyncHandler((req, res) => crmController.createInquiry(req, res)),
);
adminCrmRouter.patch(
  '/inquiries/:id',
  csrfProtection,
  requirePermission('customers.manage_inquiries'),
  asyncHandler((req, res) => crmController.updateInquiry(req, res)),
);
adminCrmRouter.post(
  '/inquiries/:id/create-quotation',
  csrfProtection,
  requirePermission('customers.manage_inquiries'),
  asyncHandler((req, res) => crmController.convertInquiryToQuotation(req, res)),
);

adminCrmRouter.get(
  '/follow-ups',
  requireAnyPermission('customers.manage_follow_ups', 'customers.view_all', 'customers.view'),
  asyncHandler((req, res) => crmController.listFollowUps(req, res)),
);
adminCrmRouter.post(
  '/follow-ups',
  csrfProtection,
  requirePermission('customers.manage_follow_ups'),
  asyncHandler((req, res) => crmController.createFollowUp(req, res)),
);
adminCrmRouter.post(
  '/follow-ups/:id/complete',
  csrfProtection,
  requirePermission('customers.manage_follow_ups'),
  asyncHandler((req, res) => crmController.completeFollowUp(req, res)),
);
adminCrmRouter.post(
  '/follow-ups/:id/cancel',
  csrfProtection,
  requirePermission('customers.manage_follow_ups'),
  asyncHandler((req, res) => crmController.cancelFollowUp(req, res)),
);

adminCrmRouter.get(
  '/service-issues',
  requireAnyPermission('customers.manage_service_issues', 'customers.view_all', 'customers.view'),
  asyncHandler((req, res) => crmController.listServiceIssues(req, res)),
);
adminCrmRouter.post(
  '/service-issues',
  csrfProtection,
  requirePermission('customers.manage_service_issues'),
  asyncHandler((req, res) => crmController.createServiceIssue(req, res)),
);
adminCrmRouter.patch(
  '/service-issues/:id',
  csrfProtection,
  requirePermission('customers.manage_service_issues'),
  asyncHandler((req, res) => crmController.updateServiceIssue(req, res)),
);
adminCrmRouter.post(
  '/service-issues/:id/resolve',
  csrfProtection,
  requirePermission('customers.manage_service_issues'),
  asyncHandler((req, res) => crmController.resolveServiceIssue(req, res)),
);

// Customer-scoped CRM & Private Documents routes (mounted under /api/v1/admin/customers)
export const adminCustomerCrmRouter = Router();
adminCustomerCrmRouter.use(authenticateOptional, requireAuth, requireActiveAccount);

adminCustomerCrmRouter.get(
  '/:id/communications',
  requireAnyPermission('customers.manage_communications', 'customers.view_all', 'customers.view'),
  asyncHandler((req, res) => crmController.listCustomerCommunications(req, res)),
);
adminCustomerCrmRouter.post(
  '/:id/communications',
  csrfProtection,
  requirePermission('customers.manage_communications'),
  asyncHandler((req, res) => crmController.createCustomerCommunication(req, res)),
);

adminCustomerCrmRouter.get(
  '/:id/documents',
  requirePermission('customers.view_documents'),
  asyncHandler((req, res) => crmController.listCustomerDocuments(req, res)),
);
adminCustomerCrmRouter.post(
  '/:id/documents',
  csrfProtection,
  requirePermission('customers.manage_documents'),
  docUpload.single('file'),
  asyncHandler((req, res) => crmController.uploadCustomerDocument(req, res)),
);
adminCustomerCrmRouter.get(
  '/:id/documents/:docId/download',
  requirePermission('customers.view_documents'),
  asyncHandler((req, res) => crmController.downloadCustomerDocument(req, res)),
);
adminCustomerCrmRouter.post(
  '/:id/documents/:docId/archive',
  csrfProtection,
  requirePermission('customers.manage_documents'),
  asyncHandler((req, res) => crmController.archiveCustomerDocument(req, res)),
);

// Customer Portal own profile & overview
export const customerPortalRouter = Router();
customerPortalRouter.use(authenticateOptional, requireAuth, requireActiveAccount);
customerPortalRouter.get(
  '/overview',
  asyncHandler((req, res) => crmController.portalOverview(req, res)),
);
customerPortalRouter.get(
  '/profile',
  asyncHandler((req, res) => crmController.portalOverview(req, res)),
);
customerPortalRouter.patch(
  '/profile',
  csrfProtection,
  asyncHandler((req, res) => crmController.updatePortalProfile(req, res)),
);
