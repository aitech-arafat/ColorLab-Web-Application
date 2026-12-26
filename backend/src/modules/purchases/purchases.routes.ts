import { Router } from 'express';
import {
  authenticateOptional,
  requireActiveAccount,
  requireAnyPermission,
  requireAuth,
  requirePermission,
} from '../../middleware/auth.js';
import { csrfProtection } from '../../middleware/csrf.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { purchasesController } from './purchases.controller.js';

const VIEW_PURCHASE_PERMS = [
  'purchases.view',
  'purchases.create',
  'purchases.update',
  'purchases.approve',
  'purchases.receive_grn',
  'purchases.inspect_grn',
  'purchases.manage_requisitions',
  'purchases.manage',
] as const;

export const adminPurchasesRouter = Router();
adminPurchasesRouter.use(authenticateOptional, requireAuth, requireActiveAccount);

adminPurchasesRouter.get(
  '/overview',
  requireAnyPermission(...VIEW_PURCHASE_PERMS),
  asyncHandler(purchasesController.getOverview),
);

adminPurchasesRouter.get(
  '/requisitions',
  requireAnyPermission(...VIEW_PURCHASE_PERMS),
  asyncHandler(purchasesController.listRequisitions),
);

adminPurchasesRouter.post(
  '/requisitions',
  csrfProtection,
  requireAnyPermission('purchases.manage_requisitions', 'purchases.create', 'purchases.manage', 'inventory.manage'),
  asyncHandler(purchasesController.createRequisition),
);

adminPurchasesRouter.post(
  '/requisitions/auto-low-stock',
  csrfProtection,
  requireAnyPermission('purchases.manage_requisitions', 'purchases.create', 'inventory.manage'),
  asyncHandler(purchasesController.generateLowStockRequisition),
);

adminPurchasesRouter.post(
  '/requisitions/:id/approve',
  csrfProtection,
  requireAnyPermission('purchases.approve', 'purchases.manage'),
  asyncHandler(purchasesController.approveRequisition),
);

adminPurchasesRouter.post(
  '/requisitions/:id/reject',
  csrfProtection,
  requireAnyPermission('purchases.approve', 'purchases.manage'),
  asyncHandler(purchasesController.rejectRequisition),
);

adminPurchasesRouter.get(
  '/quotations',
  requireAnyPermission(...VIEW_PURCHASE_PERMS),
  asyncHandler(purchasesController.listQuotations),
);

adminPurchasesRouter.post(
  '/quotations',
  csrfProtection,
  requireAnyPermission('purchases.manage_quotations', 'purchases.create', 'purchases.manage'),
  asyncHandler(purchasesController.createQuotation),
);

adminPurchasesRouter.get(
  '/quotations/compare/:id',
  requireAnyPermission(...VIEW_PURCHASE_PERMS),
  asyncHandler(purchasesController.compareQuotations),
);

adminPurchasesRouter.get(
  '/orders',
  requireAnyPermission(...VIEW_PURCHASE_PERMS),
  asyncHandler(purchasesController.listOrders),
);

adminPurchasesRouter.post(
  '/orders',
  csrfProtection,
  requireAnyPermission('purchases.create', 'purchases.manage'),
  asyncHandler(purchasesController.createOrder),
);

adminPurchasesRouter.get(
  '/orders/:id',
  requireAnyPermission(...VIEW_PURCHASE_PERMS),
  asyncHandler(purchasesController.getOrderDetail),
);

adminPurchasesRouter.get(
  '/orders/:id/print',
  requireAnyPermission(...VIEW_PURCHASE_PERMS),
  asyncHandler(purchasesController.getPrintablePo),
);

adminPurchasesRouter.post(
  '/orders/:id/approve',
  csrfProtection,
  requireAnyPermission('purchases.approve', 'purchases.manage'),
  asyncHandler(purchasesController.approveOrder),
);

adminPurchasesRouter.post(
  '/orders/:id/cancel',
  csrfProtection,
  requireAnyPermission('purchases.approve', 'purchases.update', 'purchases.manage'),
  asyncHandler(purchasesController.cancelOrder),
);

adminPurchasesRouter.get(
  '/goods-receipts',
  requireAnyPermission(...VIEW_PURCHASE_PERMS, 'inventory.view'),
  asyncHandler(purchasesController.listGoodsReceipts),
);

adminPurchasesRouter.post(
  '/goods-receipts',
  csrfProtection,
  requireAnyPermission('purchases.receive_grn', 'purchases.inspect_grn', 'inventory.manage', 'purchases.manage'),
  asyncHandler(purchasesController.createGoodsReceipt),
);

adminPurchasesRouter.get(
  '/invoices',
  requireAnyPermission(...VIEW_PURCHASE_PERMS, 'purchases.match_invoice'),
  asyncHandler(purchasesController.listInvoices),
);

adminPurchasesRouter.post(
  '/invoices',
  csrfProtection,
  requireAnyPermission('purchases.match_invoice', 'purchases.manage'),
  asyncHandler(purchasesController.createInvoice),
);

adminPurchasesRouter.post(
  '/invoices/:id/approve',
  csrfProtection,
  requirePermission('purchases.approve'),
  asyncHandler(purchasesController.approveInvoice),
);

adminPurchasesRouter.get(
  '/returns-adjustments',
  requireAnyPermission(...VIEW_PURCHASE_PERMS),
  asyncHandler(purchasesController.listReturnsAndAdjustments),
);

adminPurchasesRouter.post(
  '/returns',
  csrfProtection,
  requireAnyPermission('purchases.return', 'purchases.manage'),
  asyncHandler(purchasesController.createReturn),
);

adminPurchasesRouter.post(
  '/adjustments',
  csrfProtection,
  requireAnyPermission('purchases.update', 'purchases.approve', 'purchases.manage'),
  asyncHandler(purchasesController.createAdjustment),
);

adminPurchasesRouter.get(
  '/reports',
  requireAnyPermission('purchases.view_reports', 'purchases.view', 'purchases.manage'),
  asyncHandler(purchasesController.getReports),
);
