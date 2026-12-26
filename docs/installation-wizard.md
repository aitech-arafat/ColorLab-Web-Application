# ColorLab Printers — Installation Wizard Architecture (`/install`)

- **Seven Verified Steps:**
  1. Welcome & Setup Authorization (`INSTALL_SETUP_SECRET`, constant-time check)
  2. Server & Environment Requirements (Node `>=20.0.0`, writable storage, SQL export)
  3. MySQL Database Connection & Configuration (live ping, safe atomic `.env` write preserving special chars)
  4. Database Migrations & Baseline Seeders (**29** migrations `0001`–`0029`, **16** seeders `0001`–`0016`)
  5. Business Profile & Localization (defaults: Cumilla, `BDT`, `Asia/Dhaka`, EN/BN)
  6. Initial Super Admin Account (bcrypt 72-byte UTF-8 ceiling, no default admin)
  7. Review, Finalization & Permanent Lock (`installed.lock.json` HMAC-signed, dual DB + file lock)
- **Multi-Process Safety:** Uses atomic `O_EXCL` mutex lockfile `backend/storage/private/.installer-mutation.lock` (5-minute stale-lock recovery) alongside the in-process guard to serialize concurrent requests across Passenger/CloudLinux workers.
- **Counts Computed Dynamically:** `installer.service.ts` reads migrations and seeders directly from `backend/database/migrations/` and `backend/database/seeds/` at runtime (zero stale hardcoded counts).
- **Interruption Recovery:** Progress checkpoints are stored safely in `backend/storage/private/installer-state.json`; migrations and seeders track checksums in `schema_migrations` and `schema_seeds`.
- See `INSTALLATION_GUIDE.md` for step-by-step owner instructions.
