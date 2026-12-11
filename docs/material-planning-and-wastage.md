# ColorLab Printers — Material Planning, Imposition & Wastage Tracking

## Planned Material Calculation (`production.materials.ts`)
`calculateJobMaterialRequirements()` derives press-floor material plans from verified order snapshots using Phase 06 `decimal.js` imposition and conversion logic:
- **Sheet-Fed Offset & Digital:** Invokes `calculateSheetImposition()` (3mm bleed, 4mm gutter, 12mm gripper margin, setup wastage sheets + percentage allowance) to populate `net_required_quantity`, `planned_wastage_quantity`, `setup_wastage_quantity`, and `planned_quantity`. Offset runs automatically include `MAT-CTP-PLATE` (`4 * sides`).
- **Large-Format / Roll Jobs:** Invokes `computeAreaMetrics()` for `sqft` calculations plus setup/trimming allowances.
- **Lamination Jobs:** Adds conditional `MAT-LAMINATION-FILM` requirements in matching sheet or `sqft` units.
- **Authorized Imposition Overrides (`PATCH /materials/:materialReqId`):** Overriding calculated quantities requires `production.approve_corrections` and a documented reason (`overridden_by`, `override_reason`).

## Phase 11 Boundary (`production_material_requests`)
- Stock reservation, issue, return, and consumption actions create auditable `production_material_requests` rows mapped to canonical Phase 11 `stock_movement_types` (`issue`, `return`, `wastage`) with `status = 'pending_phase_11_inventory'` until Phase 11 Warehouse & Stock Management is activated.
- Availability displays honestly as `unverified` (`Pending Phase 11 Inventory`) unless stock balance integration is linked—no fake warehouse stock counts are shown.

## Wastage Recording (`POST /job-cards/:jobCardId/wastage`)
- Supports categorized wastage (`setup`, `printing`, `material_defect`, `cutting`, `finishing`, `rejected_production`, `rework`, `other`) with `is_planned` flag, optional estimated cost (masked from `production_staff`), and immutable `wastage_records` entries.
