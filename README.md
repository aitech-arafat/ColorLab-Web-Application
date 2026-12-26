# ColorLab Printers

Bilingual (English & বাংলা) commercial printing e-commerce website, dynamic price calculator, printing ERP platform, and professional SEO management system for **ColorLab Printers** (`Laksam Bypass, Cumilla, Bangladesh`, `https://colorlabprinters.com`).

**Current Release:** `1.0.0-rc.1` (**RELEASE CANDIDATE** — live hosting installation and verification pending Phase 17B/17C).

## Verified Repository Baseline
- **Business modules:** 18 (30 backend modules)
- **Predefined roles:** 11
- **SQL migrations:** 29 (`0001`–`0029`)
- **Baseline SQL seeders:** 16 (`0001`–`0016`)
- **Database tables:** 263 domain tables + 2 ledger tables (`schema_migrations`, `schema_seeds`) = **265 total**
- **Unique RBAC permissions:** 262
- **Automated tests:** 85 pure logic + 102 Vitest integration (16 suites) = **187 passing**
- **Runtime:** Node.js `>=20.0.0` (tested on `v22.24.0`, recommended **Node.js 22 LTS** on cPanel)
- **Production startup entry point:** `dist/server.js`

## Quick Commands
- `npm run dev` — Starts Express + Vite dev server on port `3000`.
- `npm run build` — Builds React production bundle (`dist/public/`) and compiles Express TypeScript (`dist/`).
- `npm start` — Runs compiled production server (`NODE_ENV=production node dist/server.js`).
- `npm run lint` — Runs strict TypeScript checks (`tsconfig.json` and `tsconfig.server.json`).
- `npm test` — Runs Vitest + Supertest integration suite.
- `npx --yes tsx --test backend/tests/*.pure.test.ts` — Runs pure Node.js logic test suite.
- `npm run db:status` — Checks MySQL readiness and applied/pending migration status.
- `npm run db:migrate` — Runs pending versioned SQL migrations (`0001`–`0029`).
- `npm run db:seed` — Runs repeat-safe essential baseline seeders (`0001`–`0016`).
- `npm run db:export-sql` — Regenerates `deployment/sql/colorlab_printers_install.sql`.
- `npm run release:package` — Builds, verifies, and packages the compiled cPanel ZIP, source ZIP, release manifest, and external SHA-256 checksums.

## Key Release & Deployment Guides
- **Owner cPanel Deployment:** `DEPLOYMENT_GUIDE.md`
- **Browser Installation Wizard (7 Steps):** `INSTALLATION_GUIDE.md`
- **Release Notes & Changelog:** `RELEASE_NOTES.md`, `CHANGELOG.md`
- **cPanel & Node.js Configuration:** `docs/cpanel-deployment.md`, `docs/cpanel-nodejs-configuration.md`
- **Environment, Secrets & Storage:** `docs/production-environment.md`, `docs/production-secret-management.md`, `docs/production-storage.md`
- **MySQL & Manual phpMyAdmin Setup:** `docs/mysql-setup.md`, `docs/manual-phpmyadmin-installation.md`
- **Verification & SEO Checklists:** `docs/post-installation-checklist.md`, `docs/live-verification-checklist.md`, `docs/seo-deployment-checklist.md`, `docs/release-readiness-checklist.md`
- **Operations & Recovery:** `docs/backup-and-recovery.md`, `docs/upgrade-and-rollback.md`, `docs/production-troubleshooting.md`, `docs/known-limitations.md`
- **Master Blueprint & Roadmap:** `ColorLab_Printers_Master_Blueprint.md`, `docs/development-roadmap.md`
