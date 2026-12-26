# ColorLab Printers — Release Notes (`1.0.0-rc.1`)

- **Release Status:** `RELEASE CANDIDATE` (NOT yet live-production-verified; pending Phase 17B hosting installation and Phase 17C live verification).
- **Application Name:** ColorLab Printers (`কালারল্যাব প্রিন্টার্স`)
- **Version:** `1.0.0-rc.1`
- **Database Schema:** 29 ordered migrations (`0001`–`0029`), 16 baseline seeders (`0001`–`0016`), 263 domain tables + 2 ledger tables (265 total), 262 unique RBAC permissions.
- **Target Hosting:** Node.js-enabled shared cPanel hosting (`Node.js 22 LTS` recommended; minimum `20.0.0`).
- **Startup Entry Point:** `dist/server.js` (no server-side TypeScript/Vite compilation required).

## Included Capabilities
- Bilingual public storefront (`en` / `bn`), dynamic printing pricing engine (16 methods), shopping cart, checkout, custom quotations, and 19-status order management.
- Artwork requests, prepress review, versioning, customer proof approval, and production release gate.
- Production management, job cards, press scheduling, QC, rework/reprints, costing, packaging, and staff workspace.
- Multi-warehouse inventory, FIFO/weighted-average valuation, suppliers, purchase orders, GRN QC, and 3-way matching.
- Payments, refunds, invoicing, and double-entry accounting ledger.
- Delivery management, shipments, couriers, delivery staff workspace, and COD settlement.
- Notifications, 12 centralized live-query report families, business settings, and system configuration.
- Professional SEO Management System (metadata, bilingual hreflang, valid `LocalBusiness` JSON-LD, dynamic sitemaps, `robots.txt`, redirects, 404 logs, audits, bulk editor, import/export, webmaster verification tags).
- Secure 7-step browser Installation Wizard (`/install`) with permanent locking.

## Artifacts Generated in Phase 17A
See `deployment/artifacts/SHA256SUMS.txt` and `release-manifest.json` for exact build ID, file sizes, and SHA-256 checksums:
1. `ColorLab-Printers-v1.0.0-rc.1-cPanel.zip` — Compiled production deployment archive.
2. `ColorLab-Printers-v1.0.0-rc.1-Source.zip` — Clean full source code archive.
3. `deployment/sql/colorlab_printers_install.sql` — Optional clean-install phpMyAdmin SQL export.

## Important Pre-Launch Caveats
- Live MySQL/MariaDB execution, 7-step browser installation, HTTPS/cPanel Passenger startup, authenticated E2E workflows, SMTP/SMS/WhatsApp/payment/courier integrations, and Search Console/Bing ownership verification have **NOT** yet been run against a live host.
- GA4 stores and validates a measurement ID (`G-XXXXXXXXXX`) only; `gtag.js` script injection is **not** enabled under the strict production CSP (`script-src 'self'`).
- Do **not** submit the site to search engines while installation is incomplete or maintenance mode is active.
