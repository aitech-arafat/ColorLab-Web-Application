# ColorLab Printers — Visual Assets & Brand Identity

## Brand Marks & Temporary Logo Governance
- **Official Logo Status**: No official company logo image file is currently present in project assets.
- **Temporary Brand Mark**: `frontend/src/components/BrandLogo.tsx` (with `BRAND_LOGO_STATUS = { isTemporaryMark: true, configurableViaSettings: true }` and `data-brand-mark="temporary"`) renders a temporary bespoke geometric print emblem using Navy (`#142B4A`) and Orange (`#F28C28`). `/frontend/public/favicon.svg` mirrors this palette.
- **Future Settings Integration**: `BrandLogo` accepts `logoUrl`, `brandNameOverride`, `taglineOverride`, and `hideSubtitleOnMobile` so Admin ERP System Settings (Phase 18) can replace the temporary emblem without refactoring layout code.

## Local Bundled Unbranded Commercial Photography (`frontend/src/assets/images/`)
All local commercial printing studio photography assets are unbranded, converted to compressed `.webp`, and bundled directly by Vite with zero runtime third-party hotlinks (~704 KB total):
- `hero-commercial-printing.webp` — Unbranded navy/orange business cards, tri-fold brochures, letterheads, kraft & navy boxes, softcover book, sticker sheet, and CMYK swatch fan
- `cat-business-corporate.webp` — Unbranded business cards, letterheads, envelopes, and corporate stationery
- `cat-marketing-promotional.webp` — Unbranded flyers, tri-fold brochures, posters, and promotional leaflets
- `cat-election-printing.webp` — Unbranded commercial poster sheets, campaign handbills, and ballot-style slips
- `cat-publication-books.webp` — Unbranded softcover books, corporate magazines, notebooks, and diaries
- `cat-packaging-boxes.webp` — Unbranded printed retail product boxes, paper shopping bags, and adhesive labels
- `cat-customized-gifts.webp` — Unbranded custom ceramic mugs, printed t-shirt, photo frame, and corporate gift items
- `cat-outdoor-printing.webp` — Unbranded commercial vinyl banners, display signage, and wide-format graphics
- `cat-general-printing.webp` — Unbranded crisp color and monochrome document printing sheets and bound copies
- `service-offset-press.webp` — Four-color CMYK commercial offset printing press and pre-press color inspection

## Resilient Fallback Behavior
- `CategoryVisual.tsx` renders `aspect-[4/3]` `<img loading="lazy" decoding="async">` with an automatic `onError` fallback container (`Printer` icon + localized label).
