import { Router } from 'express';
import multer from 'multer';
import {
  authenticateOptional,
  requireActiveAccount,
  requireAnyPermission,
  requireAuth,
  requirePermission,
} from '../../middleware/auth.js';
import { csrfProtection } from '../../middleware/csrf.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { customersController } from './customers.controller.js';

const importUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

export const adminCustomersRouter = Router();
adminCustomersRouter.use(authenticateOptional, requireAuth, requireActiveAccount);

adminCustomersRouter.get(
  '/sales-executives',
  requireAnyPermission('customers.view', 'customers.view_all', 'customers.assign', 'customers.manage_inquiries'),
  asyncHandler((req, res) => customersController.listSalesExecutives(req, res)),
);

adminCustomersRouter.get(
  '/export',
  requireAnyPermission('customers.export', 'customers.manage', 'customers.view_all'),
  asyncHandler((req, res) => customersController.exportCsv(req, res)),
);

adminCustomersRouter.post(
  '/duplicate-check',
  csrfProtection,
  requireAnyPermission('customers.create', 'customers.update', 'customers.manage'),
  asyncHandler((req, res) => customersController.checkDuplicates(req, res)),
);

adminCustomersRouter.post(
  '/import/preview',
  csrfProtection,
  requirePermission('customers.import'),
  importUpload.single('file'),
  asyncHandler((req, res) => customersController.previewImport(req, res)),
);

adminCustomersRouter.post(
  '/import/confirm',
  csrfProtection,
  requirePermission('customers.import'),
  asyncHandler((req, res) => customersController.confirmImport(req, res)),
);

adminCustomersRouter.post(
  '/bulk-actions',
  csrfProtection,
  requireAnyPermission('customers.update', 'customers.manage', 'customers.assign', 'customers.archive'),
  asyncHandler((req, res) => customersController.bulkAction(req, res)),
);

adminCustomersRouter.get(
  '/',
  requireAnyPermission('customers.view', 'customers.view_all', 'customers.manage'),
  asyncHandler((req, res) => customersController.listCustomers(req, res)),
);

adminCustomersRouter.post(
  '/',
  csrfProtection,
  requireAnyPermission('customers.create', 'customers.manage'),
  asyncHandler((req, res) => customersController.createCustomer(req, res)),
);

adminCustomersRouter.get(
  '/:id',
  requireAnyPermission('customers.view', 'customers.view_all', 'customers.manage'),
  asyncHandler((req, res) => customersController.getCustomer(req, res)),
);

adminCustomersRouter.patch(
  '/:id',
  csrfProtection,
  requireAnyPermission('customers.update', 'customers.manage'),
  asyncHandler((req, res) => customersController.updateCustomer(req, res)),
);

adminCustomersRouter.post(
  '/:id/archive',
  csrfProtection,
  requirePermission('customers.archive'),
  asyncHandler((req, res) => customersController.archiveCustomer(req, res)),
);

adminCustomersRouter.post(
  '/:id/restore',
  csrfProtection,
  requirePermission('customers.archive'),
  asyncHandler((req, res) => customersController.restoreCustomer(req, res)),
);

adminCustomersRouter.post(
  '/:id/assign',
  csrfProtection,
  requirePermission('customers.assign'),
  asyncHandler((req, res) => customersController.assignCustomer(req, res)),
);

adminCustomersRouter.patch(
  '/:id/payment-terms',
  csrfProtection,
  requirePermission('customers.manage_payment_terms'),
  asyncHandler((req, res) => customersController.updatePaymentTerms(req, res)),
);

adminCustomersRouter.post(
  '/:id/credit-decision',
  csrfProtection,
  requirePermission('customers.approve_credit'),
  asyncHandler((req, res) => customersController.applyCreditDecision(req, res)),
);

adminCustomersRouter.post(
  '/:id/link-account',
  csrfProtection,
  requirePermission('customers.link_account'),
  asyncHandler((req, res) => customersController.linkAccount(req, res)),
);

adminCustomersRouter.get(
  '/:id/contacts',
  requireAnyPermission('customers.view', 'customers.view_all', 'customers.manage'),
  asyncHandler((req, res) => customersController.listContacts(req, res)),
);
adminCustomersRouter.post(
  '/:id/contacts',
  csrfProtection,
  requireAnyPermission('customers.update', 'customers.manage'),
  asyncHandler((req, res) => customersController.createContact(req, res)),
);
adminCustomersRouter.patch(
  '/:id/contacts/:contactId',
  csrfProtection,
  requireAnyPermission('customers.update', 'customers.manage'),
  asyncHandler((req, res) => customersController.updateContact(req, res)),
);
adminCustomersRouter.delete(
  '/:id/contacts/:contactId',
  csrfProtection,
  requireAnyPermission('customers.update', 'customers.manage'),
  asyncHandler((req, res) => customersController.deleteContact(req, res)),
);

adminCustomersRouter.get(
  '/:id/addresses',
  requireAnyPermission('customers.view', 'customers.view_all', 'customers.manage'),
  asyncHandler((req, res) => customersController.listAddresses(req, res)),
);
adminCustomersRouter.post(
  '/:id/addresses',
  csrfProtection,
  requireAnyPermission('customers.update', 'customers.manage'),
  asyncHandler((req, res) => customersController.createAddress(req, res)),
);
adminCustomersRouter.patch(
  '/:id/addresses/:addressId',
  csrfProtection,
  requireAnyPermission('customers.update', 'customers.manage'),
  asyncHandler((req, res) => customersController.updateAddress(req, res)),
);
adminCustomersRouter.delete(
  '/:id/addresses/:addressId',
  csrfProtection,
  requireAnyPermission('customers.update', 'customers.manage'),
  asyncHandler((req, res) => customersController.archiveAddress(req, res)),
);

adminCustomersRouter.get(
  '/:id/notes',
  requireAnyPermission('customers.view', 'customers.view_all', 'customers.manage_notes'),
  asyncHandler((req, res) => customersController.listNotes(req, res)),
);
adminCustomersRouter.post(
  '/:id/notes',
  csrfProtection,
  requirePermission('customers.manage_notes'),
  asyncHandler((req, res) => customersController.createNote(req, res)),
);
adminCustomersRouter.patch(
  '/:id/notes/:noteId',
  csrfProtection,
  requirePermission('customers.manage_notes'),
  asyncHandler((req, res) => customersController.updateNote(req, res)),
);

adminCustomersRouter.get(
  '/:id/special-pricing',
  requireAnyPermission('customers.view', 'customers.view_all', 'customers.manage_groups', 'pricing.view'),
  asyncHandler((req, res) => customersController.listSpecialPricing(req, res)),
);
adminCustomersRouter.post(
  '/:id/special-pricing',
  csrfProtection,
  requireAnyPermission('customers.manage_groups', 'pricing.manage'),
  asyncHandler((req, res) => customersController.createSpecialPricing(req, res)),
);

adminCustomersRouter.get(
  '/:id/orders',
  requireAnyPermission('customers.view', 'customers.view_all', 'orders.view_all'),
  asyncHandler((req, res) => customersController.getOrders(req, res)),
);
adminCustomersRouter.get(
  '/:id/quotations',
  requireAnyPermission('customers.view', 'customers.view_all', 'quotations.view_all'),
  asyncHandler((req, res) => customersController.getQuotations(req, res)),
);
adminCustomersRouter.get(
  '/:id/artwork',
  requireAnyPermission('customers.view', 'customers.view_all', 'artwork.view_all', 'artwork.view_assigned'),
  asyncHandler((req, res) => customersController.getArtwork(req, res)),
);
adminCustomersRouter.get(
  '/:id/payments',
  requirePermission('customers.view_financial'),
  asyncHandler((req, res) => customersController.getPaymentsSummary(req, res)),
);
adminCustomersRouter.get(
  '/:id/activity',
  requireAnyPermission('customers.view', 'customers.view_all', 'customers.manage'),
  asyncHandler((req, res) => customersController.getActivityTimeline(req, res)),
);

export const adminCustomerClassificationsRouter = Router();
adminCustomerClassificationsRouter.use(authenticateOptional, requireAuth, requireActiveAccount);
adminCustomerClassificationsRouter.get(
  '/',
  requireAnyPermission('customers.view', 'customers.view_all', 'customers.manage_groups', 'customers.manage'),
  asyncHandler((req, res) => customersController.listClassifications(req, res)),
);
adminCustomerClassificationsRouter.post(
  '/',
  csrfProtection,
  requirePermission('customers.manage_groups'),
  asyncHandler((req, res) => customersController.createClassification(req, res)),
);
adminCustomerClassificationsRouter.patch(
  '/:id',
  csrfProtection,
  requirePermission('customers.manage_groups'),
  asyncHandler((req, res) => customersController.updateClassification(req, res)),
);
