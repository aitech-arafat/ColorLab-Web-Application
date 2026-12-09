# ColorLab Printers

Bilingual (English & বাংলা) printing e-commerce website, dynamic price calculator, and printing ERP platform for **ColorLab Printers** (Laksam Bypass, Cumilla, Bangladesh).

## Quick Commands
- `npm run dev` — Starts Express + Vite dev server on port `3000`.
- `npm run build` — Builds React production bundle (`dist/public/`) and compiles Express TypeScript (`dist/`).
- `npm run lint` — Runs TypeScript checks for frontend and backend.
- `npm test` — Runs automated Vitest + Supertest verification suite.
- `npm run db:status` — Checks MySQL readiness and applied/pending migration status.
- `npm run db:migrate` — Runs pending versioned SQL migrations (`0001`–`0018`).
- `npm run db:seed` — Runs repeat-safe essential baseline seeders (`0001`–`0005`).
- `npm run db:export-sql` — Regenerates `deployment/sql/colorlab_printers_install.sql` for phpMyAdmin.

## Project Documentation
- Master Blueprint: `ColorLab_Printers_Master_Blueprint.md`
- Authentication, Sessions & RBAC: `docs/authentication.md`, `docs/authorization.md`, `docs/rbac-permission-matrix.md`, `docs/user-management.md`, `docs/session-management.md`, `docs/api-authentication.md`
- Public Storefront, UI/UX & SEO: `docs/design-system.md`, `docs/public-website.md`, `docs/frontend-architecture.md`, `docs/responsive-design.md`, `docs/accessibility.md`, `docs/localization.md`, `docs/seo.md`, `docs/assets-and-branding.md`
- Email & Security: `docs/email-configuration.md`, `docs/security.md`, `docs/database-security.md`
- Database Design & Dictionary: `docs/database-design.md`, `docs/database-dictionary.md`, `docs/database-erd.md`
- Migrations, Seeds & Testing: `docs/database-migrations.md`, `docs/database-seeders.md`, `docs/database-testing.md`, `docs/testing.md`
- Traceability, Deployment & Installer: `docs/requirements-traceability.md`, `docs/deployment.md`, `docs/installation.md`
