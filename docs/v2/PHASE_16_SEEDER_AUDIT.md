# ColorLab Printers V2.0 — Phase 16 Seeder Audit

## 1. Classification Matrix (All 16 Baseline Seeders)

All 16 baseline seeders are classified as `required_system` and contain **zero fake products, fake customers, fake orders, fake invoices, or fabricated credentials**.

| Version | File | Category | Dependencies | Key Audit Fixes |
| --- | --- | --- | --- | --- |
| `0001` | `0001_roles_and_permissions.sql` | `required_system` | `[]` | Verified idempotent. |
| `0002` | `0002_workflow_definitions.sql` | `required_system` | `['0001']` | Verified idempotent. |
| `0003` | `0003_catalog_units_and_payments.sql` | `required_system` | `['0001']` | Verified idempotent. |
| `0004` | `0004_chart_of_accounts_and_settings.sql` | `required_system` | `['0001']` | Fixed `invoice_settings`, `document_sequences`, `system_info` (`INSERT IGNORE`); stopped overwriting `settings.setting_value`. |
| `0005` | `0005_granular_permissions.sql` | `required_system` | `['0001']` | Verified idempotent (27 re-declarations match `0001` safely). |
| `0006` | `0006_catalog_permissions_and_materials.sql` | `required_system` | `['0005']` | Removed `is_active = VALUES(is_active)` on templates, paper types, finishing options. |
| `0007` | `0007_pricing_permissions.sql` | `required_system` | `['0005']` | Verified idempotent. |
| `0008` | `0008_phase07_permissions.sql` | `required_system` | `['0005']` | Preserved custom sequence prefixes and `settings.setting_value`. |
| `0009` | `0009_phase08_artwork_permissions.sql` | `required_system` | `['0005']` | Preserved custom sequence prefixes and `settings.setting_value`. |
| `0010` | `0010_phase09_erp_crm_permissions.sql` | `required_system` | `['0005']` | Preserved custom sequence prefixes and `settings.setting_value`. |
| `0011` | `0011_phase10_production_permissions.sql` | `required_system` | `['0005']` | Preserved custom sequence prefixes, `settings.setting_value`, and routing `is_active`. |
| `0012` | `0012_phase11_inventory_purchase_permissions.sql` | `required_system` | `['0003','0005']` | Preserved custom sequence prefixes and `settings.setting_value`. |
| `0013` | `0013_phase12_accounting_permissions.sql` | `required_system` | `['0004','0005']` | Preserved custom sequence prefixes and `settings.setting_value`. |
| `0014` | `0014_phase13_delivery_permissions.sql` | `required_system` | `['0005','0013']` | **CRITICAL:** Fixed 7× `role_permissions` → `permission_role`, 3× `accounting_event_mappings` column names, and `document_sequences` (`INSERT IGNORE`). |
| `0015` | `0015_phase14_permissions_and_defaults.sql` | `required_system` | `['0005','0014']` | **CRITICAL:** Fixed 7× `role_permissions` → `permission_role`; updated `system_info` to `0029` / `Phase 16`. |
| `0016` | `0016_phase16_1_seo_permissions_and_defaults.sql` | `required_system` | `['0005','0015']` | **CRITICAL:** Fixed 2× `role_permissions` → `permission_role`. |

## 2. Seeder Runner Hardening (`backend/src/utils/seedRunner.ts`)

- Duplicate version detection (`DUPLICATE_SEED_VERSION`) matching `migrationRunner.ts`.
- Explicit category registry (`required_system`, `optional_business`, `demo_dev`).
- Dependency validation (`validateSeedDependencies()`).
- Production safety gate: `demo_dev` seeders are **blocked** when `NODE_ENV === 'production'` unless `allowDemoInProduction: true` is explicitly passed.
- Implicit-commit DDL detection warning (`detectImplicitCommitDdl()`).
- `getSeedStatus()` reporting applied, pending, failed, outdated (checksum changed), missing-on-disk, and category counts.
- Execution duration (`durationMs`) and redacted error logging.

## 3. Demo Data Policy

No demo/fake products, customers, orders, or transactions are seeded by default. Optional future sample datasets must be named with `*_demo_*.sql` so they are automatically classified as `demo_dev` and blocked in production.
