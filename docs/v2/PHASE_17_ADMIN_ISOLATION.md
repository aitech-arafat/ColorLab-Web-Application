# ColorLab Printers V2.0 — Phase 17 Administration Isolation

## Default & Configurable URL Structure
- **Default Administration URL:** `/clp-admin`
- **Default Administration Login:** `/clp-admin/login`
- **Configurable Environment Variable:** `ADMIN_BASE_PATH` (validated in `backend/src/core/configuration/adminPath.ts`)
- **Legacy `/admin` Route:** Returns HTTP `404` (`noindex, nofollow, noarchive`) when `ADMIN_BASE_PATH` differs from `/admin` (never redirects to or reveals the active admin path).

## Public Link Removal
All public `"Admin ERP"` / `/admin` navigation links were removed from:
- `frontend/src/layouts/PublicLayout.tsx` (desktop account dropdown, mobile drawer, footer) — even when a user is signed in with a staff role.
- `frontend/src/pages/auth/AuthPages.tsx` (storefront login redirects to `/my-account`, never to admin).
- `frontend/src/layouts/CustomerLayout.tsx` (zero admin links).

## Avoiding Route Leakage
- `ADMIN_BASE_PATH` is **never** returned in `/api/v1/public/settings`, `/api/v1/health`, `/api/v1/system/overview`, or `sitemap.xml`.
- `robots.txt` disallows `/admin`, `/clp-admin`, and `/my-account` statically, without leaking custom hidden `ADMIN_BASE_PATH` values.
- Express injects `<meta name="clp-admin-base" content="..." />` via `injectAdminBasePathMeta()` **only** when serving a request whose path already matches `ADMIN_BASE_PATH`.
- All admin, customer portal, and installer responses carry `X-Robots-Tag: noindex, nofollow, noarchive` and `Cache-Control: private, no-store`.

## Session Cookie Isolation
- Reuses the single authoritative `users` table, bcrypt password hashes, lockout policy, CSRF tokens, and audit log tables — **no duplicate user database**.
- **Storefront / Customer Cookie:** `cl_sid`
- **Admin Application Cookie:** `cl_admin_sid`
- `/api/v1/admin/auth/*` and `/api/v1/admin/core/*` authenticate **strictly** against `cl_admin_sid` (`authenticateAdminOptional`) and verify non-customer role eligibility (`isAdminEligibleRoles`). A customer-only session or even a staff storefront `cl_sid` cookie cannot authenticate `/api/v1/admin/auth/me` or `/api/v1/admin/core/info`.
- Logging out of the admin workspace clears only `cl_admin_sid` and preserves any active storefront customer session.

## Recovery Procedure for Forgotten Custom `ADMIN_BASE_PATH`
1. Open cPanel → **Setup Node.js App** → select ColorLab Printers.
2. Inspect or remove/reset the `ADMIN_BASE_PATH` environment variable (or set it to `/clp-admin`).
3. Restart the Node.js application.
4. Access the administration login screen at `/clp-admin/login`.
