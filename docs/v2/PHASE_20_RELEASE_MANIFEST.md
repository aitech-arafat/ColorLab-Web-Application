# ColorLab Printers V2.0 — Phase 20: Release Manifest Specification (v2)

## 1. Overview
Release manifests and repository indexes are strictly validated using Zod schemas in `backend/src/core/updates/manifest.ts`.

## 2. Core Fields (`release.json`)
- `manifestVersion`: Must be `2`.
- `targetType`: `'core' | 'module' | 'theme'`.
- `targetId`: Lowercase identifier matching the target slug.
- `version`: Valid SemVer string.
- `releaseChannel`: `'stable' | 'beta' | 'alpha' | 'prerelease' | 'development'`.
- `severity`: `'patch' | 'minor' | 'major' | 'security'`.
- `publishedAt` / `expiresAt`: ISO-8601 timestamps checked against current time for replay/expiry protection.
- `publisher`: `{ id, keyId, displayName }`.
- `compatibility`: `{ minCoreVersion, maxCoreVersion?, extensionApiVersion?, minNodeVersion? }`.
- `dependencies`: Optional array of required module/theme dependencies with version ranges.
- `migrations`: `{ hasMigrations, hasSeeders, migrationFiles?, seederFiles? }`.
- `execution`: `{ requiresBackup, requiresMaintenanceMode, requiresRestart, requiresRebuild, rollbackSupported }`.
- `artifact`: `{ filename, sizeBytes, checksumSha256, downloadUrl? }`.
- `changelog`: Structured EN/BN release summary notes.

## 3. Repository Index (`index.json`)
Validated by `repositoryIndexV2Schema`:
- Declares repository metadata, `generatedAt`, `expiresAt`, and `releases: ReleaseManifestV2[]`.
- Expired indexes are rejected immediately before surfacing candidates to administrators.
