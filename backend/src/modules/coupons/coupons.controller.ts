import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../errors/AppError.js';
import { couponsService } from './coupons.service.js';
import { listCouponsQuerySchema } from './coupons.validator.js';

function getMeta(req: Request) {
  return {
    ipAddress: req.ip || req.socket.remoteAddress || '0.0.0.0',
    userAgent: req.get('user-agent') || 'unknown',
  };
}

export class CouponsController {
  async listAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const parsed = listCouponsQuerySchema.safeParse(req.query);
      if (!parsed.success) {
        throw new AppError('Invalid coupon query parameters.', 400, 'VALIDATION_ERROR');
      }
      const data = await couponsService.listAdmin(parsed.data);
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async getAdminById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        throw new AppError('Invalid coupon ID.', 400, 'VALIDATION_ERROR');
      }
      const data = await couponsService.getById(id);
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const coupon = await couponsService.create(req.auth!, req.body, getMeta(req));
      res.status(201).json({ success: true, data: { coupon } });
    } catch (error) {
      next(error);
    }
  }

  async update(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        throw new AppError('Invalid coupon ID.', 400, 'VALIDATION_ERROR');
      }
      const coupon = await couponsService.update(req.auth!, id, req.body, getMeta(req));
      res.status(200).json({ success: true, data: { coupon } });
    } catch (error) {
      next(error);
    }
  }

  async listRedemptions(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const couponId = req.query.couponId ? Number(req.query.couponId) : undefined;
      const items = await couponsService.listRedemptions(
        couponId && Number.isFinite(couponId) ? couponId : undefined,
      );
      res.status(200).json({ success: true, data: { items } });
    } catch (error) {
      next(error);
    }
  }
}

export const couponsController = new CouponsController();
