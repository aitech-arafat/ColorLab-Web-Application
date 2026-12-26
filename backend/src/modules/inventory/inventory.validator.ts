import { z } from 'zod';
import {
  ITEM_CLASSIFICATIONS,
  VALUATION_METHODS,
} from './inventory.types.js';

export const idParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const uuidParamSchema = z.object({
  uuid: z.string().uuid(),
});

export const listItemsQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  classification: z.enum(ITEM_CLASSIFICATIONS).optional(),
  warehouseId: z.coerce.number().int().positive().optional(),
  stockStatus: z.enum(['all', 'low_stock', 'out_of_stock', 'healthy']).optional().default('all'),
  includeArchived: z
    .string()
    .optional()
    .transform((v) => v === 'true' || v === '1'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

export const createItemSchema = z.object({
  sku: z.string().trim().min(2).max(64),
  inventoryCategoryId: z.coerce.number().int().positive(),
  unitId: z.coerce.number().int().positive(),
  purchaseUnitId: z.coerce.number().int().positive().nullable().optional(),
  issueUnitId: z.coerce.number().int().positive().nullable().optional(),
  itemClassification: z.enum(ITEM_CLASSIFICATIONS).default('raw_material'),
  materialSubtype: z.string().trim().max(64).nullable().optional(),
  nameEn: z.string().trim().min(2).max(180),
  nameBn: z.string().trim().min(1).max(180),
  descriptionEn: z.string().trim().max(2000).nullable().optional(),
  descriptionBn: z.string().trim().max(2000).nullable().optional(),
  brand: z.string().trim().max(120).nullable().optional(),
  manufacturer: z.string().trim().max(120).nullable().optional(),
  barcode: z.string().trim().max(80).nullable().optional(),
  preferredWarehouseId: z.coerce.number().int().positive().nullable().optional(),
  preferredSupplierId: z.coerce.number().int().positive().nullable().optional(),
  leadTimeDays: z.coerce.number().int().min(0).max(365).nullable().optional(),
  reorderLevel: z.coerce.number().min(0).default(0),
  minStockLevel: z.coerce.number().min(0).default(0),
  maxStockLevel: z.coerce.number().min(0).nullable().optional(),
  reorderQuantity: z.coerce.number().min(0).default(0),
  safetyStock: z.coerce.number().min(0).default(0),
  trackBatches: z.boolean().default(false),
  trackExpiry: z.boolean().default(false),
  requiresQc: z.boolean().default(false),
  valuationMethod: z.enum(VALUATION_METHODS).default('inherit'),
  paperTypeId: z.coerce.number().int().positive().nullable().optional(),
  gsm: z.coerce.number().int().min(10).max(2000).nullable().optional(),
  sheetWidth: z.coerce.number().positive().nullable().optional(),
  sheetHeight: z.coerce.number().positive().nullable().optional(),
  dimensionUnit: z.string().trim().max(16).nullable().optional(),
  dimensionsText: z.string().trim().max(80).nullable().optional(),
  sheetSizeLabel: z.string().trim().max(80).nullable().optional(),
  finishType: z.string().trim().max(80).nullable().optional(),
  paperColor: z.string().trim().max(64).nullable().optional(),
  grainDirection: z.enum(['long_grain', 'short_grain', 'not_applicable']).default('not_applicable'),
  sheetsPerReam: z.coerce.number().int().positive().max(10000).nullable().optional(),
  sheetsPerPack: z.coerce.number().int().positive().max(10000).nullable().optional(),
  rollWidth: z.coerce.number().positive().nullable().optional(),
  rollLength: z.coerce.number().positive().nullable().optional(),
  compatibleTechnology: z.string().trim().max(64).nullable().optional(),
  compatibleMachineId: z.coerce.number().int().positive().nullable().optional(),
  densityGPerMl: z.coerce.number().positive().nullable().optional(),
  packageSizeText: z.string().trim().max(80).nullable().optional(),
  internalNotes: z.string().trim().max(2000).nullable().optional(),
  isActive: z.boolean().default(true),
});

export const updateItemSchema = createItemSchema.partial();

export const createCategorySchema = z.object({
  code: z.string().trim().min(2).max(48),
  parentId: z.coerce.number().int().positive().nullable().optional(),
  nameEn: z.string().trim().min(2).max(120),
  nameBn: z.string().trim().min(1).max(120),
  descriptionEn: z.string().trim().max(500).nullable().optional(),
  descriptionBn: z.string().trim().max(500).nullable().optional(),
  sortOrder: z.coerce.number().int().default(0),
  isActive: z.boolean().default(true),
});

export const createUnitSchema = z.object({
  unitCode: z.string().trim().min(1).max(24),
  nameEn: z.string().trim().min(1).max(64),
  nameBn: z.string().trim().min(1).max(64),
  symbol: z.string().trim().min(1).max(16),
  dimensionCategory: z.enum(['count', 'weight', 'volume', 'length', 'area', 'pack']).default('count'),
  baseReferenceUnitCode: z.string().trim().max(24).nullable().optional(),
  baseMultiplier: z.coerce.number().positive().default(1),
});

export const createUnitConversionSchema = z.object({
  inventoryItemId: z.coerce.number().int().positive().nullable().optional(),
  fromUnitId: z.coerce.number().int().positive(),
  toUnitId: z.coerce.number().int().positive(),
  conversionFactor: z.coerce.number().positive(),
  isBidirectional: z.boolean().default(true),
  notes: z.string().trim().max(255).nullable().optional(),
});

export const createOpeningStockSchema = z.object({
  warehouseId: z.coerce.number().int().positive(),
  locationId: z.coerce.number().int().positive().nullable().optional(),
  entryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  notes: z.string().trim().max(500).nullable().optional(),
  submitImmediately: z.boolean().default(true),
  items: z
    .array(
      z.object({
        inventoryItemId: z.coerce.number().int().positive(),
        batchNumber: z.string().trim().max(80).nullable().optional(),
        expiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
        quantity: z.coerce.number().positive(),
        unitId: z.coerce.number().int().positive(),
        unitCost: z.coerce.number().min(0),
        notes: z.string().trim().max(255).nullable().optional(),
      }),
    )
    .min(1)
    .max(200),
});

export const reserveStockSchema = z.object({
  inventoryItemId: z.coerce.number().int().positive(),
  warehouseId: z.coerce.number().int().positive(),
  locationId: z.coerce.number().int().positive().nullable().optional(),
  batchId: z.coerce.number().int().positive().nullable().optional(),
  jobCardId: z.coerce.number().int().positive(),
  materialRequirementId: z.coerce.number().int().positive().nullable().optional(),
  quantity: z.coerce.number().positive(),
  expiresAt: z.string().nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

export const issueMaterialsSchema = z.object({
  jobCardId: z.coerce.number().int().positive(),
  warehouseId: z.coerce.number().int().positive(),
  issuedToUserId: z.coerce.number().int().positive().nullable().optional(),
  idempotencyKey: z.string().trim().min(4).max(128).optional(),
  notes: z.string().trim().max(500).nullable().optional(),
  lines: z
    .array(
      z.object({
        materialRequirementId: z.coerce.number().int().positive().nullable().optional(),
        inventoryItemId: z.coerce.number().int().positive(),
        batchId: z.coerce.number().int().positive().nullable().optional(),
        locationId: z.coerce.number().int().positive().nullable().optional(),
        reservationId: z.coerce.number().int().positive().nullable().optional(),
        quantity: z.coerce.number().positive(),
        unitId: z.coerce.number().int().positive().optional(),
      }),
    )
    .min(1)
    .max(50),
});

export const returnMaterialsSchema = z.object({
  jobCardId: z.coerce.number().int().positive(),
  materialIssueId: z.coerce.number().int().positive().nullable().optional(),
  warehouseId: z.coerce.number().int().positive(),
  conditionStatus: z.enum(['usable', 'damaged', 'quarantined']).default('usable'),
  notes: z.string().trim().max(500).nullable().optional(),
  lines: z
    .array(
      z.object({
        materialIssueItemId: z.coerce.number().int().positive().nullable().optional(),
        materialRequirementId: z.coerce.number().int().positive().nullable().optional(),
        inventoryItemId: z.coerce.number().int().positive(),
        batchId: z.coerce.number().int().positive().nullable().optional(),
        locationId: z.coerce.number().int().positive().nullable().optional(),
        quantity: z.coerce.number().positive(),
        unitId: z.coerce.number().int().positive().optional(),
      }),
    )
    .min(1)
    .max(50),
});

export const confirmConsumptionSchema = z.object({
  jobCardId: z.coerce.number().int().positive(),
  materialRequirementId: z.coerce.number().int().positive(),
  consumedQuantity: z.coerce.number().min(0),
  wastedQuantity: z.coerce.number().min(0).default(0),
  notes: z.string().trim().max(500).nullable().optional(),
});

export const createTransferSchema = z.object({
  sourceWarehouseId: z.coerce.number().int().positive(),
  destinationWarehouseId: z.coerce.number().int().positive(),
  notes: z.string().trim().max(500).nullable().optional(),
  lines: z
    .array(
      z.object({
        inventoryItemId: z.coerce.number().int().positive(),
        sourceLocationId: z.coerce.number().int().positive().nullable().optional(),
        destinationLocationId: z.coerce.number().int().positive().nullable().optional(),
        batchId: z.coerce.number().int().positive().nullable().optional(),
        requestedQty: z.coerce.number().positive(),
        unitId: z.coerce.number().int().positive().optional(),
      }),
    )
    .min(1)
    .max(100),
});

export const receiveTransferSchema = z.object({
  notes: z.string().trim().max(500).nullable().optional(),
  lines: z
    .array(
      z.object({
        transferItemId: z.coerce.number().int().positive(),
        receivedQty: z.coerce.number().min(0),
        destinationLocationId: z.coerce.number().int().positive().nullable().optional(),
      }),
    )
    .min(1),
});

export const createAdjustmentSchema = z.object({
  inventoryItemId: z.coerce.number().int().positive(),
  warehouseId: z.coerce.number().int().positive(),
  locationId: z.coerce.number().int().positive().nullable().optional(),
  batchId: z.coerce.number().int().positive().nullable().optional(),
  adjustmentType: z
    .enum(['positive', 'negative', 'damage', 'expiry_writeoff', 'conversion_fix'])
    .default('negative'),
  quantityAdjusted: z.coerce.number().positive(),
  reason: z.string().trim().min(3).max(500),
});

export const createStockCountSchema = z.object({
  warehouseId: z.coerce.number().int().positive(),
  countType: z.enum(['full', 'cycle', 'category', 'spot']).default('cycle'),
  blindCount: z.boolean().default(true),
  notes: z.string().trim().max(500).nullable().optional(),
  itemIds: z.array(z.coerce.number().int().positive()).max(500).optional(),
});

export const submitStockCountSchema = z.object({
  items: z
    .array(
      z.object({
        countItemId: z.coerce.number().int().positive(),
        countedQuantity: z.coerce.number().min(0),
        notes: z.string().trim().max(255).nullable().optional(),
      }),
    )
    .min(1),
});

export const resolveQuarantineSchema = z.object({
  action: z.enum(['release_to_usable', 'dispose_wastage', 'prepare_supplier_return']),
  quantity: z.coerce.number().positive(),
  dispositionNotes: z.string().trim().min(3).max(500),
});

export const updateValuationPolicySchema = z.object({
  valuationMethod: z.enum(['weighted_average', 'fifo']),
  allowNegativeStock: z.boolean().optional(),
  grnOverReceiptTolerancePercent: z.coerce.number().min(0).max(100).optional(),
});

export const receiveFinishedGoodsSchema = z.object({
  productionJobId: z.coerce.number().int().positive(),
  jobCardId: z.coerce.number().int().positive(),
  warehouseId: z.coerce.number().int().positive(),
  locationId: z.coerce.number().int().positive().nullable().optional(),
  inventoryItemId: z.coerce.number().int().positive().nullable().optional(),
  quantityReceived: z.coerce.number().positive(),
  notes: z.string().trim().max(500).nullable().optional(),
});
