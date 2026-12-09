# ColorLab Printers — SEO & Structured Data

## Route-Level Metadata (`frontend/src/components/SeoHead.tsx`)
- Updates `document.title`, `<meta name="description">`, `<link rel="canonical">`, OpenGraph (`og:title`, `og:description`, `og:url`), Twitter Card tags, and robots directives per route.
- Auth-status, cart/portal, and 404 routes apply `noindex,nofollow` when appropriate.

## Schema.org JSON-LD
- Homepage emits verified `LocalBusiness` and `FAQPage` JSON-LD using only owner-verified address (`Laksam Bypass, Cumilla`), phone (`01575820538`), website (`https://colorlabprinters.com`), and FAQ entries—with zero fabricated ratings, opening hours, or emails.

## Static Crawler Files (`frontend/public/`)
- `robots.txt`: Permits public storefront crawling and disallows `/admin`, `/customer`, and `/api/`.
- `sitemap.xml`: Lists all core storefront, division, service, quote, support, and policy routes.
