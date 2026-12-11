# ColorLab Printers — Public & Admin Catalog REST API Reference

## Public Storefront & Media Endpoints (`/api/v1`)
- `GET /public/categories` — Active hierarchical categories with product counts (`catalogReady: false` when DB is not configured).
- `GET /public/categories/:slug` — Single active category + active subcategories.
- `GET /public/products` — Paginated active products filtered by `category`, `subcategory`, `productType`, `featured`, `sort` (`display_order`, `newest`, `name_asc`, `name_desc`), `lang`, and bilingual `q` (excluding `is_search_visible = 0` on search).
- `GET /public/products/:slug` — Active product detail, gallery images, customer-visible specs, customer-visible options & rules, quantity presets, active variants, and up to 4 related products (omits internal/production notes).
- `POST /public/products/:slug/validate-configuration` — Authoritative server-side quantity, option, and conditional rule validation returning localized EN/BN errors and `normalizedSpecSummary`.
- `GET /media/public/:scope/:filename` — Hardened public image delivery (`products`, `categories`, `thumbnails`).

## Admin ERP Endpoints (`/api/v1/admin` — Auth + Active Account + RBAC + CSRF)
- **References:** `GET /catalog/references` (`paperTypes`, `finishingOptions`, `specificationTemplates`, `measurementUnits`, `printingMachines`, `taxRates`).
- **Categories (`/categories`):** `GET /`, `POST /`, `PUT /reorder`, `GET /:id`, `PATCH /:id`, `PATCH /:id/status`, `DELETE /:id` (safe archive), `POST /:id/restore`, `POST /:id/image`, `DELETE /:id/image`.
- **Products (`/products`):** `GET /`, `POST /`, `POST /bulk`, `GET /:id`, `PATCH /:id` (optimistic `expectedVersion`), `POST /:id/publish`, `POST /:id/unpublish`, `DELETE /:id`, `POST /:id/restore`.
- **Gallery Images (`/products/:id/images`):** `POST /`, `PUT /reorder`, `PATCH /:imageId`, `DELETE /:imageId`.
- **Specs, Options/Rules & Variants (`/products/:id/...`):** `GET|PUT /specifications`, `GET|PUT /options`, `GET|POST /variants`, `POST /variants/generate`, `PATCH|DELETE /variants/:variantId`.
- **Media Cleanup:** `GET /media/orphans`, `POST /media/orphans/cleanup`.
