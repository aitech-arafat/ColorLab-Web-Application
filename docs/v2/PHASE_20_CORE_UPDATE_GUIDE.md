# ColorLab Printers V2.0 — Phase 20: Core Update Guide

## 1. Shared cPanel Node.js Strategy
ColorLab Printers runs on shared cPanel Node.js hosting, where live self-replacing binaries and unattended process restarts are unsafe. Accordingly:
- `runtimeSupportsAutomaticCoreSwitch` defaults to `false`.
- Core updates execute in **`assisted_manual_cpanel`** mode: the engine validates signatures, verifies compatibility, checks backup prerequisites, stages the release, and outputs exact manual deployment steps.

## 2. Core Upgrade Procedure
1. Check **Updates Manager → Overview** for live running vs expected vs actual applied schema versions.
2. Take a verified **full MySQL backup** via cPanel phpMyAdmin / Backup Wizard (plus `.env` and uploads).
3. Stage and verify the signed core release ZIP in **Manual ZIP Update** (or verify checksum against `.sha256` sidecar).
4. Generate an update plan and confirm backup readiness (`manualBackupConfirmed`).
5. Enable maintenance mode (automatically managed by the update coordinator during execution).
6. Deploy verified release files via cPanel File Manager / Git without overwriting `.env`, uploads, or private backups.
7. Run pending SQL migrations and idempotent baseline seeders.
8. Restart the Node.js application inside cPanel **Setup Node.js App**.
9. Verify `GET /api/v1/health` and confirm `schemaStatus` matches `'up_to_date'`, then disable maintenance mode if still active.
