# ColorLab Printers — Production Cost Tracking & Variance Analysis

## Cost Stages & Categories (`production_cost_records`)
Tracked per job card via `POST /api/v1/admin/production/job-cards/:jobCardId/costs` and aggregated by `buildProductionCostSummary()` in `production.costing.ts` using `decimal.js`:
- **Three Cost Stages:**
  1. `quoted_estimated` — Derived from Phase 06 pricing snapshots (`order_items.internal_cost_snapshot_json` when present).
  2. `planned` — Planned substrate, plate, press setup, and finishing estimates.
  3. `recorded_operational` — Actual recorded operational expenses during manufacturing.
- **Categories:** `material`, `printing`, `machine_setup`, `machine_operating`, `labor`, `finishing`, `outsourced`, `packaging`, `wastage`, `rework`.

## Variance & Honest Phase 11/12 Completeness Disclosure
- Computes exact `varianceAmount = recordedOperationalTotal - baseline` and `variancePercent` against `plannedTotal` (or `quotedEstimatedTotal` fallback).
- Clearly marks `costCompletenessStatus = 'incomplete_pending_phase11_12'` whenever live warehouse FIFO/weighted-average issue costs (Phase 11) and double-entry COGS journals (Phase 12) are not yet active, surfacing a bilingual notice instead of fabricating ledger margins.

## Strict Role Redaction
- Only roles holding **`production.view_costs`** (`super_admin`, `admin`, `production_manager`, `accountant`) can read or record production cost data.
- For `production_staff`, `manager` (without cost grant), `sales_executive`, `designer`, and **all customers**, `buildProductionCostSummary()` returns `visible: false`, `records: []`, and `null` financial amounts, and `wastage` / `rework` / `reprint` endpoints strip cost fields cleanly.
