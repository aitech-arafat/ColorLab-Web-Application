# Phase 19 — Design Token System

## Token Groups & Classic Defaults
Defined in `COLORLAB_CLASSIC_DEFAULT_TOKENS` (`backend/src/core/themes/tokens.ts`):
- **Colors:** `primary` (`#142B4A`), `secondary` (`#0F213A`), `accent` (`#F28C28`), `background` (`#F7F8FA`), `surface` (`#FFFFFF`), `text` (`#142B4A`), `textMuted` (`#475569`), `border` (`#E2E8F0`), `success` (`#047857`), `warning` (`#B45309`), `error` (`#B91C1C`).
- **Typography:** `fontEn` (`Plus Jakarta Sans`), `fontBn` (`Hind Siliguri`), `headingFont`, `bodyFont`, `baseFontSize` (`16px`), `headingWeight` (`700`), `bodyWeight` (`400`), `lineHeight` (`1.5`), `letterSpacing` (`-0.01em`).
- **Layout:** `containerWidth` (`1280px`), `contentWidth` (`1024px`), `gridGap` (`24px`), `sectionSpacing` (`64px`), `sidebarWidth` (`280px`).
- **Components:** `borderRadius` (`12px`), `borderWidth` (`1px`), `shadowLevel` (`subtle`), `buttonStyle` (`solid`), `cardStyle` (`bordered`), `inputStyle` (`bordered`), `transitionDuration` (`180ms`).

## Merge Precedence
Effective tokens merge deterministically:
1. `COLORLAB_CLASSIC_DEFAULT_TOKENS`
2. Ancestor theme manifest `tokens` (root parent → child)
3. Effective Customizer settings mapped via `field.tokenVar` (published for live storefront; published + draft for preview)

If merged tokens fail `validateDesignTokens()`, the engine falls back safely to the validated inheritance tokens rather than emitting malformed CSS.

## Dual CSS Variable Output
`tokensToCssVariables()` emits both backward-compatible `--brand-*` properties (`--brand-navy`, `--brand-navy-deep`, `--brand-orange`, `--brand-bg`, `--brand-surface`, `--brand-border`, `--brand-text-muted`) and V2.0 `--clp-*` tokens (`--clp-color-*`, `--clp-font-*`, `--clp-container-width`, `--clp-radius`, `--clp-shadow`, `--clp-transition`).

## Scoped Custom CSS Security
`validateAndSanitizeCustomCss()` enforces:
- Maximum payload size: **16 KB** (`16384` bytes).
- Blocks `@import`, external/executable `url(...)`, `javascript:`, `expression(`, `behavior:`, `-moz-binding`, `<style>`, `<script>`.
- Blocks admin-shell selectors (`[data-clp-admin]`, `data-admin-shell`, `.clp-admin-shell`).
- Verifies balanced `{}` braces so rules cannot break out of the storefront scope.
- Wraps sanitized CSS inside `[data-clp-surface="storefront"] { ... }`.
