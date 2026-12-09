# ColorLab Printers — Essential Baseline Seeders

## Philosophy
Seed files in `backend/database/seeds/` insert **only essential system baseline definitions** using idempotent `INSERT ... ON DUPLICATE KEY UPDATE` and `INSERT IGNORE` statements tracked in `schema_seeds`.

## Included Seed Files
1. `0001_roles_and_permissions.sql` — 11 system roles, 36 module permissions, and initial role-permission matrix.
2. `0002_workflow_definitions.sql` — 19 order statuses, 6 artwork stages, 10 production stages, 6 stock movement types, and 7 delivery statuses.
3. `0003_catalog_units_and_payments.sql` — 8 initial product categories (EN/বাংলা), 8 inventory categories, 12 measurement units, default warehouse (`MAIN`), 5 payment methods, and 3 delivery methods.
4. `0004_chart_of_accounts_and_settings.sql` — Proposed configurable Chart of Accounts (`0.00` balances), 9 expense categories, localization (`en`/`bn`), currency (`BDT`/`৳`), document prefixes, feature flags, and business profile settings.

## Zero-Fake-Data Guarantee
No fake customers, sample orders, dummy prices, stock balances, financial postings, or hardcoded admin passwords exist in any seeder. The first Super Admin is created solely through the Phase 15 Installation Wizard.
