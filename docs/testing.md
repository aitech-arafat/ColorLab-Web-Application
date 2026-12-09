# ColorLab Printers — Testing Summary

## Executed Checks (Phases 01, 02, 03, 04 & 04.1)
- `npm run build` — Vite React production bundle (with optimized `.webp` photography) + Express TypeScript compilation.
- `npm run lint` — Strict TypeScript verification (`tsconfig.json` + `tsconfig.server.json`).
- `npm test` — Vitest + Supertest suite covering `foundation.test.ts`, `database.test.ts`, `auth.test.ts`, and `public-web.test.ts` (Phase 04.1 hero copy validation, mobile header & `44px` touch target regression checks, temporary brand mark governance, 10 unbranded `.webp` asset checks, translation key parity, SEO static assets, read-only public API validation, and SSR route rendering in EN & BN).
- `npm run db:export-sql` — Generates `deployment/sql/colorlab_printers_install.sql` directly from all 18 migrations and 5 baseline seeders.
- Live AI Studio preview checks on port `3000` (`GET /`, `GET /api/v1/health`, `GET /api/v1/ready`, `GET /api/v1/system/overview`, `GET /api/v1/public/categories`, `GET /api/v1/public/products`).

## Not Yet Run (Requires Real MySQL, SMTP & Headless Browser)
Live MySQL integration tests (real DB registration, email verification, login lockouts, populated product catalog queries), live cPanel SMTP delivery tests, and automated headless Chromium/Playwright screenshot & bounding-box viewport checks (no browser binary installed in preview container) remain NOT RUN. See `docs/database-testing.md` and `docs/email-configuration.md`.
