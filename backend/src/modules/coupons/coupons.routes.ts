import { Router } from 'express';
import {
  authenticateOptional,
  requireActiveAccount,
  requireAnyPermission,
  requireAuth,
  requirePermission,
} from '../../middleware/auth.js';
import { csrfProtection } from '../../middleware/csrf.js';
import { validateRequest } from '../../middleware/validate.js';
import { couponsController } from './coupons.controller.js';
import { createCouponSchema, updateCouponSchema } from './coupons.validator.js';

export const adminCouponsRouter = Router();

adminCouponsRouter.use(authenticateOptional, requireAuth, requireActiveAccount);

adminCouponsRouter.get('/', requireAnyPermission('coupons.view', 'coupons.manage'), (req, res, next) =>
  couponsController.listAdmin(req, res, next),
);

adminCouponsRouter.get(
  '/redemptions',
  requireAnyPermission('coupons.view', 'coupons.manage'),
  (req, res, next) => couponsController.listRedemptions(req, res, next),
);

adminCouponsRouter.get('/:id', requireAnyPermission('coupons.view', 'coupons.manage'), (req, res, next) =>
  couponsController.getAdminById(req, res, next),
);

adminCouponsRouter.post(
  '/',
  csrfProtection,
  requirePermission('coupons.manage'),
  validateRequest({ body: createCouponSchema }),
  (req, res, next) => couponsController.create(req, res, next),
);

adminCouponsRouter.patch(
  '/:id',
  csrfProtection,
  requirePermission('coupons.manage'),
  validateRequest({ body: updateCouponSchema }),
  (req, res, next) => couponsController.update(req, res, next),
);
