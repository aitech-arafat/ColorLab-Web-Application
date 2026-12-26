export const CANONICAL_STOCK_MOVEMENT_TYPES = [
  'purchase_in',
  'production_consumption',
  'wastage',
  'stock_adjustment',
  'return',
  'transfer',
] as const;

export type CanonicalStockMovementType = (typeof CANONICAL_STOCK_MOVEMENT_TYPES)[number];

export const ITEM_CLASSIFICATIONS = [
  'raw_material',
  'consumable',
  'packaging_material',
  'spare_part',
  'wip',
  'finished_goods',
  'non_stock_service',
  'outsourced_service',
] as const;

export type ItemClassification = (typeof ITEM_CLASSIFICATIONS)[number];

export const VALUATION_METHODS = [
  'inherit',
  'weighted_average',
  'fifo',
  'unconfigured',
] as const;

export type InventoryValuationMethod = (typeof VALUATION_METHODS)[number];

export const UNIT_DIMENSION_CATEGORIES = [
  'count',
  'weight',
  'volume',
  'length',
  'area',
  'pack',
] as const;

export type UnitDimensionCategory = (typeof UNIT_DIMENSION_CATEGORIES)[number];

export const WAREHOUSE_TYPES = [
  'main_store',
  'paper_store',
  'ink_chemical_store',
  'quarantine',
  'finished_goods',
  'external_subcontract',
  'other',
] as const;

export type WarehouseType = (typeof WAREHOUSE_TYPES)[number];

export interface MeasurementUnitDef {
  id: number;
  unitCode: string;
  nameEn: string;
  nameBn: string;
  symbol: string;
  dimensionCategory: UnitDimensionCategory;
  baseReferenceUnitCode: string | null;
  baseMultiplier: number;
}

export interface UnitConversionDef {
  fromUnitCode: string;
  toUnitCode: string;
  conversionFactor: number;
  isBidirectional: boolean;
}

export interface StockBalanceSnapshot {
  inventoryItemId: number;
  warehouseId: number;
  onHand: number;
  reserved: number;
  quarantined: number;
  damaged: number;
  inTransit: number;
}

export interface CostLayerInput {
  id: number;
  remainingQty: number;
  unitCost: number;
  receivedAt: string;
  batchId?: number | null;
}

export interface BarcodeLabelPayload {
  sku: string;
  itemCode: string;
  nameEn: string;
  nameBn?: string | null;
  barcodeValue: string;
  qrValue: string;
  gsm?: number | null;
  dimensionsText?: string | null;
  warehouseCode?: string | null;
  locationCode?: string | null;
  batchNumber?: string | null;
}
