# ColorLab Printers V2.0 — Phase 16 Production Upgrade Guide

## Safety Rules

- **DO NOT** drop, recreate, or overwrite your live production database.
- **DO NOT** import the full clean-install SQL bundle over an existing live database.
- **DO** perform this upgrade during a brief maintenance window with a verified backup.

## Step-by-Step Upgrade Procedure (Existing cPanel Production)

### Step 1: Full Backup (Mandatory)
1. Open **cPanel → phpMyAdmin** (or **Backup Wizard**).
2. Select the production MySQL database and export a complete `.sql` backup (Structure + Data).
3. Download and verify the backup file is non-empty and readable.
4. Back up the current `.env` file and private upload directories (`uploads/`, `media/`).

### Step 2: Deploy Updated Application Build
1. Upload the new build artifact (compiled `dist/`, `backend/database/seeds/`, updated `package.json` / `package-lock.json`).
2. Preserve your existing `.env` file and installer lock file.
3. Run `npm ci --omit=dev` on the cPanel Node.js environment if dependencies changed (Phase 16 added **zero** new dependencies).

### Step 3: Apply Non-Destructive Phase 16 SQL Upgrade
1. Open **phpMyAdmin → SQL / Import** on your existing production database.
2. Execute `deployment/sql/colorlab_printers_phase16_upgrade.sql`.
   - Inserts any missing `permission_role` grants skipped by earlier `role_permissions` typos in seeders `0014`–`0016`.
   - Inserts the 3 missing Phase 13 COD `accounting_event_mappings` rows using the real schema column names.
   - Updates `system_info` (`schema_version = 0029`, `blueprint_phase = Phase 16`).
   - Preserves all existing products, customers, orders, invoices, settings, prefixes, and active/inactive flags.

### Step 4: Restart Node.js Application & Verify
1. Restart the application in **cPanel → Setup Node.js App**.
2. Verify `/api/v1/health` returns healthy status.
3. Sign in as Super Admin and call `GET /api/v1/admin/system/db-health` to verify:
   - `overallStatus: "healthy"` (or review any reported manual-only warnings).
   - Zero missing core roles, zero missing required settings, zero failed migrations.
4. Test:
   - Storefront homepage & `/products` (confirm active published products render; publish/activate products in Admin if catalog is empty).
   - Delivery staff list & assignment (`role_user` fix).
   - CRM Inquiries & Customer Special Pricing (`categories.name_en` fix).
   - Quotations page & pricing calculation.

### Step 5: Rollback Plan
1. If any issue occurs, restore the previous application folder.
2. Restore the phpMyAdmin `.sql` backup taken in Step 1 if database state must be reverted.
3. Restart the Node.js app in cPanel.
