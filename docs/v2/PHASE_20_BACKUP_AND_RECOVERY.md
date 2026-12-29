# ColorLab Printers V2.0 — Phase 20: Backup and Recovery

## 1. Honest Pre-Update Backup Behavior
Shared cPanel hosting does not guarantee `mysqldump` shell access. ColorLab Printers never pretends to have taken a full database dump when it cannot:
- `createVerifiedSnapshotBackup()` writes path-confined private JSON **settings/manifest snapshots** under `BACKUP_STORAGE_DIR` and verifies file existence, byte size, and SHA-256 digest.
- When a plan includes migrations or core updates (`requiresBackup`, `hasMigrations`, or `isCoreUpdate`), `evaluateBackupPrerequisites()` requires explicit administrator confirmation (`manualBackupConfirmed: true`) unless a verified full DB backup is supplied.
- `automatedDatabaseBackupAvailable` reports `false`.

## 2. MySQL Implicit DDL Commit Warning
MySQL DDL statements (`CREATE TABLE`, `ALTER TABLE`, `DROP TABLE`) cause implicit commits and **cannot be automatically rolled back** inside SQL transactions. If a failure occurs during `migrating` or `seeding`:
- Operation transitions to `recovery_required` (not silently `failed`).
- `recoveryOutcome` is set to `'partial_rollback_db_manual'`.
- `databaseRollbackAvailable` is explicitly `false`.
- Affected migration files and manual inspection steps are recorded in `update_recovery_records`.

## 3. Maintenance Mode & Lock Recovery
- `DurableUpdateLock` combines in-memory locking, exclusive lockfile (`UPDATE_STAGING_DIR`), and MySQL `GET_LOCK`.
- Interrupted operations discovered at boot are analyzed by `analyzeInterruptedOperation()` and surfaced in **Updates Manager → Recovery** with actions to resolve recovery records, clear stale locks, or lift maintenance mode after verifying health.
