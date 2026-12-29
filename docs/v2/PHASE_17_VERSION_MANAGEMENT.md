# ColorLab Printers V2.0 — Phase 17 Version Management

## Authoritative Core Version Source
`backend/src/core/versioning/version.ts`

```ts
export const CORE_VERSION_INFO = Object.freeze({
  appVersion: '2.0.0-alpha.1',
  coreVersion: '2.0.0-alpha.1',
  schemaVersion: '0029',
  extensionApiVersion: '1.0.0',
  releaseChannel: 'prerelease',
  minNodeVersion: '20.0.0',
});
```

## Notes
- `2.0.0-alpha.1` accurately marks this as the Phase 17 architectural foundation prerelease — **not** a completed V2.0 production release.
- `schemaVersion` remains `'0029'` (zero destructive migrations were introduced in Phase 17; all Phase 16 fixes and migration checksums are preserved).
- `compareSemver()` and `isVersionCompatible()` follow standard semver precedence (including prerelease ordering) for future Phase 18–20 compatibility gating.
- `/api/v1/health` and `/api/v1/system/overview` read version metadata directly from `CORE_VERSION_INFO`.
