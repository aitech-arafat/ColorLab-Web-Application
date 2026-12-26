import type { Request, Response } from 'express';
import { AppError } from '../../errors/AppError.js';
import type { RequestActorMeta } from '../inventory/inventory.service.js';
import { suppliersService } from './suppliers.service.js';
import {
  addAddressSchema,
  addContactSchema,
  addSupplierItemSchema,
  createSupplierSchema,
  idParamSchema,
  listSuppliersQuerySchema,
  updateSupplierSchema,
} from './suppliers.validator.js';

function getActorMeta(req: Request): RequestActorMeta {
  if (!req.auth) throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  return {
    actor: req.auth,
    ipAddress: req.ip || '0.0.0.0',
    userAgent: String(req.headers['user-agent'] || ''),
  };
}

export const suppliersController = {
  async listClassifications(_req: Request, res: Response) {
    const data = await suppliersService.listClassifications();
    res.json({ success: true, data });
  },

  async list(req: Request, res: Response) {
    const q = listSuppliersQuerySchema.parse(req.query);
    const data = await suppliersService.listSuppliers(req.auth!, q);
    res.json({ success: true, data });
  },

  async getDetail(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const data = await suppliersService.getSupplierDetail(req.auth!, id);
    res.json({ success: true, data });
  },

  async create(req: Request, res: Response) {
    const body = createSupplierSchema.parse(req.body);
    const data = await suppliersService.createSupplier(getActorMeta(req), body);
    res.status(201).json({ success: true, data });
  },

  async update(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const body = updateSupplierSchema.parse(req.body);
    const data = await suppliersService.updateSupplier(getActorMeta(req), id, body);
    res.json({ success: true, data });
  },

  async archive(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const data = await suppliersService.archiveSupplier(getActorMeta(req), id);
    res.json({ success: true, data });
  },

  async restore(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const data = await suppliersService.restoreSupplier(getActorMeta(req), id);
    res.json({ success: true, data });
  },

  async addContact(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const body = addContactSchema.parse(req.body);
    const data = await suppliersService.addContact(getActorMeta(req), id, body);
    res.status(201).json({ success: true, data });
  },

  async addAddress(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const body = addAddressSchema.parse(req.body);
    const data = await suppliersService.addAddress(getActorMeta(req), id, body);
    res.status(201).json({ success: true, data });
  },

  async addNote(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const noteText = String(req.body?.noteText || '').trim();
    if (noteText.length < 2) throw new AppError('Note text is required.', 422, 'INVALID_NOTE');
    const data = await suppliersService.addNote(getActorMeta(req), id, noteText);
    res.status(201).json({ success: true, data });
  },

  async upsertItem(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const body = addSupplierItemSchema.parse(req.body);
    const data = await suppliersService.upsertSupplierItem(getActorMeta(req), id, body);
    res.status(201).json({ success: true, data });
  },

  async exportSuppliers(req: Request, res: Response) {
    const format = req.query.format === 'xlsx' ? 'xlsx' : 'csv';
    const file = await suppliersService.exportSuppliers(req.auth!, format);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.send(file.buffer);
  },

  async importSuppliers(req: Request, res: Response) {
    if (!req.file) throw new AppError('CSV or XLSX file is required.', 400, 'FILE_REQUIRED');
    const data = await suppliersService.importSuppliers(getActorMeta(req), req.file);
    res.status(201).json({ success: true, data });
  },
};
