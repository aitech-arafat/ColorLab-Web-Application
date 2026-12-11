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
import { dashboardController } from './dashboard.controller.js';

export const adminDashboardRouter = Router();
adminDashboardRouter.use(authenticateOptional, requireAuth, requireActiveAccount);

adminDashboardRouter.get(
  '/overview',
  requireAnyPermission('dashboard.view', 'reports.view_operational', 'reports.view_financial'),
  asyncHandler((req, res) => dashboardController.overview(req, res)),
);
adminDashboardRouter.get(
  '/order-activity',
  requireAnyPermission('dashboard.view', 'orders.view_all', 'orders.view_own'),
  asyncHandler((req, res) => dashboardController.orderActivity(req, res)),
);
adminDashboardRouter.get(
  '/customer-activity',
  requireAnyPermission('dashboard.view', 'customers.view_all', 'customers.view'),
  asyncHandler((req, res) => dashboardController.customerActivity(req, res)),
);
adminDashboardRouter.get(
  '/quotation-summary',
  requireAnyPermission('dashboard.view', 'quotations.view_all', 'quotations.create'),
  asyncHandler((req, res) => dashboardController.quotationSummary(req, res)),
);
adminDashboardRouter.get(
  '/artwork-summary',
  requireAnyPermission('dashboard.view', 'artwork.view_all', 'artwork.view_assigned'),
  asyncHandler((req, res) => dashboardController.artworkSummary(req, res)),
);
adminDashboardRouter.get(
  '/action-center',
  requireAnyPermission('dashboard.view', 'orders.view_all', 'quotations.view_all', 'artwork.view_all', 'artwork.view_assigned', 'customers.view'),
  asyncHandler((req, res) => dashboardController.actionCenter(req, res)),
);

export const adminSearchRouter = Router();
adminSearchRouter.use(authenticateOptional, requireAuth, requireActiveAccount);
adminSearchRouter.get(
  '/',
  requireAnyPermission(
    'dashboard.view',
    'customers.view',
    'customers.view_all',
    'orders.view_all',
    'quotations.view_all',
    'artwork.view_all',
    'artwork.view_assigned',
    'products.view',
    'users.view',
  ),
  asyncHandler((req, res) => dashboardController.search(req, res)),
);

export const notificationsRouter = Router();
notificationsRouter.use(authenticateOptional, requireAuth, requireActiveAccount);
notificationsRouter.get(
  '/',
  asyncHandler((req, res) => dashboardController.listNotifications(req, res)),
);
notificationsRouter.post(
  '/:id/read',
  csrfProtection,
  asyncHandler((req, res) => dashboardController.markNotificationRead(req, res)),
);
notificationsRouter.post(
  '/read-all',
  csrfProtection,
  asyncHandler((req, res) => dashboardController.markAllNotificationsRead(req, res)),
);

export const adminAuditRouter = Router();
adminAuditRouter.use(authenticateOptional, requireAuth, requireActiveAccount, requirePermission('audit.view'));
adminAuditRouter.get(
  '/',
  asyncHandler((req, res) => dashboardController.listAuditLogs(req, res)),
);

export const adminReportsRouter = Router();
adminReportsRouter.use(
  authenticateOptional,
  requireAuth,
  requireActiveAccount,
  requireAnyPermission('reports.view_operational', 'reports.view_financial'),
);
adminReportsRouter.get(
  '/operational',
  asyncHandler((req, res) => dashboardController.operationalReports(req, res)),
);
