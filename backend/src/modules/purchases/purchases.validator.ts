import { z } from 'zod';

export const idParamSchema = z.object({ id: z.coerce.number().int().positive() });

export const createRequisitionSchema = z.object({
  warehouseId: z.coerce.number().int().positive(),
  productionJobId: z.coerce.number().int().positive().nullable().optional(),
  priority: z.enum(['normal', 'high', 'urgent']).default('normal'),
  neededByDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  submitImmediately: z.boolean().default(true),
  notes: z.string().trim().max(500).nullable().optional(),
  items: z
    .array(
      z.object({
        inventoryItemId: z.coerce.number().int().positive(),
        preferredSupplierId: z.coerce.number().int().positive().nullable().optional(),
        requestedQty: z.coerce.number().positive(),
        unitId: z.coerce.number().int().positive(),
        estimatedUnitPrice: z.coerce.number().min(0).nullable().optional(),
        notes: z.string().trim().max(255).nullable().optional(),
      }),
    )
    .min(1)
    .max(100),
});

export const createQuotationSchema = z.object({
  supplierId: z.coerce.number().int().positive(),
  purchaseRequisitionId: z.coerce.number().int().positive().nullable().optional(),
  supplierQuoteRef: z.string().trim().max(100).nullable().optional(),
  quoteDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  validUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  currencyCode: z.string().trim().max(12).default('BDT'),
  discountAmount: z.coerce.number().min(0).default(0),
  freightAmount: z.coerce.number().min(0).default(0),
  leadTimeDays: z.coerce.number().int().min(0).max(365).nullable().optional(),
  paymentTerms: z.string().trim().max(120).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
  items: z
    .array(
      z.object({
        inventoryItemId: z.coerce.number().int().positive(),
        unitId: z.coerce.number().int().positive(),
        quantity: z.coerce.number().positive(),
        unitPrice: z.coerce.number().min(0),
        taxRatePercent: z.coerce.number().min(0).max(100).default(0),
        leadTimeDays: z.coerce.number().int().min(0).max(365).nullable().optional(),
        notes: z.string().trim().max(255).nullable().optional(),
      }),
    )
    .min(1)
    .max(100),
});

export const createPoSchema = z.object({
  supplierId: z.coerce.number().int().positive(),
  warehouseId: z.coerce.number().int().positive(),
  requisitionId: z.coerce.number().int().positive().nullable().optional(),
  supplierQuotationId: z.coerce.number().int().positive().nullable().optional(),
  productionJobId: z.coerce.number().int().positive().nullable().optional(),
  productionTaskId: z.coerce.number().int().positive().nullable().optional(),
  isOutsourcedService: z.boolean().default(false),
  orderDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  expectedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  discountAmount: z.coerce.number().min(0).default(0),
  freightAmount: z.coerce.number().min(0).default(0),
  otherExpenses: z.coerce.number().min(0).default(0),
  paymentTerms: z.string().trim().max(120).nullable().optional(),
  deliveryTerms: z.string().trim().max(255).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
  submitForApproval: z.boolean().default(true),
  items: z
    .array(
      z.object({
        itemType: z
          .enum(['inventory_item', 'non_stock_service', 'outsourced_production'])
          .default('inventory_item'),
        inventoryItemId: z.coerce.number().int().positive().nullable().optional(),
        descriptionSnapshot: z.string().trim().max(255).nullable().optional(),
        purchaseUnitId: z.coerce.number().int().positive().nullable().optional(),
        orderedQuantity: z.coerce.number().positive(),
        unitPrice: z.coerce.number().min(0),
        discountAmount: z.coerce.number().min(0).default(0),
        taxRatePercent: z.coerce.number().min(0).max(100).default(0),
        productionJobId: z.coerce.number().int().positive().nullable().optional(),
        productionTaskId: z.coerce.number().int().positive().nullable().optional(),
      }),
    )
    .min(1)
    .max(100),
});

export const createGrnSchema = z.object({
  purchaseOrderId: z.coerce.number().int().positive(),
  warehouseId: z.coerce.number().int().positive(),
  supplierDeliveryRef: z.string().trim().max(120).nullable().optional(),
  overReceiptReason: z.string().trim().max(500).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
  landedCosts: z
    .array(
      z.object({
        costType: z
          .enum(['freight', 'customs', 'loading_unloading', 'transport', 'packing', 'other'])
          .default('freight'),
        allocationMethod: z.enum(['by_value', 'by_quantity']).default('by_value'),
        amount: z.coerce.number().positive(),
        notes: z.string().trim().max(500).nullable().optional(),
      }),
    )
    .optional(),
  lines: z
    .array(
      z.object({
        purchaseOrderItemId: z.coerce.number().int().positive(),
        locationId: z.coerce.number().int().positive().nullable().optional(),
        batchNumber: z.string().trim().max(80).nullable().optional(),
        expiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
        receivedQty: z.coerce.number().positive(),
        acceptedQty: z.coerce.number().min(0),
        rejectedQty: z.coerce.number().min(0).default(0),
        quarantinedQty: z.coerce.number().min(0).default(0),
        gsmVerified: z.boolean().nullable().optional(),
        dimensionVerified: z.boolean().nullable().optional(),
        moistureVisualOk: z.boolean().nullable().optional(),
        inspectionNotes: z.string().trim().max(500).nullable().optional(),
      }),
    )
    .min(1)
    .max(100),
});

export const createSupplierInvoiceSchema = z.object({
  invoiceNumber: z.string().trim().min(2).max(64),
  purchaseOrderId: z.coerce.number().int().positive(),
  goodsReceiptId: z.coerce.number().int().positive().nullable().optional(),
  invoiceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  discountAmount: z.coerce.number().min(0).default(0),
  freightAmount: z.coerce.number().min(0).default(0),
  allowManualOverride: z.boolean().default(false),
  notes: z.string().trim().max(500).nullable().optional(),
  items: z
    .array(
      z.object({
        purchaseOrderItemId: z.coerce.number().int().positive().nullable().optional(),
        goodsReceiptItemId: z.coerce.number().int().positive().nullable().optional(),
        inventoryItemId: z.coerce.number().int().positive().nullable().optional(),
        description: z.string().trim().min(1).max(255),
        billedQuantity: z.coerce.number().positive(),
        unitPrice: z.coerce.number().min(0),
        taxAmount: z.coerce.number().min(0).default(0),
      }),
    )
    .min(1),
});

export const createPurchaseReturnSchema = z.object({
  purchaseOrderId: z.coerce.number().int().positive(),
  goodsReceiptId: z.coerce.number().int().positive().nullable().optional(),
  warehouseId: z.coerce.number().int().positive(),
  reason: z.string().trim().min(3).max(500),
  items: z
    .array(
      z.object({
        goodsReceiptItemId: z.coerce.number().int().positive().nullable().optional(),
        inventoryItemId: z.coerce.number().int().positive(),
        batchId: z.coerce.number().int().positive().nullable().optional(),
        locationId: z.coerce.number().int().positive().nullable().optional(),
        quantityReturned: z.coerce.number().positive(),
        disposition: z
          .enum(['return_from_usable', 'return_from_quarantine'])
          .default('return_from_usable'),
      }),
    )
    .min(1),
});

export const createPurchaseAdjustmentSchema = z.object({
  purchaseOrderId: z.coerce.number().int().positive(),
  supplierInvoiceId: z.coerce.number().int().positive().nullable().optional(),
  adjustmentType: z
    .enum(['credit_note_claim', 'price_correction', 'rebate', 'freight_claim', 'other'])
    .default('price_correction'),
  adjustmentAmount: z.coerce.number(),
  reason: z.string().trim().min(3).max(500),
});
