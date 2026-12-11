# ColorLab Printers — Production Module Security Architecture

## Authentication, CSRF & Granular RBAC
- Every `/api/v1/admin/production/*`, `/api/v1/customer/production/*`, and `/api/v1/production/qc-evidence/*` endpoint enforces `authenticateOptional -> requireAuth -> requireActiveAccount`.
- All state-changing routes (`POST`, `PATCH`) enforce `csrfProtection` (double-submit `X-CSRF-Token` validation).
- 17 fine-grained `production.*` permissions (`0011_phase10_production_permissions.sql`) guard release, job card edits, scheduling, machines, task execution, holds, QC inspections, QC approval, rework/reprints, wastage, correction overrides, cost visibility, completion, reports, and audit trails.

## Role Isolation & Cost Redaction
- **Assignment Scoping (`production_staff`):** Staff lacking `production.view_all` are restricted at both SQL query and detail-access level to job cards, tasks, and schedules assigned to their `user.id` (`403 FORBIDDEN` otherwise).
- **Cost & Margin Confidentiality:** `buildProductionCostSummary()` strips cost totals and cost lines (`visible: false`, `null` totals, empty records) for any user lacking `production.view_costs`. Cost fields in wastage, rework, and reprint payloads are similarly omitted from unauthorized roles.
- **Customer Isolation:** Customer production tracking verifies `order.customer_id` matches the authenticated customer and returns only high-level bilingual milestones and anonymized batch progress—never internal operator IDs, machine IDs, defect notes, or cost numbers.

## Private File & Document Safety
- **QC Evidence Uploads (`production.storage.ts`):** Rate-limited (`40` uploads / `15m`), extension-checked, size-capped (`10 MB`), validated against binary **magic bytes** (`PNG`, `JPEG`, `WEBP`, `PDF`), hashed with SHA-256, stored outside public `dist/`, and served through `resolveSafeQcEvidencePath()` path-traversal guards with `X-Content-Type-Options: nosniff`.
- **Printable A4 Job Cards & QR (`production.document.ts`):** All dynamic fields pass strict HTML character escaping (`esc()`), customer financial/phone PII is excluded, and QR SVG matrices encode only internal non-sensitive identifiers (`CLP-JC`, `CLP-JOB`, `CLP-ORD`, `qr_token`).
- **SQL & Immutable Audit Safety:** All queries use `mysql2` parameterized bindings (`?`), multi-table state changes run inside `withTransaction()`, and `production_logs`, `production_status_history`, and `system_audit_logs` remain append-only.
