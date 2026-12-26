# ColorLab Printers — Backup & Recovery Guide

**Never** store backups inside `public_html` or any publicly reachable directory.

## What to Back Up Regularly
1. **MySQL Database:** Export via cPanel **phpMyAdmin → Export** (SQL, UTF-8, include structure + data) or your host's automated backup tool.
2. **Persistent Storage:** Archive `storage/media/`, `storage/private/` (artwork, customer documents, QC/payment/delivery/inventory evidence, quotations).
3. **Installer Lock & State:** Back up `backend/storage/private/installed.lock.json`.
4. **Environment & Secrets:** Secure offline encrypted copy of `.env` (especially `SESSION_SECRET`, `SETTINGS_ENCRYPTION_KEY`, and DB credentials).
5. **Release Record:** Record current version (`1.0.0-rc.1`) and `release-manifest.json` build ID.

## Restoration Verification
- Always test database + file restoration in an **isolated staging database/folder**, never directly over live production without a fresh safety snapshot.
- After restoring, verify `/api/v1/ready`, login, private file downloads, and accounting trial balance before reopening traffic.
