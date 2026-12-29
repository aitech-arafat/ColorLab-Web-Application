# ColorLab Printers V2.0 — Phase 18 Module Lifecycle State Machine

## Lifecycle States
`discovered`, `installing`, `installed`, `inactive`, `activating`, `active`, `deactivating`, `updating`, `uninstalling`, `incompatible`, `failed`, `recovery_required`.

## Runtime Statuses
`operational`, `disabled`, `degraded`, `unavailable`, `pending_restart`, `not_installed`.

## Guards & Protections
- `protected_core` modules cannot be deactivated or uninstalled (HTTP `403 MODULE_PROTECTED`).
- `required_business` modules cannot be deactivated or uninstalled (HTTP `403 MODULE_PROTECTED`).
- `optional_business` modules can be deactivated if no active dependent module requires them (HTTP `409 MODULE_DEPENDENTS_ACTIVE`).
- Uninstalling eligible inactive external modules follows `dataRetentionPolicy: "retain_all"` — business tables and settings are never dropped.
- Disabled modules return HTTP `423 MODULE_DISABLED` on guarded API routes even when the caller holds RBAC permissions.

## Concurrency & Interrupted Recovery
- `ModuleOperationLock` prevents overlapping lifecycle mutations on the same module (HTTP `409 MODULE_OPERATION_IN_PROGRESS`).
- On startup sync, interrupted transient states (`installing`, `activating`, `deactivating`, `updating`, `uninstalling`) are conservatively mapped via `computeRecoveryTargetState()` to safe non-corrupt states (`inactive`, `active`, `failed`, or `recovery_required`).
- Operations are audited in `module_lifecycle_history`.
