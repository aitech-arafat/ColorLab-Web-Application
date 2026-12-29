import fs from 'node:fs/promises';
import path from 'node:path';
import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { getPool } from '../config/database.js';
import { AppError } from '../errors/AppError.js';
import { computeSqlChecksum, splitSqlStatements } from './migrationRunner.js';

export type SeederCategory = 'required_system' | 'optional_business' | 'demo_dev';

export interface SeederMetadata {
  category: SeederCategory;
  dependsOn: string[];
  description: string;
}

export interface SeedFile {
  version: string;
  filename: string;
  checksum: string;
  sql: string;
  category?: SeederCategory;
  dependsOn?: string[];
}

export interface SeedRunSummary {
  applied: string[];
  updated: string[];
  skipped: string[];
  blocked?: string[];
  warnings?: string[];
  logs: string[];
  durationMs?: number;
}

export interface SeedStatusSummary {
  totalFiles: number;
  appliedCount: number;
  pendingCount: number;
  failedCount: number;
  outdatedCount: number;
  pendingFiles: string[];
  failedFiles: string[];
  outdatedFiles: string[];
  missingOnDisk: string[];
  categoryCounts: Record<SeederCategory, number>;
}

export interface SeedRunOptions {
  forceReapply?: boolean;
  includeCategories?: SeederCategory[];
  allowDemoInProduction?: boolean;
  nodeEnv?: string;
}

export const SEEDS_DIR = path.resolve(process.cwd(), 'backend/database/seeds');

export const SEEDER_REGISTRY: Record<string, SeederMetadata> = {
  '0001': { category: 'required_system', dependsOn: [], description: 'Core 11 roles and baseline RBAC permissions' },
  '0002': { category: 'required_system', dependsOn: ['0001'], description: 'Order, artwork, and production workflow definitions' },
  '0003': { category: 'required_system', dependsOn: ['0001'], description: 'Measurement units, inventory categories, and payment methods' },
  '0004': { category: 'required_system', dependsOn: ['0001'], description: 'Baseline chart of accounts, localization, currency, sequences, and settings' },
  '0005': { category: 'required_system', dependsOn: ['0001'], description: 'Granular RBAC permissions and role grants' },
  '0006': { category: 'required_system', dependsOn: ['0005'], description: 'Catalog permissions and printing material/finishing templates' },
  '0007': { category: 'required_system', dependsOn: ['0005'], description: 'Dynamic pricing engine permissions' },
  '0008': { category: 'required_system', dependsOn: ['0005'], description: 'Order, quotation, and coupon permissions and defaults' },
  '0009': { category: 'required_system', dependsOn: ['0005'], description: 'Artwork and prepress permissions and defaults' },
  '0010': { category: 'required_system', dependsOn: ['0005'], description: 'Admin ERP, CRM permissions and customer classifications' },
  '0011': { category: 'required_system', dependsOn: ['0005'], description: 'Production permissions, sequences, and routing templates' },
  '0012': { category: 'required_system', dependsOn: ['0003', '0005'], description: 'Inventory, warehouse, supplier, and purchase permissions and units' },
  '0013': { category: 'required_system', dependsOn: ['0004', '0005'], description: 'Accounting COA extensions, event mappings, and payment account placeholders' },
  '0014': { category: 'required_system', dependsOn: ['0005', '0013'], description: 'Delivery permissions, methods, failure reasons, and unconfigured BD couriers' },
  '0015': { category: 'required_system', dependsOn: ['0005', '0014'], description: 'Notification events/templates, settings registry, and integration metadata' },
  '0016': { category: 'required_system', dependsOn: ['0005', '0015'], description: 'SEO manager permissions, safe defaults, and unconfigured integrations' },
  '0017': { category: 'required_system', dependsOn: ['0005', '0016'], description: 'Phase 18 Module Engine permissions and safe configuration defaults' },
  '0018': { category: 'required_system', dependsOn: ['0005', '0017'], description: 'Phase 19 Theme Engine permissions and safe configuration defaults' },
  '0019': { category: 'required_system', dependsOn: ['0005', '0018'], description: 'Phase 20 Central Update Engine permissions and safe configuration defaults' },
};

const IMPLICIT_COMMIT_DDL_RE = /\b(CREATE|ALTER|DROP|TRUNCATE|RENAME)\s+(TABLE|INDEX|DATABASE|VIEW|TRIGGER|PROCEDURE|FUNCTION)\b/i;

export function classifySeeder(version: string, filename: string): SeederMetadata {
  const registered = SEEDER_REGISTRY[version];
  if (registered) {
    return registered;
  }
  if (/(^|_)(demo|sample|dev|mock|fake|fixture)(_|\.)/i.test(filename)) {
    return {
      category: 'demo_dev',
      dependsOn: [],
      description: 'Demo/development sample seeder (blocked in production by default)',
    };
  }
  if (/(^|_)(optional|template|preset)(_|\.)/i.test(filename)) {
    return {
      category: 'optional_business',
      dependsOn: [],
      description: 'Optional business reference seeder',
    };
  }
  return {
    category: 'required_system',
    dependsOn: [],
    description: 'System baseline seeder',
  };
}

export function validateSeedDependencies(files: SeedFile[]): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  const positionByVersion = new Map<string, number>();

  files.forEach((file, index) => {
    positionByVersion.set(file.version, index);
  });

  files.forEach((file, index) => {
    const deps = file.dependsOn ?? classifySeeder(file.version, file.filename).dependsOn;
    for (const dep of deps) {
      const depPos = positionByVersion.get(dep);
      if (depPos === undefined) {
        errors.push(`Seeder ${file.filename} depends on missing seeder version ${dep}.`);
      } else if (depPos > index) {
        errors.push(`Seeder ${file.filename} runs before its dependency version ${dep}.`);
      }
    }
  });

  return { valid: errors.length === 0, errors };
}

export function detectImplicitCommitDdl(sql: string): boolean {
  const withoutComments = sql
    .replace(/--[^\n]*/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/'(?:''|\\.|[^'\\])*'/g, "''");
  return IMPLICIT_COMMIT_DDL_RE.test(withoutComments);
}

function redactSeedError(raw: string): string {
  return raw
    .replace(/(password|secret|token|key)\s*[:=]\s*['"]?[^\s'"]+/gi, '$1=[REDACTED]')
    .slice(0, 480);
}

export function shouldRunSeederInEnvironment(
  seed: Pick<SeedFile, 'version' | 'filename' | 'category'>,
  options: SeedRunOptions = {},
): { allowed: boolean; reason?: string } {
  const category = seed.category ?? classifySeeder(seed.version, seed.filename).category;
  const nodeEnv = options.nodeEnv ?? process.env.NODE_ENV ?? 'development';

  if (options.includeCategories && !options.includeCategories.includes(category)) {
    return { allowed: false, reason: `category ${category} excluded by options` };
  }

  if (category === 'demo_dev' && nodeEnv === 'production' && !options.allowDemoInProduction) {
    return {
      allowed: false,
      reason: 'demo/dev seeder blocked in production without explicit allowDemoInProduction opt-in',
    };
  }

  return { allowed: true };
}

export async function loadSeedFiles(dir = SEEDS_DIR): Promise<SeedFile[]> {
  let entries: string[];
  try {
    entries = await fs.readdir(dir);
  } catch {
    return [];
  }

  const sqlFiles = entries.filter((name) => /^\d+_.*\.sql$/i.test(name)).sort();
  const seenVersions = new Set<string>();
  const seeds: SeedFile[] = [];

  for (const filename of sqlFiles) {
    const fullPath = path.join(dir, filename);
    const sql = await fs.readFile(fullPath, 'utf8');
    const version = filename.split('_')[0];

    if (seenVersions.has(version)) {
      throw new AppError(
        `Duplicate seeder version detected: ${version} (${filename}).`,
        409,
        'DUPLICATE_SEED_VERSION',
      );
    }
    seenVersions.add(version);

    const meta = classifySeeder(version, filename);
    seeds.push({
      version,
      filename,
      checksum: computeSqlChecksum(sql),
      sql,
      category: meta.category,
      dependsOn: meta.dependsOn,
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

export async function getSeedStatus(dir = SEEDS_DIR): Promise<SeedStatusSummary> {
  const files = await loadSeedFiles(dir);
  const categoryCounts: Record<SeederCategory, number> = {
    required_system: 0,
    optional_business: 0,
    demo_dev: 0,
  };
  for (const file of files) {
    const cat = file.category ?? classifySeeder(file.version, file.filename).category;
    categoryCounts[cat] += 1;
  }

  const pool = getPool();
  if (!pool) {
    return {
      totalFiles: files.length,
      appliedCount: 0,
      pendingCount: files.length,
      failedCount: 0,
      outdatedCount: 0,
      pendingFiles: files.map((f) => f.filename),
      failedFiles: [],
      outdatedFiles: [],
      missingOnDisk: [],
      categoryCounts,
    };
  }

  const conn = await pool.getConnection();
  try {
    const [tables] = await conn.query<RowDataPacket[]>("SHOW TABLES LIKE 'schema_seeds'");
    if (tables.length === 0) {
      return {
        totalFiles: files.length,
        appliedCount: 0,
        pendingCount: files.length,
        failedCount: 0,
        outdatedCount: 0,
        pendingFiles: files.map((f) => f.filename),
        failedFiles: [],
        outdatedFiles: [],
        missingOnDisk: [],
        categoryCounts,
      };
    }

    const [rows] = await conn.query<RowDataPacket[]>(
      'SELECT version, filename, checksum, status FROM schema_seeds',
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
    const outdatedFiles: string[] = [];
    const missingOnDisk: string[] = [];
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
          outdatedFiles.push(file.filename);
        }
      }
    }

    for (const [version, entry] of ledgerByVersion.entries()) {
      if (!diskVersions.has(version)) {
        missingOnDisk.push(`${version}:${entry.filename}`);
      }
    }

    return {
      totalFiles: files.length,
      appliedCount,
      pendingCount: pendingFiles.length,
      failedCount: failedFiles.length,
      outdatedCount: outdatedFiles.length,
      pendingFiles,
      failedFiles,
      outdatedFiles,
      missingOnDisk,
      categoryCounts,
    };
  } finally {
    conn.release();
  }
}

export async function runBaselineSeeds(
  dir = SEEDS_DIR,
  forceReapplyOrOptions: boolean | SeedRunOptions = false,
): Promise<SeedRunSummary> {
  const options: SeedRunOptions =
    typeof forceReapplyOrOptions === 'boolean'
      ? { forceReapply: forceReapplyOrOptions }
      : forceReapplyOrOptions;
  const forceReapply = Boolean(options.forceReapply);

  const pool = getPool();
  if (!pool) {
    throw new AppError(
      'MySQL database is not configured. Supply DB_HOST, DB_NAME, and DB_USER before running seeders.',
      503,
      'DATABASE_NOT_CONFIGURED',
    );
  }

  const files = await loadSeedFiles(dir);
  const depCheck = validateSeedDependencies(files);
  if (!depCheck.valid) {
    throw new AppError(
      `Seeder dependency validation failed: ${depCheck.errors.join(' ')}`,
      409,
      'SEED_DEPENDENCY_INVALID',
    );
  }

  const conn = await pool.getConnection();
  const startedAt = Date.now();
  const applied: string[] = [];
  const updated: string[] = [];
  const skipped: string[] = [];
  const blocked: string[] = [];
  const warnings: string[] = [];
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
      const gate = shouldRunSeederInEnvironment(seed, options);
      if (!gate.allowed) {
        blocked.push(seed.filename);
        logs.push(`[BLOCKED] ${seed.filename} (${gate.reason})`);
        continue;
      }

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

      if (detectImplicitCommitDdl(seed.sql)) {
        const warn = `Seeder ${seed.filename} contains DDL statements which commit implicitly in MySQL.`;
        warnings.push(warn);
        logs.push(`[WARN] ${warn}`);
      }

      const seedStart = Date.now();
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

        const elapsed = Date.now() - seedStart;
        if (existing) {
          updated.push(seed.filename);
          logs.push(`[RE-APPLIED] ${seed.filename} (${statements.length} statements, ${elapsed}ms)`);
        } else {
          applied.push(seed.filename);
          logs.push(`[APPLIED] ${seed.filename} (${statements.length} statements, ${elapsed}ms)`);
        }
      } catch (err) {
        try {
          await conn.rollback();
        } catch {
          // Ignore rollback failure when connection already aborted
        }
        const message = redactSeedError(err instanceof Error ? err.message : 'Seed error');
        await conn.query(
          'INSERT INTO schema_seeds (version, filename, checksum, status, error_message) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE status = VALUES(status), error_message = VALUES(error_message)',
          [seed.version, seed.filename, seed.checksum, 'failed', message],
        );
        logs.push(`[FAILED] ${seed.filename}: ${message}`);
        console.error(`[SeedRunner] Failed ${seed.filename}: ${message}`);
        throw new AppError(`Baseline seed ${seed.filename} failed.`, 500, 'SEED_EXECUTION_FAILED');
      }
    }

    return { applied, updated, skipped, blocked, warnings, logs, durationMs: Date.now() - startedAt };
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
