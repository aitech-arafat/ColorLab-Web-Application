import fs from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { moduleEngineService } from '../src/core/modules/moduleEngine.service.js';

afterEach(() => {
  // Always restore optional modules back to active after guard tests
  moduleEngineService.__setStateForTesting('seo_management', 'active');
  moduleEngineService.__setStateForTesting('reports', 'active');
});

describe('Phase 18 — Module Engine Security, Guard & SQL Integration', () => {
  it('enforces isolated admin authentication on /api/v1/admin/modules endpoints', async () => {
    const app = await createApp();

    const listRes = await request(app).get('/api/v1/admin/modules');
    expect(listRes.status).toBe(401);

    // Passing ONLY customer cl_sid cookie must NOT grant access to Module Manager
    const spoofed = await request(app)
      .get('/api/v1/admin/modules')
      .set('Cookie', ['cl_sid=' + 'a'.repeat(48)]);
    expect(spoofed.status).toBe(401);

    const healthRes = await request(app).get('/api/v1/admin/modules/health');
    expect(healthRes.status).toBe(401);

    const historyRes = await request(app).get('/api/v1/admin/modules/history');
    expect(historyRes.status).toBe(401);
  });

  it('enforces CSRF protection on module lifecycle mutation endpoints', async () => {
    const app = await createApp();

    const activateRes = await request(app).post('/api/v1/admin/modules/seo_management/activate');
    expect([401, 403]).toContain(activateRes.status);

    const deactivateRes = await request(app).post('/api/v1/admin/modules/seo_management/deactivate');
    expect([401, 403]).toContain(deactivateRes.status);

    const bulkRes = await request(app)
      .post('/api/v1/admin/modules/bulk-status')
      .send({ moduleIds: ['seo_management'], action: 'deactivate' });
    expect([401, 403]).toContain(bulkRes.status);
  });

  it('blocks deactivated optional modules with HTTP 423 MODULE_DISABLED at runtime', async () => {
    const app = await createApp();
    moduleEngineService.__setStateForTesting('seo_management', 'inactive');

    const seoRes = await request(app).get('/api/v1/public/seo/meta?path=/');
    expect(seoRes.status).toBe(423);
    expect(seoRes.body?.error?.code).toBe('MODULE_DISABLED');
    expect(seoRes.body?.error?.moduleId).toBe('seo_management');

    moduleEngineService.__setStateForTesting('reports', 'inactive');
    const reportsRes = await request(app).get('/api/v1/admin/reports/executive');
    expect(reportsRes.status).toBe(423);
    expect(reportsRes.body?.error?.code).toBe('MODULE_DISABLED');
  });

  it('protects core and required business modules from deactivation inside engine service', async () => {
    await expect(moduleEngineService.deactivateModule('authentication', 1)).rejects.toThrow(
      /Protected core module/,
    );
    await expect(moduleEngineService.deactivateModule('ecommerce_orders', 1)).rejects.toThrow(
      /Required business module/,
    );
  });

  it('tracks all 19 built-in domains and returns structured health & dependency reports', async () => {
    const summary = moduleEngineService.getSummaryCounts();
    expect(summary.total).toBeGreaterThanOrEqual(19);
    expect(summary.protectedCore).toBe(3);
    expect(summary.requiredBusiness).toBe(5);
    expect(summary.optionalBusiness).toBe(11);

    const health = moduleEngineService.getAllHealthReports();
    expect(health.modules.length).toBeGreaterThanOrEqual(19);
    expect(health.summary.unhealthy).toBe(0);
  });

  it('validates migration 0030, seeder 0017, and phase18 upgrade SQL avoid deprecated tables', async () => {
    const migSql = await fs.readFile(
      path.resolve(process.cwd(), 'backend/database/migrations/0030_phase18_module_engine.sql'),
      'utf8',
    );
    expect(migSql).toContain('CREATE TABLE IF NOT EXISTS module_registry');
    expect(migSql).toContain('CREATE TABLE IF NOT EXISTS module_settings');
    expect(migSql).toContain('CREATE TABLE IF NOT EXISTS module_migrations');
    expect(migSql).toContain('CREATE TABLE IF NOT EXISTS module_seeders');
    expect(migSql).toContain('CREATE TABLE IF NOT EXISTS module_lifecycle_history');

    const seedSql = await fs.readFile(
      path.resolve(
        process.cwd(),
        'backend/database/seeds/0017_phase18_module_engine_permissions_and_defaults.sql',
      ),
      'utf8',
    );
    expect(seedSql).toContain('INSERT IGNORE INTO permission_role');
    expect(seedSql).not.toContain('role_permissions');
    expect(seedSql).not.toContain('user_roles');
    expect(seedSql).toContain('modules.view');
    expect(seedSql).toContain('modules.uninstall');

    const upgradeSql = await fs.readFile(
      path.resolve(process.cwd(), 'deployment/sql/colorlab_printers_phase18_upgrade.sql'),
      'utf8',
    );
    expect(upgradeSql).toContain('schema_migrations');
    expect(upgradeSql).toContain('schema_seeds');
    expect(upgradeSql).not.toContain('role_permissions');
  });
});
