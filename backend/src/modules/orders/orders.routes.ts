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
import { ordersController } from './orders.controller.js';

export const customerOrdersRouter = Router();
customerOrdersRouter.use(authenticateOptional, requireAuth, requireActiveAccount);

customerOrdersRouter.get('/', asyncHandler(ordersController.listCustomerOrders));
customerOrdersRouter.get('/:id', asyncHandler(ordersController.getCustomerOrder));
customerOrdersRouter.get('/:id/document', asyncHandler(ordersController.getCustomerOrderDocument));
customerOrdersRouter.post(
  '/:id/cancel-request',
  csrfProtection,
  asyncHandler(ordersController.requestCustomerCancellation),
);
customerOrdersRouter.post(
  '/:id/reorder',
  csrfProtection,
  asyncHandler(ordersController.reorderIntoCart),
);

export const adminOrdersRouter = Router();
adminOrdersRouter.use(authenticateOptional, requireAuth, requireActiveAccount);

adminOrdersRouter.get(
  '/summary',
  requirePermission('orders.view_all'),
  asyncHandler(ordersController.getAdminSummary),
);
adminOrdersRouter.get(
  '/',
  requirePermission('orders.view_all'),
  asyncHandler(ordersController.listAdminOrders),
);
adminOrdersRouter.post(
  '/',
  csrfProtection,
  requirePermission('orders.create'),
  asyncHandler(ordersController.createManualOrder),
);
adminOrdersRouter.get(
  '/:id',
  requirePermission('orders.view_all'),
  asyncHandler(ordersController.getAdminOrder),
);
adminOrdersRouter.get(
  '/:id/document',
  requirePermission('orders.view_all'),
  asyncHandler(ordersController.getAdminOrderDocument),
);
adminOrdersRouter.patch(
  '/:id/status',
  csrfProtection,
  requireAnyPermission('orders.change_status', 'orders.edit'),
  asyncHandler(ordersController.updateOrderStatus),
);
adminOrdersRouter.post(
  '/:id/notes',
  csrfProtection,
  requireAnyPermission('orders.manage_notes', 'orders.edit'),
  asyncHandler(ordersController.addOrderNote),
);
adminOrdersRouter.post(
  '/:id/adjustments',
  csrfProtection,
  requirePermission('orders.adjust'),
  asyncHandler(ordersController.addOrderAdjustment),
);
adminOrdersRouter.patch(
  '/:id/assign',
  csrfProtection,
  requirePermission('orders.assign'),
  asyncHandler(ordersController.assignOrderStaff),
);
adminOrdersRouter.post(
  '/:id/cancellations/:cancelId/decision',
  csrfProtection,
  requirePermission('orders.cancel_approve'),
  asyncHandler(ordersController.reviewCancellation),
);
