# ColorLab Printers V2.0 — Phase 17 Architecture

## Overview
Phase 17 upgrades ColorLab Printers from a monolithic SPA routing layout to a WordPress-inspired, modular-ready core architecture compatible with existing single-process Express v5 + MySQL + shared cPanel hosting.

## Application Shells (Single Vite Build, Route-Level Code Splitting)
Instead of multi-page Vite HTML entry points, Phase 17 uses **three independently isolated React application shells** loaded via `React.lazy()` under a thin root dispatcher (`frontend/src/App.tsx`):

| Surface | URL | Entry Shell | Auth Context / Cookie | Chunk (Production Build) |
| --- | --- | --- | --- | --- |
| Public Storefront | `/`, `/bn/*`, `/en/*` | `frontend/src/applications/storefront/StorefrontApp.tsx` | `AuthContext` (`cl_sid`) | `StorefrontApp-*.js` (~89 kB / 19 kB gzip) |
| Customer Portal | `/my-account/*` (legacy `/customer` redirects to `/my-account`) | `frontend/src/applications/customer/CustomerPortalApp.tsx` | `AuthContext` (`cl_sid`) | `CustomerPortalApp-*.js` (~2.5 kB) |
| Administration App | `${ADMIN_BASE_PATH}/*` (default `/clp-admin`) | `frontend/src/applications/admin/AdminApp.tsx` | `AdminAuthContext` (`cl_admin_sid`) | `AdminApp-*.js` (~9.4 kB) + lazy ERP chunk |
| Installation Wizard | `/install` | `frontend/src/pages/install/InstallWizardPage.tsx` | Setup token | Existing |
| REST API | `/api/v1/*` | `backend/src/routes/v1/index.ts` | Surface-aware | Express v5 |

### Architectural Rationale
- Preserves compatibility with cPanel Node.js single-process Express hosting and existing SSR SEO metadata injection (`injectSeoIntoHtmlTemplate`).
- Prevents public storefront visitors from downloading the ~1.44 MB Admin ERP bundle (`PortalFoundationPage-*.js`).
- Isolates error boundaries, loading fallbacks, route trees, layouts, and auth contexts per surface.

## Phase 17 Verification Boundary
- **Verified locally:** Automated tests (228/228), Vite 8 production build, strict TypeScript checks, and dependency audit (`bun audit` — 0 vulnerabilities).
- **Not run / blocked in this container:** Live MySQL runtime tests and live SMTP delivery tests.
