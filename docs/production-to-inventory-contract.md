# ColorLab Printers — Production-to-Inventory Boundary Contract (Phase 10 -> Phase 11)

Phase 10 intentionally implements material planning cleanly without bypassing or prematurely implementing Phase 11 Inventory, Suppliers & Purchases.

## Explicit Contract Schema
- **Stock Movement Alignment:** `production_material_requests.stock_movement_type_key` references canonical Phase 02 `stock_movement_types` (`issue`, `return`, `wastage`) defined in `0010_inventory_management.sql`.
- **Planned vs. Consumed Columns:** `production_material_requirements` separates:
  - Phase 10-owned planning fields: `net_required_quantity`, `planned_wastage_quantity`, `setup_wastage_quantity`, `planned_quantity`, `imposition_override_json`, `source_calculation_ref`.
  - Phase 11-integrated execution columns: `reserved_quantity`, `issued_quantity`, `consumed_quantity`, `returned_quantity`, `wasted_quantity`, and `availability_status` (`unverified` until Phase 11 stock balances exist).
- **Material Request Queue (`production_material_requests`):** Material reservations, store issues, additional press issues, returns, and wastage postings write durable `pending_phase_11_inventory` requests that Phase 11 Warehouse Management can fulfill idempotently into `stock_reservations` and `stock_movements` without altering Phase 10 job cards.
- **Cost Completeness Boundary:** Material costing remains flagged `incomplete_pending_phase11_12` until Phase 11 batch issue valuation feeds `production_cost_records`.
