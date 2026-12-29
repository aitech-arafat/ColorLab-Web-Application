# ColorLab Printers V2.0 — Phase 18 Deployment Guide (cPanel Safe)

## Pre-Deployment Checklist
1. Take a full MySQL backup (phpMyAdmin export or `mysqldump`).
2. Take a backup of existing application files and `.env`.
3. Confirm Node.js >= 20.0.0 is selected in cPanel Node.js Selector.

## Environment Variables (Add to `.env`)
- `MODULE_STORAGE_DIR=storage/private/modules`
- `MODULE_STAGING_DIR=storage/private/module-staging`
- `MODULE_MAX_PACKAGE_BYTES=15728640`
- `MODULE_REQUIRE_SIGNATURE=true`
- `MODULE_TRUSTED_PUBLIC_KEYS={"key-id":"-----BEGIN PUBLIC KEY-----\n...\n-----END PUBLIC KEY-----"}`

Keep `SETTINGS_ENCRYPTION_KEY` (>= 32 chars) configured for encrypting secret module settings.

## Database Upgrade
Run `deployment/sql/colorlab_printers_phase18_upgrade.sql` once via phpMyAdmin (or run the migration/seeder CLI after uploading). It is additive, idempotent, and preserves all existing data and custom role grants.

## Application Deploy & Restart
1. Upload the built bundle (`dist/`, `backend/dist/`, `package.json`, `modules/`).
2. Restart the Node.js application in cPanel Node.js Selector.
3. Verify `/api/v1/health` and sign in at `${ADMIN_BASE_PATH}/modules` to confirm all 19 built-in modules show `active` / `healthy`.
4. Note: `modules/reference-badge-extension/` is discovered-only and remains uninstalled/inactive unless deliberately installed in a non-production test environment.
