# Changelog

## [1.0.0-rc.1] — 2026-12-26 (RELEASE CANDIDATE)

### Added & Hardened (Phase 17A — Production Packaging)
- Added reproducible release packaging script `scripts/package-release.mjs` (`npm run release:package`) generating the compiled cPanel archive, clean full source archive, `release-manifest.json`, and external `SHA256SUMS.txt`.
- Separated build-only and TypeScript packages into `devDependencies` so cPanel `npm ci --omit=dev` installs only the 11 pure-JavaScript runtime dependencies (`bcryptjs`, `cookie-parser`, `cors`, `decimal.js`, `dotenv`, `express`, `helmet`, `multer`, `mysql2`, `nodemailer`, `zod`).
- Upgraded `backend/src/modules/installer/installer.service.ts` with a cross-process atomic lockfile mutex (`.installer-mutation.lock`, `O_EXCL`, 5-minute stale-lock recovery) for multi-process shared hosting safety.
- Updated API `/api/v1/health` and `/api/v1/system/overview` version metadata to `1.0.0-rc.1`.
- Added beginner-friendly cPanel deployment, installation, MySQL, secret management, storage, SEO activation, backup/recovery, upgrade/rollback, troubleshooting, and live verification documentation.

### Added & Verified (Phase 16.1 — SEO Management System & Final SEO Release Gate)
- Added migration `0029_phase16_1_seo_management.sql` (7 SEO tables) and seeder `0016_phase16_1_seo_permissions_and_defaults.sql` (13 `seo.*` permissions).
- Normalized invalid Schema.org `PrintShop` type to recognized `['Organization', 'LocalBusiness']`.
- Enforced single canonical URL strategy (unprefixed English, `/bn` Bengali, `301` redirect from `/en` and `/en/*` preserving query strings).
- Hardened dynamic sitemaps (`/sitemap-products.xml`, `/sitemap-categories.xml`) and dynamic entity routes to serve stale cache or honest HTTP `503` + `Retry-After` on database outages.
- Hoisted `forceNoindex` (`maintenance_mode_enabled` / uninstalled production) across static, product, and category routes.
- Kept strict production CSP (`script-src 'self'`); GA4 stores validated measurement ID only without injecting `gtag.js`.

### Previously Completed (Phases 00–16)
- Complete 18 approved business modules, 11 predefined roles, 262 unique RBAC permissions, 263 domain MySQL tables (+ 2 ledger tables), secure 7-step browser Installation Wizard, and 9 Phase 16 security hardening remediations.
