# ColorLab Printers — Optional Manual phpMyAdmin Installation

The **Browser Installation Wizard (`/install`)** is the primary installation method. Use this manual SQL import only if Step 4 times out on shared hosting or you prefer importing the schema directly.

1. Create a **brand-new empty** MySQL database and dedicated user (see `docs/mysql-setup.md`). **Never** import this file over an existing operational database.
2. Open **phpMyAdmin** in cPanel and click your new empty database in the left sidebar.
3. Click the **Import** tab.
4. Choose `deployment/sql/colorlab_printers_install.sql` (included in the deployment package; contains all **29** migrations, **16** idempotent seeders, **263** domain tables + **2** ledger tables, **262** unique permissions, SEO tables/defaults, **zero** credentials, **zero** demo records, **zero** default admin account).
5. Verify character set is **utf8mb4** and click **Import** / **Go**.
6. Configure your database connection in `/install` Step 3 (or `.env`).
7. Return to `/install`: the migration runner reads `schema_migrations` and `schema_seeds`, recognizes the already-applied checksums idempotently, and lets you complete Business Profile (Step 5), Super Admin creation (Step 6), and Permanent Lock (Step 7).

**Do NOT** attempt to insert password hashes manually into `users`.
