import type { Request, Response } from 'express';
import { AppError } from '../../errors/AppError.js';
import { inventoryService } from './inventory.service.js';
import {
  confirmConsumptionSchema,
  createAdjustmentSchema,
  createCategorySchema,
  createItemSchema,
  createOpeningStockSchema,
  createStockCountSchema,
  createTransferSchema,
  createUnitConversionSchema,
  createUnitSchema,
  idParamSchema,
  issueMaterialsSchema,
  listItemsQuerySchema,
  receiveFinishedGoodsSchema,
  receiveTransferSchema,
  reserveStockSchema,
  resolveQuarantineSchema,
  returnMaterialsSchema,
  submitStockCountSchema,
  updateItemSchema,
  updateValuationPolicySchema,
} from './inventory.validator.js';

function getActorMeta(req: Request) {
  if (!req.auth) {
    throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  }
  return {
    actor: req.auth,
    ipAddress: req.ip || '0.0.0.0',
    userAgent: String(req.headers['user-agent'] || ''),
  };
}

export const inventoryController = {
  async getOverview(req: Request, res: Response) {
    const data = await inventoryService.getOverview(req.auth!);
    res.json({ success: true, data });
  },

  async updatePolicy(req: Request, res: Response) {
    const body = updateValuationPolicySchema.parse(req.body);
    const data = await inventoryService.updatePolicy(getActorMeta(req), body);
    res.json({ success: true, data });
  },

  async listItems(req: Request, res: Response) {
    const q = listItemsQuerySchema.parse(req.query);
    const data = await inventoryService.listItems(req.auth!, q);
    res.json({ success: true, data });
  },

  async getItemDetail(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const data = await inventoryService.getItemDetail(req.auth!, id);
    res.json({ success: true, data });
  },

  async createItem(req: Request, res: Response) {
    const body = createItemSchema.parse(req.body);
    const data = await inventoryService.createItem(getActorMeta(req), body);
    res.status(201).json({ success: true, data });
  },

  async updateItem(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const body = updateItemSchema.parse(req.body);
    const data = await inventoryService.updateItem(getActorMeta(req), id, body);
    res.json({ success: true, data });
  },

  async archiveItem(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const data = await inventoryService.archiveItem(getActorMeta(req), id);
    res.json({ success: true, data });
  },

  async restoreItem(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const data = await inventoryService.restoreItem(getActorMeta(req), id);
    res.json({ success: true, data });
  },

  async getBarcodeAssets(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const batchId = req.query.batchId ? Number(req.query.batchId) : undefined;
    const data = await inventoryService.getBarcodeAssets(id, batchId);
    if (req.query.format === 'html') {
      res.type('text/html; charset=utf-8').send(data.printableHtml);
      return;
    }
    res.json({ success: true, data });
  },

  async listCategoriesAndUnits(_req: Request, res: Response) {
    const data = await inventoryService.listCategoriesAndUnits();
    res.json({ success: true, data });
  },

  async createCategory(req: Request, res: Response) {
    const body = createCategorySchema.parse(req.body);
    const data = await inventoryService.createCategory(getActorMeta(req), body);
    res.status(201).json({ success: true, data });
  },

  async createUnit(req: Request, res: Response) {
    const body = createUnitSchema.parse(req.body);
    const data = await inventoryService.createUnit(getActorMeta(req), body);
    res.status(201).json({ success: true, data });
  },

  async createUnitConversion(req: Request, res: Response) {
    const body = createUnitConversionSchema.parse(req.body);
    const data = await inventoryService.createUnitConversion(getActorMeta(req), body);
    res.status(201).json({ success: true, data });
  },

  async listOpeningStocks(req: Request, res: Response) {
    const data = await inventoryService.listOpeningStocks(req.auth!);
    res.json({ success: true, data });
  },

  async createOpeningStock(req: Request, res: Response) {
    const body = createOpeningStockSchema.parse(req.body);
    const data = await inventoryService.createOpeningStock(getActorMeta(req), body);
    res.status(201).json({ success: true, data });
  },

  async approveOpeningStock(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const data = await inventoryService.approveOpeningStock(getActorMeta(req), id);
    res.json({ success: true, data });
  },

  async rejectOpeningStock(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const data = await inventoryService.rejectOpeningStock(getActorMeta(req), id);
    res.json({ success: true, data });
  },

  async listMovements(req: Request, res: Response) {
    const data = await inventoryService.listMovements(req.auth!, {
      inventoryItemId: req.query.inventoryItemId ? Number(req.query.inventoryItemId) : undefined,
      warehouseId: req.query.warehouseId ? Number(req.query.warehouseId) : undefined,
      movementTypeKey: req.query.movementTypeKey ? String(req.query.movementTypeKey) : undefined,
      fromDate: req.query.fromDate ? String(req.query.fromDate) : undefined,
      toDate: req.query.toDate ? String(req.query.toDate) : undefined,
      page: req.query.page ? Math.max(1, Number(req.query.page)) : 1,
      limit: req.query.limit ? Math.min(100, Math.max(1, Number(req.query.limit))) : 30,
    });
    res.json({ success: true, data });
  },

  async listProductionMaterialQueue(req: Request, res: Response) {
    const data = await inventoryService.listProductionMaterialQueue(req.auth!);
    res.json({ success: true, data });
  },

  async reserveStock(req: Request, res: Response) {
    const body = reserveStockSchema.parse(req.body);
    const data = await inventoryService.reserveStock(getActorMeta(req), body);
    res.status(201).json({ success: true, data });
  },

  async releaseReservation(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const data = await inventoryService.releaseReservation(getActorMeta(req), id);
    res.json({ success: true, data });
  },

  async issueMaterials(req: Request, res: Response) {
    const body = issueMaterialsSchema.parse(req.body);
    const data = await inventoryService.issueMaterialsToProduction(getActorMeta(req), body);
    res.status(201).json({ success: true, data });
  },

  async returnMaterials(req: Request, res: Response) {
    const body = returnMaterialsSchema.parse(req.body);
    const data = await inventoryService.returnMaterialsFromProduction(getActorMeta(req), body);
    res.status(201).json({ success: true, data });
  },

  async reconcileConsumption(req: Request, res: Response) {
    const body = confirmConsumptionSchema.parse(req.body);
    const data = await inventoryService.reconcileProductionMaterialConsumption(getActorMeta(req), body);
    res.json({ success: true, data });
  },

  async receiveFinishedGoods(req: Request, res: Response) {
    const body = receiveFinishedGoodsSchema.parse(req.body);
    const data = await inventoryService.receiveFinishedGoods(getActorMeta(req), body);
    res.status(201).json({ success: true, data });
  },

  async listTransfers(req: Request, res: Response) {
    const data = await inventoryService.listTransfers(req.auth!);
    res.json({ success: true, data });
  },

  async createTransfer(req: Request, res: Response) {
    const body = createTransferSchema.parse(req.body);
    const data = await inventoryService.createTransfer(getActorMeta(req), body);
    res.status(201).json({ success: true, data });
  },

  async dispatchTransfer(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const data = await inventoryService.dispatchTransfer(getActorMeta(req), id);
    res.json({ success: true, data });
  },

  async receiveTransfer(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const body = receiveTransferSchema.parse(req.body);
    const data = await inventoryService.receiveTransfer(getActorMeta(req), id, body);
    res.json({ success: true, data });
  },

  async listAdjustments(req: Request, res: Response) {
    const data = await inventoryService.listAdjustments(req.auth!);
    res.json({ success: true, data });
  },

  async createAdjustment(req: Request, res: Response) {
    const body = createAdjustmentSchema.parse(req.body);
    const data = await inventoryService.createAdjustment(getActorMeta(req), body);
    res.status(201).json({ success: true, data });
  },

  async approveAdjustment(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const data = await inventoryService.approveAdjustment(getActorMeta(req), id);
    res.json({ success: true, data });
  },

  async rejectAdjustment(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const reason = String(req.body?.reason || 'Rejected by inventory approver');
    const data = await inventoryService.rejectAdjustment(getActorMeta(req), id, reason);
    res.json({ success: true, data });
  },

  async listStockCounts(req: Request, res: Response) {
    const data = await inventoryService.listStockCounts(req.auth!);
    res.json({ success: true, data });
  },

  async createStockCount(req: Request, res: Response) {
    const body = createStockCountSchema.parse(req.body);
    const data = await inventoryService.createStockCount(getActorMeta(req), body);
    res.status(201).json({ success: true, data });
  },

  async submitStockCount(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const body = submitStockCountSchema.parse(req.body);
    const data = await inventoryService.submitStockCount(getActorMeta(req), id, body);
    res.json({ success: true, data });
  },

  async approveStockCount(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const data = await inventoryService.approveAndPostStockCount(getActorMeta(req), id);
    res.json({ success: true, data });
  },

  async listQuarantine(req: Request, res: Response) {
    const data = await inventoryService.listQuarantineRecords(req.auth!);
    res.json({ success: true, data });
  },

  async resolveQuarantine(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const body = resolveQuarantineSchema.parse(req.body);
    const data = await inventoryService.resolveQuarantine(getActorMeta(req), id, body);
    res.json({ success: true, data });
  },

  async uploadDocument(req: Request, res: Response) {
    if (!req.file) throw new AppError('Document file is required.', 400, 'FILE_REQUIRED');
    const entityType = String(req.body.entityType || 'inventory_item') as Parameters<
      typeof inventoryService.uploadDocument
    >[1]['entityType'];
    const entityId = Number(req.body.entityId || 0);
    if (!entityId) throw new AppError('Valid entityId is required.', 422, 'INVALID_ENTITY_ID');
    const data = await inventoryService.uploadDocument(getActorMeta(req), {
      entityType,
      entityId,
      documentType: String(req.body.documentType || 'supporting_document'),
      notes: req.body.notes ? String(req.body.notes) : undefined,
      file: req.file,
    });
    res.status(201).json({ success: true, data });
  },

  async downloadDocument(req: Request, res: Response) {
    const uuid = String(req.params.uuid || '');
    const doc = await inventoryService.downloadDocument(uuid);
    const safeName = doc.originalFilename.replace(/[\r\n"\\]/g, '_');
    res.setHeader('Content-Type', doc.mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(doc.buffer);
  },

  async exportItems(req: Request, res: Response) {
    const format = req.query.format === 'xlsx' ? 'xlsx' : 'csv';
    const file = await inventoryService.exportItems(req.auth!, format);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename.replace(/[\r\n"\\]/g, '_')}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(file.buffer);
  },

  async downloadTemplate(req: Request, res: Response) {
    const format = req.query.format === 'xlsx' ? 'xlsx' : 'csv';
    const file = await inventoryService.downloadImportTemplate(format);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.send(file.buffer);
  },

  async importItems(req: Request, res: Response) {
    if (!req.file) throw new AppError('CSV or XLSX file is required.', 400, 'FILE_REQUIRED');
    const data = await inventoryService.importItems(getActorMeta(req), req.file);
    res.status(201).json({ success: true, data });
  },

  async getReports(req: Request, res: Response) {
    const data = await inventoryService.getReports(req.auth!);
    res.json({ success: true, data });
  },

  async getPrintableSummary(req: Request, res: Response) {
    const html = await inventoryService.getPrintableStockSummaryHtml(req.auth!);
    res.type('text/html; charset=utf-8').send(html);
  },
};
