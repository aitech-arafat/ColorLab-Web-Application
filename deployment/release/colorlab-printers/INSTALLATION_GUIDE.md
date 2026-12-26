# ColorLab Printers — Browser Installation Wizard Guide (`/install`)

After deploying `ColorLab-Printers-v1.0.0-rc.1-cPanel.zip` and starting the Node.js app over HTTPS, open:

**`https://colorlabprinters.com/install`**

## The Seven Verified Installation Steps
1. **Welcome & Setup Authorization:** Enter your `INSTALL_SETUP_SECRET` (validated constant-time; minimum 16 chars, high-entropy 32-byte hex recommended).
2. **Server & Environment Requirements:** Verifies Node.js runtime (`>=20.0.0`), writable storage directories, clean-install SQL export presence, and persistent secret configuration.
3. **MySQL Database Connection & Configuration:** Enter the hosting-provider MySQL hostname (often `localhost`, not guaranteed—confirm with your host), port (`3306`), prefixed database name, prefixed username, and password. Tests real connectivity and safely persists `.env` atomically (preserving special characters in passwords).
4. **Database Migrations & Baseline Seeders:** Runs all **29** ordered SQL migrations (`0001`–`0029`) and **16** idempotent baseline seeders (`0001`–`0016`) creating **263** domain tables (+ 2 ledger tables) and **262** unique RBAC permissions. Safe to resume if interrupted.
5. **Business Profile & Localization:** Confirm ColorLab Printers defaults (`Laksam Bypass, Cumilla, Bangladesh`, `https://colorlabprinters.com`, `BDT`, `Asia/Dhaka`, English & বাংলা).
6. **Initial Super Admin Account:** Create your own unique Super Admin email and strong password (no default admin password exists anywhere in the package). Password length respects bcrypt's 72-byte UTF-8 safety ceiling.
7. **Review, Finalization & Permanent Lock:** Re-checks all critical gates, verifies persistent signing secret exists, writes installation metadata to MySQL, creates signed `backend/storage/private/installed.lock.json` atomically (mode `0600`), and permanently locks the installer across restarts.

## Optional Manual phpMyAdmin Schema Import
If your host times out during Step 4, you may pre-import `deployment/sql/colorlab_printers_install.sql` into a **brand-new empty database** via phpMyAdmin, then return to `/install` to complete Steps 5–7. See `docs/manual-phpmyadmin-installation.md`.

## Security Reminders
- **Never** delete `backend/storage/private/installed.lock.json`.
- **Never** remove `SESSION_SECRET` or `SETTINGS_ENCRYPTION_KEY` (required for lock signature verification and encrypted settings).
- After installation is permanently locked, keep `/install` blocked and proceed to `docs/post-installation-checklist.md`.
