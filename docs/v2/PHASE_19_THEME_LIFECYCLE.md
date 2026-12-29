# Phase 19 — Theme Lifecycle

## Lifecycle States
Defined via shared Phase 18 state machine rules:
- `discovered` — Found in `/themes/*` on disk; never auto-installed or auto-activated.
- `installing` → `inactive` — Validated and registered cleanly in standby state.
- `activating` → `active` — Serving the storefront (`is_active = 1`).
- `deactivating` → `inactive` — Replaced atomically during theme switch.
- `updating` / `uninstalling` — Transitional states protected by operation lock.
- `incompatible` — Core version, Extension API, or manifest check failed.
- `failed` / `recovery_required` — Interrupted transitions detected at startup and reconciled safely.

## Runtime Statuses
- `serving` — Active theme serving requests.
- `fallback_serving` — `colorlab-classic` serving automatically due to active theme failure.
- `standby` — Installed and healthy, ready to switch.
- `pending_restart` / `pending_rebuild` — Activation gated until build/restart requirements complete.
- `not_installed` / `unavailable` / `degraded`.

## Atomic Theme Switch & Rollback
`themeEngineService.activateTheme(themeId, actorId)` executes with an operation lock covering both previous and target theme IDs:
1. Verifies target exists, is installed (not `discovered`), and does not require an unverified rebuild.
2. Validates lifecycle transition, Manifest v2, parent-child inheritance chain, required active modules (`moduleEngineService.checkRuntimeAccess`), and pre-activation health (`overallStatus !== 'unhealthy'`).
3. Fires `theme.before_switch` hook.
4. Atomically flips `is_active` in MySQL inside a transaction (`setActiveThemeAtomic`).
5. Updates in-memory state, records `theme_lifecycle_history` entry (`switch` / `completed`), fires `theme.after_switch`, and publishes `theme.switched` domain event.
6. On any failure, restores previous active (or `colorlab-classic`) to `active`/`serving` and records `rolled_back` in `theme_lifecycle_history`.

## Uninstall Guards
`uninstallTheme` blocks removal if:
- Theme is `protected_fallback` (`colorlab-classic`) or `uninstallable === false`.
- Theme is currently active (`isConfiguredActive === true`).
- Another installed child theme depends on it (`getChildThemes`).

Uninstalling returns the theme record to `discovered` while **retaining saved customizations** (`customizationsRetained: true`) and never deleting shared media or business records.
