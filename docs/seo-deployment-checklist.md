# ColorLab Printers — Live SEO Activation Checklist

Do **NOT** submit sitemaps or request indexing while installation is incomplete or maintenance mode is active.

1. Confirm canonical origin `APP_URL=https://colorlabprinters.com` (no trailing slash).
2. In Admin ERP → **SEO Manager**, verify global EN/BN site names, title templates, and local business details (`Laksam Bypass, Cumilla, Bangladesh`, real phone/email — do not invent coordinates, hours, or ratings).
3. Verify unprefixed English URLs (`/`, `/products`, `/services`) and Bengali URLs (`/bn`, `/bn/products`, `/bn/services`), and confirm `/en/*` returns `301` to unprefixed English.
4. Verify `/robots.txt` allows public pages, blocks `/admin`, `/customer`, `/install`, `/api/`, `/cart`, `/checkout`, and points to `https://colorlabprinters.com/sitemap.xml`.
5. Verify `/sitemap.xml`, `/sitemap-pages.xml`, `/sitemap-categories.xml`, and `/sitemap-products.xml` return valid XML with real database records.
6. Inspect live raw HTML (`curl -s https://colorlabprinters.com/products/<real-slug>`) for unique title, description, canonical, `hreflang`, breadcrumb, image `alt`, and valid JSON-LD (`['Organization', 'LocalBusiness']` + `Product`).
7. Configure **Google Search Console** & **Bing Webmaster Tools** meta verification tokens in Admin ERP → SEO Manager (optional). External ownership verification and Search Console API OAuth are **not** connected by default.
8. Submit `https://colorlabprinters.com/sitemap.xml` **only after** Phase 17C public launch approval.
9. Monitor crawl/index coverage and 404 logs inside SEO Manager.
10. **GA4 Note:** Only measurement ID (`G-XXXXXXXXXX`) validation/storage is included in `1.0.0-rc.1`; `gtag.js` script injection is not enabled under the strict production CSP (`script-src 'self'`).
