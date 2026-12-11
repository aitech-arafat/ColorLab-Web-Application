import { Router } from 'express';
import { authenticateOptional } from '../../middleware/auth.js';
import { csrfProtection } from '../../middleware/csrf.js';
import { validateRequest } from '../../middleware/validate.js';
import { cartController } from './cart.controller.js';
import {
  addCartItemSchema,
  applyCouponSchema,
  updateCartItemSchema,
} from './cart.validator.js';

export const cartRouter = Router();

cartRouter.use(authenticateOptional);

cartRouter.get('/', (req, res, next) => cartController.getCart(req, res, next));

cartRouter.post(
  '/items',
  csrfProtection,
  validateRequest({ body: addCartItemSchema }),
  (req, res, next) => cartController.addItem(req, res, next),
);

cartRouter.patch(
  '/items/:id',
  csrfProtection,
  validateRequest({ body: updateCartItemSchema }),
  (req, res, next) => cartController.updateItem(req, res, next),
);

cartRouter.delete('/items/:id', csrfProtection, (req, res, next) =>
  cartController.removeItem(req, res, next),
);

cartRouter.delete('/', csrfProtection, (req, res, next) =>
  cartController.clearCart(req, res, next),
);

cartRouter.post(
  '/coupon',
  csrfProtection,
  validateRequest({ body: applyCouponSchema }),
  (req, res, next) => cartController.applyCoupon(req, res, next),
);

cartRouter.delete('/coupon', csrfProtection, (req, res, next) =>
  cartController.removeCoupon(req, res, next),
);
