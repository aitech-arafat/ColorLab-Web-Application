# ColorLab Printers — Finishing & Additional Production Costs Management

## 1. Finishing Options & Rates (`finishing_options`, `finishing_rates`)
Products link to finishing processes (lamination, binding, die-cutting, foiling, spot UV, creasing, eyelets, packaging). Each active `finishing_rates` entry defines:
- `charge_basis`: `per_unit`, `per_sheet`, `per_page`, `per_side`, `per_sqft`, `per_sqm`, `flat_batch`, or `fixed_setup`.
- `minimum_charge`: Guarantees finishing minimum run price (for example, minimum lamination batch fee).
- `setup_charge`: Fixed die, block, or machine setup fee added once per batch.
- `wastage_percent`: Optional finishing spoilage allowance applied only to the finishing run.

## 2. Separated Additional Production Costs (`additional_production_costs`)
Phase 06 adds `additional_production_costs` (Migration `0020`) so non-paper/non-press cost items remain separated and clearly reportable:
- **Cost Categories:** `design`, `artwork_prep`, `plate_prep`, `machine_setup`, `labor`, `packaging`, `outsourced`, `handling`, `urgent`, `other`.
- **Calculation Basis:** `fixed`, `per_unit`, `per_sheet`, or `percentage_of_cost` (applied to core direct cost).
- **Applicability:** `always` (mandatory), `conditional` (e.g. triggered by `isUrgent` or `includeDesignService`), or `optional` (selectable internally via `selectedAdditionalCostCodes`).
- **Visibility Flags:** `is_customer_visible` vs `is_internal_cost` keeps supplier handling/overhead out of public customer responses while retaining accurate internal margin analysis.
