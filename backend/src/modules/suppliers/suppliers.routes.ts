import { Router } from 'express';
import multer from 'multer';
import { env } from '../../config/env.js';
import {
  authenticateOptional,
  requireActiveAccount,
  requireAnyPermission,
  requireAuth,
} from '../../middleware/auth.js';
import { csrfProtection } from '../../middleware/csrf.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { suppliersController } from './suppliers.controller.js';

const uploadMemory = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.INVENTORY_DOC_MAX_BYTES },
});

const VIEW_SUPPLIER_PERMS = [
  'suppliers.view',
  'suppliers.create',
  'suppliers.update',
  'suppliers.manage',
  'purchases.view',
  'purchases.create',
] as const;

export const adminSuppliersRouter = Router();
adminSuppliersRouter.use(authenticateOptional, requireAuth, requireActiveAccount);

adminSuppliersRouter.get(
  '/classifications',
  requireAnyPermission(...VIEW_SUPPLIER_PERMS),
  asyncHandler(suppliersController.listClassifications),
);

adminSuppliersRouter.get(
  '/export',
  requireAnyPermission('suppliers.view', 'suppliers.manage', 'inventory.import_export'),
  asyncHandler(suppliersController.exportSuppliers),
);

adminSuppliersRouter.post(
  '/import',
  csrfProtection,
  requireAnyPermission('suppliers.create', 'suppliers.manage', 'inventory.import_export'),
  uploadMemory.single('file'),
  asyncHandler(suppliersController.importSuppliers),
);

adminSuppliersRouter.get(
  '/',
  requireAnyPermission(...VIEW_SUPPLIER_PERMS),
  asyncHandler(suppliersController.list),
);

adminSuppliersRouter.post(
  '/',
  csrfProtection,
  requireAnyPermission('suppliers.create', 'suppliers.manage'),
  asyncHandler(suppliersController.create),
);

adminSuppliersRouter.get(
  '/:id',
  requireAnyPermission(...VIEW_SUPPLIER_PERMS),
  asyncHandler(suppliersController.getDetail),
);

adminSuppliersRouter.patch(
  '/:id',
  csrfProtection,
  requireAnyPermission('suppliers.update', 'suppliers.manage'),
  asyncHandler(suppliersController.update),
);

adminSuppliersRouter.post(
  '/:id/archive',
  csrfProtection,
  requireAnyPermission('suppliers.delete', 'suppliers.manage'),
  asyncHandler(suppliersController.archive),
);

adminSuppliersRouter.post(
  '/:id/restore',
  csrfProtection,
  requireAnyPermission('suppliers.delete', 'suppliers.manage'),
  asyncHandler(suppliersController.restore),
);

adminSuppliersRouter.post(
  '/:id/contacts',
  csrfProtection,
  requireAnyPermission('suppliers.update', 'suppliers.manage'),
  asyncHandler(suppliersController.addContact),
);

adminSuppliersRouter.post(
  '/:id/addresses',
  csrfProtection,
  requireAnyPermission('suppliers.update', 'suppliers.manage'),
  asyncHandler(suppliersController.addAddress),
);

adminSuppliersRouter.post(
  '/:id/notes',
  csrfProtection,
  requireAnyPermission('suppliers.update', 'suppliers.manage'),
  asyncHandler(suppliersController.addNote),
);

adminSuppliersRouter.post(
  '/:id/items',
  csrfProtection,
  requireAnyPermission('suppliers.update', 'suppliers.manage'),
  asyncHandler(suppliersController.upsertItem),
);
