# ColorLab Printers — Frontend Architecture

## Directory Organization
- `frontend/src/app/` — Global providers (`AuthContext.tsx`, `LanguageContext.tsx`)
- `frontend/src/config/` — Verified business configuration (`business.ts`) and 8 blueprint category registry (`categories.ts`)
- `frontend/src/components/` — `BrandLogo.tsx`, `CategoryVisual.tsx`, `SeoHead.tsx`, `ErrorBoundary.tsx`, `ProtectedRoute.tsx`, `catalog/ProductCard.tsx`, `ui/Primitives.tsx`
- `frontend/src/layouts/` — `PublicLayout.tsx` (multi-level header, mega menu, cart drawer, footer), `CustomerLayout.tsx`, `AdminLayout.tsx`
- `frontend/src/pages/` — `HomePage.tsx`, `PortalFoundationPage.tsx`, `auth/AuthPages.tsx`, and `public/*`
- `frontend/src/services/` — `api.ts`, `authApi.ts`, `publicApi.ts`
- `frontend/src/types/` — `system.ts`, `auth.ts`, `catalog.ts`

## Code Splitting & Fault Isolation
- Secondary public routes are lazy-loaded via `React.lazy` and `Suspense` in `frontend/src/App.tsx`.
- Global `ErrorBoundary` prevents uncaught rendering failures from blanking the screen.
- All backend calls under `publicApi.ts` pass `AbortSignal` to cancel stale requests on navigation or filter changes.
