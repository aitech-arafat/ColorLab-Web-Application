import { Router } from 'express';
import multer from 'multer';
import { env } from '../../config/env.js';
import {
  authenticateOptional,
  requireActiveAccount,
  requireAnyPermission,
  requireAuth,
  requirePermission,
} from '../../middleware/auth.js';
import { csrfProtection } from '../../middleware/csrf.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { inventoryController } from './inventory.controller.js';

const uploadMemory = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.INVENTORY_DOC_MAX_BYTES },
});

const VIEW_INVENTORY_PERMS = [
  'inventory.view',
  'inventory.create',
  'inventory.update',
  'inventory.adjust',
  'inventory.transfer',
  'inventory.issue_material',
  'inventory.manage',
] as const;

export const adminInventoryRouter = Router();
adminInventoryRouter.use(authenticateOptional, requireAuth, requireActiveAccount);

adminInventoryRouter.get(
  '/overview',
  requireAnyPermission(...VIEW_INVENTORY_PERMS),
  asyncHandler(inventoryController.getOverview),
);

adminInventoryRouter.patch(
  '/policy',
  csrfProtection,
  requireAnyPermission('inventory.manage', 'inventory.view_costs'),
  asyncHandler(inventoryController.updatePolicy),
);

adminInventoryRouter.get(
  '/categories-units',
  requireAnyPermission(...VIEW_INVENTORY_PERMS, 'purchases.view', 'purchases.create'),
  asyncHandler(inventoryController.listCategoriesAndUnits),
);

adminInventoryRouter.post(
  '/categories',
  csrfProtection,
  requireAnyPermission('inventory.manage', 'inventory.create'),
  asyncHandler(inventoryController.createCategory),
);

adminInventoryRouter.post(
  '/units',
  csrfProtection,
  requireAnyPermission('inventory.manage', 'inventory.create'),
  asyncHandler(inventoryController.createUnit),
);

adminInventoryRouter.post(
  '/unit-conversions',
  csrfProtection,
  requireAnyPermission('inventory.manage', 'inventory.update'),
  asyncHandler(inventoryController.createUnitConversion),
);

adminInventoryRouter.get(
  '/items',
  requireAnyPermission(...VIEW_INVENTORY_PERMS, 'purchases.view', 'purchases.create', 'production.manage_materials'),
  asyncHandler(inventoryController.listItems),
);

adminInventoryRouter.post(
  '/items',
  csrfProtection,
  requireAnyPermission('inventory.create', 'inventory.manage'),
  asyncHandler(inventoryController.createItem),
);

adminInventoryRouter.get(
  '/items/export',
  requireAnyPermission('inventory.import_export', 'inventory.view', 'inventory.manage'),
  asyncHandler(inventoryController.exportItems),
);

adminInventoryRouter.get(
  '/items/import-template',
  requireAnyPermission('inventory.import_export', 'inventory.create', 'inventory.manage'),
  asyncHandler(inventoryController.downloadTemplate),
);

adminInventoryRouter.post(
  '/items/import',
  csrfProtection,
  requireAnyPermission('inventory.import_export', 'inventory.manage'),
  uploadMemory.single('file'),
  asyncHandler(inventoryController.importItems),
);

adminInventoryRouter.get(
  '/items/:id',
  requireAnyPermission(...VIEW_INVENTORY_PERMS),
  asyncHandler(inventoryController.getItemDetail),
);

adminInventoryRouter.patch(
  '/items/:id',
  csrfProtection,
  requireAnyPermission('inventory.update', 'inventory.manage'),
  asyncHandler(inventoryController.updateItem),
);

adminInventoryRouter.post(
  '/items/:id/archive',
  csrfProtection,
  requireAnyPermission('inventory.delete', 'inventory.manage'),
  asyncHandler(inventoryController.archiveItem),
);

adminInventoryRouter.post(
  '/items/:id/restore',
  csrfProtection,
  requireAnyPermission('inventory.delete', 'inventory.manage'),
  asyncHandler(inventoryController.restoreItem),
);

adminInventoryRouter.get(
  '/items/:id/barcode',
  requireAnyPermission(...VIEW_INVENTORY_PERMS),
  asyncHandler(inventoryController.getBarcodeAssets),
);

adminInventoryRouter.get(
  '/opening-stocks',
  requireAnyPermission(...VIEW_INVENTORY_PERMS),
  asyncHandler(inventoryController.listOpeningStocks),
);

adminInventoryRouter.post(
  '/opening-stocks',
  csrfProtection,
  requireAnyPermission('inventory.opening_stock', 'inventory.create', 'inventory.manage'),
  asyncHandler(inventoryController.createOpeningStock),
);

adminInventoryRouter.post(
  '/opening-stocks/:id/approve',
  csrfProtection,
  requireAnyPermission('inventory.approve', 'inventory.manage'),
  asyncHandler(inventoryController.approveOpeningStock),
);

adminInventoryRouter.post(
  '/opening-stocks/:id/reject',
  csrfProtection,
  requireAnyPermission('inventory.approve', 'inventory.manage'),
  asyncHandler(inventoryController.rejectOpeningStock),
);

adminInventoryRouter.get(
  '/movements',
  requireAnyPermission(...VIEW_INVENTORY_PERMS),
  asyncHandler(inventoryController.listMovements),
);

adminInventoryRouter.get(
  '/production-materials',
  requireAnyPermission(...VIEW_INVENTORY_PERMS, 'production.manage_materials'),
  asyncHandler(inventoryController.listProductionMaterialQueue),
);

adminInventoryRouter.post(
  '/reservations',
  csrfProtection,
  requireAnyPermission('inventory.reserve_material', 'inventory.issue_material', 'inventory.manage'),
  asyncHandler(inventoryController.reserveStock),
);

adminInventoryRouter.post(
  '/reservations/:id/release',
  csrfProtection,
  requireAnyPermission('inventory.reserve_material', 'inventory.manage'),
  asyncHandler(inventoryController.releaseReservation),
);

adminInventoryRouter.post(
  '/material-issues',
  csrfProtection,
  requireAnyPermission('inventory.issue_material', 'inventory.manage'),
  asyncHandler(inventoryController.issueMaterials),
);

adminInventoryRouter.post(
  '/material-returns',
  csrfProtection,
  requireAnyPermission('inventory.return_material', 'inventory.issue_material', 'inventory.manage'),
  asyncHandler(inventoryController.returnMaterials),
);

adminInventoryRouter.post(
  '/material-reconcile',
  csrfProtection,
  requireAnyPermission('inventory.issue_material', 'production.manage_materials', 'inventory.manage'),
  asyncHandler(inventoryController.reconcileConsumption),
);

adminInventoryRouter.post(
  '/finished-goods-receipts',
  csrfProtection,
  requireAnyPermission('inventory.issue_material', 'production.complete', 'inventory.manage'),
  asyncHandler(inventoryController.receiveFinishedGoods),
);

adminInventoryRouter.get(
  '/transfers',
  requireAnyPermission(...VIEW_INVENTORY_PERMS),
  asyncHandler(inventoryController.listTransfers),
);

adminInventoryRouter.post(
  '/transfers',
  csrfProtection,
  requireAnyPermission('inventory.transfer', 'inventory.manage'),
  asyncHandler(inventoryController.createTransfer),
);

adminInventoryRouter.post(
  '/transfers/:id/dispatch',
  csrfProtection,
  requireAnyPermission('inventory.transfer', 'inventory.approve', 'inventory.manage'),
  asyncHandler(inventoryController.dispatchTransfer),
);

adminInventoryRouter.post(
  '/transfers/:id/receive',
  csrfProtection,
  requireAnyPermission('inventory.transfer', 'inventory.manage'),
  asyncHandler(inventoryController.receiveTransfer),
);

adminInventoryRouter.get(
  '/adjustments',
  requireAnyPermission(...VIEW_INVENTORY_PERMS),
  asyncHandler(inventoryController.listAdjustments),
);

adminInventoryRouter.post(
  '/adjustments',
  csrfProtection,
  requireAnyPermission('inventory.adjust', 'inventory.manage'),
  asyncHandler(inventoryController.createAdjustment),
);

adminInventoryRouter.post(
  '/adjustments/:id/approve',
  csrfProtection,
  requireAnyPermission('inventory.approve', 'inventory.manage'),
  asyncHandler(inventoryController.approveAdjustment),
);

adminInventoryRouter.post(
  '/adjustments/:id/reject',
  csrfProtection,
  requireAnyPermission('inventory.approve', 'inventory.manage'),
  asyncHandler(inventoryController.rejectAdjustment),
);

adminInventoryRouter.get(
  '/stock-counts',
  requireAnyPermission(...VIEW_INVENTORY_PERMS),
  asyncHandler(inventoryController.listStockCounts),
);

adminInventoryRouter.post(
  '/stock-counts',
  csrfProtection,
  requireAnyPermission('inventory.stock_count', 'inventory.adjust', 'inventory.manage'),
  asyncHandler(inventoryController.createStockCount),
);

adminInventoryRouter.post(
  '/stock-counts/:id/submit',
  csrfProtection,
  requireAnyPermission('inventory.stock_count', 'inventory.adjust', 'inventory.manage'),
  asyncHandler(inventoryController.submitStockCount),
);

adminInventoryRouter.post(
  '/stock-counts/:id/approve',
  csrfProtection,
  requirePermission('inventory.approve'),
  asyncHandler(inventoryController.approveStockCount),
);

adminInventoryRouter.get(
  '/quarantine',
  requireAnyPermission(...VIEW_INVENTORY_PERMS, 'purchases.inspect_grn'),
  asyncHandler(inventoryController.listQuarantine),
);

adminInventoryRouter.post(
  '/quarantine/:id/resolve',
  csrfProtection,
  requireAnyPermission('inventory.approve', 'inventory.manage', 'purchases.inspect_grn'),
  asyncHandler(inventoryController.resolveQuarantine),
);

adminInventoryRouter.post(
  '/documents',
  csrfProtection,
  requireAnyPermission(...VIEW_INVENTORY_PERMS, 'suppliers.update', 'purchases.create'),
  uploadMemory.single('file'),
  asyncHandler(inventoryController.uploadDocument),
);

adminInventoryRouter.get(
  '/documents/:uuid/download',
  requireAnyPermission(...VIEW_INVENTORY_PERMS, 'suppliers.view', 'purchases.view'),
  asyncHandler(inventoryController.downloadDocument),
);

adminInventoryRouter.get(
  '/reports',
  requireAnyPermission('inventory.view_reports', 'inventory.view', 'inventory.manage'),
  asyncHandler(inventoryController.getReports),
);

adminInventoryRouter.get(
  '/reports/print-summary',
  requireAnyPermission('inventory.view_reports', 'inventory.view', 'inventory.manage'),
  asyncHandler(inventoryController.getPrintableSummary),
);
