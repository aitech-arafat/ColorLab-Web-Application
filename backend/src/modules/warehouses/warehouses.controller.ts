import type { Request, Response } from 'express';
import { AppError } from '../../errors/AppError.js';
import { warehousesService } from './warehouses.service.js';
import {
  createLocationSchema,
  createWarehouseSchema,
  idParamSchema,
  updateWarehouseSchema,
  upsertStaffAssignmentSchema,
} from './warehouses.validator.js';

function getActorMeta(req: Request) {
  if (!req.auth) throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  return {
    actor: req.auth,
    ipAddress: req.ip || '0.0.0.0',
    userAgent: String(req.headers['user-agent'] || ''),
  };
}

export const warehousesController = {
  async list(req: Request, res: Response) {
    const includeArchived = req.query.includeArchived === 'true' || req.query.includeArchived === '1';
    const data = await warehousesService.listWarehouses(req.auth!, includeArchived);
    res.json({ success: true, data });
  },

  async getDetail(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const data = await warehousesService.getWarehouseDetail(req.auth!, id);
    res.json({ success: true, data });
  },

  async create(req: Request, res: Response) {
    const body = createWarehouseSchema.parse(req.body);
    const data = await warehousesService.createWarehouse(getActorMeta(req), body);
    res.status(201).json({ success: true, data });
  },

  async update(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const body = updateWarehouseSchema.parse(req.body);
    const data = await warehousesService.updateWarehouse(getActorMeta(req), id, body);
    res.json({ success: true, data });
  },

  async createLocation(req: Request, res: Response) {
    const body = createLocationSchema.parse(req.body);
    const data = await warehousesService.createLocation(getActorMeta(req), body);
    res.status(201).json({ success: true, data });
  },

  async listStaffAssignments(_req: Request, res: Response) {
    const data = await warehousesService.listStaffAssignments();
    res.json({ success: true, data });
  },

  async upsertStaffAssignment(req: Request, res: Response) {
    const body = upsertStaffAssignmentSchema.parse(req.body);
    const data = await warehousesService.upsertStaffAssignment(getActorMeta(req), body);
    res.json({ success: true, data });
  },

  async removeStaffAssignment(req: Request, res: Response) {
    const { id } = idParamSchema.parse(req.params);
    const data = await warehousesService.removeStaffAssignment(id);
    res.json({ success: true, data });
  },
};
