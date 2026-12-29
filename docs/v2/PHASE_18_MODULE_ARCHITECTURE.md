# ColorLab Printers V2.0 — Phase 18 Module Architecture

## Overview
Phase 18 transforms ColorLab Printers from a metadata-only domain catalog (Phase 17) into a functional WordPress Plugin-inspired **Module Engine** operating safely on Node.js + Express v5 + MySQL (shared cPanel compatible).

## Core Components (`backend/src/core/modules/`)
- `types.ts` — Classifications, 12-state lifecycle machine types, runtime status, manifest v2, health, operations, and package validation contracts.
- `manifest.ts` — Runtime Zod-validated Manifest v2 (`module.json`, `manifestVersion: "2.0"`), safe relative path guards, classification invariants, secret-default blocking, SHA-256 canonical checksums.
- `dependencies.ts` — Pure semantic version range matcher (`*`, `x`, exact, `>=`, `<=`, `>`, `<`, `^`, `~`, AND clauses), transitive topological resolver, cycle/conflict/missing/version mismatch detection (EN & BN), reverse dependent lookup.
- `lifecycle.ts` — Explicit transition graph, `ModuleLifecycleError`, in-process concurrency lock (`ModuleOperationLock`), interrupted-operation recovery helpers.
- `catalog.ts` — Authoritative integration of all **19** built-in business domains:
  - `protected_core` (3): `authentication`, `user_management`, `system_settings`
  - `required_business` (5): `customer_management`, `product_management`, `pricing_engine`, `ecommerce_orders`, `payment_management`
  - `optional_business` (11): `shopping_cart`, `artwork_management`, `production_management`, `inventory_management`, `supplier_management`, `purchase_management`, `accounting`, `delivery_management`, `notification_management`, `reports`, `seo_management`
- `packageSecurity.ts` — Zero-dependency secure ZIP reader/builder (`node:zlib` + `node:crypto`), Ed25519 signature verification, SHA-256 `checksums.json`, ZIP Slip/symlink/executable/core-overwrite/ZIP-bomb defenses.
- `settings.ts` — Typed settings validator, non-destructive default merge, AES-256-GCM secret encryption & masking reusing `settings.pure.ts`.
- `migrations.ts` — Namespaced migration/seeder SQL safety inspector (`moduleId:version`), implicit-commit DDL detection, production demo-seeder blocking.
- `registry.repository.ts` — Parameterized MySQL persistence across `module_registry`, `module_settings`, `module_migrations`, `module_seeders`, and `module_lifecycle_history`.
- `moduleEngine.service.ts` — Central runtime singleton managing discovery, DB sync, lifecycle mutations, guards, settings, staging, health, and history.
- `moduleGuard.ts` — Express `requireModuleActive(moduleId)` middleware returning HTTP `423 MODULE_DISABLED` / `404 MODULE_NOT_INSTALLED` / `422 MODULE_INCOMPATIBLE`.
- `moduleManager.routes.ts` — Isolated admin REST API at `/api/v1/admin/modules` enforcing `cl_admin_sid`, RBAC (`modules.*`), and CSRF protection.

## Frontend Architecture
- `PortalFoundationPage.tsx` refactored to lazy-load all admin and customer module views using `React.lazy()`, `<Suspense>`, and per-module `<ModuleErrorBoundary>`.
- Reduced `PortalFoundationPage` chunk from **2,075.78 kB** (gzip 344.29 kB) to **63.07 kB** (gzip 16.91 kB) — a **97.0% reduction**.
- Reduced main `index` chunk from **610.34 kB** (gzip 177.28 kB) to **382.36 kB** (gzip 113.91 kB) — a **37.4% reduction**.
- Sidebar navigation in `AdminLayout.tsx` dynamically hides deactivated optional modules using `/api/v1/admin/core/navigation`.
