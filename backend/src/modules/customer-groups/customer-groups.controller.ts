import type { Request, Response } from 'express';
import { AppError } from '../../errors/AppError.js';
import { getRequestMeta } from '../../utils/requestMeta.js';
import { customerGroupsService } from './customer-groups.service.js';
import {
  customerGroupCreateSchema,
  customerGroupUpdateSchema,
  groupSpecialPricingSchema,
} from './customer-groups.validator.js';

function parseId(raw: unknown): number {
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) {
    throw new AppError('Invalid group ID.', 422, 'INVALID_ID');
  }
  return n;
}

export class CustomerGroupsController {
  async list(_req: Request, res: Response) {
    const groups = await customerGroupsService.listGroups();
    res.json({ success: true, data: { groups } });
  }

  async getDetail(req: Request, res: Response) {
    const id = parseId(req.params.id);
    const data = await customerGroupsService.getGroupDetail(id);
    res.json({ success: true, data });
  }

  async create(req: Request, res: Response) {
    const parsed = customerGroupCreateSchema.parse(req.body);
    const group = await customerGroupsService.createGroup(req.auth!, parsed, getRequestMeta(req));
    res.status(201).json({ success: true, data: { group } });
  }

  async update(req: Request, res: Response) {
    const id = parseId(req.params.id);
    const parsed = customerGroupUpdateSchema.parse(req.body);
    const group = await customerGroupsService.updateGroup(req.auth!, id, parsed, getRequestMeta(req));
    res.json({ success: true, data: { group } });
  }

  async archive(req: Request, res: Response) {
    const id = parseId(req.params.id);
    const group = await customerGroupsService.setArchived(req.auth!, id, true, getRequestMeta(req));
    res.json({ success: true, data: { group } });
  }

  async restore(req: Request, res: Response) {
    const id = parseId(req.params.id);
    const group = await customerGroupsService.setArchived(req.auth!, id, false, getRequestMeta(req));
    res.json({ success: true, data: { group } });
  }

  async createSpecialPricing(req: Request, res: Response) {
    const id = parseId(req.params.id);
    const parsed = groupSpecialPricingSchema.parse(req.body);
    const data = await customerGroupsService.createGroupSpecialPricing(
      req.auth!,
      id,
      parsed,
      getRequestMeta(req),
    );
    res.status(201).json({ success: true, data });
  }
}

export const customerGroupsController = new CustomerGroupsController();
