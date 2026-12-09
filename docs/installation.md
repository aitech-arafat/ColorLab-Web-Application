# ColorLab Printers — Installation Wizard Architecture

## Primary Method: Browser-Based 7-Step Wizard (`/install` in Phase 15)
1. Verify server requirements (Node.js runtime, dependencies, writable private storage).
2. Enter cPanel MySQL database credentials (no root, `CREATE DATABASE`, or `CREATE USER` required).
3. Test database connectivity via server-side endpoint.
4. Verify privileges & inspect existing database state (block silent overwrite of unrelated non-empty DBs).
5. Execute versioned SQL migrations (`0001`–`0018` via `runPendingMigrations()`).
6. Execute essential baseline seeders (`0001`–`0005` via `runBaselineSeeds()`).
7. Create the first Super Admin account via `createInitialSuperAdmin()`, save business settings, mark `installation_metadata.is_installed = 1`, write private `backend/storage/private/installed.lock.json`, and lock installer endpoints.

## Optional Manual / Recovery Export
For manual phpMyAdmin recovery without CLI/SSH, `deployment/sql/colorlab_printers_install.sql` is generated directly from the authoritative migrations and seeders (`npm run db:export-sql`).
