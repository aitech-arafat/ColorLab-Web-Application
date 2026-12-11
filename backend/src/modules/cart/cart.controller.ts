import type { NextFunction, Request, Response } from 'express';
import { env } from '../../config/env.js';
import { AppError } from '../../errors/AppError.js';
import { getSessionCookieOptions } from '../../middleware/security.js';
import { CART_COOKIE_NAME, cartService } from './cart.service.js';

function syncCartCookie(
  req: Request,
  res: Response,
  cookieResult: { newGuestCookieRaw: string | null; shouldClearGuestCookie: boolean },
) {
  if (cookieResult.shouldClearGuestCookie) {
    res.clearCookie(CART_COOKIE_NAME, getSessionCookieOptions(req));
  } else if (cookieResult.newGuestCookieRaw) {
    const maxAgeMs = env.GUEST_CART_TTL_DAYS * 24 * 60 * 60 * 1000;
    res.cookie(
      CART_COOKIE_NAME,
      cookieResult.newGuestCookieRaw,
      getSessionCookieOptions(req, maxAgeMs),
    );
  }
}

export class CartController {
  async getCart(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await cartService.getCart({
        auth: req.auth,
        guestCookieRaw: req.cookies?.[CART_COOKIE_NAME],
      });
      syncCartCookie(req, res, result);
      res.status(200).json({ success: true, data: result.cart });
    } catch (error) {
      next(error);
    }
  }

  async addItem(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await cartService.addItem({
        auth: req.auth,
        guestCookieRaw: req.cookies?.[CART_COOKIE_NAME],
        body: req.body,
      });
      syncCartCookie(req, res, result);
      res.status(201).json({ success: true, data: result.cart });
    } catch (error) {
      next(error);
    }
  }

  async updateItem(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const itemId = Number(req.params.id);
      if (!Number.isInteger(itemId) || itemId <= 0) {
        throw new AppError('Invalid cart item ID.', 400, 'VALIDATION_ERROR');
      }
      const result = await cartService.updateItem({
        auth: req.auth,
        guestCookieRaw: req.cookies?.[CART_COOKIE_NAME],
        itemId,
        body: req.body,
      });
      syncCartCookie(req, res, result);
      res.status(200).json({ success: true, data: result.cart });
    } catch (error) {
      next(error);
    }
  }

  async removeItem(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const itemId = Number(req.params.id);
      if (!Number.isInteger(itemId) || itemId <= 0) {
        throw new AppError('Invalid cart item ID.', 400, 'VALIDATION_ERROR');
      }
      const result = await cartService.removeItem({
        auth: req.auth,
        guestCookieRaw: req.cookies?.[CART_COOKIE_NAME],
        itemId,
      });
      syncCartCookie(req, res, result);
      res.status(200).json({ success: true, data: result.cart });
    } catch (error) {
      next(error);
    }
  }

  async clearCart(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await cartService.clearCart({
        auth: req.auth,
        guestCookieRaw: req.cookies?.[CART_COOKIE_NAME],
      });
      syncCartCookie(req, res, result);
      res.status(200).json({ success: true, data: result.cart });
    } catch (error) {
      next(error);
    }
  }

  async applyCoupon(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await cartService.applyCoupon({
        auth: req.auth,
        guestCookieRaw: req.cookies?.[CART_COOKIE_NAME],
        code: req.body.code,
      });
      syncCartCookie(req, res, result);
      res.status(200).json({ success: true, data: result.cart });
    } catch (error) {
      next(error);
    }
  }

  async removeCoupon(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await cartService.removeCoupon({
        auth: req.auth,
        guestCookieRaw: req.cookies?.[CART_COOKIE_NAME],
      });
      syncCartCookie(req, res, result);
      res.status(200).json({ success: true, data: result.cart });
    } catch (error) {
      next(error);
    }
  }
}

export const cartController = new CartController();
