import { Router } from 'express';
import {
  authenticateOptional,
  requireActiveAccount,
  requireAnyPermission,
  requireAuth,
} from '../../middleware/auth.js';
import { csrfProtection } from '../../middleware/csrf.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { warehousesController } from './warehouses.controller.js';

const VIEW_WAREHOUSE_PERMS = [
  'inventory.view',
  'inventory.manage_warehouses',
  'inventory.transfer',
  'inventory.manage',
  'purchases.view',
  'purchases.receive_grn',
] as const;

export const adminWarehousesRouter = Router();
adminWarehousesRouter.use(authenticateOptional, requireAuth, requireActiveAccount);

adminWarehousesRouter.get(
  '/',
  requireAnyPermission(...VIEW_WAREHOUSE_PERMS),
  asyncHandler(warehousesController.list),
);

adminWarehousesRouter.post(
  '/',
  csrfProtection,
  requireAnyPermission('inventory.manage_warehouses', 'inventory.manage'),
  asyncHandler(warehousesController.create),
);

adminWarehousesRouter.get(
  '/staff-assignments',
  requireAnyPermission('inventory.manage_warehouses', 'inventory.manage'),
  asyncHandler(warehousesController.listStaffAssignments),
);

adminWarehousesRouter.post(
  '/staff-assignments',
  csrfProtection,
  requireAnyPermission('inventory.manage_warehouses', 'inventory.manage'),
  asyncHandler(warehousesController.upsertStaffAssignment),
);

adminWarehousesRouter.delete(
  '/staff-assignments/:id',
  csrfProtection,
  requireAnyPermission('inventory.manage_warehouses', 'inventory.manage'),
  asyncHandler(warehousesController.removeStaffAssignment),
);

adminWarehousesRouter.post(
  '/locations',
  csrfProtection,
  requireAnyPermission('inventory.manage_warehouses', 'inventory.manage'),
  asyncHandler(warehousesController.createLocation),
);

adminWarehousesRouter.get(
  '/:id',
  requireAnyPermission(...VIEW_WAREHOUSE_PERMS),
  asyncHandler(warehousesController.getDetail),
);

adminWarehousesRouter.patch(
  '/:id',
  csrfProtection,
  requireAnyPermission('inventory.manage_warehouses', 'inventory.manage'),
  asyncHandler(warehousesController.update),
);
