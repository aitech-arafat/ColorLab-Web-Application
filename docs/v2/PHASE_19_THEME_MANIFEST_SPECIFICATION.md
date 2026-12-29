# Phase 19 — Theme Manifest Specification (v2.0)

Every theme package (bundled, filesystem-discovered under `/themes/<id>/`, or uploaded via signed ZIP) must declare a root `theme.json` conforming to `themeManifestV2Schema` (`backend/src/core/themes/manifest.ts`).

## Required Fields
| Field | Type / Constraint | Purpose |
| --- | --- | --- |
| `manifestVersion` | `"2.0"` | Exact schema version |
| `id` / `slug` | `^[a-z0-9][a-z0-9-]{1,62}$` | Unique lowercase identifier |
| `name` | string (2–120) | Human-readable theme name |
| `displayName` | `{ en, bn }` | Localized EN/বাংলা labels |
| `description` | string (5–500) | Short summary |
| `author` | string (2–120) | Theme author or organization |
| `version` | SemVer | Theme release version |
| `classification` | `protected_fallback \| standard \| parent \| child \| external_package` | Lifecycle policy class |
| `surface` | `"storefront"` | Locked strictly to storefront |
| `bundled` | boolean | Bundled with core release |
| `uninstallable` | boolean | Must be `false` for `protected_fallback` |
| `supportsLanguages` | `("en" \| "bn")[]` | At least one supported language |
| `supportsRtl` | boolean | RTL layout declaration |
| `compatibility` | `{ extensionApiVersion, minCoreVersion, maxCoreVersion?, minNodeVersion?, schemaVersion? }` | SemVer compatibility gates |
| `moduleDependencies` | `{ required: [], optional: [] }` | Module IDs + SemVer ranges |
| `templates` | `string[]` | Supported storefront template keys |
| `layoutSlots` | `string[]` | Supported layout slot keys |
| `componentVariants` | `Record<string, string>` | Default component variant selections |
| `tokens` | Partial design token object | Color, typography, layout, component overrides |
| `settingsSchema` | `ThemeSettingFieldSchema[]` | Customizer controls schema |
| `settingsNamespace` | `^[a-z0-9_]{2,64}$` | Unique settings namespace |
| `assetsNamespace` | `^[a-z0-9][a-z0-9-]{1,62}$` | Public asset namespace |
| `assets` | Safe relative paths | Declared static files |
| `locales` | `{ en?, bn? }` | Optional relative locale JSON paths |
| `runtime` | `{ strategy: "declarative_tokens" \| "prebuilt_bundle", requiresRebuild?, requiresRestart? }` | Execution strategy |
| `update` | `{ providerId, channel, rollbackSupported, requiresBackup }` | Update Center metadata (Phase 20) |
| `dataRetentionPolicy` | `retain_all \| retain_customizations \| config_only` | Uninstall retention rule |

## Optional Fields
- `parentTheme`: `{ id, versionRange }` — required when `classification === "child"`; cannot reference `id` itself.
- `descriptionBn`: Bengali summary.
- `previewImage`: Safe relative path (e.g. `preview/screenshot.svg`).
- `integrity`: `{ checksumSha256?, signatureAlgorithm?, publisherId?, keyId? }`.
- `changelogSummary`: Short release summary.

## Validation Rules
- Duplicate theme IDs are rejected against installed theme records.
- `protected_fallback` themes must declare `uninstallable: false`.
- `select` settings must declare at least one option.
- Core version must satisfy `>=minCoreVersion` (and `<=maxCoreVersion` if supplied).
- `extensionApiVersion` major version must match `CORE_VERSION_INFO.extensionApiVersion` (`1.0.0`).
- Manifest checksum is deterministic SHA-256 over canonical sorted keys.
