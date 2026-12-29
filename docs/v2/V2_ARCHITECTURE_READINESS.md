# ColorLab Printers — Version 2.0 Architecture Readiness Assessment

This document assesses readiness for the planned V2.0 evolution (Phases 17–30) without introducing speculative rewrites during Phase 16.

## 1. Strengths Ready for V2.0

- **Modular Backend Boundaries:** 30 backend modules mounted cleanly under `backend/src/routes/v1/index.ts`, with strict TypeScript, Zod validation, CSRF protection, and RBAC permission guards.
- **Database Integrity:** 265 InnoDB `utf8mb4` tables using `DECIMAL` financial precision and parameterized SQL (`multipleStatements: false`).
- **Safe Migration & Seeder Foundations:** Forward-compatible migration ledger (`schema_migrations`), drift/checksum detection, duplicate checks, seeder categorization (`required_system` / `optional_business` / `demo_dev`), and production safety guards.
- **Diagnostic Foundation:** `backend/src/modules/system/dbHealth.{pure,service,routes}.ts` provides a reusable, non-destructive inspection & dry-run repair engine ready for a future Admin UI panel.
- **Zero Dependency Bloat:** 0 known vulnerabilities across 273 audited packages.

## 2. Gaps to Address in Upcoming V2.0 Phases (17–30)

1. **Public vs Admin vs Customer Shell Separation:** Storefront, Admin ERP, and Customer Portal currently share one Vite SPA bundle (`index.html`). Splitting build entries or lazy-loaded portal shells with separate admin login routing will improve security and bundle performance.
2. **Theme Engine:** Styling currently relies on Tailwind CSS tokens and brand color settings (`brand_*_color`). Supporting installable/versioned themes will require a theme manifest, active-theme registry table, safe asset isolation, and rollback.
3. **Module / Plugin Lifecycle Manager:** Business modules are currently statically imported in `v1Router`. V2.0 will need a module registry table, enable/disable feature gating, dependency graph resolution, and isolated module migration/seeder runners (building directly on the Phase 16 `seedRunner` & `dbHealth` foundations).
4. **Centralized Update Center:** Needs signed release manifest verification, pre-update backup verification, maintenance mode orchestration, forward-only migrations, and health-check-gated rollback.
5. **Remaining Stale Phase Labels in Secondary Admin Views:** `QuotationManagementView.tsx` was cleaned in Phase 16; secondary internal references (`ErpDashboardView`, `ProductionJobDetailDrawer`, `CustomerProfileView`, `PurchaseManagementView`, `ArtworkManagementView`, `InventoryManagementView`, `ProductEditorView`, `PortalFoundationPage`) can be refreshed into clean V2.0 terminology during UI-focused phases.
6. **Live MySQL CI Gate:** Adding an ephemeral MySQL service container in CI will eliminate the blind spot that allowed `role_permissions`, `user_roles`, `category_translations`, and `accounting_event_mappings` column mismatches to slip through prior phases.
