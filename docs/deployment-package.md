# ColorLab Printers — Release Deployment Package Structure

- **Archive:** `ColorLab-Printers-v1.0.0-rc.1-cPanel.zip` (flat application root ready to extract directly into `/home/CPANEL_USERNAME/colorlab-printers`).
- **Source Archive (separate):** `ColorLab-Printers-v1.0.0-rc.1-Source.zip` (for developers/backups only — do not upload to cPanel for runtime).
- **Checksums:** `deployment/artifacts/SHA256SUMS.txt` (generated externally; never embedded inside the same archive).
- **Manifest:** `release-manifest.json` inside the deployment package lists exact version, build ID, timestamp, Node requirement, startup file, counts, runtime dependencies, and file inventory.

## Included in cPanel Archive
- `dist/` — Compiled React frontend (`dist/public/`) and compiled Express backend (`dist/server.js`, `dist/backend/src/`).
- `package.json` & `package-lock.json` — Lean runtime manifest (`11` pure-JS dependencies).
- `.env.example` — Placeholder-only environment template.
- `backend/database/migrations/` (`0001`–`0029`, 29 files) & `backend/database/seeds/` (`0001`–`0016`, 16 files).
- `deployment/sql/colorlab_printers_install.sql` — Verified clean-install phpMyAdmin export.
- Empty persistent directories (`.gitkeep` only): `storage/*` and `backend/storage/private/`.
- Operational documentation & `release-manifest.json`.

## Explicitly Excluded
- `.env` / real secrets / credentials / keys
- `installed.lock.json`, `installer-state.json`, `.installer-mutation.lock`
- `node_modules/`, `.git/`, `.playwright-cli/`, logs, caches, screenshots, private uploads, and test fixtures.

## Rebuilding Locally
```bash
npm run release:package
```
(Requires Node.js `>=20.0.0`, `npm`, and `python3` for cross-platform ZIP creation and verification.)
