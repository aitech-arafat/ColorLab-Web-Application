# ColorLab Printers — Inventory Management System (Phase 11)

## Overview
Module 11 manages raw materials, printing substrates (paper/card/board/vinyl), inks, toners, CTP plates, lamination films, binding materials, packaging cartons, spare parts, and manufactured finished goods for **ColorLab Printers** (`Laksam Bypass, Cumilla`).

## Core Guarantees
1. **Zero Synthetic Data:** No sample items, dummy opening balances, fake movements, or synthetic stock values exist in any seeder or UI view. Unpopulated databases show clean bilingual empty states.
2. **Immutable Stock Ledger (`stock_movements`):**
   - Uses all **6 canonical `stock_movement_types`** (`purchase_in`, `production_consumption`, `wastage`, `stock_adjustment`, `return`, `transfer`) mapped to granular transaction reasons (`opening_stock`, `purchase_grn`, `production_issue`, `production_return`, `finished_goods_receipt`, `transfer_out`, `transfer_in`, `adjustment_in`, `adjustment_out`, `wastage_writeoff`, `purchase_return_out`, `quarantine_release`).
   - Protected by transactional idempotency keys (`idempotency_key UNIQUE`) and row-level locking (`FOR UPDATE`) inside `withDeadlockRetry()` + `withTransaction()`.
   - Zero `DELETE` or `UPDATE` endpoints exist for historical ledger rows.
3. **Bucket Separation (`stock_balances`):** Tracks `quantity_on_hand`, `quantity_reserved`, `quantity_quarantined`, `quantity_damaged`, `quantity_in_transit`, computing `usable_available = MAX(0, on_hand - reserved - damaged)`.
4. **Dual-Control Workflows:**
   - Opening stock batches require approval (`inventory.opening_stock`) before crediting balances.
   - Positive/negative stock adjustments and stock-count variance reconciliations enforce dual-control review (`inventory.approve_adjustments`).
   - Inter-warehouse transfers transition through `in_transit` on dispatch (`transfer_out`) and verify destination receipts (`transfer_in`), logging shortages/damages explicitly.
5. **Production & Pricing Integration:**
   - Fulfills Phase 10 `production_material_requests` and updates `production_material_requirements` (`reserved_quantity`, `issued_quantity`, `consumed_quantity`, `returned_quantity`, `wasted_quantity`, `availability_status`).
   - Posts actual FIFO / Weighted Average issued material costs into Phase 10 `production_cost_records`.
   - Exposes read-only stock cost vs Pricing Engine rate variance checks under `/api/v1/admin/pricing/inventory-cost-comparison`.
