# ColorLab Printers V2.0 — Phase 17 Deployment Guide (cPanel Node.js)

## Safe Upgrade Overview
Phase 17 requires **no fresh installation**, **no destructive database changes**, and **no new SQL migration** (`schema_version` remains `0029`). Existing Phase 16 upgrade SQL and live `users` accounts/password hashes remain intact.

## Steps for Shared cPanel Hosting
1. **Back up** existing deployment files and MySQL database before uploading.
2. **Build & upload** the compiled output (`dist/`, `package.json`, and updated runtime files) via cPanel File Manager or Git deployment.
3. **Configure environment variables** in cPanel → **Setup Node.js App**:
   - Optional: set `ADMIN_BASE_PATH=/clp-admin` (default) or a custom 1–2 segment non-reserved path (e.g. `/studio-ops`).
   - Do **not** set `ADMIN_BASE_PATH` to `/admin`, `/api`, `/my-account`, `/products`, or `/install`.
4. **Restart the Node.js application** in cPanel.
5. **Post-deploy verification checklist:**
   - `GET /api/v1/health` returns `ok: true`, `version: "2.0.0-alpha.1"`, `bootstrapState: "ready"`.
   - Public storefront `/` renders normally with zero `"Admin ERP"` links in header, mobile menu, or footer.
   - `GET /admin` returns `404` with `X-Robots-Tag: noindex, nofollow, noarchive`.
   - `GET /clp-admin/login` (or custom `${ADMIN_BASE_PATH}/login`) renders the isolated Administration Sign-In screen.
   - Staff login establishes `cl_admin_sid` cookie separately from storefront `cl_sid`.
   - Customer portal loads at `/my-account` (and `/customer` redirects cleanly to `/my-account`).

## Rollback / Forgotten Path Recovery
- If a custom `ADMIN_BASE_PATH` is forgotten, inspect or remove `ADMIN_BASE_PATH` in cPanel Node.js App Manager and restart — the app automatically recovers to `/clp-admin`.
- If any startup error occurs after deployment, restore the previous `dist/` release artifact and restart the Node.js app (no database rollback required).
