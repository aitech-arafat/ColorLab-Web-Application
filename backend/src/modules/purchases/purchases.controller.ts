import type { Request, Response } from 'express';
import { AppError } from '../../errors/AppError.js';
import type { RequestActorMeta } from '../inventory/inventory.service.js';
import { purchasesService } from './purchases.service.js';
import {
  createGrnSchema,
  createPoSchema,
  createPurchaseAdjustmentSchema,
  createPurchaseReturnSchema,
  createQuotationSchema,
  createRequisitionSchema,
  createSupplierInvoiceSchema,
  idParamSchema,
} from './purchases.validator.js';

function getActorMeta(req: Request): RequestActorMeta {
  if (!req.auth) throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  return {
    actor: req.auth,
    ipAddress: req.ip || '0.0.0.0',
    userAgent: String(req.headers['user-agent'] || ''),
  };
}

export const purchasesController = {
  async getOverview(req: Request, res: Response) {
    const data = await purchasesService.getOverview(req.auth!);
    res.json({ success: true, data });
  },

  async listRequisitions(req: Request, res: Response) {
    const data = await purchasesService.listRequisitions(req.auth!);
    res.json({ success: true, data });
  },

  async createRequisition(req: Request, res: Response) {
    const body = createRequisitionSchema.parse(req.body);
    const data = await purchasesService.createRequisition(getActorMeta(req), body);
    res.status(201).json({ success: true, data });
  },

  async generateLowStockRequisition(req: Request, res: Response) {
    const warehouseId = Number(req.body?.warehouseId || 1);
    const data = await purchasesService.generateLowStockRequisition(getActorMeta(req), warehouseId);
    res.status(201).json({ success: true, data });
  },

  async approveRequisition(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const data = await purchasesService.approveRequisition(getActorMeta(req), id);
    res.json({ success: true, data });
  },

  async rejectRequisition(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const data = await purchasesService.rejectRequisition(id);
    res.json({ success: true, data });
  },

  async listQuotations(req: Request, res: Response) {
    const data = await purchasesService.listQuotations(req.auth!);
    res.json({ success: true, data });
  },

  async createQuotation(req: Request, res: Response) {
    const body = createQuotationSchema.parse(req.body);
    const data = await purchasesService.createQuotation(getActorMeta(req), body);
    res.status(201).json({ success: true, data });
  },

  async compareQuotations(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const data = await purchasesService.compareQuotationsForItem(req.auth!, id);
    res.json({ success: true, data });
  },

  async listOrders(req: Request, res: Response) {
    const outsourcedOnly = req.query.outsourcedOnly === 'true' || req.query.outsourcedOnly === '1';
    const data = await purchasesService.listPurchaseOrders(req.auth!, outsourcedOnly);
    res.json({ success: true, data });
  },

  async getOrderDetail(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const data = await purchasesService.getPurchaseOrderDetail(req.auth!, id);
    res.json({ success: true, data });
  },

  async getPrintablePo(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const html = await purchasesService.getPrintablePoHtml(req.auth!, id);
    res.type('text/html; charset=utf-8').send(html);
  },

  async createOrder(req: Request, res: Response) {
    const body = createPoSchema.parse(req.body);
    const data = await purchasesService.createPurchaseOrder(getActorMeta(req), body);
    res.status(201).json({ success: true, data });
  },

  async approveOrder(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const data = await purchasesService.approvePurchaseOrder(getActorMeta(req), id);
    res.json({ success: true, data });
  },

  async cancelOrder(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const reason = String(req.body?.reason || 'Cancelled by purchasing staff');
    const data = await purchasesService.cancelPurchaseOrder(getActorMeta(req), id, reason);
    res.json({ success: true, data });
  },

  async listGoodsReceipts(req: Request, res: Response) {
    const data = await purchasesService.listGoodsReceipts(req.auth!);
    res.json({ success: true, data });
  },

  async createGoodsReceipt(req: Request, res: Response) {
    const body = createGrnSchema.parse(req.body);
    const data = await purchasesService.createAndPostGoodsReceipt(getActorMeta(req), body);
    res.status(201).json({ success: true, data });
  },

  async listInvoices(req: Request, res: Response) {
    const data = await purchasesService.listSupplierInvoices(req.auth!);
    res.json({ success: true, data });
  },

  async createInvoice(req: Request, res: Response) {
    const body = createSupplierInvoiceSchema.parse(req.body);
    const data = await purchasesService.createSupplierInvoice(getActorMeta(req), body);
    res.status(201).json({ success: true, data });
  },

  async approveInvoice(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const allowOverride = Boolean(req.body?.allowOverride);
    const data = await purchasesService.approveSupplierInvoice(getActorMeta(req), id, allowOverride);
    res.json({ success: true, data });
  },

  async listReturnsAndAdjustments(req: Request, res: Response) {
    const data = await purchasesService.listReturnsAndAdjustments(req.auth!);
    res.json({ success: true, data });
  },

  async createReturn(req: Request, res: Response) {
    const body = createPurchaseReturnSchema.parse(req.body);
    const data = await purchasesService.createAndDispatchPurchaseReturn(getActorMeta(req), body);
    res.status(201).json({ success: true, data });
  },

  async createAdjustment(req: Request, res: Response) {
    const body = createPurchaseAdjustmentSchema.parse(req.body);
    const data = await purchasesService.createPurchaseAdjustment(getActorMeta(req), body);
    res.status(201).json({ success: true, data });
  },

  async getReports(req: Request, res: Response) {
    const data = await purchasesService.getPurchaseReports(req.auth!);
    res.json({ success: true, data });
  },
};
