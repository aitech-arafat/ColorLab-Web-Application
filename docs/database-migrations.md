# ColorLab Printers — Versioned SQL Migrations

## Structure
All migrations live in `backend/database/migrations/` and run sequentially in ascending numeric order (`0001` through `0025`, totaling **202 domain tables**). Recent module migrations include `0022_artwork_management_workflow.sql` (Phase 08 artwork workflow), `0023_erp_dashboard_customers_crm.sql` (Phase 09 CRM & 360° customers), `0024_production_management_workflow.sql` (Phase 10 production & QC), and `0025_inventory_suppliers_purchases.sql` (Phase 11 commercial printing inventory, multi-warehouse bins & scoping, FIFO cost layers, supplier 360° catalog, quotations, GRNs, incoming QC, landed cost allocation, and 3-way invoice matching).

## Runner Guarantees (`backend/src/utils/migrationRunner.ts`)
1. **No `multipleStatements: true` Needed:** `splitSqlStatements()` splits `.sql` files cleanly into individual parameterized/DDL statements on a dedicated MySQL connection.
2. **Concurrency Lock:** Uses `GET_LOCK('colorlab_printers_migrations', 10)` to prevent overlapping migration runs across processes.
3. **Checksum Ledger:** Every file's SHA-256 checksum is recorded in `schema_migrations`. Modifying an already-applied migration raises `MIGRATION_CHECKSUM_MISMATCH`.
4. **MySQL Implicit DDL Commits:** Because MySQL commits DDL statements (`CREATE TABLE`, `CREATE INDEX`) implicitly, a failed migration cannot be rolled back automatically as one transaction. Failures are logged in `schema_migrations` (`status = 'failed'`) and block subsequent runs until an administrator inspects the partial state and performs manual recovery.
5. **Non-Destructive:** Migrations never run `DROP TABLE` or `TRUNCATE` on production data.
