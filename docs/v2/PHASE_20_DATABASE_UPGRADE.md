# ColorLab Printers V2.0 — Phase 20: Database Upgrade

## 1. New Schema Objects (Migration `0032`)
File: `backend/database/migrations/0032_phase20_update_engine.sql`
SHA-256: `e383e130e30601c8e50dc31247b8bd416c24f55d6bce0f95cfdad5f1bbee0396`

Adds **8 InnoDB `utf8mb4_unicode_ci` tables**:
1. `update_providers`
2. `update_trusted_publishers`
3. `update_releases`
4. `update_plans`
5. `update_backup_references`
6. `update_operations`
7. `update_operation_steps`
8. `update_recovery_records`

## 2. Baseline Seeder (`0019`)
File: `backend/database/seeds/0019_phase20_update_engine_permissions_and_defaults.sql`
SHA-256: `0dfd7675ab0c0ce6de729b8f6241c9851dcfdcd5d2879d5f3c591fd198bfe190`

- Seeds 11 non-duplicate `updates.*` permissions (reusing existing `modules.update` and `themes.update`).
- Grants via idempotent `INSERT IGNORE INTO permission_role`.
- Inserts safe non-secret defaults into `settings`.
- Seeds zero fake remote URLs, zero fake releases, and zero fake backups.

## 3. Cumulative Totals
- **Migrations:** 32 (`0001`–`0032`)
- **Seeders:** 19 (`0001`–`0019`)
- **Domain tables:** 280 (`282` including `schema_migrations` and `schema_seeds`)

## 4. SQL Deployment Artifacts
- Upgrade script (existing Phase 19 installations): `deployment/sql/colorlab_printers_phase20_upgrade.sql`
- Full clean install SQL: `deployment/sql/colorlab_printers_install.sql` (regenerated via `npm run db:export-sql`)
