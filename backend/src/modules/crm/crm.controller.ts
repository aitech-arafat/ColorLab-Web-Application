import type { Request, Response } from 'express';
import { AppError } from '../../errors/AppError.js';
import { getRequestMeta } from '../../utils/requestMeta.js';
import { crmService } from './crm.service.js';
import {
  completeFollowUpSchema,
  createCommunicationSchema,
  createFollowUpSchema,
  createInquirySchema,
  createServiceIssueSchema,
  customerDocumentMetaSchema,
  customerPortalProfileUpdateSchema,
  followUpListQuerySchema,
  inquiryListQuerySchema,
  resolveServiceIssueSchema,
  serviceIssueListQuerySchema,
  updateInquirySchema,
  updateServiceIssueSchema,
} from './crm.validator.js';

function parseId(raw: unknown, label = 'ID'): number {
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) {
    throw new AppError(`Invalid ${label}.`, 422, 'INVALID_ID');
  }
  return n;
}

export class CrmController {
  async workspaceSummary(req: Request, res: Response) {
    const data = await crmService.getSalesWorkspaceSummary(req.auth!);
    res.json({ success: true, data });
  }

  async listInquiries(req: Request, res: Response) {
    const parsed = inquiryListQuerySchema.parse(req.query);
    const data = await crmService.listInquiries(req.auth!, parsed);
    res.json({ success: true, data });
  }

  async createInquiry(req: Request, res: Response) {
    const parsed = createInquirySchema.parse(req.body);
    const data = await crmService.createInquiry(req.auth!, parsed, getRequestMeta(req));
    res.status(201).json({ success: true, data });
  }

  async updateInquiry(req: Request, res: Response) {
    const id = parseId(req.params.id, 'inquiry ID');
    const parsed = updateInquirySchema.parse(req.body);
    const data = await crmService.updateInquiry(req.auth!, id, parsed, getRequestMeta(req));
    res.json({ success: true, data });
  }

  async convertInquiryToQuotation(req: Request, res: Response) {
    const id = parseId(req.params.id, 'inquiry ID');
    const data = await crmService.convertInquiryToQuotation(req.auth!, id, getRequestMeta(req));
    res.status(201).json({ success: true, data });
  }

  async listCustomerCommunications(req: Request, res: Response) {
    const customerId = parseId(req.params.id, 'customer ID');
    const communications = await crmService.listCustomerCommunications(req.auth!, customerId);
    res.json({ success: true, data: { communications } });
  }

  async createCustomerCommunication(req: Request, res: Response) {
    const customerId = parseId(req.params.id, 'customer ID');
    const parsed = createCommunicationSchema.parse(req.body);
    const data = await crmService.createCustomerCommunication(
      req.auth!,
      customerId,
      parsed,
      getRequestMeta(req),
    );
    res.status(201).json({ success: true, data });
  }

  async listFollowUps(req: Request, res: Response) {
    const parsed = followUpListQuerySchema.parse(req.query);
    const data = await crmService.listFollowUps(req.auth!, parsed);
    res.json({ success: true, data });
  }

  async createFollowUp(req: Request, res: Response) {
    const parsed = createFollowUpSchema.parse(req.body);
    const data = await crmService.createFollowUp(req.auth!, parsed, getRequestMeta(req));
    res.status(201).json({ success: true, data });
  }

  async completeFollowUp(req: Request, res: Response) {
    const id = parseId(req.params.id, 'follow-up ID');
    const parsed = completeFollowUpSchema.parse(req.body);
    const data = await crmService.resolveFollowUp(
      req.auth!,
      id,
      'completed',
      parsed.completionNotes,
      getRequestMeta(req),
    );
    res.json({ success: true, data });
  }

  async cancelFollowUp(req: Request, res: Response) {
    const id = parseId(req.params.id, 'follow-up ID');
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : null;
    const data = await crmService.resolveFollowUp(
      req.auth!,
      id,
      'cancelled',
      reason,
      getRequestMeta(req),
    );
    res.json({ success: true, data });
  }

  async listCustomerDocuments(req: Request, res: Response) {
    const customerId = parseId(req.params.id, 'customer ID');
    const documents = await crmService.listCustomerDocuments(req.auth!, customerId);
    res.json({ success: true, data: { documents } });
  }

  async uploadCustomerDocument(req: Request, res: Response) {
    const customerId = parseId(req.params.id, 'customer ID');
    if (!req.file) {
      throw new AppError('Document file is required.', 422, 'FILE_REQUIRED');
    }
    const parsed = customerDocumentMetaSchema.parse(req.body);
    const data = await crmService.uploadCustomerDocument(
      req.auth!,
      customerId,
      { originalname: req.file.originalname, buffer: req.file.buffer },
      parsed,
      getRequestMeta(req),
    );
    res.status(201).json({ success: true, data });
  }

  async downloadCustomerDocument(req: Request, res: Response) {
    const customerId = parseId(req.params.id, 'customer ID');
    const docId = parseId(req.params.docId, 'document ID');
    const file = await crmService.downloadCustomerDocument(req.auth!, customerId, docId);
    const safeName = file.originalFilename.replace(/[^a-zA-Z0-9._-]/g, '_');
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
    res.send(file.buffer);
  }

  async archiveCustomerDocument(req: Request, res: Response) {
    const customerId = parseId(req.params.id, 'customer ID');
    const docId = parseId(req.params.docId, 'document ID');
    const data = await crmService.archiveCustomerDocument(
      req.auth!,
      customerId,
      docId,
      getRequestMeta(req),
    );
    res.json({ success: true, data });
  }

  async listServiceIssues(req: Request, res: Response) {
    const parsed = serviceIssueListQuerySchema.parse(req.query);
    const data = await crmService.listServiceIssues(req.auth!, parsed);
    res.json({ success: true, data });
  }

  async createServiceIssue(req: Request, res: Response) {
    const parsed = createServiceIssueSchema.parse(req.body);
    const data = await crmService.createServiceIssue(req.auth!, parsed, getRequestMeta(req));
    res.status(201).json({ success: true, data });
  }

  async updateServiceIssue(req: Request, res: Response) {
    const id = parseId(req.params.id, 'service issue ID');
    const parsed = updateServiceIssueSchema.parse(req.body);
    const data = await crmService.updateServiceIssue(req.auth!, id, parsed, getRequestMeta(req));
    res.json({ success: true, data });
  }

  async resolveServiceIssue(req: Request, res: Response) {
    const id = parseId(req.params.id, 'service issue ID');
    const parsed = resolveServiceIssueSchema.parse(req.body);
    const data = await crmService.updateServiceIssue(
      req.auth!,
      id,
      { status: parsed.status, resolutionNotes: parsed.resolutionNotes },
      getRequestMeta(req),
    );
    res.json({ success: true, data });
  }

  async portalOverview(req: Request, res: Response) {
    const data = await crmService.getPortalOverview(req.auth!);
    res.json({ success: true, data });
  }

  async updatePortalProfile(req: Request, res: Response) {
    const parsed = customerPortalProfileUpdateSchema.parse(req.body);
    const data = await crmService.updateOwnPortalProfile(req.auth!, parsed);
    res.json({ success: true, data });
  }
}

export const crmController = new CrmController();
