# ColorLab Printers V2.0 — Phase 16 Database Audit

## 1. Schema Inventory

- **Ordered SQL Migrations:** `29` (`0001`–`0029`, **none modified** — all previously applied checksums remain 100% preserved).
- **Domain Tables:** `263`
- **Runner Ledger Tables:** `2` (`schema_migrations`, `schema_seeds`)
- **Total Tables:** `265`
- **Engine & Charset Policy:** InnoDB, `utf8mb4` / `utf8mb4_unicode_ci` across all migrations.
- **Money Precision:** `DECIMAL` types only (zero `FLOAT`/`DOUBLE` financial columns).
- **Destructive DDL Check:** Zero `DROP TABLE` / `TRUNCATE TABLE` statements in baseline migrations or Phase 16 upgrade SQL.

## 2. Live Runtime Schema-vs-Query Audit

Automated cross-checks compared every SQL table referenced in `backend/src/**` and `backend/database/seeds/**` against the 265-table schema built from `0001`–`0029`:

- **Found & Fixed in `backend/src/`:**
  - `user_roles` (missing) → `role_user` (3 queries in `backend/src/modules/delivery/delivery.service.ts`).
  - `category_translations` (missing) → `categories` (`name_en`) (4 queries across `crm.repository.ts`, `customers.repository.ts`, `customer-groups.repository.ts`).
- **Found & Fixed in `backend/database/seeds/`:**
  - `role_permissions` (missing) → `permission_role` (16 statements across `0014`, `0015`, `0016`).
  - `accounting_event_mappings` column mismatch in `0014` (3 statements, 7 column names aligned to `0026_phase12_payments_accounting.sql`).
- **Remaining Mismatches:** `0` across all 265 tables and 16 seeders (enforced by `backend/tests/phase16-audit.pure.test.ts`).

## 3. Migration Runner Enhancements (`migrationRunner.ts`)

- Fixed `splitSqlStatements()` escaped-backslash boundary parsing (`isEscapedByBackslash()`).
- Added `durationMs` and `statementCounts` tracking to `MigrationRunSummary`.
- Enhanced `getMigrationStatus()` with `checksumMismatches`, `missingOnDisk` ledger drift detection, and human-readable `recoveryGuidance`.
- Added credential/token redaction before recording failed migration error messages in `schema_migrations.error_message`.
- Advisory lock (`GET_LOCK('colorlab_printers_migrations', 10)`) preserved.

## 4. Database Error Mapping (`config/database.ts`)

Expanded `mapDatabaseError()` to sanitize and map:
`ER_BAD_FIELD_ERROR` (`SCHEMA_COLUMN_MISSING`), `ER_NO_SUCH_TABLE` (`SCHEMA_TABLE_MISSING`), `ER_PARSE_ERROR` (`SQL_SYNTAX_ERROR`), `ER_ACCESS_DENIED_ERROR` / `ER_DBACCESS_DENIED_ERROR` (`DATABASE_AUTH_FAILED`), `ER_BAD_DB_ERROR` (`DATABASE_NOT_FOUND`), `ER_DATA_TOO_LONG` / `ER_TRUNCATED_WRONG_VALUE` / `ER_WARN_DATA_OUT_OF_RANGE` (`INVALID_DATA_VALUE`), `ER_CON_COUNT_ERROR` (`DATABASE_TOO_MANY_CONNECTIONS`), and `ECONNRESET` / `PROTOCOL_ENQUEUE_AFTER_FATAL_ERROR` / `ER_SERVER_SHUTDOWN` (`DATABASE_UNAVAILABLE`).

## 5. Regenerated SQL Export

`npm run db:export-sql` regenerated the clean-install SQL bundle from the corrected seeders and unchanged migrations (`0001`–`0029`). For **existing production databases**, run `deployment/sql/colorlab_printers_phase16_upgrade.sql` instead of the clean-install file.
