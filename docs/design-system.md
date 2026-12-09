# ColorLab Printers — Design System

## 1. Brand Color Palette
- **Primary Navy (`--brand-navy`)**: `#142B4A` (deep `#0F213A`) — used for top utility bars, footer, primary headings, and corporate structural surfaces.
- **Accent Print Orange (`--brand-orange`)**: `#F28C28` (hover `#D97714`, soft `#FFF4E8`) — used for high-intent calls to action (`Explore Products`, `Request a Quote`, active focus rings, and interactive highlights).
- **Canvas Background (`--brand-bg`)**: `#F7F8FA` — light architectural paper tone ensuring crisp contrast across storefront and form surfaces.
- **Card Surface (`--brand-surface`)**: `#FFFFFF` with `#E2E8F0` borders (`border-slate-200`) and subtle `hover:-translate-y-0.5` transitions on interactive product/category cards.

## 2. Typography
- **English**: `Plus Jakarta Sans` (weights 400–800) with tightened display tracking (`leading-[1.12]`) on hero headlines and `tabular-nums` for SKUs, minimum quantities, pagination, and BDT values.
- **Bengali (`html[lang="bn"]`)**: `Hind Siliguri` (weights 400–700) with `line-height: 1.65` for crisp Bangla script legibility.

## 3. Section Visual Rhythm & Primitives (`frontend/src/components/ui/Primitives.tsx`)
- Homepage alternates surface and grid density: Hero split -> Hairline-divided 5-point highlights strip -> 4-column WebP category grid -> MySQL featured products band -> Offset press + 2x2 capabilities split -> Editorial numbered 5-step ordering workflow -> Full-width `#142B4A` quote banner -> Editorial 12-column institutional solutions split -> FAQ accordion + Cumilla desk panel.
- Touch-ergonomic `Button` (`min-h-[40px]`–`min-h-[48px]`), accessible `Drawer` (`44px` close button), `StateNotice`, `SkeletonBox`, `ProductCardSkeleton` (`aspect-[4/3]`), `BrandLogo` (temporary geometric mark), and `CategoryVisual`.
