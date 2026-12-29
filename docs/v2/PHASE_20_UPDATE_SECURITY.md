# ColorLab Printers V2.0 — Phase 20: Update Security

## 1. Threat Controls Implemented
| Threat | Mitigation |
| --- | --- |
| Unsigned / tampered package | Ed25519 signature verification over manifest + checksums + metadata. Production strictly enforces signatures even if `UPDATE_ALLOW_DEV_UNSIGNED=true`. |
| Revoked / expired / wrong-scope key | Trusted publisher records track `status`, `validFrom`, `validUntil`, `revokedAt`, `allowedTargetTypes`, and `allowedTargetIds`. |
| Zip bomb / path traversal / core overwrite | Reuses Phase 18 `parseSafeZipArchive`; enforces entry count (`500`), ratio (`40:1`), uncompressed limit (`4x`), symlink blocking, and blocks `.env`/uploads/core overwrites for non-core packages. |
| SSRF via remote repository URL | `safeRemoteFetchBuffer` enforces HTTPS in production, host allowlisting (`UPDATE_ALLOWED_REMOTE_HOSTS`), DNS resolution checks blocking private/loopback/metadata IPs, manual redirect re-validation, timeouts, and byte/content-type caps. |
| Replay / expired metadata | `expiresAt` validated on both repository indexes and release manifests. |
| Downgrade / duplicate checksum drift | Strict SemVer guard rejects `<= installedVersion`; checksum conflicts on identical versions are flagged and blocked. |
| Stale or tampered update plan | Plans carry an expiration timestamp and SHA-256 fingerprint covering core version, installed target versions, and selected releases. |
| Concurrent update race | `DurableUpdateLock` combines memory lock, exclusive lockfile, and MySQL `GET_LOCK`. |
| Unauthorized API access | All `/api/v1/admin/updates/*` routes require isolated admin session, specific `updates.*` RBAC permissions, CSRF tokens on mutations, and rate limiting. |
| Log/error secret leakage | `sanitizeMessage()` redacts `password`, `secret`, `token`, `key`, and `api_key` values. |
