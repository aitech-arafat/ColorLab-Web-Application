# ColorLab Printers V2.0 — Phase 17 Security Report

## Implemented Security Hardening
1. **Admin Surface Isolation:** Removed all public `"Admin ERP"` / `/admin` navigation links from storefront header dropdown, mobile drawer, footer, customer portal, and public login redirects.
2. **Configurable Non-Leaking Admin Path:** `ADMIN_BASE_PATH` (default `/clp-admin`) is validated strictly against reserved prefixes, traversal sequences, encoding tricks, and excessive segment depth. It is **never** exposed in `/api/v1/public/settings`, `/api/v1/health`, `/api/v1/system/overview`, or `sitemap.xml`.
3. **Scoped Meta Injection:** `<meta name="clp-admin-base">` is injected server-side **only** on HTTP requests matching the configured `ADMIN_BASE_PATH`, with HTML attribute escaping.
4. **Legacy Route Retirement:** Requests to `/admin` return HTTP `404` (`noindex, nofollow, noarchive`) when `ADMIN_BASE_PATH` is not `/admin`.
5. **Dual-Cookie Session Isolation:** Admin auth endpoints (`/api/v1/admin/auth/*`) and core endpoints (`/api/v1/admin/core/*`) accept **only** `cl_admin_sid` and enforce non-customer role eligibility (`isAdminEligibleRoles`). Customer `cl_sid` cookies cannot authenticate admin login state or core endpoints.
6. **CSRF & Rate Limiting:** Isolated admin auth enforces CSRF double-submit protection and dedicated rate limiting (`admin-auth-login`: 10 attempts / 15 min per IP+email).
7. **Open-Redirect Protection:** `resolveSafeInternalRedirect()` and `resolveSafeRedirect()` block external origins, protocol-relative URLs (`//`), backslashes, CRLF, URI schemes, and cross-surface escapes.
8. **Search Engine & Caching Controls:** `X-Robots-Tag: noindex, nofollow, noarchive` and `Cache-Control: private, no-store` enforced across admin, customer portal, and installer surfaces.
9. **Secret Redaction:** `redactSecrets()` recursively masks passwords, secrets, tokens, API keys, encryption keys, and `ADMIN_BASE_PATH`.
10. **No Dynamic Code Execution:** Hooks and events execute only registered in-process TypeScript callbacks with error isolation and filter output validation.
11. **Dependency Audit:** `bun audit` reported **0 vulnerabilities** across 273 packages.

## Residual / Blocked Verification Items
- Live MySQL end-to-end login/session-rotation/revocation test could not run in this container (no live MySQL service).
- Live SMTP email verification test could not run in this container (no live SMTP credentials).
