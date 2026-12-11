# ColorLab Printers — Frontend Architecture

## Directory Organization
- `frontend/src/app/` — Global providers (`AuthContext.tsx`, `CartContext.tsx`, `LanguageContext.tsx`)
- `frontend/src/config/` — Verified business configuration (`business.ts`) and 8 blueprint category registry (`categories.ts`)
- `frontend/src/components/` — `BrandLogo.tsx`, `CategoryVisual.tsx`, `SeoHead.tsx`, `ErrorBoundary.tsx`, `ProtectedRoute.tsx`, `catalog/ProductCard.tsx`, `commerce/PrintableDocumentModal.tsx`, `ui/Primitives.tsx`
- `frontend/src/layouts/` — `PublicLayout.tsx` (multi-level header, mega menu, live cart drawer, footer), `CustomerLayout.tsx`, `AdminLayout.tsx`
- `frontend/src/pages/` — `HomePage.tsx`, `PortalFoundationPage.tsx`, `auth/AuthPages.tsx`, `public/*` (`CartPage`, `CheckoutPage`, `RequestQuotePage`, `ProductDetailsPage`), `customer/*` (`CustomerOrdersView`, `CustomerQuotationsView`, `CustomerAddressesView`), and `admin/*` (`OrderManagementView`, `QuotationManagementView`, `CouponManagementView`, `PricingManagementView`, `ProductManagementView`, `CategoryManagementView`, `UserManagementView`, `RoleMatrixView`)
- `frontend/src/services/` — `api.ts`, `authApi.ts`, `publicApi.ts`, `adminCatalogApi.ts`, `pricingApi.ts`, `commerceApi.ts`
- `frontend/src/types/` — `system.ts`, `auth.ts`, `catalog.ts`, `adminCatalog.ts`, `pricing.ts`, `commerce.ts`

## Code Splitting & Fault Isolation
- Secondary public routes (`/cart`, `/checkout`, `/request-quote`, `/products/*`, etc.) are lazy-loaded via `React.lazy` and `Suspense` in `frontend/src/App.tsx`.
- Global `ErrorBoundary` prevents uncaught rendering failures from blanking the screen.
- Printable Order & Quotation summaries render inside `PrintableDocumentModal` via `<iframe srcDoc>` + `contentWindow.print()`, avoiding popup blockers (`window.open`).
