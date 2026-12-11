# ColorLab Printers — Paper, Machine & Printing Rate Management

## 1. Historical Paper Rate Governance (`paper_rates`)
Admins manage sheet purchasing rates under `/admin/pricing` (`Paper Rates` tab) using four purchasing units:
- **Per Sheet**, **Per Ream** (configurable `sheets_per_ream`, default `500`), **Per Kg**, or **Per Pack** (`conversion_factor`).
- Whenever an admin updates `purchase_rate` or `cost_per_sheet` on an active paper rate, `PricingRepository.updatePaperRate()` atomically marks the previous row inactive with `effective_to = NOW()` and inserts a new active `paper_rates` row inside `withTransaction()`. This preserves exact historical cost lineage for existing snapshots and orders.
- **Confidentiality:** Only callers holding `pricing.view_costs` receive `purchaseRate`, `costPerSheet`, and internal `notes` (`pricing.service.ts` masks them to `null` / `0` for `sales_executive` or lower roles).

## 2. Printing Machines (`printing_machines`)
Press configurations support `printing_technology` (`offset`, `digital`, `large_format`, `screen`, `sublimation`, `other`), min/max sheet bounds (`min_width_inch`, `max_width_inch`, etc.), GSM bounds (`min_gsm`–`max_gsm`), `supported_materials_json`, `supported_colors_json`, `supported_sides_json`, `plate_setup_cost`, `minimum_run_charge`, `hourly_rate`, `capacity_per_hour`, and `wastage_percent`.

## 3. Printing Press Rates (`printing_rates`)
Press rates match on `(machine_id, color_mode, side_mode)` plus optional scoping (`paper_type_id`, `material_type`, `min_gsm`–`max_gsm`, `min_quantity`–`max_quantity`, `category_id`, `product_id`), effective windows, and `priority`.
Eleven `rate_basis` modes are supported: `per_sheet`, `per_impression`, `per_side`, `per_color`, `per_page`, `per_unit`, `per_sqft`, `per_sqm`, `per_run`, `per_hour`, and `flat_setup`, with enforced `minimum_impression_charge`, `labor_cost_per_batch`, and `setup_charge`. If two rates share identical priority and tie-break specificity (`CONFLICT`), the engine flags `PRINTING_RATE_CONFLICT` rather than guessing.
