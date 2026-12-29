import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { getPool } from '../../config/database.js';
import { isDatabaseConfigured } from '../../config/env.js';
import { AppError } from '../../errors/AppError.js';
import {
  getMigrationStatus,
  loadMigrationFiles,
  runPendingMigrations,
} from '../../utils/migrationRunner.js';
import { getSeedStatus, runBaselineSeeds } from '../../utils/seedRunner.js';
import {
  CORE_ROLE_KEYS,
  CRITICAL_SCHEMA_COLUMNS,
  REQUIRED_SYSTEM_SETTINGS,
  buildSafeRepairPlan,
  evaluateDbHealth,
  type DbHealthReport,
  type DbHealthSnapshot,
  type RepairPlan,
} from './dbHealth.pure.js';

export interface RepairExecutionResult {
  executedAt: string;
  actorUserId: number;
  appliedActions: Array<{
    id: string;
    status: 'applied' | 'skipped';
    details: string;
  }>;
  postCheckReport: DbHealthReport;
}

const CREATE_TABLE_RE = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?`?([a-zA-Z0-9_]+)`?/gi;

async function collectExpectedTables(): Promise<{ expectedTables: string[]; latestVersion: string }> {
  const migrations = await loadMigrationFiles();
  const tableSet = new Set<string>(['schema_migrations', 'schema_seeds']);
  let latestVersion = '0000';

  for (const mig of migrations) {
    latestVersion = mig.version;
    const stripped = mig.sql.replace(/--[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
    CREATE_TABLE_RE.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = CREATE_TABLE_RE.exec(stripped)) !== null) {
      tableSet.add(match[1]);
    }
  }

  return {
    expectedTables: [...tableSet].sort(),
    latestVersion,
  };
}

async function safeScalarCount(conn: PoolConnection, sql: string): Promise<number> {
  try {
    const [rows] = await conn.query<RowDataPacket[]>(sql);
    return Number(rows[0]?.cnt ?? 0);
  } catch {
    return 0;
  }
}

export class DbHealthService {
  async runDiagnostics(): Promise<DbHealthReport> {
    const { expectedTables, latestVersion } = await collectExpectedTables();
    const databaseConfigured = isDatabaseConfigured();
    const pool = getPool();

    const baseSnapshot: DbHealthSnapshot = {
      connected: false,
      databaseConfigured,
      expectedSchemaVersion: latestVersion,
      recordedSchemaVersion: null,
      expectedTables,
      existingTables: [],
      missingCriticalColumns: [],
      pendingMigrations: [],
      failedMigrations: [],
      checksumMismatchMigrations: [],
      missingMigrationFiles: [],
      pendingSeeds: [],
      failedSeeds: [],
      outdatedSeeds: [],
      missingCoreRoles: [],
      missingSystemSettings: [],
      invalidRolePermissionCount: 0,
      orphanedOrderItemCount: 0,
      orphanedProductTranslationCount: 0,
      duplicateSettingKeyCount: 0,
    };

    if (!databaseConfigured || !pool) {
      return evaluateDbHealth(baseSnapshot);
    }

    let conn: PoolConnection | null = null;
    try {
      conn = await pool.getConnection();
      await conn.query('SELECT 1');
      baseSnapshot.connected = true;

      const [tableRows] = await conn.query<RowDataPacket[]>(
        'SELECT TABLE_NAME AS table_name FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()',
      );
      baseSnapshot.existingTables = tableRows.map((r) => String(r.table_name));
      const existingSet = new Set(baseSnapshot.existingTables);

      const [migStatus, seedStatus] = await Promise.all([
        getMigrationStatus(),
        getSeedStatus(),
      ]);

      baseSnapshot.pendingMigrations = migStatus.pendingFiles;
      baseSnapshot.failedMigrations = migStatus.failedFiles;
      baseSnapshot.checksumMismatchMigrations = migStatus.checksumMismatches ?? [];
      baseSnapshot.missingMigrationFiles = migStatus.missingOnDisk ?? [];

      baseSnapshot.pendingSeeds = seedStatus.pendingFiles;
      baseSnapshot.failedSeeds = seedStatus.failedFiles;
      baseSnapshot.outdatedSeeds = seedStatus.outdatedFiles;

      // Verify critical columns on existing tables
      const [colRows] = await conn.query<RowDataPacket[]>(
        'SELECT TABLE_NAME AS table_name, COLUMN_NAME AS column_name FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE()',
      );
      const colSet = new Set(colRows.map((r) => `${String(r.table_name)}.${String(r.column_name)}`));
      for (const reqCol of CRITICAL_SCHEMA_COLUMNS) {
        if (existingSet.has(reqCol.table) && !colSet.has(`${reqCol.table}.${reqCol.column}`)) {
          baseSnapshot.missingCriticalColumns.push(reqCol);
        }
      }

      if (existingSet.has('roles')) {
        const [roleRows] = await conn.query<RowDataPacket[]>('SELECT role_key FROM roles');
        const presentRoles = new Set(roleRows.map((r) => String(r.role_key)));
        baseSnapshot.missingCoreRoles = CORE_ROLE_KEYS.filter((k) => !presentRoles.has(k));
      } else {
        baseSnapshot.missingCoreRoles = [...CORE_ROLE_KEYS];
      }

      if (existingSet.has('settings')) {
        const [settingRows] = await conn.query<RowDataPacket[]>('SELECT setting_key FROM settings');
        const presentSettings = new Set(settingRows.map((r) => String(r.setting_key)));
        baseSnapshot.missingSystemSettings = REQUIRED_SYSTEM_SETTINGS.filter(
          (k) => !presentSettings.has(k),
        );
        baseSnapshot.duplicateSettingKeyCount = await safeScalarCount(
          conn,
          'SELECT COUNT(*) AS cnt FROM (SELECT setting_key FROM settings GROUP BY setting_key HAVING COUNT(*) > 1) d',
        );
      } else {
        baseSnapshot.missingSystemSettings = [...REQUIRED_SYSTEM_SETTINGS];
      }

      if (existingSet.has('system_info')) {
        const [infoRows] = await conn.query<RowDataPacket[]>(
          "SELECT info_value FROM system_info WHERE info_key = 'schema_version' LIMIT 1",
        );
        baseSnapshot.recordedSchemaVersion = infoRows[0]?.info_value
          ? String(infoRows[0].info_value)
          : null;
      }

      if (existingSet.has('permission_role') && existingSet.has('roles') && existingSet.has('permissions')) {
        baseSnapshot.invalidRolePermissionCount = await safeScalarCount(
          conn,
          `SELECT COUNT(*) AS cnt
           FROM permission_role pr
           LEFT JOIN roles r ON r.id = pr.role_id
           LEFT JOIN permissions p ON p.id = pr.permission_id
           WHERE r.id IS NULL OR p.id IS NULL`,
        );
      }

      if (existingSet.has('order_items') && existingSet.has('orders')) {
        baseSnapshot.orphanedOrderItemCount = await safeScalarCount(
          conn,
          `SELECT COUNT(*) AS cnt
           FROM order_items oi
           LEFT JOIN orders o ON o.id = oi.order_id
           WHERE o.id IS NULL`,
        );
      }

      if (existingSet.has('product_translations') && existingSet.has('products')) {
        baseSnapshot.orphanedProductTranslationCount = await safeScalarCount(
          conn,
          `SELECT COUNT(*) AS cnt
           FROM product_translations pt
           LEFT JOIN products p ON p.id = pt.product_id
           WHERE p.id IS NULL`,
        );
      }

      return evaluateDbHealth(baseSnapshot);
    } catch {
      baseSnapshot.connected = false;
      return evaluateDbHealth(baseSnapshot);
    } finally {
      if (conn) {
        conn.release();
      }
    }
  }

  async planSafeRepairs(): Promise<RepairPlan> {
    const report = await this.runDiagnostics();
    return buildSafeRepairPlan(report);
  }

  async applySafeRepairs(
    actorUserId: number,
    input: { approvedActionIds: string[]; confirmed: boolean },
  ): Promise<RepairExecutionResult> {
    if (!input.confirmed) {
      throw new AppError(
        'Explicit confirmation is required before executing database repairs.',
        400,
        'REPAIR_CONFIRMATION_REQUIRED',
      );
    }

    const plan = await this.planSafeRepairs();
    const allowedMap = new Map(plan.actions.map((a) => [a.id, a]));
    const appliedActions: RepairExecutionResult['appliedActions'] = [];
    const { latestVersion } = await collectExpectedTables();

    for (const actionId of input.approvedActionIds) {
      const action = allowedMap.get(actionId);
      if (!action) {
        appliedActions.push({
          id: actionId,
          status: 'skipped',
          details: 'Action is not currently applicable or is not permitted as an automatic repair.',
        });
        continue;
      }

      if (action.actionType === 'apply_pending_migrations') {
        const res = await runPendingMigrations();
        appliedActions.push({
          id: action.id,
          status: 'applied',
          details: `Applied ${res.applied.length} pending migration(s), skipped ${res.skipped.length}.`,
        });
      } else if (action.actionType === 'apply_missing_seeds') {
        const res = await runBaselineSeeds(undefined, {
          includeCategories: ['required_system'],
          allowDemoInProduction: false,
        });
        appliedActions.push({
          id: action.id,
          status: 'applied',
          details: `Applied ${res.applied.length}, re-applied ${res.updated.length}, skipped ${res.skipped.length} required system seeder(s).`,
        });
      } else if (action.actionType === 'sync_system_version') {
        const pool = getPool();
        if (!pool) {
          throw new AppError('Database is not configured.', 503, 'DATABASE_NOT_CONFIGURED');
        }
        await pool.query(
          `INSERT INTO system_info (info_key, info_value) VALUES ('schema_version', ?), ('blueprint_phase', 'Phase 16')
           ON DUPLICATE KEY UPDATE info_value = VALUES(info_value)`,
          [latestVersion],
        );
        appliedActions.push({
          id: action.id,
          status: 'applied',
          details: `Synchronized system_info.schema_version to ${latestVersion}.`,
        });
      }
    }

    const postCheckReport = await this.runDiagnostics();
    return {
      executedAt: new Date().toISOString(),
      actorUserId,
      appliedActions,
      postCheckReport,
    };
  }
}

export const dbHealthService = new DbHealthService();
