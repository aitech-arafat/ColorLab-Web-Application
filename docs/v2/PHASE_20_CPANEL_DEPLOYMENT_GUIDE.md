# ColorLab Printers V2.0 — Phase 20: cPanel Deployment Guide

## 1. Pre-Deployment Checklist
1. Take a **full MySQL backup** via cPanel phpMyAdmin or Backup Wizard.
2. Back up your live `.env`, uploaded customer artwork/media directories, and `BACKUP_STORAGE_DIR`.
3. Confirm Node.js version is `>=20.0.0` in cPanel **Setup Node.js App**.

## 2. Database Upgrade (Existing Phase 19 Installations)
Import **`deployment/sql/colorlab_printers_phase20_upgrade.sql`** via phpMyAdmin (or execute `0032_phase20_update_engine.sql` + `0019_phase20_update_engine_permissions_and_defaults.sql` using the app migration/seed runners).

For brand-new installations only, use **`deployment/sql/colorlab_printers_install.sql`**.

## 3. Environment Variables (`.env`)
Review `.env.example` and optionally configure non-secret update settings:
- `UPDATE_RELEASE_CHANNEL=stable`
- `UPDATE_REQUIRE_SIGNATURE=true`
- `UPDATE_ALLOW_DEV_UNSIGNED=false`
- `UPDATE_MAX_PACKAGE_BYTES=52428800`
- `UPDATE_STAGING_DIR=./storage/updates/staging`
- `UPDATE_ALLOWED_REMOTE_HOSTS=` *(comma-separated allowlist; leave empty for manual ZIP only)*
- `UPDATE_TRUSTED_PUBLIC_KEYS=` *(JSON map of keyId → Ed25519 SPKI PEM)*
- `UPDATE_RESTART_MODE=manual_cpanel`

Never commit or upload private signing keys to cPanel.

## 4. Build, Upload & Restart
1. Deploy updated application files without overwriting `.env`, uploads, or existing backups.
2. Run `npm run build` (or upload pre-built artifacts).
3. Restart the Node.js app via cPanel **Setup Node.js App**.
4. Verify `GET /api/v1/health` returns `expectedSchemaVersion: "0032"`, `actualAppliedSchemaVersion: "0032"`, and `schemaStatus: "up_to_date"`.
5. Sign in to the Admin Panel and confirm **System → Updates** displays accurate version and provider statuses.

## 5. Rollback & Recovery
If an upgrade fails after DDL execution, MySQL does not roll back DDL automatically. Restore the pre-upgrade MySQL backup taken in Step 1, restore prior application files, restart Node.js in cPanel, and inspect **Updates Manager → Recovery**.
