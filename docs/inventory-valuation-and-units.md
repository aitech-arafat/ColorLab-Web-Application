# ColorLab Printers — Inventory Valuation, Units & Precision (Phase 11)

## Configurable Valuation Policy (`settings.inventory_valuation_method`)
- Defaults honestly to `'unconfigured'` in seed `0012_phase11_inventory_purchase_permissions.sql`.
- Stock valuations report **unconfigured** until an authorized administrator (`inventory.manage`) explicitly configures either:
  - **`weighted_average`**: Recalculates moving average unit cost on inward receipts:
    `new_avg = (old_qty * old_avg + receipt_qty * landed_unit_cost) / (old_qty + receipt_qty)`.
  - **`fifo`**: Creates cost-tracked `inventory_batches` layers and consumes `remaining_qty` chronologically (`created_at ASC, id ASC` inside `FOR UPDATE`), recording layer audit allocations in `stock_movement_cost_layers`.
- All valuation and cost math uses **`decimal.js`** (`DECIMAL(14,4)` quantities, `DECIMAL(12,4)` unit costs, `DECIMAL(14,2)` totals).

## Measurement Units & Dimensional Conversion (`backend/src/modules/inventory/inventory.units.ts`)
- Pre-seeded commercial printing units across 6 dimension categories (`count`, `pack`, `weight`, `volume`, `length`, `area`):
  - `pcs`, `sheet`, `ream` (`500 sheets`), `pkt`, `box`, `roll`, `set`, `kg`/`g` (`1000g`), `ltr`/`ml` (`1000ml`), `m`/`cm`/`mm`/`ft`/`in`, `sqft`/`sqin`/`sqm`.
- Resolution order:
  1. Item-specific rule in `unit_conversions` (`inventory_item_id = item.id`)
  2. Global conversion rule (`inventory_item_id IS NULL`)
  3. Direct `base_multiplier` conversion within identical compatible categories (for non-pack units)
- Cross-dimension conversions without an explicit item/global rule fail with `UNIT_CONVERSION_NOT_DEFINED` (HTTP 422).
- Batch conversions validate against GSM / sheet dimensions safely where item-level pack rules apply.

## Cost Redaction Control
- Monetary fields (`averageUnitCost`, `lastPurchaseCost`, `totalValuation`, `unitCost`, `totalCost`) are redacted to `null` for any caller lacking `inventory.view_costs` / `reports.view_financial`.
