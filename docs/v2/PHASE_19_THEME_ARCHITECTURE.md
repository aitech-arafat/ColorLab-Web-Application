# Phase 19 — Theme Architecture

## Overview
ColorLab Printers Version 2.0 introduces a WordPress-inspired, security-hardened **Theme Engine** scoped strictly to the public storefront surface (`data-clp-surface="storefront"`). Themes control presentation, design tokens, CSS variables, layout slot metadata, component variants, localized labels, and scoped Custom CSS—never business logic, ERP dashboards, customer account security, database schema, or RBAC permissions.

## Core Design Principles
1. **Strict Surface Isolation:** Active themes style only the public storefront (`StorefrontApp.tsx`). The Admin ERP Panel (`/admin` or custom `ADMIN_BASE_PATH`) and Customer Portal remain isolated and cannot be targeted by theme Custom CSS.
2. **Protected Fallback Guarantee:** `colorlab-classic` (`protected_fallback`, `uninstallable: false`) is bundled and always available. If an active theme is missing, incompatible, or has broken inheritance, the runtime resolves back to `colorlab-classic` automatically.
3. **Zero Arbitrary Code Execution:** Uploaded theme ZIP packages accept only allowlisted declarative assets (`.json`, `.css`, `.svg`, `.png`, `.jpg`, `.jpeg`, `.webp`, `.ico`, `.woff2`, `.md`, `.txt`). Executable files (`.js`, `.mjs`, `.ts`, `.tsx`, `.html`, `.php`, etc.) are rejected. No `eval()` or dynamic JS execution exists.
4. **Database-Backed Authoritative State:** Theme lifecycle state, published vs. draft settings, SHA-256 hashed preview tokens, and audit history are persisted in MySQL (`theme_registry`, `theme_settings`, `theme_preview_sessions`, `theme_lifecycle_history`).
5. **Reused Phase 18 Foundations:** ZIP parsing, Ed25519 signature verification, SHA-256 manifest checking, semver range checks, and operation locking reuse existing Phase 18 utilities under `backend/src/core/modules/`.

## Key Components
- `backend/src/core/themes/types.ts` — Shared contracts and error codes.
- `backend/src/core/themes/tokens.ts` — Default ColorLab Classic tokens, validators, CSS custom property compiler (`--brand-*` and `--clp-*`), and scoped Custom CSS sanitizer.
- `backend/src/core/themes/manifest.ts` — Zod `themeManifestV2Schema`, checksum calculation, compatibility checks.
- `backend/src/core/themes/inheritance.ts` — Parent-child chain resolution (max depth 3, cycle detection).
- `backend/src/core/themes/templates.ts` — 16 storefront templates, 12 layout slots, 14 component variant groups.
- `backend/src/core/themes/classicCatalog.ts` — Protected fallback manifest and 22-field Customizer schema.
- `backend/src/core/themes/settings.ts` — Validation, draft/published separation, token extraction.
- `backend/src/core/themes/packageSecurity.ts` — Allowlist-driven theme ZIP validation pipeline.
- `backend/src/core/themes/registry.repository.ts` — Parameterized `mysql2/promise` persistence layer.
- `backend/src/core/themes/themeEngine.service.ts` — Orchestration singleton, discovery, atomic switching, rollback, preview tokens, and asset confinement.
- `backend/src/core/themes/theme.routes.ts` — Public (`/api/v1/public/theme/*`) and isolated admin (`/api/v1/admin/themes/*`) Express v5 routers.
- `frontend/src/app/ThemeContext.tsx` — Storefront runtime CSS variable injector and Preview Mode banner.
- `frontend/src/pages/admin/themes/AppearanceManagerView.tsx` — Lazy-loaded bilingual Appearance & Theme Manager.
- `backend/src/modules/seo/seo.ssr.ts` (`injectThemeStyleIntoHtml`) — Zero-flash SSR `<style id="clp-theme-tokens">` injection with `</style>` breakout protection.

## Hooks & Events
Registered inside `hookRegistry.ts` and `coreEventBus`:
- `theme.installed`
- `theme.before_switch`
- `theme.after_switch`
- `theme.uninstalled`
- `theme.settings.published`
- Event: `theme.switched`
