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
import { createRateLimiter } from '../../middleware/security.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { paymentsController } from './payments.controller.js';

const evidenceUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.PAYMENT_EVIDENCE_MAX_BYTES,
    files: 1,
  },
});

const evidenceRateLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  maxRequests: 40,
  keyPrefix: 'payment-evidence',
  keyGenerator: (req) => (req.auth ? `u:${req.auth.user.id}` : req.ip || 'anon'),
});

const webhookRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 60,
  keyPrefix: 'payment-webhook',
});

// Public / Checkout Payment Methods & Sanitized Payment Instructions
export const publicPaymentsRouter = Router();
publicPaymentsRouter.get('/methods', asyncHandler(paymentsController.listCustomerPaymentMethods));
publicPaymentsRouter.post(
  '/webhooks/:provider',
  webhookRateLimiter,
  asyncHandler(paymentsController.handleGatewayWebhook),
);

// Private Payment Evidence Router (Ownership or Finance Admin required)
export const privatePaymentEvidenceRouter = Router();
privatePaymentEvidenceRouter.use(
  authenticateOptional,
  requireAuth,
  requireActiveAccount,
  evidenceRateLimiter,
);
privatePaymentEvidenceRouter.get('/:uuid', asyncHandler(paymentsController.downloadEvidence));

// Customer Portal Payments Router
export const customerPaymentsRouter = Router();
customerPaymentsRouter.use(authenticateOptional, requireAuth, requireActiveAccount);
customerPaymentsRouter.get('/', asyncHandler(paymentsController.listCustomerOwnPayments));
customerPaymentsRouter.post(
  '/',
  evidenceRateLimiter,
  csrfProtection,
  evidenceUpload.single('evidence'),
  asyncHandler(paymentsController.submitCustomerPayment),
);
customerPaymentsRouter.get('/:id/receipt/print', asyncHandler(paymentsController.printCustomerReceipt));

// Admin ERP Payments Router
export const adminPaymentsRouter = Router();
adminPaymentsRouter.use(authenticateOptional, requireAuth, requireActiveAccount);

const VIEW_PAYMENTS_PERMS = [
  'payments.view_all',
  'payments.create',
  'payments.verify',
  'payments.allocate',
  'payments.manage_accounts',
  'accounting.view',
] as const;

adminPaymentsRouter.get(
  '/accounts',
  requireAnyPermission(...VIEW_PAYMENTS_PERMS),
  asyncHandler(paymentsController.listAdminPaymentAccounts),
);
adminPaymentsRouter.post(
  '/accounts',
  csrfProtection,
  requirePermission('payments.manage_accounts'),
  asyncHandler(paymentsController.createPaymentAccount),
);
adminPaymentsRouter.patch(
  '/accounts/:id',
  csrfProtection,
  requirePermission('payments.manage_accounts'),
  asyncHandler(paymentsController.updatePaymentAccount),
);

adminPaymentsRouter.get(
  '/gateways',
  requireAnyPermission('payments.manage_accounts', 'accounting.view'),
  asyncHandler(paymentsController.listGatewayConfigs),
);
adminPaymentsRouter.patch(
  '/gateways/:id',
  csrfProtection,
  requirePermission('payments.manage_accounts'),
  asyncHandler(paymentsController.updateGatewayConfig),
);

adminPaymentsRouter.get(
  '/cash-registers',
  requireAnyPermission('payments.manage_registers', 'payments.view_all', 'accounting.view'),
  asyncHandler(paymentsController.listCashRegisters),
);
adminPaymentsRouter.post(
  '/cash-registers/open',
  csrfProtection,
  requirePermission('payments.manage_registers'),
  asyncHandler(paymentsController.openCashRegister),
);
adminPaymentsRouter.post(
  '/cash-registers/:id/close',
  csrfProtection,
  requirePermission('payments.manage_registers'),
  asyncHandler(paymentsController.closeCashRegister),
);

adminPaymentsRouter.get(
  '/refunds',
  requireAnyPermission('payments.view_all', 'payments.refund', 'payments.approve_refund', 'accounting.view'),
  asyncHandler(paymentsController.listRefunds),
);
adminPaymentsRouter.post(
  '/refunds',
  csrfProtection,
  requireAnyPermission('payments.refund', 'payments.approve_refund'),
  asyncHandler(paymentsController.createRefund),
);
adminPaymentsRouter.post(
  '/refunds/:id/approve',
  csrfProtection,
  requirePermission('payments.approve_refund'),
  asyncHandler(paymentsController.approveRefund),
);
adminPaymentsRouter.post(
  '/refunds/:id/complete',
  csrfProtection,
  requirePermission('payments.execute_refund'),
  asyncHandler(paymentsController.completeRefund),
);
adminPaymentsRouter.post(
  '/refunds/:id/reject',
  csrfProtection,
  requirePermission('payments.approve_refund'),
  asyncHandler(paymentsController.rejectRefund),
);

adminPaymentsRouter.get(
  '/',
  requireAnyPermission(...VIEW_PAYMENTS_PERMS),
  asyncHandler(paymentsController.listAdminPayments),
);
adminPaymentsRouter.post(
  '/',
  csrfProtection,
  requirePermission('payments.create'),
  asyncHandler(paymentsController.createAdminPayment),
);
adminPaymentsRouter.post(
  '/:id/verify',
  csrfProtection,
  requirePermission('payments.verify'),
  asyncHandler(paymentsController.verifyPayment),
);
adminPaymentsRouter.post(
  '/:id/reject',
  csrfProtection,
  requirePermission('payments.verify'),
  asyncHandler(paymentsController.rejectPayment),
);
adminPaymentsRouter.post(
  '/:id/allocate',
  csrfProtection,
  requirePermission('payments.allocate'),
  asyncHandler(paymentsController.allocatePayment),
);
adminPaymentsRouter.get(
  '/:id/receipt/print',
  requireAnyPermission(...VIEW_PAYMENTS_PERMS),
  asyncHandler(paymentsController.printAdminReceipt),
);
