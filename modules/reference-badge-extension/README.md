# Reference Badge Extension (Non-Production)

This directory is an **isolated, non-production reference extension package** demonstrating the ColorLab Printers V2.0 Phase 18 Module Architecture contract.

## Status
- **Classification:** `external_extension`
- **Auto-installed:** **NO** (discovered-only; never auto-installed or auto-activated)
- **Production impact:** **ZERO** (does not alter core routes, database tables, storefront, or ERP workflows)

## Contents
- `module.json` — Validated Module Manifest v2
- `CHANGELOG.md` — Version history
- `locales/en.json`, `locales/bn.json` — Bilingual localization resources
- `permissions/permissions.json` — Permission declaration template
- `migrations/0001_init.sql` — Namespaced migration example (`reference_badge_extension:0001`)
- `seeders/0001_defaults.sql` — Demo seeder example (blocked in production)
- `backend/index.ts` — Typed hook integration contract example
- `frontend/README.md` — UI extension guidelines
- `tests/reference.test.ts` — Validation contract reference
