# ColorLab Printers — Multi-Warehouse, Rack/Bin & Staff Scoping (Phase 11)

## Multi-Location Warehouses (`warehouses` & `warehouse_locations`)
- Supports physical and logical store classifications (`main_store`, `production_floor`, `finished_goods`, `quarantine`, `ink_chemical`, `branch`).
- Granular sub-location tracking inside `warehouse_locations`: `location_code` (unique per warehouse), `zone_name`, `rack_code`, `shelf_code`, `bin_code`, `storage_restriction` (e.g., humidity-controlled paper bay, flammable ink vault).
- Bin balances tracked in `stock_location_balances` (`warehouse_id`, `location_id`, `inventory_item_id`, `batch_id`).

## Per-Warehouse Staff Access Scoping (`warehouse_staff_assignments`)
- Admins assign specific staff to allowed warehouses with distinct capability flags:
  - `can_view`: Permits inspecting item balances, movements, POs, and GRNs inside that warehouse.
  - `can_transact`: Permits opening stock submission, GRN receiving, material issue/return, transfer creation, and counts in that warehouse.
  - `can_approve`: Permits warehouse-scoped approvals.
- Privileged global roles (`super_admin`, `admin`, `manager`, `accountant`) bypass per-warehouse filtering cleanly; scoped staff without rows in `warehouse_staff_assignments` remain unrestricted unless assigned explicit warehouse scopes (`getActorWarehouseScope()`).
- UI management lives under `/admin/warehouses`.
