import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { getPool } from '../config/database.js';
import { AppError } from '../errors/AppError.js';

export interface MigrationFile {
  version: string;
  filename: string;
  checksum: string;
  sql: string;
}

export interface MigrationRunSummary {
  applied: string[];
  skipped: string[];
  logs: string[];
  durationMs?: number;
  statementCounts?: Record<string, number>;
}

export interface MigrationStatusSummary {
  totalFiles: number;
  appliedCount: number;
  pendingCount: number;
  failedCount: number;
  pendingFiles: string[];
  failedFiles: string[];
  checksumMismatches?: string[];
  missingOnDisk?: string[];
  recoveryGuidance?: string[];
}

export const MIGRATIONS_DIR = path.resolve(process.cwd(), 'backend/database/migrations');

export function computeSqlChecksum(sql: string): string {
  return crypto.createHash('sha256').update(sql, 'utf8').digest('hex');
}

/**
 * Returns true if the character at `index` is preceded by an odd number of
 * consecutive backslashes (meaning it is escaped inside a MySQL string literal).
 */
export function isEscapedByBackslash(sql: string, index: number): boolean {
  let backslashCount = 0;
  for (let i = index - 1; i >= 0 && sql[i] === '\\'; i -= 1) {
    backslashCount += 1;
  }
  return backslashCount % 2 === 1;
}

/**
 * Splits a multi-statement SQL file into individual statements safely so the
 * mysql2 connection pool never needs multipleStatements=true enabled.
 */
export function splitSqlStatements(sql: string): string[] {
  const statements: string[] = [];
  let current = '';
  let inSingleQuote = false;
  let inDoubleQuote = false;
  let inBacktick = false;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = 0; i < sql.length; i += 1) {
    const ch = sql[i];
    const next = sql[i + 1] ?? '';

    if (inLineComment) {
      if (ch === '\n') {
        inLineComment = false;
      }
      continue;
    }

    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i += 1;
      }
      continue;
    }

    if (!inSingleQuote && !inDoubleQuote && !inBacktick) {
      if (ch === '-' && next === '-') {
        inLineComment = true;
        i += 1;
        continue;
      }
      if (ch === '#') {
        inLineComment = true;
        continue;
      }
      if (ch === '/' && next === '*') {
        inBlockComment = true;
        i += 1;
        continue;
      }
    }

    if (ch === "'" && !inDoubleQuote && !inBacktick) {
      if (inSingleQuote && next === "'") {
        current += "''";
        i += 1;
        continue;
      }
      if (!isEscapedByBackslash(sql, i)) {
        inSingleQuote = !inSingleQuote;
      }
    } else if (ch === '"' && !inSingleQuote && !inBacktick) {
      if (inDoubleQuote && next === '"') {
        current += '""';
        i += 1;
        continue;
      }
      if (!isEscapedByBackslash(sql, i)) {
        inDoubleQuote = !inDoubleQuote;
      }
    } else if (ch === '`' && !inSingleQuote && !inDoubleQuote) {
      inBacktick = !inBacktick;
    }

    if (ch === ';' && !inSingleQuote && !inDoubleQuote && !inBacktick) {
      const trimmed = current.trim();
      if (trimmed.length > 0) {
        statements.push(trimmed);
      }
      current = '';
      continue;
    }

    current += ch;
  }

  const trailing = current.trim();
  if (trailing.length > 0) {
    statements.push(trailing);
  }

  return statements;
}

export async function loadMigrationFiles(dir = MIGRATIONS_DIR): Promise<MigrationFile[]> {
  let entries: string[];
  try {
    entries = await fs.readdir(dir);
  } catch {
    return [];
  }

  const sqlFiles = entries.filter((name) => /^\d+_.*\.sql$/i.test(name)).sort();
  const seenVersions = new Set<string>();
  const migrations: MigrationFile[] = [];

  for (const filename of sqlFiles) {
    const fullPath = path.join(dir, filename);
    const sql = await fs.readFile(fullPath, 'utf8');
    const version = filename.split('_')[0];

    if (seenVersions.has(version)) {
      throw new AppError(
        `Duplicate migration version detected: ${version} (${filename}).`,
        409,
        'DUPLICATE_MIGRATION_VERSION',
      );
    }
    seenVersions.add(version);

    migrations.push({
      version,
      filename,
      checksum: computeSqlChecksum(sql),
      sql,
    });
  }

  return migrations;
}

export async function ensureMigrationLedger(conn: PoolConnection): Promise<void> {
  await conn.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      version VARCHAR(32) NOT NULL UNIQUE,
      filename VARCHAR(255) NOT NULL,
      checksum VARCHAR(64) NOT NULL,
      status ENUM('applied', 'failed') NOT NULL DEFAULT 'applied',
      applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      error_message VARCHAR(500) NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);
}

async function acquireMigrationLock(conn: PoolConnection): Promise<void> {
  const [rows] = await conn.query<RowDataPacket[]>(
    "SELECT GET_LOCK('colorlab_printers_migrations', 10) AS acquired",
  );
  if (Number(rows[0]?.acquired ?? 0) !== 1) {
    throw new AppError(
      'Another migration process is currently running.',
      409,
      'MIGRATION_LOCK_BUSY',
    );
  }
}

async function releaseMigrationLock(conn: PoolConnection): Promise<void> {
  try {
    await conn.query("SELECT RELEASE_LOCK('colorlab_printers_migrations')");
  } catch {
    // Best-effort lock release
  }
}

export async function getMigrationStatus(
  dir = MIGRATIONS_DIR,
): Promise<MigrationStatusSummary> {
  const files = await loadMigrationFiles(dir);
  const pool = getPool();

  if (!pool) {
    return {
      totalFiles: files.length,
      appliedCount: 0,
      pendingCount: files.length,
      failedCount: 0,
      pendingFiles: files.map((f) => f.filename),
      failedFiles: [],
    };
  }

  const conn = await pool.getConnection();
  try {
    const [tables] = await conn.query<RowDataPacket[]>("SHOW TABLES LIKE 'schema_migrations'");
    if (tables.length === 0) {
      return {
        totalFiles: files.length,
        appliedCount: 0,
        pendingCount: files.length,
        failedCount: 0,
        pendingFiles: files.map((f) => f.filename),
        failedFiles: [],
      };
    }

    const [rows] = await conn.query<RowDataPacket[]>(
      'SELECT version, filename, checksum, status FROM schema_migrations',
    );
    const ledgerByVersion = new Map(
      rows.map((r) => [
        String(r.version),
        {
          filename: String(r.filename),
          checksum: String(r.checksum ?? ''),
          status: String(r.status),
        },
      ]),
    );

    const diskVersions = new Set(files.map((f) => f.version));
    const pendingFiles: string[] = [];
    const failedFiles: string[] = [];
    const checksumMismatches: string[] = [];
    const missingOnDisk: string[] = [];
    const recoveryGuidance: string[] = [];
    let appliedCount = 0;

    for (const file of files) {
      const entry = ledgerByVersion.get(file.version);
      if (!entry) {
        pendingFiles.push(file.filename);
      } else if (entry.status === 'failed') {
        failedFiles.push(file.filename);
      } else {
        appliedCount += 1;
        if (entry.checksum && entry.checksum !== file.checksum) {
          checksumMismatches.push(file.filename);
        }
      }
    }

    for (const [version, entry] of ledgerByVersion.entries()) {
      if (!diskVersions.has(version)) {
        missingOnDisk.push(`${version}:${entry.filename}`);
      }
    }

    if (failedFiles.length > 0) {
      recoveryGuidance.push(
        `Inspect partial DDL state for failed migration(s) [${failedFiles.join(', ')}], take a full database backup, verify affected tables, and resolve the ledger record before retrying.`,
      );
    }
    if (checksumMismatches.length > 0) {
      recoveryGuidance.push(
        `Checksum mismatch detected for applied migration(s) [${checksumMismatches.join(', ')}]. Restore the original applied migration file and place schema changes in a new forward-compatible migration.`,
      );
    }
    if (missingOnDisk.length > 0) {
      recoveryGuidance.push(
        `Applied migration(s) missing from disk [${missingOnDisk.join(', ')}]. Verify deployment package integrity before running further upgrades.`,
      );
    }

    return {
      totalFiles: files.length,
      appliedCount,
      pendingCount: pendingFiles.length,
      failedCount: failedFiles.length,
      pendingFiles,
      failedFiles,
      checksumMismatches,
      missingOnDisk,
      recoveryGuidance,
    };
  } finally {
    conn.release();
  }
}

export async function runPendingMigrations(dir = MIGRATIONS_DIR): Promise<MigrationRunSummary> {
  const pool = getPool();
  if (!pool) {
    throw new AppError(
      'MySQL database is not configured. Supply DB_HOST, DB_NAME, and DB_USER before running migrations.',
      503,
      'DATABASE_NOT_CONFIGURED',
    );
  }

  const files = await loadMigrationFiles(dir);
  const conn = await pool.getConnection();
  const startedAt = Date.now();
  const applied: string[] = [];
  const skipped: string[] = [];
  const logs: string[] = [];
  const statementCounts: Record<string, number> = {};
  let lockHeld = false;

  try {
    await acquireMigrationLock(conn);
    lockHeld = true;
    await ensureMigrationLedger(conn);

    for (const migration of files) {
      const [rows] = await conn.query<RowDataPacket[]>(
        'SELECT version, checksum, status FROM schema_migrations WHERE version = ? LIMIT 1',
        [migration.version],
      );
      const existing = rows[0] as { version: string; checksum: string; status: string } | undefined;

      if (existing) {
        if (existing.status === 'failed') {
          throw new AppError(
            `Migration ${migration.filename} previously failed. Inspect partial DDL state in phpMyAdmin and clear the failed record explicitly before retrying.`,
            409,
            'MIGRATION_FAILED_STATE',
          );
        }
        if (existing.checksum !== migration.checksum) {
          throw new AppError(
            `Checksum mismatch for already-applied migration ${migration.filename}. Do not modify applied migrations.`,
            409,
            'MIGRATION_CHECKSUM_MISMATCH',
          );
        }
        skipped.push(migration.filename);
        logs.push(`[SKIP] ${migration.filename} (already applied)`);
        continue;
      }

      const fileStart = Date.now();
      const statements = splitSqlStatements(migration.sql);
      statementCounts[migration.filename] = statements.length;
      try {
        for (const stmt of statements) {
          await conn.query(stmt);
        }
        await conn.query(
          'INSERT INTO schema_migrations (version, filename, checksum, status) VALUES (?, ?, ?, ?)',
          [migration.version, migration.filename, migration.checksum, 'applied'],
        );
        applied.push(migration.filename);
        logs.push(
          `[APPLIED] ${migration.filename} (${statements.length} statements, ${Date.now() - fileStart}ms)`,
        );
      } catch (err) {
        const rawMessage = err instanceof Error ? err.message : 'Migration error';
        const message = rawMessage
          .replace(/(password|secret|token|key)\s*[:=]\s*['"]?[^\s'"]+/gi, '$1=[REDACTED]')
          .slice(0, 480);
        await conn.query(
          'INSERT INTO schema_migrations (version, filename, checksum, status, error_message) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE status = VALUES(status), error_message = VALUES(error_message)',
          [migration.version, migration.filename, migration.checksum, 'failed', message],
        );
        logs.push(`[FAILED] ${migration.filename}: ${message}`);
        throw new AppError(
          `Migration ${migration.filename} failed. Note that MySQL DDL statements commit implicitly; verify schema state before recovery.`,
          500,
          'MIGRATION_EXECUTION_FAILED',
        );
      }
    }

    return { applied, skipped, logs, durationMs: Date.now() - startedAt, statementCounts };
  } finally {
    if (lockHeld) {
      await releaseMigrationLock(conn);
    }
    conn.release();
  }
}
