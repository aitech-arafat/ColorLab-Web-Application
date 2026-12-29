# ColorLab Printers V2.0 — Phase 16 System Audit

**Audit Date:** 2026-12-26  
**Baseline:** Phases 01–16.1 (`schema_version: 0029`, 29 migrations, 16 seeders, 263 domain tables + 2 ledger tables = 265 total tables)  
**Scope:** Existing system audit, seeder & database bug fixing, storefront empty-catalog root cause analysis, and V2.0 architecture readiness assessment.

## 1. Executive Summary

A forensic audit across all 29 SQL migrations, 16 baseline SQL seeders, migration/seeder runners, database error mapping, API middleware, backend repositories, and storefront/ERP views uncovered **critical production-breaking SQL bugs**, **data-overwrite bugs in 8 seeders**, **runner edge-case defects**, and **a homepage product-query fallback defect**:

- **16 broken `role_permissions` INSERT statements** across seeders `0014`, `0015`, and `0016` (actual table name is `permission_role`).
- **3 broken `accounting_event_mappings` INSERT statements** in seeder `0014` using 7 non-existent column names.
- **4 live backend repository queries** referencing non-existent table `category_translations` (`categories` stores `name_en`/`name_bn` directly).
- **3 live delivery service queries** referencing non-existent table `user_roles` (actual table name is `role_user`).
- **8 seeders (`0004`, `0006`, `0008`–`0013`)** overwriting admin-customized `settings.setting_value`, `document_sequences.prefix`, `invoice_settings.invoice_prefix`, or `is_active` flags on re-seed.
- **1 SQL parser bug** in `splitSqlStatements()` where string literals ending in an escaped backslash (`'C:\\temp\\'`) corrupted quote state.
- **1 homepage empty-state defect** where `HomePage.tsx` queried only `featured=true` products and rendered `"No Active Catalog Products Yet"` even when active published products existed without `is_featured = 1`.

All identified reproducible defects were fixed and verified with automated regression tests.

## 2. Subsystem Audit Status

| Subsystem | Audit Status | Notes |
| --- | --- | --- |
| Public Storefront | Audited & Fixed | Homepage falls back to latest active products when `featured=true` returns empty while `catalogReady=true`. `catalogReady: false` contract preserved for unconfigured/pending DB. |
| Authentication & RBAC | Audited | Core tables (`users`, `roles`, `permissions`, `role_user`, `permission_role`) verified. Broken `role_permissions` / `user_roles` references fixed in seeders `0014`–`0016` and `delivery.service.ts`. |
| Product & Category Management | Audited & Fixed | Verified `categories` stores `name_en`/`name_bn` directly (no `category_translations`). Fixed 4 broken JOINs in CRM/Customer/Group repositories. |
| Pricing Engine | Audited | `decimal.js` precision preserved; stale `"Phase 06"` labels removed from `QuotationManagementView.tsx`. |
| Orders, Cart, Checkout & Quotations | Audited | Non-destructive sequence/setting seeders enforced; malformed JSON body now returns `400 INVALID_JSON`. |
| Artwork Management | Audited | Private storage paths and RBAC guards intact; seeder `0009` no longer overwrites artwork settings. |
| CRM & Customer Management | Audited & Fixed | Fixed `category_translations` JOIN crashes in `crm.repository.ts`, `customers.repository.ts`, and `customer-groups.repository.ts`. |
| Production & Quality Control | Audited | Seeder `0011` no longer overwrites production settings or reactivates disabled routing templates. |
| Inventory, Warehouse, Supplier & Purchase | Audited | Seeder `0012` no longer overwrites valuation policy or document prefixes. |
| Payments & Double-Entry Accounting | Audited & Fixed | Fixed `0014` COD `accounting_event_mappings` column names; seeder `0013` preserves customized accounting settings. |
| Delivery & COD | Audited & Fixed | Fixed 3 `user_roles` -> `role_user` queries in `delivery.service.ts` and 7 `role_permissions` -> `permission_role` grants in `0014`. |
| Notifications, Reports, Settings & SEO | Audited & Fixed | Fixed `role_permissions` -> `permission_role` in `0015` (7×) and `0016` (2×). Updated `system_info` baseline to `0029` / `Phase 16`. |
| Database Health Foundation | Implemented | Added `backend/src/modules/system/dbHealth.{pure,service,routes}.ts` mounted at `/api/v1/admin/system`. |

## 3. Root Cause of `"No Active Catalog Products Yet"`

Located in `frontend/src/i18n/translations.ts:360` (`emptyTitle`). The message appears when `catalogReady === true` and `items.length === 0`, caused by any of:
1. Genuinely empty product catalog (zero demo/fake products are seeded by design).
2. Existing products in `draft`/`inactive`/`archived` state or assigned to inactive/soft-deleted categories (storefront requires `p.status = 'active' AND p.deleted_at IS NULL AND c.is_active = 1 AND c.deleted_at IS NULL`).
3. **Bug Fixed:** Previously, `HomePage.tsx` requested only `featured=true`. Published active products without `is_featured = 1` caused the homepage to show `"No Active Catalog Products Yet"` even when `/products` had active products.

## 4. Environment Limitations (Honest Status)

Live MySQL and live SMTP servers are **not available** inside this workspace container. Live end-to-end MySQL query execution and real email delivery verification are therefore reported as **BLOCKED / NOT RUN** and must be executed against a staging MySQL instance before production rollout.
