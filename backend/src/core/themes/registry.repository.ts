import type { RowDataPacket } from 'mysql2/promise';
import { getPool } from '../../config/database.js';
import { isDatabaseConfigured } from '../../config/env.js';
import type { StoredThemeSettingsEnvelope } from './settings.js';
import type {
  ThemeClassification,
  ThemeCompatibilityStatus,
  ThemeInstallSource,
  ThemeLifecycleOperationRecord,
  ThemeLifecycleState,
  ThemeManifestV2,
  ThemePreviewSession,
  ThemeRegistryRecord,
  ThemeRuntimeStatus,
} from './types.js';

interface ThemeRegistryRow extends RowDataPacket {
  theme_id: string;
  slug: string;
  name: string;
  display_name_en: string;
  display_name_bn: string;
  description: string | null;
  author: string;
  installed_version: string;
  classification: ThemeClassification;
  install_source: ThemeInstallSource;
  lifecycle_state: ThemeLifecycleState;
  is_active: number;
  runtime_status: ThemeRuntimeStatus;
  compatibility_status: ThemeCompatibilityStatus;
  parent_theme_id: string | null;
  manifest_checksum: string;
  manifest_json: string | ThemeManifestV2;
  pending_restart: number;
  pending_rebuild: number;
  installed_at: Date | string | null;
  activated_at: Date | string | null;
  deactivated_at: Date | string | null;
  last_updated_at: Date | string | null;
  last_health_check_at: Date | string | null;
  last_health_status: ThemeRegistryRecord['lastHealthStatus'];
  last_error_code: string | null;
  last_error_message: string | null;
}

interface ThemeSettingsRow extends RowDataPacket {
  theme_id: string;
  published_json: string | Record<string, unknown> | null;
  draft_json: string | Record<string, unknown> | null;
  settings_version: number;
  published_at: Date | string | null;
  updated_at: Date | string | null;
}

interface ThemePreviewRow extends RowDataPacket {
  preview_id: string;
  token_hash: string;
  theme_id: string;
  use_draft_settings: number;
  created_by: number;
  expires_at: Date | string;
  created_at: Date | string;
  revoked_at: Date | string | null;
}

interface ThemeHistoryRow extends RowDataPacket {
  operation_id: string;
  theme_id: string;
  operation: ThemeLifecycleOperationRecord['operation'];
  from_state: ThemeLifecycleState | null;
  to_state: ThemeLifecycleState;
  status: ThemeLifecycleOperationRecord['status'];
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

function parseJsonObject(raw: string | Record<string, unknown> | null | undefined): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === 'object') return { ...raw };
  try {
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function mapThemeRow(row: ThemeRegistryRow): ThemeRegistryRecord {
  const manifest =
    typeof row.manifest_json === 'string'
      ? (JSON.parse(row.manifest_json) as ThemeManifestV2)
      : row.manifest_json;
  return {
    themeId: row.theme_id,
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
    isConfiguredActive: Boolean(row.is_active),
    runtimeStatus: row.runtime_status,
    compatibilityStatus: row.compatibility_status,
    parentThemeId: row.parent_theme_id,
    manifestChecksum: row.manifest_checksum,
    manifestJson: manifest,
    pendingRestart: Boolean(row.pending_restart),
    pendingRebuild: Boolean(row.pending_rebuild),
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

export class ThemeRegistryRepository {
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

  async listAll(): Promise<ThemeRegistryRecord[]> {
    if (!this.isAvailable()) return [];
    const pool = this.requirePool();
    const [rows] = await pool.query<ThemeRegistryRow[]>(
      `SELECT theme_id, slug, name, display_name_en, display_name_bn, description, author,
              installed_version, classification, install_source, lifecycle_state, is_active,
              runtime_status, compatibility_status, parent_theme_id, manifest_checksum,
              manifest_json, pending_restart, pending_rebuild, installed_at, activated_at,
              deactivated_at, last_updated_at, last_health_check_at, last_health_status,
              last_error_code, last_error_message
       FROM theme_registry
       ORDER BY is_active DESC, FIELD(classification, 'protected_fallback', 'parent', 'standard', 'child', 'external_package'), theme_id ASC`,
    );
    return rows.map(mapThemeRow);
  }

  async upsertTheme(record: ThemeRegistryRecord): Promise<void> {
    if (!this.isAvailable()) return;
    const pool = this.requirePool();
    await pool.query(
      `INSERT INTO theme_registry (
         theme_id, slug, name, display_name_en, display_name_bn, description, author,
         installed_version, classification, install_source, lifecycle_state, is_active,
         runtime_status, compatibility_status, parent_theme_id, manifest_checksum,
         manifest_json, pending_restart, pending_rebuild, installed_at, activated_at,
         deactivated_at, last_updated_at, last_health_check_at, last_health_status,
         last_error_code, last_error_message
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
         is_active = VALUES(is_active),
         runtime_status = VALUES(runtime_status),
         compatibility_status = VALUES(compatibility_status),
         parent_theme_id = VALUES(parent_theme_id),
         manifest_checksum = VALUES(manifest_checksum),
         manifest_json = VALUES(manifest_json),
         pending_restart = VALUES(pending_restart),
         pending_rebuild = VALUES(pending_rebuild),
         activated_at = VALUES(activated_at),
         deactivated_at = VALUES(deactivated_at),
         last_updated_at = VALUES(last_updated_at),
         last_health_check_at = VALUES(last_health_check_at),
         last_health_status = VALUES(last_health_status),
         last_error_code = VALUES(last_error_code),
         last_error_message = VALUES(last_error_message)`,
      [
        record.themeId,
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
        record.isConfiguredActive ? 1 : 0,
        record.runtimeStatus,
        record.compatibilityStatus,
        record.parentThemeId,
        record.manifestChecksum,
        JSON.stringify(record.manifestJson),
        record.pendingRestart ? 1 : 0,
        record.pendingRebuild ? 1 : 0,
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

  /**
   * Atomically switches active storefront theme so at most one row has is_active = 1.
   */
  async setActiveThemeAtomic(nextActiveThemeId: string): Promise<void> {
    if (!this.isAvailable()) return;
    const pool = this.requirePool();
    const conn = await pool.getConnection();
    const now = new Date();
    try {
      await conn.beginTransaction();
      await conn.query(
        `UPDATE theme_registry
         SET is_active = 0,
             lifecycle_state = IF(lifecycle_state = 'active', 'inactive', lifecycle_state),
             runtime_status = IF(runtime_status IN ('serving', 'fallback_serving'), 'standby', runtime_status),
             deactivated_at = IF(is_active = 1, ?, deactivated_at)
         WHERE is_active = 1 AND theme_id <> ?`,
        [now, nextActiveThemeId],
      );
      await conn.query(
        `UPDATE theme_registry
         SET is_active = 1,
             lifecycle_state = 'active',
             runtime_status = IF(pending_rebuild = 1, 'pending_rebuild', 'serving'),
             activated_at = ?,
             last_error_code = NULL,
             last_error_message = NULL
         WHERE theme_id = ?`,
        [now, nextActiveThemeId],
      );
      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  async getSettingsEnvelope(themeId: string): Promise<StoredThemeSettingsEnvelope | null> {
    if (!this.isAvailable()) return null;
    const pool = this.requirePool();
    const [rows] = await pool.query<ThemeSettingsRow[]>(
      `SELECT theme_id, published_json, draft_json, settings_version, published_at, updated_at
       FROM theme_settings WHERE theme_id = ? LIMIT 1`,
      [themeId],
    );
    const row = rows[0];
    if (!row) return null;
    const draft = row.draft_json ? parseJsonObject(row.draft_json) : null;
    return {
      published: parseJsonObject(row.published_json),
      draft,
      settingsVersion: row.settings_version,
      hasUnpublishedDraft: Boolean(draft && Object.keys(draft).length > 0),
      updatedAt: toIsoOrNull(row.updated_at),
      publishedAt: toIsoOrNull(row.published_at),
    };
  }

  async saveSettingsEnvelope(
    themeId: string,
    envelope: StoredThemeSettingsEnvelope,
    updatedBy: number | null,
  ): Promise<void> {
    if (!this.isAvailable()) return;
    const pool = this.requirePool();
    await pool.query(
      `INSERT INTO theme_settings (
         theme_id, published_json, draft_json, settings_version, published_at, updated_by
       ) VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         published_json = VALUES(published_json),
         draft_json = VALUES(draft_json),
         settings_version = VALUES(settings_version),
         published_at = VALUES(published_at),
         updated_by = VALUES(updated_by)`,
      [
        themeId,
        JSON.stringify(envelope.published),
        envelope.draft ? JSON.stringify(envelope.draft) : null,
        envelope.settingsVersion,
        envelope.publishedAt ? new Date(envelope.publishedAt) : null,
        updatedBy,
      ],
    );
  }

  async createPreviewSession(session: ThemePreviewSession): Promise<void> {
    if (!this.isAvailable()) return;
    const pool = this.requirePool();
    await pool.query(
      `INSERT INTO theme_preview_sessions (
         preview_id, token_hash, theme_id, use_draft_settings, created_by, expires_at
       ) VALUES (?, ?, ?, ?, ?, ?)`,
      [
        session.previewId,
        session.tokenHash,
        session.themeId,
        session.useDraftSettings ? 1 : 0,
        session.createdBy,
        new Date(session.expiresAt),
      ],
    );
  }

  async findPreviewByTokenHash(tokenHash: string): Promise<ThemePreviewSession | null> {
    if (!this.isAvailable()) return null;
    const pool = this.requirePool();
    const [rows] = await pool.query<ThemePreviewRow[]>(
      `SELECT preview_id, token_hash, theme_id, use_draft_settings, created_by, expires_at, created_at, revoked_at
       FROM theme_preview_sessions
       WHERE token_hash = ? LIMIT 1`,
      [tokenHash],
    );
    const r = rows[0];
    if (!r) return null;
    return {
      previewId: r.preview_id,
      tokenHash: r.token_hash,
      themeId: r.theme_id,
      useDraftSettings: Boolean(r.use_draft_settings),
      createdBy: r.created_by,
      expiresAt: toIsoOrNull(r.expires_at) ?? new Date(0).toISOString(),
      createdAt: toIsoOrNull(r.created_at) ?? new Date().toISOString(),
      revokedAt: toIsoOrNull(r.revoked_at),
    };
  }

  async revokePreviewSession(previewId: string): Promise<void> {
    if (!this.isAvailable()) return;
    const pool = this.requirePool();
    await pool.query(
      `UPDATE theme_preview_sessions SET revoked_at = NOW() WHERE preview_id = ? AND revoked_at IS NULL`,
      [previewId],
    );
  }

  async recordOperation(op: ThemeLifecycleOperationRecord): Promise<void> {
    if (!this.isAvailable()) return;
    const pool = this.requirePool();
    await pool.query(
      `INSERT INTO theme_lifecycle_history (
         operation_id, theme_id, operation, from_state, to_state, status,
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
        op.themeId,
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

  async listHistory(themeId?: string, limit = 50): Promise<ThemeLifecycleOperationRecord[]> {
    if (!this.isAvailable()) return [];
    const pool = this.requirePool();
    const safeLimit = Math.min(200, Math.max(1, limit));
    const [rows] = themeId
      ? await pool.query<ThemeHistoryRow[]>(
          `SELECT * FROM theme_lifecycle_history WHERE theme_id = ? ORDER BY started_at DESC LIMIT ?`,
          [themeId, safeLimit],
        )
      : await pool.query<ThemeHistoryRow[]>(
          `SELECT * FROM theme_lifecycle_history ORDER BY started_at DESC LIMIT ?`,
          [safeLimit],
        );
    return rows.map((r) => ({
      operationId: r.operation_id,
      themeId: r.theme_id,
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

  async findOperation(operationId: string): Promise<ThemeLifecycleOperationRecord | null> {
    if (!this.isAvailable()) return null;
    const pool = this.requirePool();
    const [rows] = await pool.query<ThemeHistoryRow[]>(
      `SELECT * FROM theme_lifecycle_history WHERE operation_id = ? LIMIT 1`,
      [operationId],
    );
    const r = rows[0];
    if (!r) return null;
    return {
      operationId: r.operation_id,
      themeId: r.theme_id,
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

export const themeRegistryRepository = new ThemeRegistryRepository();
