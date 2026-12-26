# ColorLab Printers — Testing Summary

## Executed Checks (Phases 01 through 11)
- `npm run build` — Vite React production bundle + Express TypeScript compilation (`tsc -p tsconfig.server.json`).
- `npm run lint` — Strict TypeScript verification (`tsconfig.json` + `tsconfig.server.json`).
- `npx --yes tsx --test backend/tests/*.pure.test.ts` — Deterministic `node:test` pure-logic unit suites across 7 files (41 tests passing):
  - `pricing.pure.test.ts`: `decimal.js` precision, conversions, imposition, 16 pricing methods, discounts/VAT, and tier overlap checks.
  - `cart-checkout.pure.test.ts`: canonical `spec_hash`, coupon eligibility & stacking, BDT checkout totals, advance policy specificity, and BD phone/address validation.
  - `orders-quotations.pure.test.ts`: `CLP-ORD`/`CLP-QTN` formatting, 19-status workflow transition guards, customer cancellation eligibility, Asia/Dhaka quotation expiry, magic-byte sniffing, path traversal blocking, and text sanitization.
  - `artwork.pure.test.ts`: 6-stage artwork workflow transition guards, magic-byte & SVG XSS rejection, JPEG/PNG DPI parsing, explicit `v1.0` approval rules, and multi-item Production Release Gate evaluation.
  - `erp-crm.pure.test.ts`: `Asia/Dhaka` date range math, CSV formula-injection neutralization & UTF-8 Bengali CSV round-trip, pure-Node XLSX parser, BD phone duplicate scoring, `PHASE_12_LEDGER_REQUIRED` credit guard, RBAC visibility scoping, and private document magic-byte / traversal security.
  - `production.pure.test.ts`: pre-production order/artwork/advance eligibility, 10-stage transition gates & order status mapping, routing templates & sequential dependencies, `Asia/Dhaka` scheduling conflict detection & manual duration `'unavailable'` handling, `decimal.js` material imposition & Phase 11 request mapping, quantity overproduction cap, cost variance & redaction, Quality & Completion Gate, and safe QR SVG / HTML escaping / QC evidence traversal blocks.
  - `inventory-purchases.pure.test.ts`: FIFO & Weighted Average `decimal.js` valuation layers & `'unconfigured'` detection, negative-stock enforcement, unit conversion factors, landed-cost pro-rata allocation, 3-way PO/GRN/Invoice match variance detection, dual-control PO self-approval rejection, Code 128B & QR SVG generation with XML escaping, and CSV formula-injection neutralization.
- `npm test` — Vitest API & integration suites across 11 files (79/79 tests passing): `foundation.test.ts`, `database.test.ts`, `auth.test.ts`, `public-web.test.ts`, `catalog.test.ts`, `pricing.test.ts`, `commerce.test.ts`, `artwork.test.ts`, `erp-crm.test.ts`, `production.test.ts`, and `inventory-purchases.test.ts`.
- `npm run db:export-sql` — Generates `deployment/sql/colorlab_printers_install.sql` directly from all 25 migrations (202 domain tables) and 12 baseline seeders (177 unique permissions).
- **Headless Chromium (`playwright-cli`) Verification:** Verified rendered UI across desktop (`1440×900`) and mobile (`390×844`) viewports with zero runtime console errors.

## Pending Live Environment Checks
Live external MySQL execution tests (real MySQL 8/MariaDB `InnoDB` CRUD against cPanel DB) and live cPanel SMTP delivery tests remain **NOT RUN** in this preview container (external credentials not configured).
