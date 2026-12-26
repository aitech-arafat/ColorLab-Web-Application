# ColorLab Printers — SEO System Architecture (Phase 16.1)

## Database Schema (`0029_phase16_1_seo_management.sql`)
Adds 7 InnoDB `utf8mb4` tables (total **263** domain tables across **29** migrations and **16** baseline seeds):
1. `seo_metadata`: Bilingual (`en`/`bn`) overrides for `page`, `product`, `category`, and `service` entities.
2. `seo_redirects`: Persistent 301/302 internal redirect rules (`manual`, `auto_slug_change`, `404_resolution`, `import`) with hit tracking.
3. `seo_404_logs`: Privacy-conscious aggregated public 404 monitor (query strings stripped, bots/assets/private routes excluded).
4. `seo_audit_runs` & `seo_audit_findings`: Persisted technical SEO audit runs and categorized bilingual findings.
5. `seo_change_history`: Field-level SEO mutation history supporting safe settings restore.
6. `seo_integration_configs`: Non-secret provider status for Google Search Console, Bing Webmaster, and GA4.

## RBAC Permissions (`0016_phase16_1_seo_permissions_and_defaults.sql`)
Adds **13** granular `seo.*` permissions (total **262** unique permissions):
`seo.view`, `seo.manage_settings`, `seo.manage_metadata`, `seo.manage_redirects`, `seo.manage_sitemaps`, `seo.manage_robots`, `seo.manage_schema`, `seo.run_audit`, `seo.manage_integrations`, `seo.bulk_edit`, `seo.import`, `seo.export`, `seo.view_history`.

- `super_admin` and `admin`: all 13 permissions.
- `manager`: `seo.view`, `seo.manage_metadata`, `seo.manage_redirects`, `seo.run_audit`, `seo.view_history`.

## Backend Modules
- `backend/src/modules/seo/seo.pure.ts`: Pure deterministic template engine, canonical & hreflang resolver, safe JSON-LD serializer, Schema.org builders, Unicode-aware EN/BN analyzer, XML sitemap builder, robots.txt validator, redirect loop/chain detector, verification/GA4 token validators, and import validator.
- `backend/src/modules/seo/seo.service.ts`: Database-backed service reusing `reports.pure.ts` for CSV/XLSX formula-safe exports, with bounded caching and graceful fallback when MySQL is unavailable.
- `backend/src/modules/seo/seo.ssr.ts`: Server-side HTML `<head>` metadata + crawlable `<div data-seo-ssr="true">` injector and internal redirect middleware.
- `backend/src/modules/seo/seo.routes.ts`: Root SEO routes (`/robots.txt`, `/sitemap.xml`, `/sitemap-pages.xml`, `/sitemap-products.xml`, `/sitemap-categories.xml`), public API (`/api/v1/public/seo/meta`), and RBAC/CSRF-protected admin API (`/api/v1/admin/seo/*`).

## Slug-Change Auto-Redirect Hooks
`categories.service.ts` and `catalog.service.ts` automatically record EN and `/bn` 301 redirects in `seo_redirects` whenever a category or product slug changes.
