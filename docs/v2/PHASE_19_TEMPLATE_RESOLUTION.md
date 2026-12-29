# Phase 19 — Template Resolution

## Core Storefront Template Registry (16)
`CORE_STOREFRONT_TEMPLATES` (`backend/src/core/themes/templates.ts`):
`homepage`, `shop`, `product_archive`, `product_category`, `product_search`, `product_details`, `cart`, `checkout`, `customer_auth`, `cms_page`, `printing_services`, `order_tracking`, `faq`, `contact`, `not_found`, `maintenance`.

## Core Layout Slots (12)
`CORE_LAYOUT_SLOTS`:
`announcement_bar`, `header`, `primary_nav`, `mega_menu`, `search_area`, `main_content`, `sidebar`, `promotional_sections`, `product_grid`, `footer`, `mobile_nav`, `floating_cart_actions`.

## Core Component Variant Groups (14)
`CORE_COMPONENT_VARIANTS`:
- `button`: `solid`, `soft`, `outline`
- `input`: `bordered`, `filled`
- `product_card`: `classic`, `compact`, `showcase`
- `category_card`: `classic`, `overlay`, `minimal`
- `price_display`: `inline`, `stacked`, `badge`
- `product_gallery`: `thumbnails_bottom`, `thumbnails_side`
- `attribute_selector`: `pills`, `dropdown`, `swatches`
- `quantity_selector`: `stepper`, `input`
- `promo_banner`: `split`, `full_bleed`, `card`
- `breadcrumbs`: `slash`, `chevron`
- `pagination`: `numbered`, `compact`
- `empty_state`: `centered`, `card`
- `loading_state`: `skeleton`, `spinner`
- `error_state`: `inline`, `card`

## Deterministic Resolution Order
`resolveThemeTemplate()` evaluates in strict priority order:
1. **Child theme override** (if active theme is a compatible `child` declaring `templateKey`).
2. **Active theme template** (if active standalone/parent theme declares `templateKey`).
3. **Parent theme template** (walks validated ancestors from immediate parent to root).
4. **Protected core fallback** (`colorlab-classic`, sets `fallbackUsed: true`).

## SSR Style Injection
On non-admin production HTML responses, `backend/src/app.ts` calls `injectThemeStyleIntoHtml(html, styleBlockCss, themeId)` from `backend/src/modules/seo/seo.ssr.ts`. It replaces any prior `<style id="clp-theme-tokens">` tag, escapes `themeId` attributes, and strips any `</style` sequence to prevent HTML breakout attacks.
