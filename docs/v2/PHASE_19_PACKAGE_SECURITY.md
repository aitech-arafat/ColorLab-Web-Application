# Phase 19 — Theme Package Security

## Threat Model & Defenses
Uploaded theme ZIP packages are treated as untrusted input until every gate passes inside `validateThemeZipPackage()` (`backend/src/core/themes/packageSecurity.ts`), reusing Phase 18's safe ZIP reader and signature verifier (`backend/src/core/modules/packageSecurity.ts`).

| Threat | Defense |
| --- | --- |
| ZIP Slip / traversal (`../`, `\`, absolute paths) | Normalized path validation + strict `path.resolve` confinement with `path.sep` check |
| Symlinks in ZIP | Unix mode `0o120000` rejected |
| ZIP bombs / DoS | Compressed cap (`THEME_MAX_PACKAGE_BYTES`, default 15 MB), uncompressed cap (40 MB), max 250 entries, max 40× ratio, CRC-32 check |
| Executable / script injection | Allowlist restricts extensions to `.json`, `.css`, `.svg`, `.png`, `.jpg`, `.jpeg`, `.webp`, `.ico`, `.woff2`, `.md`, `.txt`; explicitly blocks `.js`, `.mjs`, `.cjs`, `.ts`, `.tsx`, `.jsx`, `.html`, `.htm`, `.xhtml`, `.php`, `.phtml`, `.sh`, `.exe`, `.dll`, `.py` |
| Tampered or forged packages | SHA-256 `checksums.json` verification covering every file + Ed25519 `signature.json` against `THEME_TRUSTED_PUBLIC_KEYS` (fail-closed when `THEME_REQUIRE_SIGNATURE=true`) |
| Malicious SVG / fake images | Every image & SVG passes `validateBrandingAssetBuffer()` (magic bytes & SVG script/handler rejection) |
| Malicious / escaping CSS | Every `.css` file passes `validateAndSanitizeCustomCss()` (blocks `@import`, external `url()`, `javascript:`, `expression(`, `<style>`, `<script>`, admin selectors, unbalanced braces, >16 KB) |
| Public asset traversal & MIME sniffing | Asset route validates `themeId` regex, blocks `..`, `\`, `\0`, dotfiles, enforces extension allowlist, sets `X-Content-Type-Options: nosniff` |
| Preview token leakage / indexing | Stores only SHA-256 hash in DB; preview routes emit `Cache-Control: private, no-store` and `X-Robots-Tag: noindex, nofollow, noarchive` |
| SSR `</style>` breakout | `injectThemeStyleIntoHtml()` strips `</style` sequences and escapes `themeId` |

## Staging Isolation
Validated ZIPs remain in temporary in-memory staging (`STAGING_TTL_MS = 30 min`) until an authorized admin with `themes.install` explicitly installs them into `THEME_STORAGE_DIR/<themeId>` in `inactive` state.

## Admin Route Isolation
All `/api/v1/admin/themes/*` routes enforce `authenticateAdminOptional`, `requireAuth`, `requireActiveAccount`, granular `requireAnyPermission('themes.*')`, and `csrfProtection` on mutations. Customer-only `cl_sid` cookies cannot access theme management endpoints.
