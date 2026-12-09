import fs from 'node:fs/promises';
import path from 'node:path';
import { loadMigrationFiles, MIGRATIONS_DIR } from './migrationRunner.js';
import { loadSeedFiles, SEEDS_DIR } from './seedRunner.js';

export const DEFAULT_EXPORT_PATH = path.resolve(
  process.cwd(),
  'deployment/sql/colorlab_printers_install.sql',
);

export async function buildCleanInstallSql(
  migrationsDir = MIGRATIONS_DIR,
  seedsDir = SEEDS_DIR,
): Promise<string> {
  const migrations = await loadMigrationFiles(migrationsDir);
  const seeds = await loadSeedFiles(seedsDir);

  const chunks: string[] = [
    '-- ============================================================================',
    '-- ColorLab Printers — Clean-Install phpMyAdmin SQL Export',
    '-- Generated directly from authoritative migrations and essential baseline seeds.',
    '-- Optional manual installation / recovery export. Primary method: /install wizard.',
    '-- Compatible with MySQL 8.0+ and MariaDB 10.4+ (InnoDB / utf8mb4_unicode_ci).',
    '-- Excludes database/user creation statements, destructive drop statements, demo business data,',
    '-- and administrator passwords.',
    '-- ============================================================================',
    '',
    'SET NAMES utf8mb4;',
    "SET time_zone = '+00:00';",
    'SET foreign_key_checks = 1;',
    '',
    'CREATE TABLE IF NOT EXISTS schema_migrations (',
    '  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,',
    '  version VARCHAR(32) NOT NULL UNIQUE,',
    '  filename VARCHAR(255) NOT NULL,',
    '  checksum VARCHAR(64) NOT NULL,',
    "  status ENUM('applied', 'failed') NOT NULL DEFAULT 'applied',",
    '  applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,',
    '  error_message VARCHAR(500) NULL',
    ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;',
    '',
    'CREATE TABLE IF NOT EXISTS schema_seeds (',
    '  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,',
    '  version VARCHAR(32) NOT NULL UNIQUE,',
    '  filename VARCHAR(255) NOT NULL,',
    '  checksum VARCHAR(64) NOT NULL,',
    "  status ENUM('applied', 'failed') NOT NULL DEFAULT 'applied',",
    '  applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,',
    '  error_message VARCHAR(500) NULL',
    ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;',
    '',
  ];

  for (const m of migrations) {
    chunks.push(`-- >>> MIGRATION: ${m.filename} (SHA-256: ${m.checksum})`);
    chunks.push(m.sql.trim());
    chunks.push(
      `INSERT INTO schema_migrations (version, filename, checksum, status) VALUES ('${m.version}', '${m.filename}', '${m.checksum}', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';`,
    );
    chunks.push('');
  }

  for (const s of seeds) {
    chunks.push(`-- >>> ESSENTIAL SEED: ${s.filename} (SHA-256: ${s.checksum})`);
    chunks.push(s.sql.trim());
    chunks.push(
      `INSERT INTO schema_seeds (version, filename, checksum, status) VALUES ('${s.version}', '${s.filename}', '${s.checksum}', 'applied') ON DUPLICATE KEY UPDATE checksum = VALUES(checksum), status = 'applied';`,
    );
    chunks.push('');
  }

  return chunks.join('\n');
}

export async function writeCleanInstallSql(outputPath = DEFAULT_EXPORT_PATH): Promise<string> {
  const sql = await buildCleanInstallSql();
  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  await fs.writeFile(outputPath, sql, 'utf8');
  return outputPath;
}
