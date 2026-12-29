# ColorLab Printers V2.0 — Phase 20: Update Architecture

## 1. Purpose
The Central Update & Release Management Engine (`core.updates`) provides a WordPress-inspired, security-first update workflow for ColorLab Printers Core, modules, and themes while remaining compatible with shared cPanel Node.js hosting.

## 2. Architectural Principles
- **Separation of concerns:** Discovery, validation, staging, planning, backup verification, maintenance mode, execution, migration/seeding, post-update health verification, and recovery are distinct stages.
- **No silent mutations:** No remote updates auto-install. All executions require a freshly generated, hash-verified update plan and explicit administrator confirmation.
- **Shared hosting honesty:** Built-in compiled modules and ColorLab Core use `assisted_manual_cpanel` execution (staging + verification + clear manual cPanel deployment guidance). Automatic live binary replacement is disabled by default.
- **Zero fake data:** Unconfigured remote repositories report `unconfigured`; offline MySQL reports `actualAppliedSchemaVersion: null` and `schemaStatus: unknown_unavailable`; automated `mysqldump` is marked unavailable unless present.

## 3. Core Components (`backend/src/core/updates/`)
| Module | Responsibility |
| --- | --- |
| `types.ts` | Canonical 21 lifecycle states, manifest v2 types, provider/publisher/plan/operation/backup/recovery types, `UpdateEngineError`. |
| `semver.ts` | Strict SemVer comparison, channel filtering, downgrade blocking, checksum-conflict detection, candidate selection. |
| `manifest.ts` | Zod schemas for `releaseManifestV2Schema` and `repositoryIndexV2Schema`, expiry/replay guards. |
| `remoteSecurity.ts` | SSRF-hardened HTTPS fetch with DNS/IPv4/IPv6 private/loopback/metadata blocking, manual redirect re-validation, timeouts, byte/content-type caps. |
| `lifecycle.ts` | 21-state transition matrix, interrupted operation analyzer, `DurableUpdateLock` (memory + exclusive lockfile + MySQL `GET_LOCK`). |
| `packageSecurity.ts` | Reuses Phase 18 safe ZIP parser; enforces path policies blocking `.env`/core overwrites; target-scoped Ed25519 key rotation/revocation/expiry; blocks unsigned packages in production. |
| `planner.ts` | Deterministic dependency-aware topological planner with projected final-state checks, reverse dependency validation, parent-child theme ordering, and SHA-256 stale-plan fingerprinting. |
| `backup.ts` | Path-confined private JSON settings/manifest snapshots, real file existence/size/SHA-256 checks, honest `manual_backup_required` gate. |
| `maintenance.ts` | Persistent update-aware maintenance flag + Express `503 Retry-After` mutation guard keeping health & recovery routes reachable. |
| `registry.repository.ts` | Parameterized `mysql2/promise` persistence across 8 Phase 20 tables. |
| `updateEngine.service.ts` | Central orchestration service registered as `core.updates`, publishing domain events via `coreEventBus.publish(...)` and firing `update.before_execute` / `update.after_execute` hooks. |
| `update.routes.ts` | RBAC-protected `/api/v1/admin/updates` Express router with rate limiting and CSRF protection. |

## 4. Integration Points
- **Bootstrap:** `backend/src/core/bootstrap/bootstrap.ts` initializes `core.updates` after Module & Theme Engines and surfaces maintenance/recovery warnings.
- **HTTP Guard:** `backend/src/app.ts` mounts `updateMaintenanceGuard` ahead of `/api/v1` business routes.
- **Admin UI:** `frontend/src/pages/admin/updates/UpdatesManagerView.tsx` (8 tabs, lazy-loaded at `/updates` under the configurable admin shell) with direct `Check Updates` links from Module Manager and Appearance Manager.
- **Health Endpoint:** `GET /api/v1/health` exposes `expectedSchemaVersion`, `actualAppliedSchemaVersion`, `schemaStatus`, and `updateMaintenanceActive` without leaking secrets or `ADMIN_BASE_PATH`.
