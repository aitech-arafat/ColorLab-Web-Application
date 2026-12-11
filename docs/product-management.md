# ColorLab Printers — Printing Product Management (Phase 05)

## Architecture Overview
Products are managed in the Admin ERP (`ProductManagementView.tsx`, `ProductEditorView.tsx`) via `/api/v1/admin/products` (`backend/src/modules/catalog/`) and stored across `products`, `product_translations` (`en` / `bn`), `product_images`, `product_specifications`, `product_options`, `option_values`, `product_option_rules`, `product_quantity_presets`, `product_material_links`, and `product_variants`.

## Product Types & Pricing Readiness
- **Product Types:** `standard_print`, `custom_print`, `packaging`, `publication`, `large_format`, `merchandise`, `document`.
- **Pricing Modes:** `calculated`, `manual_quote`, `hybrid` — Phase 05 configures optional reference `base_price`, `tax_rate_id`, `unit_id`, paper types, finishing options, and default press assignment while leaving live dynamic price calculation cleanly for Phase 06.
- **Quantity Rules:** `minimum_quantity`, `maximum_quantity`, `quantity_increment`, `allow_custom_quantity`, and `product_quantity_presets` (`100`, `250`, `500`, etc.).

## Lifecycle, Optimistic Concurrency & Safe Archival
- **Statuses:** `draft` → `active` (Published) ↔ `inactive` (Unpublished) → `archived` (Soft Deleted with `deleted_at`).
- **Publish Readiness (`evaluatePublishReadiness`):** Blocks publishing unless bilingual names (`name_en`, `name_bn`), active parent category, unique SKU/slug, valid quantity bounds, at least one printing side flag, and non-empty values for choice options are satisfied.
- **Optimistic Version Locking:** `products.version` increments on every update; stale updates passing `expectedVersion` fail cleanly with `409 VERSION_CONFLICT`.
- **Order Snapshot Protection:** Products referenced by `order_items` or `custom_quote_items` cannot be hard-deleted (`DELETE` archives softly and preserves historical line snapshots).
- **Confidentiality:** `internal_admin_notes`, `production_notes`, `is_internal_only` options, and internal specifications (`is_customer_visible = 0`) are excluded from `/api/v1/public/*` responses.
