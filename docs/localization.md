# ColorLab Printers — Bilingual Localization (EN / বাংলা)

## Architecture
- `LanguageContext.tsx` manages active language (`'en' | 'bn'`), persists to `localStorage` (`colorlab_language`), and synchronizes `<html lang="...">`.
- Language switching preserves the current route path and URL search parameters, and is accessible in the top utility bar, mobile drawer, and footer.
- All translation trees live in `frontend/src/i18n/translations.ts` (`translations.en` and `translations.bn`), including Phase 04.1 refined Hero headlines/CTAs, mobile search toggle labels, and quantity stepper controls, verified by automated tests (`public-web.test.ts`) to maintain 100% structural key parity with zero empty strings.

## Currency & Regional Defaults
- Official business currency: Bangladeshi Taka (`BDT` / `৳`), formatted via `formatBdt()` in `frontend/src/utils/formatters.ts`.
- Verified location: `Laksam Bypass, Cumilla, Bangladesh` (`লাকসাম বাইপাস, কুমিল্লা, বাংলাদেশ`).
- Phase 07 Cart, Checkout, Customer Orders (`order_statuses` EN/বাংলা labels), Quotations, Bangladesh addresses (8 divisions & districts), and printable HTML Order/Quotation sheets render natively in both English (`?lang=en`) and বাংলা (`?lang=bn`).
