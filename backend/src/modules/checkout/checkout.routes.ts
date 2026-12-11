import { Router } from 'express';
import {
  authenticateOptional,
  requireActiveAccount,
  requireAuth,
} from '../../middleware/auth.js';
import { csrfProtection } from '../../middleware/csrf.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { checkoutController } from './checkout.controller.js';

export const customerAddressesRouter = Router();
customerAddressesRouter.use(authenticateOptional, requireAuth, requireActiveAccount);

customerAddressesRouter.get('/', asyncHandler(checkoutController.listAddresses));
customerAddressesRouter.post('/', csrfProtection, asyncHandler(checkoutController.createAddress));
customerAddressesRouter.patch('/:id', csrfProtection, asyncHandler(checkoutController.updateAddress));
customerAddressesRouter.delete('/:id', csrfProtection, asyncHandler(checkoutController.deleteAddress));

export const checkoutRouter = Router();
checkoutRouter.use(authenticateOptional);

checkoutRouter.get('/options', asyncHandler(checkoutController.getOptions));
checkoutRouter.post('/preview', csrfProtection, asyncHandler(checkoutController.preview));
checkoutRouter.post('/place-order', csrfProtection, asyncHandler(checkoutController.placeOrder));
