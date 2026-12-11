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
import { customerGroupsController } from './customer-groups.controller.js';

export const adminCustomerGroupsRouter = Router();
adminCustomerGroupsRouter.use(authenticateOptional, requireAuth, requireActiveAccount);

adminCustomerGroupsRouter.get(
  '/',
  requireAnyPermission(
    'customers.view',
    'customers.view_all',
    'customers.manage_groups',
    'customers.manage',
    'pricing.view',
  ),
  asyncHandler((req, res) => customerGroupsController.list(req, res)),
);

adminCustomerGroupsRouter.get(
  '/:id',
  requireAnyPermission(
    'customers.view',
    'customers.view_all',
    'customers.manage_groups',
    'customers.manage',
  ),
  asyncHandler((req, res) => customerGroupsController.getDetail(req, res)),
);

adminCustomerGroupsRouter.post(
  '/',
  csrfProtection,
  requirePermission('customers.manage_groups'),
  asyncHandler((req, res) => customerGroupsController.create(req, res)),
);

adminCustomerGroupsRouter.patch(
  '/:id',
  csrfProtection,
  requirePermission('customers.manage_groups'),
  asyncHandler((req, res) => customerGroupsController.update(req, res)),
);

adminCustomerGroupsRouter.post(
  '/:id/archive',
  csrfProtection,
  requirePermission('customers.manage_groups'),
  asyncHandler((req, res) => customerGroupsController.archive(req, res)),
);

adminCustomerGroupsRouter.post(
  '/:id/restore',
  csrfProtection,
  requirePermission('customers.manage_groups'),
  asyncHandler((req, res) => customerGroupsController.restore(req, res)),
);

adminCustomerGroupsRouter.post(
  '/:id/special-pricing',
  csrfProtection,
  requireAnyPermission('customers.manage_groups', 'pricing.manage'),
  asyncHandler((req, res) => customerGroupsController.createSpecialPricing(req, res)),
);
