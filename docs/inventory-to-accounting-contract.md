# Inventory-to-Accounting Integration Contract (Phase 11 → Phase 12 Boundary)

This contract defines the immutable data boundary between **Phase 11 Inventory & Warehouse Management** and **Phase 12 Accounting, General Ledger & Payments** for ColorLab Printers. Phase 11 records operational valuation ledgers, cost layers, stock adjustments, and wastage valuations without implementing Phase 12 General Ledger journals or chart-of-accounts postings.

## 1. Boundary Principle

- Phase 11 computes, persists, and exposes stock valuation events strictly from real transactions (`goods_receipts`, `stock_movements`, `stock_adjustments`, `material_issues`, `material_returns`, `wastage_records`, `purchase_returns`).
- Phase 11 **never** generates synthetic opening balances, synthetic journals, or fake financial postings.
- Until an administrator configures `inventory_valuation_method` in `settings` (`weighted_average` or `fifo`), the default state remains `'unconfigured'`, and costing queries explicitly surface unconfigured valuation status rather than inventing costing assumptions.

## 2. Inventory Valuation & Cost Ledger Tables Owned by Phase 11

| Table | Purpose | Key Accounting Handshake Fields |
|---|---|---|
| `inventory_cost_layers` | FIFO receipt layers and remaining-quantity consumption tracking (`received_unit_cost`, `remaining_qty`, `received_at`) | `warehouse_id`, `inventory_item_id`, `batch_id`, `source_type`, `source_id`, `original_qty`, `remaining_qty`, `received_unit_cost`, `landed_unit_cost` |
| `stock_balances` / `inventory_location_balances` | Real-time warehouse and bin/batch balances with moving average unit cost snapshots | `warehouse_id`, `inventory_item_id`, `on_hand_qty`, `reserved_qty`, `average_unit_cost` |
| `stock_movements` | Unified operational stock movement ledger (`purchase_in`, `production_consumption`, `wastage`, `stock_adjustment`, `return`, `transfer`) | `movement_type`, `quantity`, `unit_cost`, `total_cost`, `reference_type`, `reference_id` |
| `stock_adjustments` | Reconciled cycle-count, damage, expiry, and write-off adjustments | `adjustment_reason`, `total_cost_impact`, `approved_by`, `approved_at` |
| `stock_transfers` / `stock_transfer_items` | Inter-warehouse stock transfer headers & lines (unit cost preserved across locations) | `from_warehouse_id`, `to_warehouse_id`, `quantity`, `unit_cost` |

## 3. Operational Events Exposed for Phase 12 Journal Mapping

Phase 12 Accounting will subscribe to / reconcile against the following committed Phase 11 events:

1. **Goods Receipt Posted (`purchase_in`)**
   - Increases Inventory Asset at landed cost (`unit_price + allocated_freight + allocated_other_charges`, recorded in `landed_cost_records`).
   - Credited clearing account in Phase 12: **GRNI / Accrued Purchases** until Supplier Invoice 3-way match completes.
2. **Production Material Issue & Consumption (`production_consumption`)**
   - Transfers valued inventory from Raw Materials / Paper / Ink Asset to **Work-In-Progress (WIP)** per `production_job_id` via `material_issues` and `material_issue_items`.
3. **Production Wastage (`wastage`)**
   - Transfers excess or scrap material cost from Inventory/WIP to **Production Wastage / Spoilage Expense** (`wastage_records`).
4. **Approved Stock Adjustment (`stock_adjustment`)**
   - Positive adjustment credits Inventory Gain / Variance; negative adjustment debits Inventory Shrinkage / Write-off (`stock_adjustments`).
5. **Purchase Return Shipped (`return`)**
   - Reduces Inventory Asset at original receipt/layer cost and posts debit memo claim against supplier payable (`purchase_returns`).
6. **Inter-Warehouse Transfer (`transfer`)**
   - Zero net balance-sheet impact across warehouses; optional site-level sub-ledger reclassification by `warehouse_id`.

## 4. Cost Visibility & Redaction Rule

- All cost fields (`unit_cost`, `total_cost`, `average_unit_cost`, `last_purchase_cost`, `valuation_total`, `landed_unit_cost`) are strictly redacted (`null`) unless the authenticated user holds `inventory.view_costs`, `purchases.view_costs`, or `reports.view_financial`.
- Phase 12 GL integration endpoints must execute under privileged accounting/finance service contexts and never expose redacted warehouse costs to non-financial roles.
