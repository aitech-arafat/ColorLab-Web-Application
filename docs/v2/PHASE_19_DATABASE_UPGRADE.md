# Phase 19 — Database Upgrade

## New Migration & Seeder
- **Migration:** `backend/database/migrations/0031_phase19_theme_engine.sql`
  - SHA-256: `d60cb89df2761f4a3deb8bfb1c68699129628c7b24d89e04042308683c33450a`
  - Adds **4** InnoDB (`utf8mb4_unicode_ci`) tables:
    1. `theme_registry` — Authoritative theme metadata, lifecycle state, active flag, runtime status, parent theme reference, manifest checksum & JSON.
    2. `theme_settings` — Per-theme `published_json` and `draft_json` separation with version counter and FK to `theme_registry` / `users`.
    3. `theme_preview_sessions` — Short-lived preview tokens stored **only as SHA-256 hashes** (`token_hash`).
    4. `theme_lifecycle_history` — Audit and rollback history for installs, switches, previews, settings publishes, and recoveries.
- **Seeder:** `backend/database/seeds/0018_phase19_theme_engine_permissions_and_defaults.sql`
  - SHA-256: `85889c88443b9a7bea5e0d6aacc6b723e6e5a7cf56b76fd51f7917940d948a0e`
  - Adds **11** granular `themes.*` permissions (`themes.view`, `themes.manage`, `themes.install`, `themes.activate`, `themes.switch`, `themes.uninstall`, `themes.customize`, `themes.preview`, `themes.health`, `themes.update`, `themes.view_history`).
  - Uses `INSERT IGNORE INTO permission_role` (grants all 11 to `super_admin`; grants `themes.view`, `themes.customize`, `themes.preview`, `themes.health`, `themes.view_history` to `admin`).
  - Inserts **5** non-secret configuration defaults into `settings` (`theme_fallback_id`, `theme_require_signed_packages`, `theme_max_package_mb`, `theme_preview_ttl_minutes`, `theme_engine_version`).
  - Inserts **zero** fake themes or synthetic business records.

## Baseline Counts After Phase 19
- Ordered SQL migrations: **31** (`0001`–`0031`)
- Baseline SQL seeders: **18** (`0001`–`0018`)
- Domain database tables: **272** (`274` total including `schema_migrations` and `schema_seeds`)

## Upgrade SQL Artifacts
- **Existing production DB (Phases 01–18):** `deployment/sql/colorlab_printers_phase19_upgrade.sql`
  - Purely additive and idempotent (`CREATE TABLE IF NOT EXISTS`, `ON DUPLICATE KEY UPDATE`, `INSERT IGNORE INTO permission_role`).
  - Records exact SHA-256 checksums for `0031` and `0018` in `schema_migrations` and `schema_seeds`.
  - Contains no `DROP TABLE`, `TRUNCATE`, `role_permissions`, or `user_roles` references.
- **Fresh clean install:** `deployment/sql/colorlab_printers_install.sql` (regenerated via `npm run db:export-sql`).

## Important Note on `version.ts`
`CORE_VERSION_INFO.schemaVersion` in `backend/src/core/versioning/version.ts` remains `'0029'` (unchanged since Phase 17). The live migration runner and `schema_migrations` ledger remain the authoritative schema version source (`0031`).
