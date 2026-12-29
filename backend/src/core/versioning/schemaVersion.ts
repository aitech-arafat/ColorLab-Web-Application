import type { RowDataPacket } from 'mysql2/promise';
import { getPool } from '../../config/database.js';
import { loadMigrationFiles, MIGRATIONS_DIR, type MigrationFile } from '../../utils/migrationRunner.js';
import { CORE_VERSION_INFO } from './version.js';

export type SchemaVersionState =
  | 'synchronized'
  | 'pending_migrations'
  | 'ahead_of_code'
  | 'failed_migrations'
  | 'checksum_mismatch'
  | 'sequence_gap'
  | 'missing_on_disk'
  | 'ledger_missing'
  | 'unknown_unavailable';

export interface LedgerMigrationRow {
  version: string;
  filename: string;
  checksum: string;
  status: 'applied' | 'failed' | string;
  appliedAt?: string | null;
}

export interface MigrationLedgerAnalysis {
  status: SchemaVersionState;
  expectedSchemaVersion: string;
  latestAvailableMigrationVersion: string | null;
  actualAppliedSchemaVersion: string | null;
  pendingVersions: string[];
  failedVersions: string[];
  checksumMismatchVersions: string[];
  missingOnDiskVersions: string[];
  sequenceGaps: string[];
  appliedCount: number;
  totalMigrationFiles: number;
  warnings: string[];
  mismatchDetected: boolean;
}

export interface RuntimeVersionSnapshot {
  installedAppVersion: string | null;
  runningAppVersion: string;
  coreVersion: string;
  extensionApiVersion: string;
  releaseChannel: string;
  expectedSchemaVersion: string;
  latestAvailableMigrationVersion: string | null;
  actualAppliedSchemaVersion: string | null;
  lastSuccessfulUpgradeVersion: string | null;
  databaseConnected: boolean;
  schemaStatus: SchemaVersionState;
  pendingMigrations: string[];
  failedMigrations: string[];
  checksumMismatches: string[];
  missingOnDisk: string[];
  sequenceGaps: string[];
  mismatchDetected: boolean;
  warnings: string[];
  resolvedAt: string;
}

function numericVersion(version: string): number {
  const parsed = Number.parseInt(version, 10);
  return Number.isFinite(parsed) ? parsed : -1;
}

function compareMigrationVersions(a: string, b: string): number {
  const na = numericVersion(a);
  const nb = numericVersion(b);
  if (na !== -1 && nb !== -1 && na !== nb) {
    return na - nb;
  }
  return a.localeCompare(b);
}

/**
 * Pure analyzer comparing on-disk migration files with the live schema_migrations
 * ledger rows. Detects pending migrations, failed migrations, checksum drift,
 * missing files, sequence gaps, and schema-ahead-of-code conditions.
 */
export function analyzeMigrationLedger(params: {
  files: ReadonlyArray<Pick<MigrationFile, 'version' | 'filename' | 'checksum'>>;
  ledgerRows: ReadonlyArray<LedgerMigrationRow> | null;
  ledgerTableExists: boolean;
  databaseConnected: boolean;
  expectedSchemaVersion?: string;
}): MigrationLedgerAnalysis {
  const expectedSchemaVersion = params.expectedSchemaVersion ?? CORE_VERSION_INFO.schemaVersion;
  const sortedFiles = [...params.files].sort((a, b) => compareMigrationVersions(a.version, b.version));
  const latestAvailableMigrationVersion =
    sortedFiles.length > 0 ? sortedFiles[sortedFiles.length - 1].version : null;

  // Detect numeric sequence gaps among on-disk migrations (e.g. 0030 followed by 0032).
  const sequenceGaps: string[] = [];
  for (let i = 1; i < sortedFiles.length; i += 1) {
    const prevNum = numericVersion(sortedFiles[i - 1].version);
    const currNum = numericVersion(sortedFiles[i].version);
    if (prevNum >= 0 && currNum >= 0 && currNum - prevNum > 1) {
      for (let missing = prevNum + 1; missing < currNum; missing += 1) {
        sequenceGaps.push(String(missing).padStart(4, '0'));
      }
    }
  }

  const warnings: string[] = [];
  if (
    latestAvailableMigrationVersion &&
    latestAvailableMigrationVersion !== expectedSchemaVersion
  ) {
    warnings.push(
      `Expected core schema version (${expectedSchemaVersion}) differs from latest migration on disk (${latestAvailableMigrationVersion}).`,
    );
  }
  if (sequenceGaps.length > 0) {
    warnings.push(`Migration sequence gap(s) detected: ${sequenceGaps.join(', ')}.`);
  }

  if (!params.databaseConnected || params.ledgerRows === null) {
    warnings.push(
      'Database is unavailable; actual applied schema version cannot be verified and is reported as unknown.',
    );
    return {
      status: 'unknown_unavailable',
      expectedSchemaVersion,
      latestAvailableMigrationVersion,
      actualAppliedSchemaVersion: null,
      pendingVersions: [],
      failedVersions: [],
      checksumMismatchVersions: [],
      missingOnDiskVersions: [],
      sequenceGaps,
      appliedCount: 0,
      totalMigrationFiles: sortedFiles.length,
      warnings,
      mismatchDetected:
        sequenceGaps.length > 0 ||
        (latestAvailableMigrationVersion !== null &&
          latestAvailableMigrationVersion !== expectedSchemaVersion),
    };
  }

  if (!params.ledgerTableExists) {
    warnings.push('The schema_migrations ledger table does not exist yet in the connected database.');
    return {
      status: 'ledger_missing',
      expectedSchemaVersion,
      latestAvailableMigrationVersion,
      actualAppliedSchemaVersion: null,
      pendingVersions: sortedFiles.map((f) => f.version),
      failedVersions: [],
      checksumMismatchVersions: [],
      missingOnDiskVersions: [],
      sequenceGaps,
      appliedCount: 0,
      totalMigrationFiles: sortedFiles.length,
      warnings,
      mismatchDetected: true,
    };
  }

  const ledgerByVersion = new Map(params.ledgerRows.map((row) => [String(row.version), row]));
  const diskVersions = new Set(sortedFiles.map((f) => f.version));

  const pendingVersions: string[] = [];
  const failedVersions: string[] = [];
  const checksumMismatchVersions: string[] = [];
  const appliedVersions: string[] = [];
  const missingOnDiskVersions: string[] = [];

  for (const file of sortedFiles) {
    const entry = ledgerByVersion.get(file.version);
    if (!entry) {
      pendingVersions.push(file.version);
      continue;
    }
    if (entry.status === 'failed') {
      failedVersions.push(file.version);
      continue;
    }
    appliedVersions.push(file.version);
    if (entry.checksum && entry.checksum !== file.checksum) {
      checksumMismatchVersions.push(file.version);
    }
  }

  for (const row of params.ledgerRows) {
    if (!diskVersions.has(String(row.version))) {
      missingOnDiskVersions.push(String(row.version));
      if (row.status === 'applied') {
        appliedVersions.push(String(row.version));
      }
    }
  }

  appliedVersions.sort(compareMigrationVersions);
  const actualAppliedSchemaVersion =
    appliedVersions.length > 0 ? appliedVersions[appliedVersions.length - 1] : null;

  if (failedVersions.length > 0) {
    warnings.push(`Failed migration(s) recorded in schema_migrations: ${failedVersions.join(', ')}.`);
  }
  if (checksumMismatchVersions.length > 0) {
    warnings.push(
      `Checksum mismatch detected for applied migration(s): ${checksumMismatchVersions.join(', ')}.`,
    );
  }
  if (missingOnDiskVersions.length > 0) {
    warnings.push(
      `Applied migration(s) missing from disk: ${missingOnDiskVersions.join(', ')}.`,
    );
  }
  if (pendingVersions.length > 0) {
    warnings.push(`Pending migration(s) not yet applied: ${pendingVersions.join(', ')}.`);
  }

  const aheadOfCode =
    actualAppliedSchemaVersion !== null &&
    latestAvailableMigrationVersion !== null &&
    compareMigrationVersions(actualAppliedSchemaVersion, latestAvailableMigrationVersion) > 0;

  if (aheadOfCode) {
    warnings.push(
      `Database schema (${actualAppliedSchemaVersion}) is ahead of deployed migration files (${latestAvailableMigrationVersion}).`,
    );
  }

  let status: SchemaVersionState = 'synchronized';
  if (failedVersions.length > 0) {
    status = 'failed_migrations';
  } else if (checksumMismatchVersions.length > 0) {
    status = 'checksum_mismatch';
  } else if (aheadOfCode) {
    status = 'ahead_of_code';
  } else if (missingOnDiskVersions.length > 0) {
    status = 'missing_on_disk';
  } else if (pendingVersions.length > 0) {
    status = 'pending_migrations';
  } else if (sequenceGaps.length > 0) {
    status = 'sequence_gap';
  }

  const mismatchDetected =
    status !== 'synchronized' ||
    (latestAvailableMigrationVersion !== null &&
      latestAvailableMigrationVersion !== expectedSchemaVersion);

  return {
    status,
    expectedSchemaVersion,
    latestAvailableMigrationVersion,
    actualAppliedSchemaVersion,
    pendingVersions,
    failedVersions,
    checksumMismatchVersions,
    missingOnDiskVersions,
    sequenceGaps,
    appliedCount: appliedVersions.length,
    totalMigrationFiles: sortedFiles.length,
    warnings,
    mismatchDetected,
  };
}

/**
 * Resolves live runtime version metadata from code, disk migrations, and the
 * connected MySQL database. Never invents an applied schema version when the
 * database is unreachable.
 */
export async function resolveRuntimeVersionSnapshot(
  migrationsDir = MIGRATIONS_DIR,
): Promise<RuntimeVersionSnapshot> {
  const files = await loadMigrationFiles(migrationsDir);
  const pool = getPool();

  if (!pool) {
    const analysis = analyzeMigrationLedger({
      files,
      ledgerRows: null,
      ledgerTableExists: false,
      databaseConnected: false,
    });
    return {
      installedAppVersion: null,
      runningAppVersion: CORE_VERSION_INFO.appVersion,
      coreVersion: CORE_VERSION_INFO.coreVersion,
      extensionApiVersion: CORE_VERSION_INFO.extensionApiVersion,
      releaseChannel: CORE_VERSION_INFO.releaseChannel,
      expectedSchemaVersion: analysis.expectedSchemaVersion,
      latestAvailableMigrationVersion: analysis.latestAvailableMigrationVersion,
      actualAppliedSchemaVersion: null,
      lastSuccessfulUpgradeVersion: null,
      databaseConnected: false,
      schemaStatus: analysis.status,
      pendingMigrations: [],
      failedMigrations: [],
      checksumMismatches: [],
      missingOnDisk: [],
      sequenceGaps: analysis.sequenceGaps,
      mismatchDetected: analysis.mismatchDetected,
      warnings: analysis.warnings,
      resolvedAt: new Date().toISOString(),
    };
  }

  let ledgerTableExists = false;
  let ledgerRows: LedgerMigrationRow[] | null = null;
  let installedAppVersion: string | null = null;
  let lastSuccessfulUpgradeVersion: string | null = null;

  try {
    const [tables] = await pool.query<RowDataPacket[]>("SHOW TABLES LIKE 'schema_migrations'");
    ledgerTableExists = tables.length > 0;
    if (ledgerTableExists) {
      const [rows] = await pool.query<RowDataPacket[]>(
        'SELECT version, filename, checksum, status, applied_at FROM schema_migrations',
      );
      ledgerRows = rows.map((row) => ({
        version: String(row.version),
        filename: String(row.filename),
        checksum: String(row.checksum ?? ''),
        status: String(row.status),
        appliedAt: row.applied_at ? String(row.applied_at) : null,
      }));
    } else {
      ledgerRows = [];
    }

    try {
      const [settingsRows] = await pool.query<RowDataPacket[]>(
        "SELECT setting_key, setting_value FROM settings WHERE setting_key IN ('installed_app_version', 'app_version', 'last_successful_core_upgrade_version')",
      );
      for (const row of settingsRows) {
        const key = String(row.setting_key);
        const val = row.setting_value ? String(row.setting_value).trim() : '';
        if (!val) continue;
        if (key === 'installed_app_version' || (key === 'app_version' && !installedAppVersion)) {
          installedAppVersion = val;
        }
        if (key === 'last_successful_core_upgrade_version') {
          lastSuccessfulUpgradeVersion = val;
        }
      }
    } catch {
      // settings table may not exist on fresh DB
    }

    if (!lastSuccessfulUpgradeVersion) {
      try {
        const [opRows] = await pool.query<RowDataPacket[]>(
          "SELECT target_version FROM update_operations WHERE target_type = 'core' AND state = 'completed' ORDER BY completed_at DESC LIMIT 1",
        );
        if (opRows[0]?.target_version) {
          lastSuccessfulUpgradeVersion = String(opRows[0].target_version);
        }
      } catch {
        // update_operations table may not exist prior to migration 0032
      }
    }
  } catch {
    const analysis = analyzeMigrationLedger({
      files,
      ledgerRows: null,
      ledgerTableExists: false,
      databaseConnected: false,
    });
    return {
      installedAppVersion: null,
      runningAppVersion: CORE_VERSION_INFO.appVersion,
      coreVersion: CORE_VERSION_INFO.coreVersion,
      extensionApiVersion: CORE_VERSION_INFO.extensionApiVersion,
      releaseChannel: CORE_VERSION_INFO.releaseChannel,
      expectedSchemaVersion: analysis.expectedSchemaVersion,
      latestAvailableMigrationVersion: analysis.latestAvailableMigrationVersion,
      actualAppliedSchemaVersion: null,
      lastSuccessfulUpgradeVersion: null,
      databaseConnected: false,
      schemaStatus: 'unknown_unavailable',
      pendingMigrations: [],
      failedMigrations: [],
      checksumMismatches: [],
      missingOnDisk: [],
      sequenceGaps: analysis.sequenceGaps,
      mismatchDetected: true,
      warnings: analysis.warnings,
      resolvedAt: new Date().toISOString(),
    };
  }

  const analysis = analyzeMigrationLedger({
    files,
    ledgerRows,
    ledgerTableExists,
    databaseConnected: true,
  });

  return {
    installedAppVersion: installedAppVersion ?? CORE_VERSION_INFO.appVersion,
    runningAppVersion: CORE_VERSION_INFO.appVersion,
    coreVersion: CORE_VERSION_INFO.coreVersion,
    extensionApiVersion: CORE_VERSION_INFO.extensionApiVersion,
    releaseChannel: CORE_VERSION_INFO.releaseChannel,
    expectedSchemaVersion: analysis.expectedSchemaVersion,
    latestAvailableMigrationVersion: analysis.latestAvailableMigrationVersion,
    actualAppliedSchemaVersion: analysis.actualAppliedSchemaVersion,
    lastSuccessfulUpgradeVersion,
    databaseConnected: true,
    schemaStatus: analysis.status,
    pendingMigrations: analysis.pendingVersions,
    failedMigrations: analysis.failedVersions,
    checksumMismatches: analysis.checksumMismatchVersions,
    missingOnDisk: analysis.missingOnDiskVersions,
    sequenceGaps: analysis.sequenceGaps,
    mismatchDetected: analysis.mismatchDetected,
    warnings: analysis.warnings,
    resolvedAt: new Date().toISOString(),
  };
}
