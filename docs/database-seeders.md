# ColorLab Printers — Essential Baseline Seeders

## Philosophy
Seed files in `backend/database/seeds/` insert **only essential system baseline definitions** using idempotent `INSERT ... ON DUPLICATE KEY UPDATE` and `INSERT IGNORE` statements tracked in `schema_seeds`.

## Included Seed Files
1. `0001_roles_and_permissions.sql` — 11 system roles, 36 module permissions, and initial role-permission matrix.
2. `0002_workflow_definitions.sql` — 19 order statuses, 6 artwork stages, 10 production stages, 6 stock movement types, and 7 delivery statuses.
3. `0003_catalog_units_and_payments.sql` — 8 initial product categories (EN/বাংলা), 8 inventory categories, 12 measurement units, default warehouse (`MAIN`), 5 payment methods, and 3 delivery methods.
4. `0004_chart_of_accounts_and_settings.sql` — Proposed configurable Chart of Accounts (`0.00` balances), 9 expense categories, localization (`en`/`bn`), currency (`BDT`/`৳`), document prefixes, feature flags, and business profile settings.
5. `0005_granular_permissions.sql` — Action-level granular RBAC permissions across all 18 modules and 11 system roles.
6. `0006_catalog_permissions_and_materials.sql` — Phase 05 granular catalog/category permissions (`products.publish`, `products.restore`, `products.manage_images`, `products.manage_specifications`, `products.manage_options`, `products.manage_variants`, `categories.*`), 16 reusable printing specification templates, 7 baseline paper stock types, and 12 finishing option definitions (zero fake products or rates).
7. `0007_pricing_permissions.sql` — Phase 06 granular pricing engine permissions (`pricing.*`, 14 keys total including `pricing.view_costs`, `pricing.view_margins`, `pricing.override_price`) mapped across Admin, Manager, Sales Executive, Production Manager, and Accountant.
8. `0008_phase07_permissions.sql` — Phase 07 commerce permissions (`coupons.view`, `coupons.manage`, `orders.adjust`, `orders.assign`, `orders.cancel_approve`, `quotations.*`, `cart.manage`, etc.) + `CLP-ORD-` / `CLP-QTN-` prefix defaults + `guest_checkout_enabled` setting (`0` default) and delivery/advance baseline settings.
9. `0009_phase08_artwork_permissions.sql` — Phase 08 granular artwork permissions (`artwork.view_all`, `artwork.assign`, `artwork.design_requests_manage`, `artwork.prepress_review`, `artwork.submit_proof`, `artwork.manage_revisions`, `artwork.record_customer_approval`, `artwork.manage_production`, `artwork.view_history`, `artwork.manage_storage`) + `CLP-ART-` numbering sequence + private storage limit and approval statement settings (zero fake artwork requests, files, or approvals).

## Zero-Fake-Data Guarantee
No fake customers, sample orders, dummy prices, stock balances, financial postings, or hardcoded admin passwords exist in any seeder. The first Super Admin is created solely through the Phase 15 Installation Wizard.
