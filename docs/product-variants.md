# ColorLab Printers — Product Variants & Combination Uniqueness

## Variant Model (`product_variants`)
Each predefined product configuration variant stores:
- Unique `variant_sku` across the catalog
- Bilingual `title_en` and `title_bn`
- Normalized attribute pairs (`attributes_json`, e.g., `{"size": "a4", "paper": "120gsm"}`)
- Canonical `combination_hash` (`CHAR(64)` SHA-256)
- Optional variant-specific `image_id`, `minimum_quantity`, `pricing_reference_code`, `inventory_item_id`, and `status` (`active` | `inactive` | `archived`)

## Order-Independent Uniqueness
`computeVariantCombinationHash(attributes)` lowercases keys/values, trims whitespace, sorts keys lexicographically, serializes deterministically, and hashes via SHA-256. The database enforces `UNIQUE KEY uq_prod_variant_combo (product_id, combination_hash)` so equivalent combinations cannot be duplicated regardless of attribute order.

## Controlled Generation in Admin ERP
The Admin ERP Variant Builder (`ProductEditorView.tsx`) supports manual variant creation and selective batch generation from up to 2 chosen active choice options (capped safely at 60 generated rows per request via `POST /api/v1/admin/products/:id/variants/generate`).
