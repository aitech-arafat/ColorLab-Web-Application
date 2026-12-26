# ColorLab Printers — SEO Management Guide (Owner & Staff)

This guide explains how to manage search engine optimization directly inside **Admin ERP → SEO Manager** (`/admin/seo`).

## Key Features
- **Overview**: Review public page coverage, products/categories missing metadata, active redirects, open 404 logs, missing image alt text, latest audit scores, and honest webmaster connection statuses.
- **Global & Local SEO**: Update site names (EN/BN), preferred HTTPS canonical origin, dynamic title templates (`{site_name}`, `{page_title}`, `{product_name}`, `{category_name}`, `{separator}`, `{location}`), default social image, Schema.org toggles, and verified LocalBusiness details (Laksam Bypass, Cumilla, `01575820538`). Leave coordinates, opening hours, or Google Business Profile URL blank until verified.
- **Pages, Products & Categories SEO**: Edit bilingual EN and বাংলা SEO titles, meta descriptions, focus keywords, canonical URLs, social images/alt text, robots directives (`index`/`noindex`, `follow`/`nofollow`), and sitemap inclusion. Preview desktop and mobile search snippets and run live content analysis.
- **Sitemaps & Robots.txt**: Preview `/sitemap.xml`, `/sitemap-pages.xml`, `/sitemap-categories.xml`, `/sitemap-products.xml`, and `/robots.txt`. Adding `Disallow: /` requires explicit confirmation.
- **Redirects & 404 Monitor**: Create 301/302 internal redirects, convert open 404 URLs to redirects in one click, and rely on automatic 301 redirects when a product or category slug changes. External/open redirects and loops are blocked.
- **Image SEO**: Find product images missing EN or BN alt text and update them inline.
- **Technical SEO Audit**: Run a bounded scan of public pages, active products, canonicals, hreflang, schema, and redirect chains; results persist in `seo_audit_runs` and `seo_audit_findings`.
- **Webmaster Tools & GA4**: Store Google Search Console verification token, Bing verification token, and GA4 measurement ID (`G-XXXXXXXXXX`). Status stays `Not Connected` or `Configured (Unverified)` until live external verification occurs.
- **Bulk Editor, Import/Export & History**: Bulk update robots settings (mass `noindex` of 3+ items requires confirmation), export sanitized JSON/CSV/XLSX backups, dry-run validate JSON imports, and restore previous SEO settings from change history.

## Scope Note
ColorLab Printers does not include a blog/article CMS in the approved Master Blueprint, so blog SEO is intentionally out of scope.
