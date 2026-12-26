# ColorLab Printers — Production Troubleshooting Guide

| Symptom / Code | Likely Cause | Safe Resolution |
|---|---|---|
| App fails to start / syntax error | Wrong Node.js version or wrong startup file | Select **Node.js 22 LTS** (min `20.0.0`); set startup file to `dist/server.js`. |
| `MODULE_NOT_FOUND` on startup | Production dependencies not installed | Run panel **NPM Install** or `npm ci --omit=dev`. |
| `503 FRONTEND_NOT_BUILT` | `dist/public/` missing or nested inside extra folder | Extract `ColorLab-Printers-v1.0.0-rc.1-cPanel.zip` directly into app root. |
| `503` on `/api/v1/ready` | MySQL unconfigured, unreachable, or migrations pending | Verify `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, and complete `/install` Step 4. |
| `ECONNREFUSED` / `ER_ACCESS_DENIED_ERROR` | Wrong MySQL host/user/password or missing privileges | Confirm exact cPanel prefixed names and grant ALL PRIVILEGES on that DB only. |
| `410 INSTALLER_LOCKED` | Installation already locked | Normal post-install behavior; sign in at `/login`. Never delete the lock file to reset prod. |
| `409 INSTALL_BUSY` | Concurrent installer request or stale mutex | Wait a few seconds and retry (`.installer-mutation.lock` auto-clears stale locks >5 min). |
| `409 SYMLINK_TARGET_REJECTED` | Symlink used for `.env` or lock target | Replace symlink with real regular file inside app root. |
| `503 SIGNING_SECRET_MISSING` | `SESSION_SECRET` / `SETTINGS_ENCRYPTION_KEY` missing or <16 chars | Generate 32-byte random hex secrets and set in env. |
| `403` / CSRF validation error | `APP_URL` mismatch or HTTP instead of HTTPS | Confirm `APP_URL=https://colorlabprinters.com` and access site over HTTPS. |
| Cookies not persisting | `COOKIE_SECURE=true` over plain HTTP | Enable AutoSSL / HTTPS (or `COOKIE_SECURE=auto` behind proxy). |
| `503` on `/sitemap-products.xml` | MySQL unavailable (honest outage handling) | Restore MySQL connectivity; never fake empty `200` sitemaps. |
| Storage write error (`EACCES`) | Directory not owned/writable by Node user | Set ownership to your cPanel user and mode `0750`/`0755` (**never** `777`). |
| Unknown `/api/v1/*` returns `404` JSON | Expected API behavior | Check endpoint URL and method. |

**Do NOT** disable CSP, CSRF, authentication, or lock checks to work around errors.
