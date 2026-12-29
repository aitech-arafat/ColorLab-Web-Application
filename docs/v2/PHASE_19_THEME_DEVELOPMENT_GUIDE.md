# Phase 19 — Theme Development Guide

## Recommended Directory Layout
```text
themes/<theme-id>/
  theme.json
  tokens/
    defaults.json
  locales/
    en.json
    bn.json
  styles/
    theme.css          # optional, sanitized against Custom CSS policy
  preview/
    screenshot.svg     # or .png / .webp (validated image buffer)
  README.md
  CHANGELOG.md
  tests/               # optional developer unit tests
```

## Reference Example
See `themes/colorlab-reference-theme/` for an isolated non-production child theme inheriting from `colorlab-classic`. It demonstrates:
- Manifest v2 declaring `parentTheme: { id: "colorlab-classic", versionRange: ">=2.0.0-alpha.1" }`.
- Token overrides (`primary: #0F3D5E`, `accent: #0EA5A4`, `borderRadius: 16px`, `shadowLevel: elevated`).
- Component variant overrides (`button: soft`, `product_card: showcase`, `attribute_selector: swatches`, `promo_banner: card`).
- Scoped `settingsSchema` for Customizer controls.
- Validated SVG preview and static CSS file.

## Design Rules
- Keep themes strictly **declarative** (tokens, CSS, static images, fonts, localization JSON).
- Support both English (`en`) and Bengali (`bn`) text/font stacks (`Hind Siliguri` + `Plus Jakarta Sans`).
- Never bundle `.js`, `.ts`, `.html`, `.php`, or external `@import` / remote `url()` calls.
- Never target admin selectors (`[data-clp-admin]`, `.clp-admin-shell`, `data-admin-shell`).
- Never store secrets or database credentials inside theme packages.

## Packaging & Signing (Production Upload)
1. Include all relative files inside a standard ZIP (no symlinks, no `..`, no absolute paths).
2. Generate `checksums.json` mapping every file path (except `checksums.json` and `signature.json`) to its lowercase SHA-256 hex digest.
3. Sign the exact `checksums.json` bytes with an Ed25519 private key whose corresponding public key PEM is registered in `THEME_TRUSTED_PUBLIC_KEYS`.
4. Write `signature.json` with `{ "algorithm": "ed25519", "keyId": "...", "publisherId": "...", "signature": "<base64>" }`.

## Local Testing
Run theme manifest and asset checks with:
```bash
npx --yes tsx --test themes/colorlab-reference-theme/tests/reference.test.ts
```
