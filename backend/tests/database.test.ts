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
  it('loads all 32 ordered SQL migrations with unique sequential versions', async () => {
    const migrations = await loadMigrationFiles();
    expect(migrations).toHaveLength(32);
    expect(migrations[0].version).toBe('0001');
    expect(migrations[migrations.length - 1].version).toBe('0032');

    const versions = migrations.map((m) => m.version);
    expect(new Set(versions).size).toBe(32);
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

  it('loads all 19 essential baseline seeds with repeat-safe SQL', async () => {
    const seeds = await loadSeedFiles();
    expect(seeds).toHaveLength(19);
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
    expect(tableMatches.length).toBe(280);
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
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS inventory_batches');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS stock_reservations');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS warehouse_staff_assignments');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS supplier_quotations');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS goods_receipts');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS incoming_quality_inspections');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS landed_cost_records');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS supplier_invoices');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS finished_goods_receipts');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS payment_accounts');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS payment_evidence');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS payment_allocations');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS payment_gateway_configs');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS cash_register_sessions');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS accounting_event_mappings');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS accounting_events');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS bank_reconciliation_sessions');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS opening_balance_batches');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS courier_providers');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS delivery_pricing_rules');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS shipment_packages');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS courier_bookings');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS courier_webhook_events');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS delivery_evidence');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS cod_collections');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS cod_staff_handovers');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS cod_courier_settlements');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS delivery_audit_logs');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS notification_events');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS notification_template_versions');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS notification_preference_rules');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS notification_provider_configs');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS notification_consents');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS notification_queue_runs');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS saved_reports');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS settings_definitions');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS settings_versions');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS integration_configs');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS public_content_versions');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS maintenance_mode_events');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS backup_records');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS seo_metadata');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS seo_redirects');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS seo_404_logs');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS seo_audit_runs');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS seo_audit_findings');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS seo_change_history');
    expect(combinedMigrations).toContain('CREATE TABLE IF NOT EXISTS seo_integration_configs');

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
    expect(combinedSeeds).toContain("'inventory.view_costs'");
    expect(combinedSeeds).toContain("'inventory.manage_warehouses'");
    expect(combinedSeeds).toContain("'suppliers.view_documents'");
    expect(combinedSeeds).toContain("'purchases.approve_over_receipt'");
    expect(combinedSeeds).toContain("'accounting.manage_coa'");
    expect(combinedSeeds).toContain("'accounting.manage_periods'");
    expect(combinedSeeds).toContain("'payments.verify'");
    expect(combinedSeeds).toContain("'payments.approve_refund'");
    expect(combinedSeeds).toContain("'delivery.create_shipment'");
    expect(combinedSeeds).toContain("'delivery.manage_couriers'");
    expect(combinedSeeds).toContain("'delivery.verify_cod'");
    expect(combinedSeeds).toContain("'delivery.reconcile_cod'");
    expect(combinedSeeds).toContain("'notifications.manage_templates'");
    expect(combinedSeeds).toContain("'notifications.manage_providers'");
    expect(combinedSeeds).toContain("'reports.view_executive'");
    expect(combinedSeeds).toContain("'reports.manage_saved'");
    expect(combinedSeeds).toContain("'settings.manage_business'");
    expect(combinedSeeds).toContain("'settings.manage_security'");
    expect(combinedSeeds).toContain("'settings.manage_maintenance'");
    expect(combinedSeeds).toContain("'unconfigured'");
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
    const phase11Seed = seeds.find((s) => s.filename.includes('0012_'));
    expect(phase11Seed).toBeDefined();
    expect(phase11Seed!.sql).not.toMatch(/INSERT INTO warehouses\b/i);
    const phase12Seed = seeds.find((s) => s.filename.includes('0013_'));
    expect(phase12Seed).toBeDefined();
    const phase13Seed = seeds.find((s) => s.filename.includes('0014_'));
    expect(phase13Seed).toBeDefined();
    const phase14Seed = seeds.find((s) => s.filename.includes('0015_'));
    expect(phase14Seed).toBeDefined();
    const phase16_1Seed = seeds.find((s) => s.filename.includes('0016_'));
    expect(phase16_1Seed).toBeDefined();
    expect(phase16_1Seed!.filename).toContain('0016_');
    const phase18Seed = seeds.find((s) => s.filename.includes('0017_'));
    expect(phase18Seed).toBeDefined();
    const phase19Seed = seeds.find((s) => s.filename.includes('0018_'));
    expect(phase19Seed).toBeDefined();
    const phase20Seed = seeds[seeds.length - 1];
    expect(phase20Seed.filename).toContain('0019_');
    expect(combinedSeeds).toContain("'modules.view'");
    expect(combinedSeeds).toContain("'modules.activate'");
    expect(combinedSeeds).toContain("'themes.view'");
    expect(combinedSeeds).toContain("'themes.switch'");
    expect(combinedSeeds).toContain("'updates.view'");
    expect(combinedSeeds).toContain("'updates.core'");
    expect(combinedSeeds).toContain("'seo.view'");
    expect(combinedSeeds).toContain("'seo.manage_redirects'");
    expect(combinedSeeds).toContain("'seo.bulk_edit'");
    expect(combinedSeeds).not.toMatch(/INSERT INTO seo_audit_runs\b/i);
    expect(combinedSeeds).not.toMatch(/INSERT INTO module_registry\b/i);
    expect(combinedSeeds).not.toMatch(/INSERT INTO theme_registry\b/i);
    expect(combinedSeeds).not.toMatch(/INSERT INTO seo_redirects\b/i);
    expect(combinedSeeds).not.toMatch(/INSERT INTO seo_404_logs\b/i);
    expect(combinedSeeds).not.toMatch(/INSERT INTO inventory_items\b/i);
    expect(combinedSeeds).not.toMatch(/INSERT INTO opening_stocks\b/i);
    expect(combinedSeeds).not.toMatch(/INSERT INTO stock_balances\b/i);
    expect(combinedSeeds).not.toMatch(/INSERT INTO stock_movements\b/i);
    expect(combinedSeeds).not.toMatch(/INSERT INTO suppliers\b/i);
    expect(combinedSeeds).not.toMatch(/INSERT INTO supplier_quotations\b/i);
    expect(combinedSeeds).not.toMatch(/INSERT INTO purchase_orders\b/i);
    expect(combinedSeeds).not.toMatch(/INSERT INTO goods_receipts\b/i);
    expect(combinedSeeds).not.toMatch(/INSERT INTO supplier_invoices\b/i);
    expect(combinedSeeds).not.toMatch(/INSERT INTO purchase_returns\b/i);
    // Phase 12 Zero Synthetic Financial Data guarantee
    expect(combinedSeeds).not.toMatch(/INSERT INTO payments\b/i);
    expect(combinedSeeds).not.toMatch(/INSERT INTO sales_invoices\b/i);
    expect(combinedSeeds).not.toMatch(/INSERT INTO journal_entries\b/i);
    expect(combinedSeeds).not.toMatch(/INSERT INTO expenses\b/i);
    expect(combinedSeeds).not.toMatch(/INSERT INTO income_entries\b/i);
    expect(combinedSeeds).not.toMatch(/INSERT INTO credit_notes\b/i);
    expect(combinedSeeds).not.toMatch(/INSERT INTO debit_notes\b/i);
    expect(combinedSeeds).not.toMatch(/INSERT INTO opening_balance_batches\b/i);
    // Phase 13 Zero Synthetic Delivery / COD Data guarantee
    expect(combinedSeeds).not.toMatch(/INSERT INTO shipments\b/i);
    expect(combinedSeeds).not.toMatch(/INSERT INTO courier_bookings\b/i);
    expect(combinedSeeds).not.toMatch(/INSERT INTO delivery_attempts\b/i);
    expect(combinedSeeds).not.toMatch(/INSERT INTO cod_collections\b/i);
    expect(combinedSeeds).not.toMatch(/INSERT INTO cod_staff_handovers\b/i);
    expect(combinedSeeds).not.toMatch(/INSERT INTO cod_courier_settlements\b/i);
    expect(combinedSeeds).not.toMatch(/INSERT INTO delivery_evidence\b/i);
    // Phase 14 Zero Synthetic Notification / Report / Backup Data guarantee
    expect(combinedSeeds).not.toMatch(/INSERT INTO notifications\b/i);
    expect(combinedSeeds).not.toMatch(/INSERT INTO notification_queue\b/i);
    expect(combinedSeeds).not.toMatch(/INSERT INTO notification_delivery_logs\b/i);
    expect(combinedSeeds).not.toMatch(/INSERT INTO report_exports\b/i);
    expect(combinedSeeds).not.toMatch(/INSERT INTO saved_reports\b/i);
    expect(combinedSeeds).not.toMatch(/INSERT INTO backup_records\b/i);
    expect(combinedSeeds).not.toMatch(/INSERT INTO maintenance_mode_events\b/i);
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
