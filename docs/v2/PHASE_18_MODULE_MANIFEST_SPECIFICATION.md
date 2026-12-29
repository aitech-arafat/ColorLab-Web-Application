# ColorLab Printers V2.0 — Phase 18 Module Manifest Specification (v2.0)

Every ColorLab module declares a root `module.json` conforming to `manifestVersion: "2.0"`.

## Required Top-Level Fields
- `manifestVersion`: Must equal `"2.0"`.
- `id`: Lowercase snake_case identifier (`^[a-z][a-z0-9_]{1,62}$`).
- `slug`: URL-safe kebab-case slug (`^[a-z0-9][a-z0-9-]{1,62}$`).
- `name`, `displayName` (`{ en, bn }`), `description`, `author`, `version` (valid semver).
- `classification`: `"protected_core" | "required_business" | "optional_business" | "external_extension"`.
- `essential`: Boolean. Protected core modules must set `essential: true` and `uninstallable: false`.
- `uninstallable`: Boolean. Protected core and required business modules must set `false`.
- `compatibility`: `{ extensionApiVersion, minCoreVersion, maxCoreVersion?, minNodeVersion?, schemaVersion? }`.
- `dependencies`: `{ required: DependencySpec[], optional: DependencySpec[], conflicts: string[] }`.
- `capabilities`, `permissions`, `routePrefixes`, `entryPoints`, `navigation`, `settingsSchema`, `migrations`, `seeders`, `locales`, `assets`, `hooksProvided`.
- `lifecycle`: `{ requiresRestartOnInstall?, requiresRestartOnUpdate?, supportsHotToggle? }`.
- `integrity`: `{ checksumSha256?, signatureAlgorithm?: "ed25519" | "none", publisherId?, keyId? }`.
- `update`: `{ providerId, channel, rollbackSupported, requiresBackup }`.
- `dataRetentionPolicy`: `"retain_all" | "retain_business_records" | "config_only"`.

## Validation Invariants
- All relative paths reject `..`, leading `/`, Windows drive letters, backslashes, and NUL bytes.
- Self-dependencies and self-conflicts are rejected.
- `select` settings must declare non-empty `options`.
- `secret` settings must never embed hardcoded `defaultValue`.
- Duplicate module IDs are rejected during package staging.
