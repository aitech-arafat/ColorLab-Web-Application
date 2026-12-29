# ColorLab Printers V2.0 — Phase 18 Module Development Guide

## Recommended Directory Layout
```
modules/<module-slug>/
  module.json
  README.md
  CHANGELOG.md
  locales/{en,bn}.json
  permissions/permissions.json
  migrations/0001_init.sql
  seeders/0001_defaults.sql
  backend/index.ts
  frontend/README.md
  assets/
  tests/
```

## Reference Package
See `modules/reference-badge-extension/` for a complete, isolated, non-production reference extension. It is **discovered-only** and never auto-installed or auto-activated.

## Packaging & Signing
Use `buildModuleZipBuffer()` (`backend/src/core/modules/packageSecurity.ts`) with:
- `includeChecksums: true` to generate SHA-256 `checksums.json`
- `signWith: { keyId, publisherId, privateKeyPem }` to generate Ed25519 `signature.json`

Configure the matching public key PEM in `MODULE_TRUSTED_PUBLIC_KEYS` JSON env variable.

## Database Rules
- All module migrations use namespaced ledger keys (`${moduleId}:${version}`).
- Migrations must be idempotent (`CREATE TABLE IF NOT EXISTS`).
- Seeders must not contain DDL and must use `permission_role` / `role_user` (never deprecated `role_permissions` / `user_roles`).
- Demo seeders (`category: "demo_dev"`) are automatically blocked in production.
