# ColorLab Printers — Phase 17C Live Verification Checklist

All items below are currently **NOT RUN** (require owner-managed cPanel hosting and live MySQL). Use an **isolated staging database** for synthetic business/financial acceptance tests — never pollute the production ledger with test transactions.

## Core Infrastructure & Security
- [ ] Live MySQL / MariaDB connection verified (record exact server version)
- [ ] All 29 migrations (`0001`–`0029`) and 16 seeders (`0001`–`0016`) executed cleanly
- [ ] Schema integrity confirmed (263 domain tables + 2 ledger tables = 265, 262 unique permissions)
- [ ] Complete 7-step browser installation completed over HTTPS
- [ ] Initial Super Admin created and login succeeds
- [ ] Permanent lock verified (`410 INSTALLER_LOCKED`) before and after Node.js restart
- [ ] `/api/v1/health` (`200`) and `/api/v1/ready` (`200`) verified
- [ ] Authenticated Admin ERP, Customer Portal, and Staff workspaces load cleanly
- [ ] RBAC & resource-scoping authorization checks verified
- [ ] Private file upload & authenticated download verified (headers: `nosniff`, `private, no-store`)
- [ ] Persistent storage survives app restart
- [ ] Production backup & isolated restoration verified

## Business Workflow Acceptance (Isolated Test DB Only)
- [ ] Category, product, variant & dynamic pricing calculation (EN & BN)
- [ ] Customer registration, quotation, cart, checkout & order creation
- [ ] Payment verification, refunds & double-entry journal balancing
- [ ] Artwork upload, prepress review, customer proof approval & production release
- [ ] Production job card, QC pass/rework, inventory reservation & material issuance
- [ ] Shipment, delivery proof, courier tracking & COD settlement
- [ ] Financial reconciliation (receivables, payables, trial balance, P&L, balance sheet, inventory valuation)

## Live SEO Verification
- [ ] Real MySQL product & category raw HTML metadata, image `alt`, breadcrumbs, canonical, `hreflang`, and `Product` JSON-LD verified
- [ ] Product/category slug change generates automatic `301` redirect and updates sitemap
- [ ] `/robots.txt`, `/sitemap.xml`, `/sitemap-pages.xml`, `/sitemap-products.xml`, `/sitemap-categories.xml` verified live

## Optional External Services
- [ ] SMTP email delivery (verification/reset/notifications)
- [ ] SMS / WhatsApp providers (optional)
- [ ] Payment gateway & courier sandbox/live webhooks (optional)
- [ ] Google Search Console & Bing Webmaster ownership verification (optional)
