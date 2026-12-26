# ColorLab Printers — Production-to-Inventory Boundary Contract (Phase 10 → Phase 11 Integrated)

Phase 10 material planning now integrates cleanly with Phase 11 Inventory & Warehouse Management while preserving canonical Phase 02 `stock_movement_types` (`purchase_in`, `production_consumption`, `wastage`, `stock_adjustment`, `return`, `transfer`).

## Integrated Contract Schema
- **Stock Movement Alignment:** Production material issues post `'production_consumption'`, floor returns post `'return'`, and production spoilage posts `'wastage'` in `stock_movements`, always keeping `stock_movement_types` limited to the 6 canonical blueprint keys.
- **Planned vs. Consumed Columns:** `production_material_requirements` links `inventory_item_id` and separates:
  - Phase 10-owned planning fields: `net_required_quantity`, `planned_wastage_quantity`, `setup_wastage_quantity`, `planned_quantity`, `imposition_override_json`, `source_calculation_ref`.
  - Phase 11-updated execution columns: `reserved_quantity`, `issued_quantity`, `consumed_quantity`, `returned_quantity`, `wasted_quantity`, and `availability_status` (live warehouse stock availability vs shortage flags).
- **Material Request Fulfillment (`production_material_requests`):** Material reservations (`stock_reservations`), warehouse issues (`material_issues`), additional press issues, returns (`material_returns`), and wastage postings (`stock_movements` `'wastage'`) fulfill pending production requests idempotently inside `withTransaction()`.
- **Valuation & Costing Boundary:** Material issues compute FIFO or Weighted Average unit cost from active `inventory_cost_layers` / `stock_balances` (or explicitly flag `'unconfigured'` valuation if `inventory_valuation_method = 'unconfigured'`) and feed `production_cost_records` cleanly; GL journal entries remain deferred to Phase 12.
