# ColorLab Printers — Database Security Architecture

1. **SQL Injection Prevention:** All application queries use `mysql2/promise` prepared statements (`execute(sql, params)`) via `queryRows`, `executeStatement`, and `BaseRepository`. Dynamic columns/sort fields must pass `assertAllowedIdentifier()`.
2. **Restricted Multi-Statement Execution:** The runtime connection pool sets `multipleStatements: false`.
3. **Least-Privilege cPanel Access:** Neither the application, migrations, seeders, nor `deployment/sql/colorlab_printers_install.sql` require `CREATE DATABASE`, `CREATE USER`, `SUPER`, or `TRIGGER` privileges.
4. **Credential Isolation:** `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, and `DB_PASSWORD` are server-only environment variables (`backend/src/config/env.ts`) and are never exposed in frontend bundles, `/api/v1/ready`, or error responses.
5. **Safe Error Mapping:** `mapDatabaseError()` translates MySQL errors (`ER_DUP_ENTRY`, `ER_NO_REFERENCED_ROW_2`, `ER_ROW_IS_REFERENCED_2`, `ER_LOCK_DEADLOCK`) into safe HTTP status codes without leaking SQL statements.
6. **Token & Session Security:** `email_verification_tokens` and `password_reset_tokens` store SHA-256 `token_hash` values with explicit `expires_at`, `used_at`, and `revoked_at` columns; `user_sessions` supports server-side revocation.
7. **Financial & Stock Immutability:** `idempotency_key` unique constraints on `payments`, `stock_movements`, and `journal_entries` prevent duplicate postings; `RESTRICT` foreign keys protect financial history from accidental deletion.
