import type { Request, Response } from 'express';
import { AppError } from '../../errors/AppError.js';
import { getRequestMeta } from '../../middleware/security.js';
import { quotationsService } from './quotations.service.js';
import {
  adminCreateQuoteSchema,
  adminUpdateQuoteSchema,
  convertQuoteToOrderSchema,
  customerQuoteDecisionSchema,
  quotationFilterSchema,
  submitPublicQuotationSchema,
} from './quotations.validator.js';

export const quotationsController = {
  async submitPublicQuotation(req: Request, res: Response) {
    const body = submitPublicQuotationSchema.parse(req.body);
    const data = await quotationsService.submitPublicQuotation(req.auth, body);
    res.status(201).json({
      success: true,
      message: `Quotation request ${data.quoteNumber} submitted successfully.`,
      data,
    });
  },

  async uploadAttachment(req: Request, res: Response) {
    const file = req.file;
    if (!file) {
      throw new AppError('Please attach a valid design or specification file.', 422, 'FILE_REQUIRED');
    }
    const uploadToken =
      typeof req.get('x-quote-upload-token') === 'string'
        ? req.get('x-quote-upload-token')
        : typeof req.body?.uploadToken === 'string'
          ? req.body.uploadToken
          : undefined;
    const attachment = await quotationsService.uploadAttachment({
      auth: req.auth,
      uploadToken,
      quoteId: Number(req.params.id),
      file: { originalname: file.originalname, buffer: file.buffer },
    });
    res.status(201).json({
      success: true,
      message: 'Attachment uploaded securely.',
      data: { attachment },
    });
  },

  async downloadAttachment(req: Request, res: Response) {
    const fileData = await quotationsService.downloadAttachment(
      req.auth!,
      Number(req.params.attachmentId),
    );
    res.setHeader('Content-Type', fileData.mimeType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${encodeURIComponent(fileData.originalFilename)}"`,
    );
    res.send(fileData.buffer);
  },

  async listCustomerQuotations(req: Request, res: Response) {
    const query = quotationFilterSchema.parse(req.query);
    const data = await quotationsService.listCustomerQuotations(req.auth!, query);
    res.json({ success: true, data });
  },

  async getCustomerQuotation(req: Request, res: Response) {
    const quotation = await quotationsService.getCustomerQuotation(
      req.auth!,
      String(req.params.id),
    );
    res.json({ success: true, data: { quotation } });
  },

  async getCustomerQuotationDocument(req: Request, res: Response) {
    const lang = req.query.lang === 'bn' ? 'bn' : 'en';
    const html = await quotationsService.getCustomerQuotationDocument(
      req.auth!,
      String(req.params.id),
      lang,
    );
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(html);
  },

  async customerDecision(req: Request, res: Response) {
    const body = customerQuoteDecisionSchema.parse(req.body);
    const quotation = await quotationsService.customerDecision(
      req.auth!,
      String(req.params.id),
      body,
    );
    res.json({
      success: true,
      message: `Quotation decision (${body.decision}) recorded.`,
      data: { quotation },
    });
  },

  async convertCustomerQuotation(req: Request, res: Response) {
    const body = convertQuoteToOrderSchema.parse(req.body ?? {});
    const result = await quotationsService.convertQuotationToOrder({
      auth: req.auth!,
      idOrNumber: String(req.params.id),
      isAdmin: false,
      body,
      meta: getRequestMeta(req),
    });
    res.status(201).json({
      success: true,
      message: `Quotation converted to Order ${result.orderNumber}.`,
      data: result,
    });
  },

  async listAdminQuotations(req: Request, res: Response) {
    const query = quotationFilterSchema.parse(req.query);
    const data = await quotationsService.listAdminQuotations(query);
    res.json({ success: true, data });
  },

  async getAdminQuotation(req: Request, res: Response) {
    const quotation = await quotationsService.getAdminQuotation(req.auth!, String(req.params.id));
    res.json({ success: true, data: { quotation } });
  },

  async getAdminQuotationDocument(req: Request, res: Response) {
    const lang = req.query.lang === 'bn' ? 'bn' : 'en';
    const html = await quotationsService.getAdminQuotationDocument(
      req.auth!,
      String(req.params.id),
      lang,
    );
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(html);
  },

  async createAdminQuotation(req: Request, res: Response) {
    const body = adminCreateQuoteSchema.parse(req.body);
    const quotation = await quotationsService.createAdminQuotation(req.auth!, body);
    res.status(201).json({
      success: true,
      message: `Quotation ${quotation.quoteNumber} created.`,
      data: { quotation },
    });
  },

  async updateAdminQuotation(req: Request, res: Response) {
    const body = adminUpdateQuoteSchema.parse(req.body);
    const quotation = await quotationsService.updateAdminQuotation(
      req.auth!,
      String(req.params.id),
      body,
      getRequestMeta(req),
    );
    res.json({
      success: true,
      message: body.publishVersion
        ? `Published quotation version v${quotation.activeVersionNumber}.`
        : 'Quotation saved.',
      data: { quotation },
    });
  },

  async convertAdminQuotation(req: Request, res: Response) {
    const body = convertQuoteToOrderSchema.parse(req.body ?? {});
    const result = await quotationsService.convertQuotationToOrder({
      auth: req.auth!,
      idOrNumber: String(req.params.id),
      isAdmin: true,
      body,
      meta: getRequestMeta(req),
    });
    res.status(201).json({
      success: true,
      message: `Quotation converted to Order ${result.orderNumber}.`,
      data: result,
    });
  },
};
