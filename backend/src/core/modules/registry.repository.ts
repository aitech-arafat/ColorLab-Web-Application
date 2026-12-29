import type { RowDataPacket } from 'mysql2/promise';
import { getPool } from '../../config/database.js';
import { isDatabaseConfigured } from '../../config/env.js';
import type { NormalizedSettingWrite, StoredModuleSettingRow } from './settings.js';
import type {
  ModuleLifecycleOperationRecord,
  ModuleLifecycleState,
  ModuleManifestV2,
  ModuleRegistryRecord,
  ModuleRuntimeStatus,
} from './types.js';

interface ModuleRegistryRow extends RowDataPacket {
  module_id: string;
  slug: string;
  name: string;
  display_name_en: string;
  display_name_bn: string;
  description: string | null;
  author: string;
  installed_version: string;
  classification: ModuleRegistryRecord['classification'];
  install_source: ModuleRegistryRecord['installSource'];
  lifecycle_state: ModuleLifecycleState;
  desired_active: number;
  runtime_status: ModuleRuntimeStatus;
  compatibility_status: ModuleRegistryRecord['compatibilityStatus'];
  dependency_status: ModuleRegistryRecord['dependencyStatus'];
  manifest_checksum: string;
  manifest_json: string | ModuleManifestV2;
  pending_restart: number;
  installed_at: Date | string | null;
  activated_at: Date | string | null;
  deactivated_at: Date | string | null;
  last_updated_at: Date | string | null;
  last_health_check_at: Date | string | null;
  last_health_status: ModuleRegistryRecord['lastHealthStatus'];
  last_error_code: string | null;
  last_error_message: string | null;
}

interface ModuleSettingDbRow extends RowDataPacket {
  setting_key: string;
  setting_value: string | null;
  value_type: StoredModuleSettingRow['valueType'];
  is_secret: number;
  is_encrypted: number;
}

interface ModuleLifecycleHistoryDbRow extends RowDataPacket {
  operation_id: string;
  module_id: string;
  operation: ModuleLifecycleOperationRecord['operation'];
  from_state: ModuleLifecycleState | null;
  to_state: ModuleLifecycleState;
  status: ModuleLifecycleOperationRecord['status'];
  progress_pct: number;
  initiated_by: number | null;
  summary: string;
  error_code: string | null;
  error_message: string | null;
  started_at: Date | string;
  completed_at: Date | string | null;
}

function toIsoOrNull(val: Date | string | null | undefined): string | null {
  if (!val) return null;
  return val instanceof Date ? val.toISOString() : new Date(val).toISOString();
}

function mapRegistryRow(row: ModuleRegistryRow): ModuleRegistryRecord {
  const manifest =
    typeof row.manifest_json === 'string'
      ? (JSON.parse(row.manifest_json) as ModuleManifestV2)
      : row.manifest_json;
  return {
    moduleId: row.module_id,
    slug: row.slug,
    name: row.name,
    displayNameEn: row.display_name_en,
    displayNameBn: row.display_name_bn,
    description: row.description ?? '',
    author: row.author,
    installedVersion: row.installed_version,
    classification: row.classification,
    installSource: row.install_source,
    lifecycleState: row.lifecycle_state,
    desiredActive: Boolean(row.desired_active),
    runtimeStatus: row.runtime_status,
    compatibilityStatus: row.compatibility_status,
    dependencyStatus: row.dependency_status,
    manifestChecksum: row.manifest_checksum,
    manifestJson: manifest,
    pendingRestart: Boolean(row.pending_restart),
    installedAt: toIsoOrNull(row.installed_at),
    activatedAt: toIsoOrNull(row.activated_at),
    deactivatedAt: toIsoOrNull(row.deactivated_at),
    lastUpdatedAt: toIsoOrNull(row.last_updated_at),
    lastHealthCheckAt: toIsoOrNull(row.last_health_check_at),
    lastHealthStatus: row.last_health_status,
    lastErrorCode: row.last_error_code,
    lastErrorMessage: row.last_error_message,
  };
}

export class ModuleRegistryRepository {
  isAvailable(): boolean {
    return isDatabaseConfigured() && getPool() !== null;
  }

  private requirePool() {
    const pool = getPool();
    if (!pool) {
      throw new Error('Database pool is not initialized.');
    }
    return pool;
  }

  async listAll(): Promise<ModuleRegistryRecord[]> {
    if (!this.isAvailable()) return [];
    const pool = this.requirePool();
    const [rows] = await pool.query<ModuleRegistryRow[]>(
      `SELECT module_id, slug, name, display_name_en, display_name_bn, description, author,
              installed_version, classification, install_source, lifecycle_state, desired_active,
              runtime_status, compatibility_status, dependency_status, manifest_checksum,
              manifest_json, pending_restart, installed_at, activated_at, deactivated_at,
              last_updated_at, last_health_check_at, last_health_status, last_error_code, last_error_message
       FROM module_registry
       ORDER BY FIELD(classification, 'protected_core', 'required_business', 'optional_business', 'external_extension'), module_id ASC`,
    );
    return rows.map(mapRegistryRow);
  }

  async findById(moduleId: string): Promise<ModuleRegistryRecord | null> {
    if (!this.isAvailable()) return null;
    const pool = this.requirePool();
    const [rows] = await pool.query<ModuleRegistryRow[]>(
      `SELECT * FROM module_registry WHERE module_id = ? LIMIT 1`,
      [moduleId],
    );
    return rows[0] ? mapRegistryRow(rows[0]) : null;
  }

  async upsertModule(record: ModuleRegistryRecord): Promise<void> {
    if (!this.isAvailable()) return;
    const pool = this.requirePool();
    await pool.query(
      `INSERT INTO module_registry (
         module_id, slug, name, display_name_en, display_name_bn, description, author,
         installed_version, classification, install_source, lifecycle_state, desired_active,
         runtime_status, compatibility_status, dependency_status, manifest_checksum,
         manifest_json, pending_restart, installed_at, activated_at, deactivated_at,
         last_updated_at, last_health_check_at, last_health_status, last_error_code, last_error_message
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         slug = VALUES(slug),
         name = VALUES(name),
         display_name_en = VALUES(display_name_en),
         display_name_bn = VALUES(display_name_bn),
         description = VALUES(description),
         author = VALUES(author),
         installed_version = VALUES(installed_version),
         classification = VALUES(classification),
         lifecycle_state = VALUES(lifecycle_state),
         desired_active = VALUES(desired_active),
         runtime_status = VALUES(runtime_status),
         compatibility_status = VALUES(compatibility_status),
         dependency_status = VALUES(dependency_status),
         manifest_checksum = VALUES(manifest_checksum),
         manifest_json = VALUES(manifest_json),
         pending_restart = VALUES(pending_restart),
         activated_at = VALUES(activated_at),
         deactivated_at = VALUES(deactivated_at),
         last_updated_at = VALUES(last_updated_at),
         last_health_check_at = VALUES(last_health_check_at),
         last_health_status = VALUES(last_health_status),
         last_error_code = VALUES(last_error_code),
         last_error_message = VALUES(last_error_message)`,
      [
        record.moduleId,
        record.slug,
        record.name,
        record.displayNameEn,
        record.displayNameBn,
        record.description,
        record.author,
        record.installedVersion,
        record.classification,
        record.installSource,
        record.lifecycleState,
        record.desiredActive ? 1 : 0,
        record.runtimeStatus,
        record.compatibilityStatus,
        record.dependencyStatus,
        record.manifestChecksum,
        JSON.stringify(record.manifestJson),
        record.pendingRestart ? 1 : 0,
        record.installedAt ? new Date(record.installedAt) : null,
        record.activatedAt ? new Date(record.activatedAt) : null,
        record.deactivatedAt ? new Date(record.deactivatedAt) : null,
        record.lastUpdatedAt ? new Date(record.lastUpdatedAt) : null,
        record.lastHealthCheckAt ? new Date(record.lastHealthCheckAt) : null,
        record.lastHealthStatus,
        record.lastErrorCode,
        record.lastErrorMessage,
      ],
    );
  }

  async getSettings(moduleId: string): Promise<StoredModuleSettingRow[]> {
    if (!this.isAvailable()) return [];
    const pool = this.requirePool();
    const [rows] = await pool.query<ModuleSettingDbRow[]>(
      `SELECT setting_key, setting_value, value_type, is_secret, is_encrypted
       FROM module_settings
       WHERE module_id = ?
       ORDER BY setting_key ASC`,
      [moduleId],
    );
    return rows.map((r) => ({
      settingKey: r.setting_key,
      settingValue: r.setting_value,
      valueType: r.value_type,
      isSecret: Boolean(r.is_secret),
      isEncrypted: Boolean(r.is_encrypted),
    }));
  }

  async saveSettings(
    moduleId: string,
    writes: readonly NormalizedSettingWrite[],
    updatedBy: number | null,
  ): Promise<void> {
    if (!this.isAvailable() || writes.length === 0) return;
    const pool = this.requirePool();
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      for (const w of writes) {
        await conn.query(
          `INSERT INTO module_settings (
             module_id, setting_key, setting_value, value_type, is_secret, is_encrypted, updated_by
           ) VALUES (?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
             setting_value = VALUES(setting_value),
             value_type = VALUES(value_type),
             is_secret = VALUES(is_secret),
             is_encrypted = VALUES(is_encrypted),
             updated_by = VALUES(updated_by)`,
          [moduleId, w.key, w.storedValue, w.valueType, w.isSecret ? 1 : 0, w.isEncrypted ? 1 : 0, updatedBy],
        );
      }
      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  async recordLifecycleOperation(op: ModuleLifecycleOperationRecord): Promise<void> {
    if (!this.isAvailable()) return;
    const pool = this.requirePool();
    await pool.query(
      `INSERT INTO module_lifecycle_history (
         operation_id, module_id, operation, from_state, to_state, status,
         progress_pct, initiated_by, summary, error_code, error_message, started_at, completed_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         to_state = VALUES(to_state),
         status = VALUES(status),
         progress_pct = VALUES(progress_pct),
         summary = VALUES(summary),
         error_code = VALUES(error_code),
         error_message = VALUES(error_message),
         completed_at = VALUES(completed_at)`,
      [
        op.operationId,
        op.moduleId,
        op.operation,
        op.fromState,
        op.toState,
        op.status,
        op.progressPct,
        op.initiatedBy,
        op.summary.slice(0, 500),
        op.errorCode,
        op.errorMessage ? op.errorMessage.slice(0, 1000) : null,
        new Date(op.startedAt),
        op.completedAt ? new Date(op.completedAt) : null,
      ],
    );
  }

  async listHistory(moduleId?: string, limit = 50): Promise<ModuleLifecycleOperationRecord[]> {
    if (!this.isAvailable()) return [];
    const pool = this.requirePool();
    const safeLimit = Math.min(200, Math.max(1, limit));
    const [rows] = moduleId
      ? await pool.query<ModuleLifecycleHistoryDbRow[]>(
          `SELECT * FROM module_lifecycle_history WHERE module_id = ? ORDER BY started_at DESC LIMIT ?`,
          [moduleId, safeLimit],
        )
      : await pool.query<ModuleLifecycleHistoryDbRow[]>(
          `SELECT * FROM module_lifecycle_history ORDER BY started_at DESC LIMIT ?`,
          [safeLimit],
        );
    return rows.map((r) => ({
      operationId: r.operation_id,
      moduleId: r.module_id,
      operation: r.operation,
      fromState: r.from_state,
      toState: r.to_state,
      status: r.status,
      progressPct: r.progress_pct,
      initiatedBy: r.initiated_by,
      summary: r.summary,
      errorCode: r.error_code,
      errorMessage: r.error_message,
      startedAt: toIsoOrNull(r.started_at) ?? new Date().toISOString(),
      completedAt: toIsoOrNull(r.completed_at),
    }));
  }

  async findOperation(operationId: string): Promise<ModuleLifecycleOperationRecord | null> {
    if (!this.isAvailable()) return null;
    const pool = this.requirePool();
    const [rows] = await pool.query<ModuleLifecycleHistoryDbRow[]>(
      `SELECT * FROM module_lifecycle_history WHERE operation_id = ? LIMIT 1`,
      [operationId],
    );
    const r = rows[0];
    if (!r) return null;
    return {
      operationId: r.operation_id,
      moduleId: r.module_id,
      operation: r.operation,
      fromState: r.from_state,
      toState: r.to_state,
      status: r.status,
      progressPct: r.progress_pct,
      initiatedBy: r.initiated_by,
      summary: r.summary,
      errorCode: r.error_code,
      errorMessage: r.error_message,
      startedAt: toIsoOrNull(r.started_at) ?? new Date().toISOString(),
      completedAt: toIsoOrNull(r.completed_at),
    };
  }
}

export const moduleRegistryRepository = new ModuleRegistryRepository();
