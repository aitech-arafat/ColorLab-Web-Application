import type { RowDataPacket } from 'mysql2/promise';
import { getPool } from '../../config/database.js';
import type {
  ReleaseManifestV2,
  TrustedPublisherRecord,
  UpdateBackupReferenceRecord,
  UpdateOperationRecord,
  UpdateOperationStepRecord,
  UpdatePlanRecord,
  UpdateProviderRecord,
  UpdateRecoveryRecord,
  UpdateReleaseRecord,
  UpdateTargetType,
} from './types.js';

function parseJsonSafe<T>(raw: unknown, fallback: T): T {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw === 'object') return raw as T;
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }
  return fallback;
}

export class UpdateRegistryRepository {
  private getDb() {
    return getPool();
  }

  async listProviders(): Promise<UpdateProviderRecord[]> {
    const pool = this.getDb();
    if (!pool) return [];
    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT * FROM update_providers ORDER BY created_at ASC',
    );
    return rows.map((r) => ({
      providerId: String(r.provider_id),
      name: String(r.name),
      providerType: r.provider_type as UpdateProviderRecord['providerType'],
      baseUrl: r.base_url ? String(r.base_url) : null,
      allowedTargetTypes: parseJsonSafe<UpdateTargetType[]>(r.allowed_target_types_json, ['core', 'module', 'theme']),
      enabled: Boolean(r.enabled),
      trustedPublisherIds: parseJsonSafe<string[]>(r.trusted_publisher_ids_json, []),
      allowPrereleases: Boolean(r.allow_prereleases),
      lastCheckedAt: r.last_checked_at ? String(r.last_checked_at) : null,
      lastCheckStatus: r.last_check_status as UpdateProviderRecord['lastCheckStatus'],
      lastCheckMessage: r.last_check_message ? String(r.last_check_message) : null,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    }));
  }

  async upsertProvider(provider: UpdateProviderRecord): Promise<void> {
    const pool = this.getDb();
    if (!pool) return;
    await pool.query(
      `INSERT INTO update_providers (
        provider_id, name, provider_type, base_url, allowed_target_types_json,
        enabled, trusted_publisher_ids_json, allow_prereleases,
        last_checked_at, last_check_status, last_check_message
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        name = VALUES(name),
        provider_type = VALUES(provider_type),
        base_url = VALUES(base_url),
        allowed_target_types_json = VALUES(allowed_target_types_json),
        enabled = VALUES(enabled),
        trusted_publisher_ids_json = VALUES(trusted_publisher_ids_json),
        allow_prereleases = VALUES(allow_prereleases),
        last_checked_at = VALUES(last_checked_at),
        last_check_status = VALUES(last_check_status),
        last_check_message = VALUES(last_check_message)`,
      [
        provider.providerId,
        provider.name,
        provider.providerType,
        provider.baseUrl,
        JSON.stringify(provider.allowedTargetTypes),
        provider.enabled ? 1 : 0,
        JSON.stringify(provider.trustedPublisherIds),
        provider.allowPrereleases ? 1 : 0,
        provider.lastCheckedAt ? new Date(provider.lastCheckedAt) : null,
        provider.lastCheckStatus,
        provider.lastCheckMessage,
      ],
    );
  }

  async deleteProvider(providerId: string): Promise<void> {
    const pool = this.getDb();
    if (!pool) return;
    await pool.query('DELETE FROM update_providers WHERE provider_id = ?', [providerId]);
  }

  async listTrustedPublishers(): Promise<TrustedPublisherRecord[]> {
    const pool = this.getDb();
    if (!pool) return [];
    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT * FROM update_trusted_publishers ORDER BY publisher_id ASC, key_id ASC',
    );
    return rows.map((r) => ({
      publisherId: String(r.publisher_id),
      displayName: String(r.display_name),
      keyId: String(r.key_id),
      publicKeyPem: String(r.public_key_pem),
      allowedTargetTypes: parseJsonSafe<UpdateTargetType[]>(r.allowed_target_types_json, ['module', 'theme']),
      allowedTargetIds: parseJsonSafe<string[]>(r.allowed_target_ids_json, []),
      status: r.status as TrustedPublisherRecord['status'],
      validFrom: String(r.valid_from),
      validUntil: r.valid_until ? String(r.valid_until) : null,
      revokedAt: r.revoked_at ? String(r.revoked_at) : null,
      notes: r.notes ? String(r.notes) : null,
    }));
  }

  async upsertTrustedPublisher(pub: TrustedPublisherRecord): Promise<void> {
    const pool = this.getDb();
    if (!pool) return;
    await pool.query(
      `INSERT INTO update_trusted_publishers (
        publisher_id, display_name, key_id, public_key_pem,
        allowed_target_types_json, allowed_target_ids_json,
        status, valid_from, valid_until, revoked_at, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        display_name = VALUES(display_name),
        public_key_pem = VALUES(public_key_pem),
        allowed_target_types_json = VALUES(allowed_target_types_json),
        allowed_target_ids_json = VALUES(allowed_target_ids_json),
        status = VALUES(status),
        valid_until = VALUES(valid_until),
        revoked_at = VALUES(revoked_at),
        notes = VALUES(notes)`,
      [
        pub.publisherId,
        pub.displayName,
        pub.keyId,
        pub.publicKeyPem,
        JSON.stringify(pub.allowedTargetTypes),
        JSON.stringify(pub.allowedTargetIds),
        pub.status,
        new Date(pub.validFrom),
        pub.validUntil ? new Date(pub.validUntil) : null,
        pub.revokedAt ? new Date(pub.revokedAt) : null,
        pub.notes,
      ],
    );
  }

  async listReleases(): Promise<UpdateReleaseRecord[]> {
    const pool = this.getDb();
    if (!pool) return [];
    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT * FROM update_releases ORDER BY discovered_at DESC LIMIT 200',
    );
    return rows.map((r) => ({
      releaseId: String(r.release_id),
      providerId: String(r.provider_id),
      targetType: r.target_type as UpdateTargetType,
      targetId: String(r.target_id),
      version: String(r.version),
      releaseChannel: r.release_channel as UpdateReleaseRecord['releaseChannel'],
      severity: r.severity as UpdateReleaseRecord['severity'],
      artifactStatus: r.artifact_status as UpdateReleaseRecord['artifactStatus'],
      checksumSha256: String(r.checksum_sha256),
      sizeBytes: Number(r.size_bytes),
      publisherId: String(r.publisher_id),
      keyId: String(r.key_id),
      signatureVerified: Boolean(r.signature_verified),
      manifestJson: parseJsonSafe<ReleaseManifestV2>(r.manifest_json, {} as ReleaseManifestV2),
      stagedPath: r.staged_path ? String(r.staged_path) : null,
      discoveredAt: String(r.discovered_at),
      verifiedAt: r.verified_at ? String(r.verified_at) : null,
      installedAt: r.installed_at ? String(r.installed_at) : null,
    }));
  }

  async upsertRelease(release: UpdateReleaseRecord): Promise<void> {
    const pool = this.getDb();
    if (!pool) return;
    await pool.query(
      `INSERT INTO update_releases (
        release_id, provider_id, target_type, target_id, version,
        release_channel, severity, artifact_status, checksum_sha256,
        size_bytes, publisher_id, key_id, signature_verified,
        manifest_json, staged_path, verified_at, installed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        artifact_status = VALUES(artifact_status),
        signature_verified = VALUES(signature_verified),
        manifest_json = VALUES(manifest_json),
        staged_path = VALUES(staged_path),
        verified_at = VALUES(verified_at),
        installed_at = VALUES(installed_at)`,
      [
        release.releaseId,
        release.providerId,
        release.targetType,
        release.targetId,
        release.version,
        release.releaseChannel,
        release.severity,
        release.artifactStatus,
        release.checksumSha256,
        release.sizeBytes,
        release.publisherId,
        release.keyId,
        release.signatureVerified ? 1 : 0,
        JSON.stringify(release.manifestJson),
        release.stagedPath,
        release.verifiedAt ? new Date(release.verifiedAt) : null,
        release.installedAt ? new Date(release.installedAt) : null,
      ],
    );
  }

  async savePlan(plan: UpdatePlanRecord): Promise<void> {
    const pool = this.getDb();
    if (!pool) return;
    await pool.query(
      `INSERT INTO update_plans (
        plan_id, plan_hash, requested_targets_json, steps_json, blockers_json,
        warnings_json, is_valid, requires_maintenance_mode, requires_backup,
        requires_restart, requires_rebuild, has_migrations, has_seeders,
        has_destructive_ddl, execution_mode, status, created_by, expires_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        status = VALUES(status)`,
      [
        plan.planId,
        plan.planHash,
        JSON.stringify(plan.requestedTargets),
        JSON.stringify(plan.steps),
        JSON.stringify(plan.blockers),
        JSON.stringify(plan.warnings),
        plan.valid ? 1 : 0,
        plan.requiresMaintenanceMode ? 1 : 0,
        plan.requiresBackup ? 1 : 0,
        plan.requiresRestart ? 1 : 0,
        plan.requiresRebuild ? 1 : 0,
        plan.hasMigrations ? 1 : 0,
        plan.hasSeeders ? 1 : 0,
        plan.hasDestructiveDdl ? 1 : 0,
        plan.executionMode,
        plan.status,
        plan.createdBy,
        new Date(plan.expiresAt),
      ],
    );
  }

  async saveOperation(op: UpdateOperationRecord): Promise<void> {
    const pool = this.getDb();
    if (!pool) return;
    await pool.query(
      `INSERT INTO update_operations (
        operation_id, plan_id, target_type, target_id, from_version, to_version,
        state, progress_pct, progress_message, execution_mode, backup_id,
        maintenance_enabled, restart_required, restart_detected, recovery_outcome,
        initiated_by, error_code, error_message, rollback_guidance_json, completed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        state = VALUES(state),
        progress_pct = VALUES(progress_pct),
        progress_message = VALUES(progress_message),
        backup_id = VALUES(backup_id),
        maintenance_enabled = VALUES(maintenance_enabled),
        restart_required = VALUES(restart_required),
        restart_detected = VALUES(restart_detected),
        recovery_outcome = VALUES(recovery_outcome),
        error_code = VALUES(error_code),
        error_message = VALUES(error_message),
        rollback_guidance_json = VALUES(rollback_guidance_json),
        completed_at = VALUES(completed_at)`,
      [
        op.operationId,
        op.planId,
        op.targetType,
        op.targetId,
        op.fromVersion,
        op.toVersion,
        op.state,
        op.progressPct,
        op.progressMessage,
        op.executionMode,
        op.backupId,
        op.maintenanceEnabled ? 1 : 0,
        op.restartRequired ? 1 : 0,
        op.restartDetected ? 1 : 0,
        op.recoveryOutcome,
        op.initiatedBy,
        op.errorCode,
        op.errorMessage,
        JSON.stringify(op.rollbackGuidance),
        op.completedAt ? new Date(op.completedAt) : null,
      ],
    );

    for (const step of op.steps) {
      await pool.query(
        `INSERT INTO update_operation_steps (
          step_id, operation_id, step_order, target_type, target_id,
          from_version, to_version, phase, status, message,
          started_at, completed_at, error_code, error_message
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          phase = VALUES(phase),
          status = VALUES(status),
          message = VALUES(message),
          completed_at = VALUES(completed_at),
          error_code = VALUES(error_code),
          error_message = VALUES(error_message)`,
        [
          step.stepId,
          step.operationId,
          step.stepOrder,
          step.targetType,
          step.targetId,
          step.fromVersion,
          step.toVersion,
          step.phase,
          step.status,
          step.message,
          step.startedAt ? new Date(step.startedAt) : null,
          step.completedAt ? new Date(step.completedAt) : null,
          step.errorCode,
          step.errorMessage,
        ],
      );
    }
  }

  async listOperations(limit = 50): Promise<UpdateOperationRecord[]> {
    const pool = this.getDb();
    if (!pool) return [];
    const safeLimit = Math.min(Math.max(1, Math.floor(limit)), 200);
    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT * FROM update_operations ORDER BY started_at DESC LIMIT ?',
      [safeLimit],
    );
    const results: UpdateOperationRecord[] = [];
    for (const r of rows) {
      const opId = String(r.operation_id);
      const [stepRows] = await pool.query<RowDataPacket[]>(
        'SELECT * FROM update_operation_steps WHERE operation_id = ? ORDER BY step_order ASC',
        [opId],
      );
      const steps: UpdateOperationStepRecord[] = stepRows.map((s) => ({
        stepId: String(s.step_id),
        operationId: opId,
        stepOrder: Number(s.step_order),
        targetType: s.target_type as UpdateTargetType,
        targetId: String(s.target_id),
        fromVersion: s.from_version ? String(s.from_version) : null,
        toVersion: s.to_version ? String(s.to_version) : null,
        phase: String(s.phase),
        status: s.status as UpdateOperationStepRecord['status'],
        message: String(s.message),
        startedAt: s.started_at ? String(s.started_at) : null,
        completedAt: s.completed_at ? String(s.completed_at) : null,
        errorCode: s.error_code ? String(s.error_code) : null,
        errorMessage: s.error_message ? String(s.error_message) : null,
      }));
      results.push({
        operationId: opId,
        planId: r.plan_id ? String(r.plan_id) : null,
        targetType: r.target_type as UpdateOperationRecord['targetType'],
        targetId: String(r.target_id),
        fromVersion: r.from_version ? String(r.from_version) : null,
        toVersion: r.to_version ? String(r.to_version) : null,
        state: r.state as UpdateOperationRecord['state'],
        progressPct: r.progress_pct === null || r.progress_pct === undefined ? null : Number(r.progress_pct),
        progressMessage: String(r.progress_message ?? ''),
        executionMode: r.execution_mode as UpdateOperationRecord['executionMode'],
        backupId: r.backup_id ? String(r.backup_id) : null,
        maintenanceEnabled: Boolean(r.maintenance_enabled),
        restartRequired: Boolean(r.restart_required),
        restartDetected: Boolean(r.restart_detected),
        recoveryOutcome: r.recovery_outcome as UpdateOperationRecord['recoveryOutcome'],
        initiatedBy: r.initiated_by ? Number(r.initiated_by) : null,
        errorCode: r.error_code ? String(r.error_code) : null,
        errorMessage: r.error_message ? String(r.error_message) : null,
        rollbackGuidance: parseJsonSafe<string[]>(r.rollback_guidance_json, []),
        steps,
        startedAt: String(r.started_at),
        updatedAt: String(r.updated_at),
        completedAt: r.completed_at ? String(r.completed_at) : null,
      });
    }
    return results;
  }

  async saveBackup(backup: UpdateBackupReferenceRecord): Promise<void> {
    const pool = this.getDb();
    if (!pool) return;
    await pool.query(
      `INSERT INTO update_backup_references (
        backup_id, target_type, target_id, backup_type, storage_path,
        size_bytes, checksum_sha256, verified, full_database_backup_verified,
        notes, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        backup.backupId,
        backup.targetType,
        backup.targetId,
        backup.backupType,
        backup.storagePath,
        backup.sizeBytes,
        backup.checksumSha256,
        backup.verified ? 1 : 0,
        backup.fullDatabaseBackupVerified ? 1 : 0,
        backup.notes,
        backup.createdBy,
      ],
    );
  }

  async listBackups(limit = 50): Promise<UpdateBackupReferenceRecord[]> {
    const pool = this.getDb();
    if (!pool) return [];
    const safeLimit = Math.min(Math.max(1, Math.floor(limit)), 200);
    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT * FROM update_backup_references ORDER BY created_at DESC LIMIT ?',
      [safeLimit],
    );
    return rows.map((r) => ({
      backupId: String(r.backup_id),
      targetType: r.target_type as UpdateBackupReferenceRecord['targetType'],
      targetId: String(r.target_id),
      backupType: r.backup_type as UpdateBackupReferenceRecord['backupType'],
      storagePath: String(r.storage_path),
      sizeBytes: Number(r.size_bytes),
      checksumSha256: String(r.checksum_sha256),
      verified: Boolean(r.verified),
      fullDatabaseBackupVerified: Boolean(r.full_database_backup_verified),
      notes: r.notes ? String(r.notes) : null,
      createdBy: r.created_by ? Number(r.created_by) : null,
      createdAt: String(r.created_at),
    }));
  }

  async saveRecovery(rec: UpdateRecoveryRecord): Promise<void> {
    const pool = this.getDb();
    if (!pool) return;
    await pool.query(
      `INSERT INTO update_recovery_records (
        recovery_id, operation_id, target_type, target_id, outcome,
        file_rollback_succeeded, database_rollback_available,
        affected_migrations_json, manual_steps_json, resolved,
        resolved_by, resolved_at, resolution_notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        outcome = VALUES(outcome),
        resolved = VALUES(resolved),
        resolved_by = VALUES(resolved_by),
        resolved_at = VALUES(resolved_at),
        resolution_notes = VALUES(resolution_notes)`,
      [
        rec.recoveryId,
        rec.operationId,
        rec.targetType,
        rec.targetId,
        rec.outcome,
        rec.fileRollbackSucceeded ? 1 : 0,
        rec.databaseRollbackAvailable ? 1 : 0,
        JSON.stringify(rec.affectedMigrations),
        JSON.stringify(rec.manualSteps),
        rec.resolved ? 1 : 0,
        rec.resolvedBy,
        rec.resolvedAt ? new Date(rec.resolvedAt) : null,
        rec.resolutionNotes,
      ],
    );
  }

  async listRecoveries(limit = 50): Promise<UpdateRecoveryRecord[]> {
    const pool = this.getDb();
    if (!pool) return [];
    const safeLimit = Math.min(Math.max(1, Math.floor(limit)), 200);
    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT * FROM update_recovery_records ORDER BY created_at DESC LIMIT ?',
      [safeLimit],
    );
    return rows.map((r) => ({
      recoveryId: String(r.recovery_id),
      operationId: String(r.operation_id),
      targetType: r.target_type as UpdateRecoveryRecord['targetType'],
      targetId: String(r.target_id),
      outcome: r.outcome as UpdateRecoveryRecord['outcome'],
      fileRollbackSucceeded: Boolean(r.file_rollback_succeeded),
      databaseRollbackAvailable: Boolean(r.database_rollback_available),
      affectedMigrations: parseJsonSafe<string[]>(r.affected_migrations_json, []),
      manualSteps: parseJsonSafe<string[]>(r.manual_steps_json, []),
      resolved: Boolean(r.resolved),
      resolvedBy: r.resolved_by ? Number(r.resolved_by) : null,
      resolvedAt: r.resolved_at ? String(r.resolved_at) : null,
      resolutionNotes: r.resolution_notes ? String(r.resolution_notes) : null,
      createdAt: String(r.created_at),
    }));
  }

  async loadSettingsMap(): Promise<Record<string, string>> {
    const pool = this.getDb();
    if (!pool) return {};
    try {
      const [rows] = await pool.query<RowDataPacket[]>(
        "SELECT setting_key, setting_value FROM settings WHERE setting_key LIKE 'update_%'",
      );
      const map: Record<string, string> = {};
      for (const r of rows) {
        map[String(r.setting_key)] = String(r.setting_value ?? '');
      }
      return map;
    } catch {
      return {};
    }
  }

  async saveSetting(key: string, value: string): Promise<void> {
    const pool = this.getDb();
    if (!pool) return;
    await pool.query(
      `INSERT INTO settings (setting_group, setting_key, setting_value, value_type, description, is_public, is_secret)
       VALUES ('updates', ?, ?, 'string', 'Central Update Engine setting', 0, 0)
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
      [key, value],
    );
  }
}

export const updateRegistryRepository = new UpdateRegistryRepository();
