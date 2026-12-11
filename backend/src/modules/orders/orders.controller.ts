import type { Request, Response } from 'express';
import { getRequestMeta } from '../../middleware/security.js';
import { CART_COOKIE_NAME } from '../cart/cart.service.js';
import { ordersService } from './orders.service.js';
import {
  addOrderAdjustmentSchema,
  addOrderNoteSchema,
  assignOrderStaffSchema,
  createManualOrderSchema,
  customerCancelRequestSchema,
  orderStatusFilterSchema,
  reviewCancellationSchema,
  updateOrderStatusSchema,
} from './orders.validator.js';

export const ordersController = {
  async listCustomerOrders(req: Request, res: Response) {
    const query = orderStatusFilterSchema.parse(req.query);
    const data = await ordersService.listCustomerOrders(req.auth!, {
      status: query.status,
      q: query.q,
      page: query.page,
      limit: query.limit,
    });
    res.json({ success: true, data });
  },

  async getCustomerOrder(req: Request, res: Response) {
    const order = await ordersService.getCustomerOrder(req.auth!, String(req.params.id));
    res.json({ success: true, data: { order } });
  },

  async getCustomerOrderDocument(req: Request, res: Response) {
    const lang = req.query.lang === 'bn' ? 'bn' : 'en';
    const html = await ordersService.getCustomerOrderDocument(req.auth!, String(req.params.id), lang);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(html);
  },

  async requestCustomerCancellation(req: Request, res: Response) {
    const body = customerCancelRequestSchema.parse(req.body);
    const meta = getRequestMeta(req);
    const order = await ordersService.requestCustomerCancellation(
      req.auth!,
      String(req.params.id),
      body.reason,
      meta,
    );
    res.json({
      success: true,
      message: 'Cancellation request submitted for review.',
      data: { order },
    });
  },

  async reorderIntoCart(req: Request, res: Response) {
    const guestCookieRaw = req.cookies?.[CART_COOKIE_NAME];
    const result = await ordersService.reorderIntoCart({
      auth: req.auth!,
      guestCookieRaw: typeof guestCookieRaw === 'string' ? guestCookieRaw : undefined,
      idOrNumber: String(req.params.id),
    });
    res.json({
      success: true,
      message:
        result.addedItems.length > 0
          ? 'Eligible items have been added to your shopping cart.'
          : 'No items could be automatically added to cart.',
      data: result,
    });
  },

  async getAdminSummary(_req: Request, res: Response) {
    const summary = await ordersService.getAdminSummary();
    res.json({ success: true, data: summary });
  },

  async listAdminOrders(req: Request, res: Response) {
    const query = orderStatusFilterSchema.parse(req.query);
    const data = await ordersService.listAdminOrders(query);
    res.json({ success: true, data });
  },

  async getAdminOrder(req: Request, res: Response) {
    const order = await ordersService.getAdminOrder(req.auth!, String(req.params.id));
    res.json({ success: true, data: { order } });
  },

  async getAdminOrderDocument(req: Request, res: Response) {
    const lang = req.query.lang === 'bn' ? 'bn' : 'en';
    const html = await ordersService.getAdminOrderDocument(req.auth!, String(req.params.id), lang);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(html);
  },

  async updateOrderStatus(req: Request, res: Response) {
    const body = updateOrderStatusSchema.parse(req.body);
    const order = await ordersService.updateOrderStatus(
      req.auth!,
      String(req.params.id),
      body,
      getRequestMeta(req),
    );
    res.json({ success: true, message: 'Order status updated.', data: { order } });
  },

  async addOrderNote(req: Request, res: Response) {
    const body = addOrderNoteSchema.parse(req.body);
    const order = await ordersService.addOrderNote(req.auth!, String(req.params.id), body);
    res.json({ success: true, message: 'Note added to order.', data: { order } });
  },

  async addOrderAdjustment(req: Request, res: Response) {
    const body = addOrderAdjustmentSchema.parse(req.body);
    const order = await ordersService.addOrderAdjustment(
      req.auth!,
      String(req.params.id),
      body,
      getRequestMeta(req),
    );
    res.json({ success: true, message: 'Order adjustment applied.', data: { order } });
  },

  async assignOrderStaff(req: Request, res: Response) {
    const body = assignOrderStaffSchema.parse(req.body);
    const order = await ordersService.assignOrderStaff(
      req.auth!,
      String(req.params.id),
      body.salesExecutiveId,
    );
    res.json({ success: true, message: 'Order staff assignment updated.', data: { order } });
  },

  async reviewCancellation(req: Request, res: Response) {
    const body = reviewCancellationSchema.parse(req.body);
    const cancellationId = Number(req.params.cancelId);
    const order = await ordersService.reviewCancellation(
      req.auth!,
      String(req.params.id),
      cancellationId,
      body,
      getRequestMeta(req),
    );
    res.json({ success: true, message: `Cancellation ${body.decision}.`, data: { order } });
  },

  async createManualOrder(req: Request, res: Response) {
    const body = createManualOrderSchema.parse(req.body);
    const order = await ordersService.createManualOrder(req.auth!, body, getRequestMeta(req));
    res.status(201).json({
      success: true,
      message: `Manual order ${order.orderNumber} created.`,
      data: { order },
    });
  },
};
