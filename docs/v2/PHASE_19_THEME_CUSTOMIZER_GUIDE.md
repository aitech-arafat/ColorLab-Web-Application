# Phase 19 — Theme Customizer Guide

## Draft vs. Published Separation
Every theme maintains a separate `published_json` and `draft_json` envelope inside `theme_settings`:
- Public storefront traffic (`GET /api/v1/public/theme/active` and SSR) reads **only** `published_json` merged onto manifest defaults.
- Saving edits in the Appearance Manager (`PUT /api/v1/admin/themes/:id/settings/draft`) writes solely to `draft_json` without affecting live visitors.
- Publishing (`POST /api/v1/admin/themes/:id/settings/publish`) promotes `draft_json` into `published_json`, increments `settings_version`, clears `draft_json`, fires `theme.settings.published`, and records a `settings_publish` audit log entry.
- Discarding (`POST /api/v1/admin/themes/:id/settings/discard`) clears pending drafts.
- Resetting (`POST /api/v1/admin/themes/:id/settings/reset`) clears published overrides and drafts back to manifest defaults.

## Settings Schema Sections
Customizer fields group cleanly across 10 sections:
`identity`, `colors`, `typography`, `layout`, `header`, `footer`, `cards`, `buttons`, `spacing`, `custom_css`.

Supported control types: `boolean`, `number`, `string`, `text`, `color`, `select`, `image`, `json`, `css`.

## Secure Live Preview Workflow
1. Admin clicks **Live Preview** (requires `themes.preview` permission).
2. Server generates a 32-byte `base64url` token, stores **only its SHA-256 hash** in `theme_preview_sessions`, and sets expiry bounded to `5–120` minutes (default `THEME_PREVIEW_TTL_MINUTES = 30`).
3. Preview URL (`/?clp_preview=<token>`) loads inside the Desktop / Tablet / Mobile preview frame or a new tab.
4. Preview API responses (`GET /api/v1/public/theme/preview/:token`) and SSR responses set:
   - `Cache-Control: private, no-store`
   - `X-Robots-Tag: noindex, nofollow, noarchive`
5. Storefront `ThemeContext` displays a Preview Mode banner with an **Exit Preview** control.
6. Admin can revoke active previews immediately (`DELETE /api/v1/admin/themes/previews/:previewId`); expired or revoked tokens return HTTP 401/410 and fall back to the active published theme on SSR.

## Per-Theme Retention
Switching from Theme A to Theme B preserves Theme A's `theme_settings` row intact. Switching back restores Theme A's published configuration immediately.
