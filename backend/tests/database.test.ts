import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { PoolConnection } from 'mysql2/promise';
import {
  checkDatabaseReadiness,
  mapDatabaseError,
  withTransaction,
} from '../src/config/database.js';
import {
  computeSqlChecksum,
  loadMigrationFiles,
  splitSqlStatements,
} from '../src/utils/migrationRunner.js';
import { loadSeedFiles } from '../src/utils/seedRunner.js';
import { buildCleanInstallSql } from '../src/utils/generateInstallSql.js';

describe('ColorLab Printers — Phase 02 Database Architecture', () => {
  it('loads all 18 ordered SQL migrations with unique sequential versions', async () => {
    const migrations = await loadMigrationFiles();
    expect(migrations).toHaveLength(18);
    expect(migrations[0].version).toBe('0001');
    expect(migrations[migrations.length - 1].version).toBe('0018');

    const versions = migrations.map((m) => m.version);
    expect(new Set(versions).size).toBe(18);
  });

  it('produces deterministic SHA-256 checksums for migration files', async () => {
    const migrations = await loadMigrationFiles();
    for (const m of migrations) {
      expect(m.checksum).toMatch(/^[a-f0-9]{64}$/);
      expect(computeSqlChecksum(m.sql)).toBe(m.checksum);
    }
  });

  it('rejects duplicate migration version numbers', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'colorlab-mig-dup-'));
    try {
      await fs.writeFile(path.join(tmpDir, '0001_first.sql'), 'SELECT 1;', 'utf8');
      await fs.writeFile(path.join(tmpDir, '0001_duplicate.sql'), 'SELECT 2;', 'utf8');
      await expect(loadMigrationFiles(tmpDir)).rejects.toThrow(/Duplicate migration version/i);
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });

  it('splits multi-statement SQL safely while preserving semicolons inside quotes', () => {
    const sql = `
      -- Header comment
      INSERT INTO settings (setting_key, setting_value) VALUES ('note', 'a;b;c');
      /* Multi-line
         comment */
      CREATE TABLE example (id BIGINT PRIMARY KEY);
    `;
    const statements = splitSqlStatements(sql);
    expect(statements).toHaveLength(2);
    expect(statements[0]).toContain("'a;b;c'");
    expect(statements[1]).toContain('CREATE TABLE example');
  });

  it('loads all 5 essential baseline seeds with repeat-safe SQL', async () => {
    const seeds = await loadSeedFiles();
    expect(seeds).toHaveLength(5);
    for (const seed of seeds) {
      expect(
        seed.sql.includes('ON DUPLICATE KEY UPDATE') || seed.sql.includes('INSERT IGNORE'),
      ).toBe(true);
      expect(seed.sql).not.toMatch(/password_hash/i);
    }
  });

  it('verifies requirement traceability across migrations and seeds', async () => {
    const migrations = await loadMigrationFiles();
    const combinedMigrations = migrations.map((m) => m.sql).join('\n');
    const tableMatches = combinedMigrations.match(/^CREATE TABLE IF NOT EXISTS /gm) ?? [];
    expect(tableMatches.length).toBe(132);

    const seeds = await loadSeedFiles();
    const combinedSeeds = seeds.map((s) => s.sql).join('\n');

    // All 11 roles
    for (const roleKey of [
      'super_admin',
      'admin',
      'manager',
      'sales_executive',
      'designer',
      'production_manager',
      'production_staff',
      'inventory_manager',
      'accountant',
      'delivery_staff',
      'customer',
    ]) {
      expect(combinedSeeds).toContain(`'${roleKey}'`);
    }

    // All 8 initial product categories
    for (const catSlug of [
      'business-corporate-printing',
      'marketing-promotional-printing',
      'election-printing',
      'publication-printing',
      'packaging-printing',
      'customized-gifts',
      'outdoor-printing',
      'general-printing',
    ]) {
      expect(combinedSeeds).toContain(`'${catSlug}'`);
    }

    // Workflow coverage checks (19 order statuses, 6 artwork, 10 production, 6 stock, 7 delivery)
    expect(combinedSeeds).toContain("'artwork_approved'");
    expect(combinedSeeds).toContain("'production_approval'");
    expect(combinedSeeds).toContain("'plate_setup'");
    expect(combinedSeeds).toContain("'production_consumption'");
    expect(combinedSeeds).toContain("'failed_delivery'");
  });

  it('generates clean-install phpMyAdmin SQL matching migration & seed checksums without unsafe statements', async () => {
    const migrations = await loadMigrationFiles();
    const seeds = await loadSeedFiles();
    const generated = await buildCleanInstallSql();
    const onDisk = await fs.readFile(
      path.resolve(process.cwd(), 'deployment/sql/colorlab_printers_install.sql'),
      'utf8',
    );

    expect(onDisk).toBe(generated);
    const statements = splitSqlStatements(generated);
    for (const stmt of statements) {
      expect(stmt).not.toMatch(/^\s*CREATE\s+DATABASE/i);
      expect(stmt).not.toMatch(/^\s*CREATE\s+USER/i);
      expect(stmt).not.toMatch(/^\s*DROP\s+TABLE/i);
    }

    for (const m of migrations) {
      expect(generated).toContain(m.checksum);
    }
    for (const s of seeds) {
      expect(generated).toContain(s.checksum);
    }
  });

  it('maps MySQL duplicate, foreign key, and deadlock errors safely without exposing SQL', () => {
    const dup = mapDatabaseError({ code: 'ER_DUP_ENTRY', sql: 'SELECT secret' });
    expect(dup.statusCode).toBe(409);
    expect(dup.code).toBe('DUPLICATE_ENTRY');
    expect(dup.message).not.toContain('SELECT secret');

    const fkMissing = mapDatabaseError({ code: 'ER_NO_REFERENCED_ROW_2' });
    expect(fkMissing.statusCode).toBe(400);
    expect(fkMissing.code).toBe('INVALID_FOREIGN_KEY');

    const fkInUse = mapDatabaseError({ code: 'ER_ROW_IS_REFERENCED_2' });
    expect(fkInUse.statusCode).toBe(409);
    expect(fkInUse.code).toBe('FOREIGN_KEY_CONSTRAINT');

    const deadlock = mapDatabaseError({ code: 'ER_LOCK_DEADLOCK' });
    expect(deadlock.statusCode).toBe(503);
    expect(deadlock.code).toBe('DATABASE_LOCK_CONFLICT');
  });

  it('commits, rolls back, and always releases connections in withTransaction (mocked pool)', async () => {
    const release = vi.fn();
    const beginTransaction = vi.fn().mockResolvedValue(undefined);
    const commit = vi.fn().mockResolvedValue(undefined);
    const rollback = vi.fn().mockResolvedValue(undefined);
    const query = vi.fn().mockResolvedValue([[], []]);
    const execute = vi.fn().mockResolvedValue([[], []]);
    const fakeConn = {
      beginTransaction,
      commit,
      rollback,
      release,
      query,
      execute,
    } as unknown as PoolConnection;

    const mysqlMod = await import('mysql2/promise');
    const createPoolSpy = vi.spyOn(mysqlMod.default, 'createPool').mockReturnValue({
      getConnection: vi.fn().mockResolvedValue(fakeConn),
      end: vi.fn().mockResolvedValue(undefined),
    } as never);

    vi.resetModules();
    process.env.DB_HOST = '127.0.0.1';
    process.env.DB_NAME = 'colorlab_test';
    process.env.DB_USER = 'tester';

    const db = await import('../src/config/database.js');

    const okResult = await db.withTransaction(async () => 'committed');
    expect(okResult).toBe('committed');
    expect(commit).toHaveBeenCalledTimes(1);
    expect(release).toHaveBeenCalledTimes(1);

    await expect(
      db.withTransaction(async () => {
        throw new Error('force rollback');
      }),
    ).rejects.toThrow();
    expect(rollback).toHaveBeenCalledTimes(1);
    expect(release).toHaveBeenCalledTimes(2);

    // Readiness: not_installed -> pending_migrations -> ready -> unreachable
    query
      .mockResolvedValueOnce([[{ ok: 1 }], []]) // SELECT 1
      .mockResolvedValueOnce([[], []]); // SHOW TABLES LIKE 'schema_migrations' -> empty
    expect((await db.checkDatabaseReadiness(17)).status).toBe('not_installed');

    query
      .mockResolvedValueOnce([[{ ok: 1 }], []])
      .mockResolvedValueOnce([[{ Tables_in: 'schema_migrations' }], []])
      .mockResolvedValueOnce([[{ cnt: 0 }], []])
      .mockResolvedValueOnce([[{ cnt: 5 }], []]);
    expect((await db.checkDatabaseReadiness(17)).status).toBe('pending_migrations');

    query
      .mockResolvedValueOnce([[{ ok: 1 }], []])
      .mockResolvedValueOnce([[{ Tables_in: 'schema_migrations' }], []])
      .mockResolvedValueOnce([[{ cnt: 0 }], []])
      .mockResolvedValueOnce([[{ cnt: 17 }], []])
      .mockResolvedValueOnce([[{ Tables_in: 'installation_metadata' }], []])
      .mockResolvedValueOnce([[{ is_installed: 1 }], []]);
    expect((await db.checkDatabaseReadiness(17)).status).toBe('ready');

    query.mockRejectedValueOnce(new Error('ECONNREFUSED'));
    expect((await db.checkDatabaseReadiness(17)).status).toBe('unreachable');

    await db.closePool();
    delete process.env.DB_HOST;
    delete process.env.DB_NAME;
    delete process.env.DB_USER;
    createPoolSpy.mockRestore();
  });
});
