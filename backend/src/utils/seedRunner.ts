import fs from 'node:fs/promises';
import path from 'node:path';
import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { getPool } from '../config/database.js';
import { AppError } from '../errors/AppError.js';
import { computeSqlChecksum, splitSqlStatements } from './migrationRunner.js';

export interface SeedFile {
  version: string;
  filename: string;
  checksum: string;
  sql: string;
}

export interface SeedRunSummary {
  applied: string[];
  updated: string[];
  skipped: string[];
  logs: string[];
}

export const SEEDS_DIR = path.resolve(process.cwd(), 'backend/database/seeds');

export async function loadSeedFiles(dir = SEEDS_DIR): Promise<SeedFile[]> {
  let entries: string[];
  try {
    entries = await fs.readdir(dir);
  } catch {
    return [];
  }

  const sqlFiles = entries.filter((name) => /^\d+_.*\.sql$/i.test(name)).sort();
  const seeds: SeedFile[] = [];

  for (const filename of sqlFiles) {
    const fullPath = path.join(dir, filename);
    const sql = await fs.readFile(fullPath, 'utf8');
    const version = filename.split('_')[0];
    seeds.push({
      version,
      filename,
      checksum: computeSqlChecksum(sql),
      sql,
    });
  }

  return seeds;
}

export async function ensureSeedLedger(conn: PoolConnection): Promise<void> {
  await conn.query(`
    CREATE TABLE IF NOT EXISTS schema_seeds (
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

export async function runBaselineSeeds(
  dir = SEEDS_DIR,
  forceReapply = false,
): Promise<SeedRunSummary> {
  const pool = getPool();
  if (!pool) {
    throw new AppError(
      'MySQL database is not configured. Supply DB_HOST, DB_NAME, and DB_USER before running seeders.',
      503,
      'DATABASE_NOT_CONFIGURED',
    );
  }

  const files = await loadSeedFiles(dir);
  const conn = await pool.getConnection();
  const applied: string[] = [];
  const updated: string[] = [];
  const skipped: string[] = [];
  const logs: string[] = [];
  let lockHeld = false;

  try {
    const [lockRows] = await conn.query<RowDataPacket[]>(
      "SELECT GET_LOCK('colorlab_printers_seeds', 10) AS acquired",
    );
    if (Number(lockRows[0]?.acquired ?? 0) !== 1) {
      throw new AppError('Another seed process is currently running.', 409, 'SEED_LOCK_BUSY');
    }
    lockHeld = true;

    await ensureSeedLedger(conn);

    for (const seed of files) {
      const [rows] = await conn.query<RowDataPacket[]>(
        'SELECT version, checksum, status FROM schema_seeds WHERE version = ? LIMIT 1',
        [seed.version],
      );
      const existing = rows[0] as { version: string; checksum: string; status: string } | undefined;

      if (existing && existing.status === 'applied' && existing.checksum === seed.checksum && !forceReapply) {
        skipped.push(seed.filename);
        logs.push(`[SKIP] ${seed.filename} (unchanged)`);
        continue;
      }

      const statements = splitSqlStatements(seed.sql);
      try {
        await conn.beginTransaction();
        for (const stmt of statements) {
          await conn.query(stmt);
        }
        await conn.query(
          'INSERT INTO schema_seeds (version, filename, checksum, status, error_message) VALUES (?, ?, ?, ?, NULL) ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = VALUES(status), error_message = NULL, applied_at = CURRENT_TIMESTAMP',
          [seed.version, seed.filename, seed.checksum, 'applied'],
        );
        await conn.commit();

        if (existing) {
          updated.push(seed.filename);
          logs.push(`[RE-APPLIED] ${seed.filename} (${statements.length} statements)`);
        } else {
          applied.push(seed.filename);
          logs.push(`[APPLIED] ${seed.filename} (${statements.length} statements)`);
        }
      } catch (err) {
        await conn.rollback();
        const message = err instanceof Error ? err.message.slice(0, 480) : 'Seed error';
        await conn.query(
          'INSERT INTO schema_seeds (version, filename, checksum, status, error_message) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE status = VALUES(status), error_message = VALUES(error_message)',
          [seed.version, seed.filename, seed.checksum, 'failed', message],
        );
        logs.push(`[FAILED] ${seed.filename}: ${message}`);
        throw new AppError(`Baseline seed ${seed.filename} failed.`, 500, 'SEED_EXECUTION_FAILED');
      }
    }

    return { applied, updated, skipped, logs };
  } finally {
    if (lockHeld) {
      try {
        await conn.query("SELECT RELEASE_LOCK('colorlab_printers_seeds')");
      } catch {
        // Ignore
      }
    }
    conn.release();
  }
}
