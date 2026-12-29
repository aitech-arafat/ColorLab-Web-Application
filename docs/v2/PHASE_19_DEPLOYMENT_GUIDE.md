# Phase 19 — cPanel Deployment Guide

## Prerequisites
1. Complete a full **phpMyAdmin export or `mysqldump` backup** of the production database.
2. Back up the current application directory and `.env` file.
3. Ensure Node.js `>=20.0.0` is active on your hosting environment.

## Step 1 — Apply Incremental Database Upgrade
For existing deployments (Phases 01–18), execute:
```text
deployment/sql/colorlab_printers_phase19_upgrade.sql
```
via phpMyAdmin (Import tab) or `mysql` CLI.
- Creates 4 new tables (`theme_registry`, `theme_settings`, `theme_preview_sessions`, `theme_lifecycle_history`).
- Adds 11 `themes.*` permissions via `INSERT IGNORE INTO permission_role`.
- Inserts 5 non-secret defaults in `settings`.
- Records `0031` and `0018` checksums in `schema_migrations` and `schema_seeds`.
- Safe and idempotent; does not drop or modify existing business data.

For brand-new empty databases only, use `deployment/sql/colorlab_printers_install.sql` (or the Phase 15 browser installer).

## Step 2 — Configure Optional Environment Variables
Review `.env.example` for the non-secret `THEME_*` keys:
- `THEME_STORAGE_DIR` (default: `storage/themes`)
- `THEME_STAGING_DIR` (default: `storage/themes-staging`)
- `THEME_MAX_PACKAGE_BYTES` (default: `15728640` / 15 MB)
- `THEME_REQUIRE_SIGNATURE` (default: `true` — keep enabled in production)
- `THEME_TRUSTED_PUBLIC_KEYS` (JSON map of `{ "keyId": "-----BEGIN PUBLIC KEY-----..." }` for signed uploaded theme ZIPs)
- `THEME_PREVIEW_TTL_MINUTES` (default: `30`)

Do **not** commit private signing keys to the server or repository.

## Step 3 — Deploy Build & Restart Node.js App
1. Upload built `dist/`, updated `backend/`, `themes/`, and `deployment/` artifacts (do not overwrite production `.env` or `storage/`).
2. Run `npm ci --omit=dev` (or platform dependency sync) if dependencies changed.
3. Restart the Node.js application from cPanel Node.js Selector.
4. On boot, `themeEngineService.initialize()` registers `colorlab-classic` as the active protected fallback (if no other theme is active), discovers `/themes/*` without auto-activating them, and synchronizes with MySQL.

## Step 4 — Post-Deployment Verification
1. Verify `GET /api/v1/public/theme/active` returns `colorlab-classic` with `--brand-navy: #142B4A`.
2. Open `<ADMIN_BASE_PATH>/appearance` as `super_admin` and inspect the **Themes** and **Theme Health** tabs.
3. Verify the public storefront renders cleanly with `<style id="clp-theme-tokens">` in the initial HTML source.
4. Confirm `/themes/colorlab-reference-theme` appears only as `discovered` (non-production, not activated).

## Rollback Plan
If any issue occurs after switching themes or deploying Phase 19:
- Switch back to `colorlab-classic` inside `<ADMIN_BASE_PATH>/appearance` (preserves customizations).
- If reverting the application release, restore the backed-up code directory and restart Node.js. The 4 new additive Phase 19 tables do not interfere with Phases 01–18 tables.
