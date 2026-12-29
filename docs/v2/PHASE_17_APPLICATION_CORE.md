# ColorLab Printers V2.0 — Phase 17 Application Core

## Core Location
`backend/src/core/`

## Modules Implemented
- `contracts/index.ts` — Shared TypeScript contracts for surfaces, versioning, bootstrap, config, services, hooks, events, navigation, extensions, themes, and updates.
- `configuration/adminPath.ts` — Normalization, validation, reserved-prefix collision detection, route matching, and open-redirect protection (`resolveSafeInternalRedirect`).
- `configuration/configManager.ts` — Categorized config descriptors (`env_secret`, `core`, `business`, `module`, `theme`, `deployment`) and recursive `redactSecrets()`.
- `versioning/version.ts` — Authoritative version metadata (`2.0.0-alpha.1`, `schemaVersion: '0029'`, `extensionApiVersion: '1.0.0'`, `releaseChannel: 'prerelease'`) and semver helpers.
- `services/serviceRegistry.ts` — Typed dependency-aware service registry with unique ID enforcement, cycle detection, topological init ordering, required/optional resolution, and test overrides.
- `hooks/hookRegistry.ts` — Typed Actions & Filters registry with priority ordering, unregister, error isolation, and output validation.
- `events/eventBus.ts` — Typed Domain Event Bus with correlation IDs, subscriber error isolation, and `TransactionEventBuffer` for post-commit dispatch.
- `navigation/adminNavigation.ts` — Centralized permission-gated EN/BN admin navigation registry supporting configurable `ADMIN_BASE_PATH`.
- `health/readiness.ts` — Safe readiness evaluator distinguishing `ready`, `uninstalled`, `maintenance`, `database_unavailable`, `initializing`, and `failed`.
- `bootstrap/bootstrap.ts` — Predictable 14-step idempotent core bootstrap lifecycle executed inside `createApp()`.
- `core.routes.ts` — Protected `GET /api/v1/admin/core/info` and `GET /api/v1/admin/core/navigation`.

## 14-Step Bootstrap Lifecycle
1. `load_configuration`
2. `validate_environment`
3. `resolve_admin_base_path`
4. `inspect_install_state`
5. `verify_database_configuration`
6. `initialize_service_registry`
7. `register_core_hooks`
8. `register_domain_event_bus`
9. `load_builtin_module_catalog`
10. `load_bundled_theme_contract`
11. `register_admin_navigation`
12. `evaluate_runtime_readiness`
13. `dispatch_bootstrap_hook`
14. `finalize_bootstrap`
