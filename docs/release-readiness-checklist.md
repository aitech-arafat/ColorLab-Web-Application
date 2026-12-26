# ColorLab Printers — Release Readiness Checklist (`1.0.0-rc.1` — Phase 17A)

## Release Gate Status (Section 58)
| Gate | Status | Evidence |
|---|---|---|
| `RELEASE CANDIDATE BUILT` | **COMPLETED** | `npm run build` / `compile_applet`, `lint_applet` 0 errors, 187/187 tests |
| `DEPLOYMENT PACKAGE VERIFIED` | **COMPLETED** | `npm run release:package`, clean-room `npm ci --omit=dev`, startup, secret scan, Chromium check |
| `HOSTING CONFIGURED` | **NOT RUN** | Pending Phase 17B (owner cPanel setup) |
| `MYSQL CONNECTED` | **NOT RUN** | Pending Phase 17B (owner MySQL creation) |
| `INSTALLATION COMPLETED` | **NOT RUN** | Pending Phase 17B (`/install` Steps 1–7) |
| `LIVE VERIFICATION COMPLETED` | **NOT RUN** | Pending Phase 17C (`docs/live-verification-checklist.md`) |
| `PRODUCTION RELEASE APPROVED` | **BLOCKED** | Requires completion of Phase 17B and Phase 17C |

## Code & Packaging Gates (Phase 17A)
- [x] Master Blueprint present and audited (`ColorLab_Printers_Master_Blueprint.md`)
- [x] Repository baseline verified: **29 SQL migrations**, **16 baseline seeders**, **263 domain tables** (+ 2 ledger tables = 265), **262 unique RBAC permissions**
- [x] Zero unresolved critical or high-severity code defects
- [x] Production build succeeds (`npm run build` / `compile_applet`)
- [x] Strict TypeScript validation succeeds (`npm run lint` / `lint_applet`)
- [x] Pure logic tests pass (**85 / 85**)
- [x] Vitest integration suites pass (**16 / 16 suites, 102 / 102 tests**) — **187 total passing**
- [x] Dependency vulnerability check passes (`bun audit`: **0 vulnerabilities across 273 packages**; `npm` lockfile audit: **0 vulnerabilities across 201 packages**)
- [x] Clean-install SQL export regenerated (`deployment/sql/colorlab_printers_install.sql`)
- [x] Compiled cPanel deployment ZIP, clean source ZIP, `release-manifest.json`, and external `SHA256SUMS.txt` generated and verified
- [x] Clean-room archive extraction, `npm ci --omit=dev` (11 runtime deps), secret scan, and production server startup verified
- [x] Final SEO Release Gate & `SeoHead.tsx` server-enforced `noindex,nofollow` hydration fix verified
- [x] `.env.example` synchronized with runtime config (zero real secrets)

## Live Deployment Gates (Phase 17B / 17C — Currently NOT RUN)
- [ ] Live external MySQL 8.x / MariaDB 10.6+ connection verification
- [ ] Live product & category SEO HTML verification against real MySQL records
- [ ] Complete 7-step browser installation against live MySQL (`Steps 1–7`)
- [ ] Post-install permanent lock (`410 INSTALLER_LOCKED`) verification across server restart
- [ ] Authenticated Admin ERP, Customer Portal, and Staff workspace end-to-end tests
- [ ] Double-entry accounting reconciliation on live transactions
- [ ] Google Search Console & Bing Webmaster live ownership verification
- [ ] Optional GA4 `gtag.js` integration (currently measurement ID validation/storage only; no external script injected under strict CSP)
- [ ] Live SMTP email delivery & optional SMS/WhatsApp/payment/courier verification
- [ ] HTTPS certificate, cPanel Node.js startup (`dist/server.js`), and backup restoration verification

**Phase 17B Readiness:** READY FOR OWNER CPANEL DEPLOYMENT  
**Phase 17C Readiness:** PENDING PHASE 17B  
**Overall Production Release Gate:** BLOCKED (pending Phase 17B & Phase 17C)
