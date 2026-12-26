# ColorLab Printers — Technical SEO Specification

## Crawlable HTML & Metadata Injection
In production (`backend/src/app.ts`), Express injects dynamic server-rendered metadata directly into `dist/public/index.html` before sending the response (metadata + semantic crawlable summary injection, not full React `renderToString` SSR; React 19 replaces `<div id="root">` on mount without duplicate headings or hidden SEO-only DOM):
- Accurate `<html lang="en|bn">`, unique `<title>`, `<meta name="description">`, `<meta name="robots">`, `<link rel="canonical">`.
- Reciprocal `hreflang` links for `en`, `bn`, and `x-default`.
- OpenGraph (`og:type`, `og:site_name`, `og:title`, `og:description`, `og:url`, `og:locale`, `og:locale:alternate`, optional `og:image` + `og:image:alt`) and X Card tags.
- Safe JSON-LD (`<script type="application/ld+json">`) escaped with `\u003c`, `\u003e`, `\u0026`, `\u2028`, `\u2029` to prevent script breakout.
- Crawlable `<div data-seo-ssr="true">` summary with semantic `<h1>`, optional breadcrumb navigation (`<nav aria-label="Breadcrumb">`), optional `<figure><img></figure>` with alt text, concise copy, and primary internal links.
- Production CSP remains strict (`script-src 'self'`). JSON-LD is non-executable data and works without loosening CSP. GA4 measurement ID validation is stored in settings without injecting external `gtag.js` scripts.

## Indexing & Sitemap Hygiene
- Private/transactional paths (`/admin/*`, `/customer/*`, `/install`, `/api/*`, `/login`, `/register`, `/verify-email`, `/forgot-password`, `/reset-password`, `/cart`, `/checkout`), `noindex` pages, and error responses (`>= 400`) emit `Cache-Control: private, no-store` and are excluded from all sitemaps and blocked in `/robots.txt`.
- Maintenance mode (`MAINTENANCE_MODE_OVERRIDE=true` or `maintenance_mode_enabled=true`) and uninstalled production environments force `noindex,nofollow` on public pages (static, product, and category routes).
- Dynamic sitemaps (`/sitemap-products.xml`, `/sitemap-categories.xml`) never return misleading empty HTTP `200` responses during MySQL outages; they serve last-known-good XML with `X-Sitemap-Cache: stale-while-error` or return HTTP `503` with `Retry-After: 300` and `Cache-Control: no-store`.
- Dynamic `/products/:slug` and `/categories/:slug` routes return HTTP `503` with `noindex,nofollow` and `Retry-After: 120` when MySQL is unavailable (no fabricated slug-guessed indexable pages).
- Unknown public URLs return HTTP `404` with `noindex,follow` and aggregate into `seo_404_logs`.
- Quote-only / zero-priced products omit `Offer` in Product JSON-LD to avoid fabricated pricing.
- `Organization`/`LocalBusiness` JSON-LD uses only recognized Schema.org types (`LocalBusiness`, `Store`, `ProfessionalService`, `Organization` — never invalid `PrintShop`) and omits `geo`, `openingHours`, and `aggregateRating` unless verified values exist.

## Locale Routing & Single Canonical Strategy
English uses unprefixed canonical URLs (`/`, `/products`, `/services`) and Bengali uses the `/bn` prefix (`/bn`, `/bn/products`, `/bn/services`). Requests to `/en` or `/en/...` return HTTP `301` redirects to the unprefixed English path preserving query strings. Reciprocal `hreflang` links and canonical URL normalization strip tracking parameters (`utm_*`, `fbclid`, `gclid`).
