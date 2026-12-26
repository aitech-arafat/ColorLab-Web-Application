# ColorLab Printers SQL Migrations

Versioned, immutable MySQL (`InnoDB`, `utf8mb4_unicode_ci`) migration files will be added here starting in **Phase 02**.

Naming convention:
- `001_create_users_and_rbac.sql`
- `002_create_catalog_and_pricing.sql`
- etc.

Executed sequentially by `backend/src/utils/migrationRunner.ts` and tracked in `schema_migrations` with SHA-256 checksums.
