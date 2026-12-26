import type { Request, Response } from 'express';
import type { RowDataPacket } from 'mysql2/promise';
import { queryRows } from '../../config/database.js';
import { AppError } from '../../errors/AppError.js';
import type { FinanceActorMeta } from '../accounting/accounting.service.js';
import { paymentsService } from './payments.service.js';
import {
  allocatePaymentSchema,
  closeCashRegisterSchema,
  completeRefundSchema,
  createAdminPaymentSchema,
  createPaymentAccountSchema,
  createRefundSchema,
  idParamSchema,
  openCashRegisterSchema,
  rejectPaymentSchema,
  submitCustomerPaymentSchema,
  updateGatewayConfigSchema,
  updatePaymentAccountSchema,
  uuidParamSchema,
  verifyPaymentSchema,
} from './payments.validator.js';

function getActorMeta(req: Request): FinanceActorMeta {
  if (!req.auth) throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  return {
    actor: req.auth,
    ipAddress: req.ip || '0.0.0.0',
    userAgent: String(req.headers['user-agent'] || ''),
  };
}

async function resolveCustomerIdForUser(userId: number): Promise<number> {
  const rows = await queryRows<RowDataPacket[]>(
    `SELECT id FROM customers WHERE user_id = ? LIMIT 1`,
    [userId],
  );
  if (rows.length === 0) {
    throw new AppError('Customer profile not found.', 404, 'CUSTOMER_PROFILE_NOT_FOUND');
  }
  return Number(rows[0].id);
}

export const paymentsController = {
  // Public / Customer Payment Methods & Accounts (sanitized)
  async listCustomerPaymentMethods(_req: Request, res: Response) {
    const data = await paymentsService.listPaymentMethodsAndAccounts(true);
    res.json({ success: true, data });
  },

  // Customer Portal Payments
  async listCustomerOwnPayments(req: Request, res: Response) {
    const customerId = await resolveCustomerIdForUser(req.auth!.user.id);
    const [payments, refunds, channels] = await Promise.all([
      paymentsService.listPayments({ customerId }),
      paymentsService.listRefunds(customerId),
      paymentsService.listPaymentMethodsAndAccounts(true),
    ]);
    res.json({ success: true, data: { payments, refunds, ...channels } });
  },

  async submitCustomerPayment(req: Request, res: Response) {
    const customerId = await resolveCustomerIdForUser(req.auth!.user.id);
    const body = submitCustomerPaymentSchema.parse(req.body);
    const file = req.file ? { originalname: req.file.originalname, buffer: req.file.buffer } : null;
    const data = await paymentsService.submitCustomerPayment(getActorMeta(req), customerId, body, file);
    res.status(201).json({ success: true, data });
  },

  async printCustomerReceipt(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const customerId = await resolveCustomerIdForUser(req.auth!.user.id);
    const html = await paymentsService.getPrintableReceiptHtml(id, customerId);
    res.type('text/html; charset=utf-8').send(html);
  },

  // Private Evidence Download (Customer-owned OR Finance Admin)
  async downloadEvidence(req: Request, res: Response) {
    const { uuid } = uuidParamSchema.parse(req.params);
    const file = await paymentsService.getEvidenceForDownload(req.auth!, uuid);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${file.originalFilename.replace(/[\r\n"\\]/g, '_')}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.sendFile(file.absPath);
  },

  // Admin Payment Accounts & Methods
  async listAdminPaymentAccounts(_req: Request, res: Response) {
    const data = await paymentsService.listPaymentMethodsAndAccounts(false);
    res.json({ success: true, data });
  },

  async createPaymentAccount(req: Request, res: Response) {
    const body = createPaymentAccountSchema.parse(req.body);
    const data = await paymentsService.createPaymentAccount(getActorMeta(req), body);
    res.status(201).json({ success: true, data });
  },

  async updatePaymentAccount(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const body = updatePaymentAccountSchema.parse(req.body);
    const data = await paymentsService.updatePaymentAccount(getActorMeta(req), id, body);
    res.json({ success: true, data });
  },

  // Admin Payments Queue & Actions
  async listAdminPayments(req: Request, res: Response) {
    const data = await paymentsService.listPayments({
      customerId: req.query.customerId ? Number(req.query.customerId) : undefined,
      orderId: req.query.orderId ? Number(req.query.orderId) : undefined,
      status: req.query.status ? String(req.query.status) : undefined,
      methodId: req.query.methodId ? Number(req.query.methodId) : undefined,
    });
    res.json({ success: true, data });
  },

  async createAdminPayment(req: Request, res: Response) {
    const body = createAdminPaymentSchema.parse(req.body);
    const data = await paymentsService.recordAdminPayment(getActorMeta(req), body);
    res.status(201).json({ success: true, data });
  },

  async verifyPayment(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const body = verifyPaymentSchema.parse(req.body ?? {});
    const data = await paymentsService.verifyPayment(getActorMeta(req), id, body);
    res.json({ success: true, data });
  },

  async rejectPayment(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const body = rejectPaymentSchema.parse(req.body);
    const data = await paymentsService.rejectPayment(getActorMeta(req), id, body.reason);
    res.json({ success: true, data });
  },

  async allocatePayment(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const body = allocatePaymentSchema.parse(req.body);
    const data = await paymentsService.allocatePayment(getActorMeta(req), id, body.allocations);
    res.json({ success: true, data });
  },

  async printAdminReceipt(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const html = await paymentsService.getPrintableReceiptHtml(id);
    res.type('text/html; charset=utf-8').send(html);
  },

  // Refunds
  async listRefunds(req: Request, res: Response) {
    const data = await paymentsService.listRefunds(
      req.query.customerId ? Number(req.query.customerId) : undefined,
    );
    res.json({ success: true, data });
  },

  async createRefund(req: Request, res: Response) {
    const body = createRefundSchema.parse(req.body);
    const data = await paymentsService.createRefundRequest(getActorMeta(req), body);
    res.status(201).json({ success: true, data });
  },

  async approveRefund(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const data = await paymentsService.approveRefund(getActorMeta(req), id);
    res.json({ success: true, data });
  },

  async completeRefund(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const body = completeRefundSchema.parse(req.body ?? {});
    const data = await paymentsService.completeRefund(getActorMeta(req), id, body);
    res.json({ success: true, data });
  },

  async rejectRefund(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const body = rejectPaymentSchema.parse(req.body);
    const data = await paymentsService.rejectRefund(getActorMeta(req), id, body.reason);
    res.json({ success: true, data });
  },

  // Cash Registers
  async listCashRegisters(_req: Request, res: Response) {
    const data = await paymentsService.listCashRegisters();
    res.json({ success: true, data });
  },

  async openCashRegister(req: Request, res: Response) {
    const body = openCashRegisterSchema.parse(req.body);
    const data = await paymentsService.openCashRegister(getActorMeta(req), body);
    res.status(201).json({ success: true, data });
  },

  async closeCashRegister(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const body = closeCashRegisterSchema.parse(req.body);
    const data = await paymentsService.closeCashRegister(getActorMeta(req), id, body);
    res.json({ success: true, data });
  },

  // Gateways & Signed Webhooks
  async listGatewayConfigs(_req: Request, res: Response) {
    const data = await paymentsService.listGatewayConfigs();
    res.json({ success: true, data });
  },

  async updateGatewayConfig(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const body = updateGatewayConfigSchema.parse(req.body);
    const data = await paymentsService.updateGatewayConfig(getActorMeta(req), id, body);
    res.json({ success: true, data });
  },

  async handleGatewayWebhook(req: Request, res: Response) {
    const provider = String(req.params.provider || '');
    const rawBody = (req as Request & { rawBody?: string }).rawBody ?? JSON.stringify(req.body ?? {});
    const sig = req.header('x-payment-signature') || req.header('x-signature') || undefined;
    const data = await paymentsService.handleGatewayWebhook({
      provider,
      rawBody,
      signatureHeader: sig,
      payload: typeof req.body === 'object' && req.body ? req.body : {},
    });
    res.json({ success: true, data });
  },
};
