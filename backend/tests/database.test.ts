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
  it('loads all 24 ordered SQL migrations with unique sequential versions', async () => {
    const migrations = await loadMigrationFiles();
    expect(migrations).toHaveLength(24);
    expect(migrations[0].version).toBe('0001');
    expect(migrations[migrations.length - 1].version).toBe('0024');

    const versions = migrations.map((m) => m.version);
    expect(new Set(versions).size).toBe(24);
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

  it('loads all 11 essential baseline seeds with repeat-safe SQL', async () => {
    const seeds = await loadSeedFiles();
    expect(seeds).toHaveLength(11);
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
    expect(tableMatches.length).toBe(171);
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS media_assets');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS product_option_rules');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS product_specification_templates');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS product_quantity_presets');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS product_material_links');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS additional_production_costs');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS pricing_snapshots');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS custom_quote_versions');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS custom_quote_attachments');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS coupon_redemptions');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS checkout_idempotency_keys');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS advance_payment_policies');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS artwork_versions');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS artwork_prepress_reviews');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS artwork_feedback');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS artwork_designer_assignments');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS artwork_temp_uploads');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS artwork_production_packages');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS customer_classifications');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS customer_inquiries');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS customer_follow_ups');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS customer_service_issues');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS customer_documents');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS machine_availability_windows');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS job_card_versions');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS production_routing_templates');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS production_material_requests');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS quality_defects');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS quality_inspection_evidence');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS reprint_requests');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS production_packages');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS production_staff_assignments');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS production_cost_records');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS production_change_requests');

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

    // Phase 05, 06, 07, 08 & 09 permissions & zero fake products/rates/orders/coupons/artwork/customers guarantee
    expect(combinedSeeds).toContain("'products.publish'");
    expect(combinedSeeds).toContain("'categories.manage_images'");
    expect(combinedSeeds).toContain("'pricing.manage_paper_rates'");
    expect(combinedSeeds).toContain("'pricing.view_costs'");
    expect(combinedSeeds).toContain("'orders.change_status'");
    expect(combinedSeeds).toContain("'quotations.convert'");
    expect(combinedSeeds).toContain("'coupons.manage'");
    expect(combinedSeeds).toContain("'artwork.prepress_review'");
    expect(combinedSeeds).toContain("'artwork.manage_production'");
    expect(combinedSeeds).toContain("'dashboard.view'");
    expect(combinedSeeds).toContain("'customers.view_all'");
    expect(combinedSeeds).toContain("'customers.approve_credit'");
    expect(combinedSeeds).toContain("'customers.manage_inquiries'");
    expect(combinedSeeds).toContain("'production.view_all'");
    expect(combinedSeeds).toContain("'production.inspect_qc'");
    expect(combinedSeeds).toContain("'production.complete'");
    expect(combinedSeeds).toContain("'production.view_costs'");
    expect(combinedSeeds).toContain("'art_card'");
    expect(combinedSeeds).not.toMatch(/INSERT INTO products\b/i);
    expect(combinedSeeds).not.toMatch(/INSERT INTO paper_rates\b/i);
    expect(combinedSeeds).not.toMatch(/INSERT INTO printing_rates\b/i);
    expect(combinedSeeds).not.toMatch(/INSERT INTO finishing_rates\b/i);
    expect(combinedSeeds).not.toMatch(/INSERT INTO coupons\b/i);
    expect(combinedSeeds).not.toMatch(/INSERT INTO orders\b/i);
    expect(combinedSeeds).not.toMatch(/INSERT INTO custom_quotes\b/i);
    expect(combinedSeeds).not.toMatch(/INSERT INTO design_requests\b/i);
    expect(combinedSeeds).not.toMatch(/INSERT INTO customers\b/i);
    expect(combinedSeeds).not.toMatch(/INSERT INTO customer_inquiries\b/i);
    expect(combinedSeeds).not.toMatch(/INSERT INTO customer_follow_ups\b/i);
    expect(combinedSeeds).not.toMatch(/INSERT INTO customer_service_issues\b/i);
    expect(combinedSeeds).not.toMatch(/INSERT INTO printing_machines\b/i);
    expect(combinedSeeds).not.toMatch(/INSERT INTO production_jobs\b/i);
    expect(combinedSeeds).not.toMatch(/INSERT INTO job_cards\b/i);
    expect(combinedSeeds).not.toMatch(/INSERT INTO production_schedules\b/i);
    expect(combinedSeeds).not.toMatch(/INSERT INTO quality_control_records\b/i);
    expect(combinedSeeds).not.toMatch(/INSERT INTO production_cost_records\b/i);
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
