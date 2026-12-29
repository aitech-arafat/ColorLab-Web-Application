# ColorLab Printers V2.0 — Phase 18 Database Upgrade Guide

## New Artifacts
- Migration: `backend/database/migrations/0030_phase18_module_engine.sql` (5 InnoDB `utf8mb4_unicode_ci` tables: `module_registry`, `module_settings`, `module_migrations`, `module_seeders`, `module_lifecycle_history`).
- Seeder: `backend/database/seeds/0017_phase18_module_engine_permissions_and_defaults.sql` (10 `modules.*` RBAC permissions granted via `INSERT IGNORE INTO permission_role` + 4 non-secret defaults).
- Incremental phpMyAdmin Upgrade: `deployment/sql/colorlab_printers_phase18_upgrade.sql` (exact SHA-256 checksums recorded in `schema_migrations` & `schema_seeds`).
- Regenerated Fresh Install SQL: `deployment/sql/colorlab_printers_install.sql` (via `npm run db:export-sql`).

## Cumulative Baseline
- Ordered SQL migrations: **30** (`0001`–`0030`)
- Baseline SQL seeders: **17** (`0001`–`0017`)
- Domain database tables: **268** (plus 2 ledger tables = **270** total)

## Checksums
- `0030_phase18_module_engine.sql`: `019c77ba936cc03a939d5d6d405c593b8376b7e590138d237b0168532acb37b5`
- `0017_phase18_module_engine_permissions_and_defaults.sql`: `0324b5ff569a8ff240f784020d28c76ead71e71d2c2067c8e7a4d23d552b0d95`

## Live MySQL Notice
**BLOCKED / NOT RUN** in this container (no live MySQL server provisioned). Always take a full phpMyAdmin / `mysqldump` backup before running `colorlab_printers_phase18_upgrade.sql` on production.
