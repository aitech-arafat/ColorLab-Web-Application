# ColorLab Printers — Dynamic Options & Non-JS Conditional Rules

## Supported Printing Input Types
`product_options.input_type` supports 8 commercial printing controls:
- Choice selectors: `select`, `radio`, `checkbox`, `color` (driven by `option_values`, each optionally linking to `paper_types`, `finishing_options`, and `pricing_factor_code` for Phase 06).
- Custom values: `dimension`, `number`, `text`, `quantity` (with `min_value`, `max_value`, `default_value`, and bilingual `help_text_en` / `help_text_bn`).

## Non-JS Conditional Rule Engine (`product_option_rules`)
All conditional dependencies are declarative JSON/DB records evaluated identically on backend (`backend/src/modules/catalog/catalog.rules.ts`) and frontend (`frontend/src/utils/productRules.ts`) without `eval()` or arbitrary code execution:
- **Operators:** `equals`, `not_equals`, `in`.
- **Actions:**
  - `show` (hides target option unless triggered)
  - `hide` (hides target option and clears required enforcement)
  - `require` (dynamically requires target option when condition matches)
  - `restrict_values` (intersects allowed `value_code` choices)
  - `exclude_values` (forbids incompatible `value_code` combinations)

## Authoritative Storefront Validation
`POST /api/v1/public/products/:slug/validate-configuration` runs `validateProductConfiguration()` on the live database record to verify quantity bounds, increments/presets, visible required fields, numeric bounds, and rule-compatible selections, returning localized EN/BN errors and a `normalizedSpecSummary`.
