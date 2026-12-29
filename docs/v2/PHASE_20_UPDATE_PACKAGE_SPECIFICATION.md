# ColorLab Printers V2.0 — Phase 20: Update Package Specification

## 1. Archive Format
All manual and remote update packages must be standard `.zip` archives validated through the Phase 18 safe ZIP parser (`parseSafeZipArchive`) plus Phase 20 policies in `backend/src/core/updates/packageSecurity.ts`.

## 2. Required Package Contents
```
package-root/
  release.json       # Validated Release Manifest v2
  checksums.json     # SHA-256 map for every file in payload/
  signature.json     # Ed25519 signature over manifest + checksums + metadata
  payload/           # Target files only (no .env, secrets, uploads, or core overwrites)
```

## 3. Archive Limits & Security Policies
- **Size limits:** Configurable via `UPDATE_MAX_PACKAGE_BYTES`; uncompressed cap set to `4x` compressed max.
- **File limits:** Maximum 500 entries; compression ratio capped at `40:1` (zip-bomb defense).
- **Path traversal & write protection:** Blocks `..`, absolute paths, backslashes, symlinks, `.env*`, `uploads/`, `backups/`, `storage/`, and core backend overwrites when `targetType !== 'core'`.
- **Signature enforcement:**
  - Production (`NODE_ENV=production`) ALWAYS requires a valid Ed25519 signature from an active, unexpired, non-revoked, target-scoped trusted publisher — even if `UPDATE_ALLOW_DEV_UNSIGNED=true`.
  - Non-production allows unsigned test packages only when `UPDATE_ALLOW_DEV_UNSIGNED=true` and `UPDATE_REQUIRE_SIGNATURE=false`.
- **Reference Fixtures:** Non-production fixtures live under `reference-updates/` (`reference-badge-extension-1.1.0` and `colorlab-reference-theme-1.1.0`).
