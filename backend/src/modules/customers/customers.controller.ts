import type { Request, Response } from 'express';
import { AppError } from '../../errors/AppError.js';
import { getRequestMeta } from '../../utils/requestMeta.js';
import { customersService } from './customers.service.js';
import {
  archiveCustomerSchema,
  assignCustomerSchema,
  bulkCustomerActionSchema,
  classificationCreateSchema,
  classificationUpdateSchema,
  createCustomerSchema,
  creditDecisionSchema,
  customerAddressSchema,
  customerContactSchema,
  customerDirectoryQuerySchema,
  customerNoteSchema,
  customerSpecialPricingSchema,
  duplicateCheckSchema,
  exportQuerySchema,
  importConfirmSchema,
  linkAccountSchema,
  paymentTermsSchema,
  updateCustomerSchema,
} from './customers.validator.js';

function parseId(raw: unknown, label = 'ID'): number {
  const num = Number(raw);
  if (!Number.isInteger(num) || num <= 0) {
    throw new AppError(`Invalid ${label}.`, 422, 'INVALID_ID');
  }
  return num;
}

export class CustomersController {
  async listClassifications(_req: Request, res: Response) {
    const items = await customersService.listClassifications(true);
    res.json({ success: true, data: { classifications: items } });
  }

  async createClassification(req: Request, res: Response) {
    const parsed = classificationCreateSchema.parse(req.body);
    const data = await customersService.createClassification(req.auth!, parsed, getRequestMeta(req));
    res.status(201).json({ success: true, data });
  }

  async updateClassification(req: Request, res: Response) {
    const id = parseId(req.params.id, 'classification ID');
    const parsed = classificationUpdateSchema.parse(req.body);
    const data = await customersService.updateClassification(
      req.auth!,
      id,
      parsed,
      getRequestMeta(req),
    );
    res.json({ success: true, data });
  }

  async listSalesExecutives(_req: Request, res: Response) {
    const items = await customersService.listSalesExecutives();
    res.json({ success: true, data: { executives: items } });
  }

  async listCustomers(req: Request, res: Response) {
    const parsed = customerDirectoryQuerySchema.parse(req.query);
    const data = await customersService.listCustomers(req.auth!, parsed);
    res.json({ success: true, data });
  }

  async checkDuplicates(req: Request, res: Response) {
    const parsed = duplicateCheckSchema.parse(req.body);
    const matches = await customersService.checkDuplicates(parsed);
    res.json({ success: true, data: { matches } });
  }

  async createCustomer(req: Request, res: Response) {
    const parsed = createCustomerSchema.parse(req.body);
    const data = await customersService.createCustomer(req.auth!, parsed, getRequestMeta(req));
    res.status(201).json({ success: true, data });
  }

  async getCustomer(req: Request, res: Response) {
    const id = parseId(req.params.id, 'customer ID');
    const customer = await customersService.getCustomerDetail(req.auth!, id);
    res.json({ success: true, data: { customer } });
  }

  async updateCustomer(req: Request, res: Response) {
    const id = parseId(req.params.id, 'customer ID');
    const parsed = updateCustomerSchema.parse(req.body);
    const customer = await customersService.updateCustomer(req.auth!, id, parsed, getRequestMeta(req));
    res.json({ success: true, data: { customer } });
  }

  async archiveCustomer(req: Request, res: Response) {
    const id = parseId(req.params.id, 'customer ID');
    const parsed = archiveCustomerSchema.parse(req.body);
    const customer = await customersService.archiveCustomer(
      req.auth!,
      id,
      parsed.reason,
      getRequestMeta(req),
    );
    res.json({ success: true, data: { customer } });
  }

  async restoreCustomer(req: Request, res: Response) {
    const id = parseId(req.params.id, 'customer ID');
    const customer = await customersService.restoreCustomer(req.auth!, id, getRequestMeta(req));
    res.json({ success: true, data: { customer } });
  }

  async assignCustomer(req: Request, res: Response) {
    const id = parseId(req.params.id, 'customer ID');
    const parsed = assignCustomerSchema.parse(req.body);
    const customer = await customersService.assignCustomer(
      req.auth!,
      id,
      parsed.salesExecutiveId,
      parsed.reason ?? null,
      getRequestMeta(req),
    );
    res.json({ success: true, data: { customer } });
  }

  async bulkAction(req: Request, res: Response) {
    const parsed = bulkCustomerActionSchema.parse(req.body);
    const data = await customersService.executeBulkAction(req.auth!, parsed, getRequestMeta(req));
    res.json({ success: true, data });
  }

  async listContacts(req: Request, res: Response) {
    const id = parseId(req.params.id, 'customer ID');
    const contacts = await customersService.listContacts(req.auth!, id);
    res.json({ success: true, data: { contacts } });
  }

  async createContact(req: Request, res: Response) {
    const id = parseId(req.params.id, 'customer ID');
    const parsed = customerContactSchema.parse(req.body);
    const data = await customersService.createOrUpdateContact(req.auth!, id, null, parsed);
    res.status(201).json({ success: true, data });
  }

  async updateContact(req: Request, res: Response) {
    const id = parseId(req.params.id, 'customer ID');
    const contactId = parseId(req.params.contactId, 'contact ID');
    const parsed = customerContactSchema.parse(req.body);
    const data = await customersService.createOrUpdateContact(req.auth!, id, contactId, parsed);
    res.json({ success: true, data });
  }

  async deleteContact(req: Request, res: Response) {
    const id = parseId(req.params.id, 'customer ID');
    const contactId = parseId(req.params.contactId, 'contact ID');
    const data = await customersService.archiveContact(req.auth!, id, contactId);
    res.json({ success: true, data });
  }

  async listAddresses(req: Request, res: Response) {
    const id = parseId(req.params.id, 'customer ID');
    const addresses = await customersService.listAddresses(req.auth!, id);
    res.json({ success: true, data: { addresses } });
  }

  async createAddress(req: Request, res: Response) {
    const id = parseId(req.params.id, 'customer ID');
    const parsed = customerAddressSchema.parse(req.body);
    const data = await customersService.saveAddress(req.auth!, id, null, parsed);
    res.status(201).json({ success: true, data });
  }

  async updateAddress(req: Request, res: Response) {
    const id = parseId(req.params.id, 'customer ID');
    const addressId = parseId(req.params.addressId, 'address ID');
    const parsed = customerAddressSchema.parse(req.body);
    const data = await customersService.saveAddress(req.auth!, id, addressId, parsed);
    res.json({ success: true, data });
  }

  async archiveAddress(req: Request, res: Response) {
    const id = parseId(req.params.id, 'customer ID');
    const addressId = parseId(req.params.addressId, 'address ID');
    const data = await customersService.archiveAddress(req.auth!, id, addressId);
    res.json({ success: true, data });
  }

  async listNotes(req: Request, res: Response) {
    const id = parseId(req.params.id, 'customer ID');
    const notes = await customersService.listNotes(req.auth!, id);
    res.json({ success: true, data: { notes } });
  }

  async createNote(req: Request, res: Response) {
    const id = parseId(req.params.id, 'customer ID');
    const parsed = customerNoteSchema.parse(req.body);
    const data = await customersService.createNote(req.auth!, id, parsed);
    res.status(201).json({ success: true, data });
  }

  async updateNote(req: Request, res: Response) {
    const id = parseId(req.params.id, 'customer ID');
    const noteId = parseId(req.params.noteId, 'note ID');
    const parsed = customerNoteSchema.partial().extend({ isArchived: customerNoteSchema.shape.isInternal.optional() }).parse(req.body);
    const data = await customersService.updateNote(req.auth!, id, noteId, parsed);
    res.json({ success: true, data });
  }

  async listSpecialPricing(req: Request, res: Response) {
    const id = parseId(req.params.id, 'customer ID');
    const items = await customersService.listSpecialPricing(req.auth!, id);
    res.json({ success: true, data: { items } });
  }

  async createSpecialPricing(req: Request, res: Response) {
    const id = parseId(req.params.id, 'customer ID');
    const parsed = customerSpecialPricingSchema.parse(req.body);
    const data = await customersService.createSpecialPricing(
      req.auth!,
      id,
      parsed,
      getRequestMeta(req),
    );
    res.status(201).json({ success: true, data });
  }

  async updatePaymentTerms(req: Request, res: Response) {
    const id = parseId(req.params.id, 'customer ID');
    const parsed = paymentTermsSchema.parse(req.body);
    const customer = await customersService.updatePaymentTerms(
      req.auth!,
      id,
      parsed,
      getRequestMeta(req),
    );
    res.json({ success: true, data: { customer } });
  }

  async applyCreditDecision(req: Request, res: Response) {
    const id = parseId(req.params.id, 'customer ID');
    const parsed = creditDecisionSchema.parse(req.body);
    const customer = await customersService.applyCreditDecision(
      req.auth!,
      id,
      parsed,
      getRequestMeta(req),
    );
    res.json({ success: true, data: { customer } });
  }

  async linkAccount(req: Request, res: Response) {
    const id = parseId(req.params.id, 'customer ID');
    const parsed = linkAccountSchema.parse(req.body);
    const data = await customersService.linkAccount(req.auth!, id, parsed, getRequestMeta(req));
    res.json({ success: true, data });
  }

  async getOrders(req: Request, res: Response) {
    const id = parseId(req.params.id, 'customer ID');
    const orders = await customersService.getOrders(req.auth!, id);
    res.json({ success: true, data: { orders } });
  }

  async getQuotations(req: Request, res: Response) {
    const id = parseId(req.params.id, 'customer ID');
    const quotations = await customersService.getQuotations(req.auth!, id);
    res.json({ success: true, data: { quotations } });
  }

  async getArtwork(req: Request, res: Response) {
    const id = parseId(req.params.id, 'customer ID');
    const artwork = await customersService.getArtwork(req.auth!, id);
    res.json({ success: true, data: { artwork } });
  }

  async getPaymentsSummary(req: Request, res: Response) {
    const id = parseId(req.params.id, 'customer ID');
    const summary = await customersService.getPaymentsSummary(req.auth!, id);
    res.json({ success: true, data: { summary } });
  }

  async getActivityTimeline(req: Request, res: Response) {
    const id = parseId(req.params.id, 'customer ID');
    const timeline = await customersService.getActivityTimeline(req.auth!, id);
    res.json({ success: true, data: { timeline } });
  }

  async previewImport(req: Request, res: Response) {
    if (!req.file) {
      throw new AppError('Spreadsheet (.csv or .xlsx) file is required.', 422, 'FILE_REQUIRED');
    }
    const data = await customersService.previewImport({
      originalname: req.file.originalname,
      buffer: req.file.buffer,
    });
    res.json({ success: true, data });
  }

  async confirmImport(req: Request, res: Response) {
    const parsed = importConfirmSchema.parse(req.body);
    const data = await customersService.confirmImport(req.auth!, parsed, getRequestMeta(req));
    res.status(201).json({ success: true, data });
  }

  async exportCsv(req: Request, res: Response) {
    const parsed = exportQuerySchema.parse(req.query);
    const { csv } = await customersService.exportCustomersCsv(
      req.auth!,
      { ...parsed, page: 1, limit: 5000 },
      getRequestMeta(req),
    );
    const stamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="colorlab-customers-${stamp}.csv"`,
    );
    res.send(csv);
  }
}

export const customersController = new CustomersController();
