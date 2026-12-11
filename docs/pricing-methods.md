# ColorLab Printers — 16 Supported Pricing Methods

All 16 printing and commercial pricing methods declared in `PRICING_METHODS` (`backend/src/modules/pricing/pricing.types.ts`) are supported across database schema (`pricing_rules.pricing_method`), Zod validation, calculation engine (`pricing.engine.ts`), and the Admin ERP Rule Builder:

| # | Method Key | Primary Application | Calculation Basis |
|---|---|---|---|
| 1 | `fixed` | Fixed print packs / promotional bundles | Rule `baseFixedPrice` (or product `base_price`) + finishing/extras |
| 2 | `per_unit` | Standard per-piece print items | `baseUnitRate × quantity` + setup/finishing |
| 3 | `quantity_based` | Bulk print schedules | Unit base adjusted by active `quantity_tiers` |
| 4 | `quantity_tier` | Stepped discount / unit override packs | Matching tier (`single_tier`, `graduated`, `rate_replacement`) |
| 5 | `per_sheet` | Press-sheet jobs without custom imposition | Selected `paper_rates.cost_per_sheet × sheets (+ waste)` |
| 6 | `per_page` | Multi-page booklets, manuals, diaries | `perPageRate × pageCount × quantity` |
| 7 | `dimension_based` | Custom trim/roll sizing (`mm`, `cm`, `in`, `ft`, `m`) | Normalized area metrics × area rate |
| 8 | `area_based` | Large-format banners, stickers, PVC boards | Converted `sqft` / `sqm` / `sqin` × area rate × `quantity` |
| 9 | `material_based` | Specialty cardstock, vinyl, Kraft, PVC stock | `paper_rates` material cost + wastage + optional finishing |
| 10 | `paper_consumption` | Offset/digital sheet imposition workflows | Optimal rotation up-count + ceiling sheet rounding + press run + plates + finishing |
| 11 | `printing_side_based` | Single-side vs front/back (`1x` vs custom `2x` multiplier) | Base × side multiplier + optional press run |
| 12 | `color_based` | Monochrome, 1-color, 2-color spot, CMYK full-color | Color plate multipliers (`1/2/4` per side) + color rate factors |
| 13 | `production_setup` | Short-run jobs dominated by plate/die setup | Fixed machine/job setup charge + optional per-unit press run |
| 14 | `finishing_based` | Standalone lamination, binding, UV, die-cutting | Selected `finishing_rates` with setup & minimum floors |
| 15 | `hybrid` | Multi-part commercial jobs (e.g. Publication Cover + Inner) | Separate Cover + Inner imposition, press, setup, and finishing |
| 16 | `manual_quote` | Custom packaging, complex dielines, non-standard runs | Immediately returns `manual_quote_required` for custom quotation |
