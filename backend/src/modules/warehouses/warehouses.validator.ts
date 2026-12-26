import { z } from 'zod';
import { WAREHOUSE_TYPES } from '../inventory/inventory.types.js';

export const idParamSchema = z.object({ id: z.coerce.number().int().positive() });

export const createWarehouseSchema = z.object({
  code: z.string().trim().min(2).max(32),
  name: z.string().trim().min(2).max(120),
  warehouseType: z.enum(WAREHOUSE_TYPES).default('main_store'),
  responsibleUserId: z.coerce.number().int().positive().nullable().optional(),
  location: z.string().trim().max(255).nullable().optional(),
  phone: z.string().trim().max(30).nullable().optional(),
  email: z.string().trim().email().max(191).nullable().optional(),
  address: z.string().trim().max(500).nullable().optional(),
  storageInstructions: z.string().trim().max(2000).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
  isDefault: z.boolean().default(false),
  isActive: z.boolean().default(true),
});

export const updateWarehouseSchema = createWarehouseSchema.partial();

export const createLocationSchema = z.object({
  warehouseId: z.coerce.number().int().positive(),
  locationCode: z.string().trim().min(1).max(48),
  zoneName: z.string().trim().max(100).nullable().optional(),
  rackCode: z.string().trim().max(48).nullable().optional(),
  shelfCode: z.string().trim().max(48).nullable().optional(),
  binCode: z.string().trim().max(48).nullable().optional(),
  storageRestriction: z.string().trim().max(255).nullable().optional(),
  notes: z.string().trim().max(255).nullable().optional(),
  isActive: z.boolean().default(true),
});

export const upsertStaffAssignmentSchema = z.object({
  userId: z.coerce.number().int().positive(),
  warehouseId: z.coerce.number().int().positive(),
  canView: z.boolean().default(true),
  canTransact: z.boolean().default(true),
  canApprove: z.boolean().default(false),
});
