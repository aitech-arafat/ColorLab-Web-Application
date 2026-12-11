import type { Request, Response } from 'express';
import { getRequestMeta } from '../../middleware/security.js';
import { CART_COOKIE_NAME } from '../cart/cart.service.js';
import { checkoutService } from './checkout.service.js';
import {
  checkoutPreviewSchema,
  customerAddressSchema,
  placeOrderSchema,
  updateCustomerAddressSchema,
} from './checkout.validator.js';

export const checkoutController = {
  async listAddresses(req: Request, res: Response) {
    const addresses = await checkoutService.listAddresses(req.auth!);
    res.json({ success: true, data: { addresses } });
  },

  async createAddress(req: Request, res: Response) {
    const body = customerAddressSchema.parse(req.body);
    const address = await checkoutService.createAddress(req.auth!, body);
    res.status(201).json({
      success: true,
      message: 'Bangladesh delivery address saved.',
      data: { address },
    });
  },

  async updateAddress(req: Request, res: Response) {
    const body = updateCustomerAddressSchema.parse(req.body);
    const address = await checkoutService.updateAddress(req.auth!, Number(req.params.id), body);
    res.json({
      success: true,
      message: 'Address updated.',
      data: { address },
    });
  },

  async deleteAddress(req: Request, res: Response) {
    await checkoutService.deleteAddress(req.auth!, Number(req.params.id));
    res.json({ success: true, message: 'Address removed.' });
  },

  async getOptions(req: Request, res: Response) {
    const options = await checkoutService.getCheckoutOptions(req.auth);
    res.json({ success: true, data: options });
  },

  async preview(req: Request, res: Response) {
    const body = checkoutPreviewSchema.parse(req.body);
    const guestCookieRaw = req.cookies?.[CART_COOKIE_NAME];
    const preview = await checkoutService.previewCheckout({
      auth: req.auth,
      guestCookieRaw: typeof guestCookieRaw === 'string' ? guestCookieRaw : undefined,
      deliveryMethodId: body.deliveryMethodId,
      deliveryZoneId: body.deliveryZoneId,
      paymentMethodId: body.paymentMethodId,
    });
    res.json({ success: true, data: { preview } });
  },

  async placeOrder(req: Request, res: Response) {
    const body = placeOrderSchema.parse(req.body);
    const guestCookieRaw = req.cookies?.[CART_COOKIE_NAME];
    const idempotencyKeyHeader = req.get('x-idempotency-key');
    const result = await checkoutService.placeOrder({
      auth: req.auth,
      guestCookieRaw: typeof guestCookieRaw === 'string' ? guestCookieRaw : undefined,
      idempotencyKeyHeader: idempotencyKeyHeader ?? undefined,
      body,
      meta: getRequestMeta(req),
    });

    res.status(result.replayed ? 200 : 201).json({
      success: true,
      message: result.replayed
        ? 'Order already placed for this submission.'
        : 'Your printing order has been placed successfully.',
      data: result.response,
    });
  },
};
