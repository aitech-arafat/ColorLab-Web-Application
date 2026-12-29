# ColorLab Printers V2.0 — Phase 20: Version Management

## 1. Live Authoritative Version Model
`backend/src/core/versioning/schemaVersion.ts` distinguishes five separate version concepts so administrators never confuse running code with database state:

1. **Running Code Version** (`CORE_VERSION_INFO.coreVersion`): Compiled application code executing in Node.js.
2. **Installed App Version** (`installedAppVersion`): Stored installation baseline when database is connected.
3. **Expected Schema Version** (`CORE_VERSION_INFO.schemaVersion`): `'0032'` for Phase 20.
4. **Latest Migration File** (`latestMigrationVersion`): Highest numbered file discovered in `backend/database/migrations/`.
5. **Actual Applied Schema Version** (`actualAppliedSchemaVersion`): Derived strictly from `schema_migrations` in MySQL.

## 2. Offline & Error Honesty
- When MySQL is unavailable, `actualAppliedSchemaVersion` returns `null` and `schemaStatus` returns `'unknown_unavailable'`. The engine never fabricates a schema version.
- `analyzeMigrationLedger()` detects:
  - Sequence gaps in migration numbering
  - Checksum drift on previously applied migrations
  - Failed migrations
  - Pending (unapplied) migrations
  - Ahead-of-code database states (applied migration newer than code expectations)

## 3. SemVer & Channel Policy (`backend/src/core/updates/semver.ts`)
- Supported release channels: `stable`, `beta`, `alpha`, `prerelease`, `development`.
- **Channel filtering:** On `stable`, prerelease tags (`-alpha`, `-beta`, `-rc`) are excluded.
- **Downgrade blocking:** Releases with version `<= installedVersion` are rejected unless explicitly handled as manual recovery outside standard updates.
- **Checksum conflict detection:** Duplicate version numbers with differing SHA-256 digests are flagged and blocked.
