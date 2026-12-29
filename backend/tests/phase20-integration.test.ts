import fs from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { computeSqlChecksum } from '../src/utils/migrationRunner.js';
import { themeEngineService } from '../src/core/themes/themeEngine.service.js';
import { COLORLAB_CLASSIC_THEME_ID } from '../src/core/themes/classicCatalog.js';
import {
  disableUpdateMaintenance,
  enableUpdateMaintenance,
} from '../src/core/updates/maintenance.js';
import { resolveRuntimeVersionSnapshot } from '../src/core/versioning/schemaVersion.js';

describe('Phase 20 — Central Update Engine Integration & Security', () => {
  it('blocks unauthenticated access to /api/v1/admin/updates/*', async () => {
    const app = await createApp();
    const res = await request(app).get('/api/v1/admin/updates/overview');
    expect(res.status).toBe(401);
  });

  it('reports actualAppliedSchemaVersion as null when MySQL is unavailable (never invents values)', async () => {
    const snap = await resolveRuntimeVersionSnapshot();
    expect(snap.expectedSchemaVersion).toBe('0032');
    expect(snap.latestAvailableMigrationVersion).toBe('0032');
    if (!snap.databaseConnected) {
      expect(snap.actualAppliedSchemaVersion).toBeNull();
      expect(snap.schemaStatus).toBe('unknown_unavailable');
    }
  });

  it('enforces update-aware maintenance mode 503 with Retry-After on business mutations while keeping health/recovery accessible', async () => {
    const app = await createApp();
    await enableUpdateMaintenance({
      operationId: 'test-maint-op',
      reason: 'Automated verification test',
      retryAfterSeconds: 90,
    });
    try {
      const blocked = await request(app).post('/api/v1/checkout').send({});
      expect(blocked.status).toBe(503);
      expect(blocked.headers['retry-after']).toBe('90');
      expect(blocked.body.error.code).toBe('UPDATE_MAINTENANCE_ACTIVE');

      const health = await request(app).get('/api/v1/health');
      expect(health.status).toBe(200);
      expect(health.body.updateMaintenanceActive).toBe(true);
    } finally {
      await disableUpdateMaintenance();
    }
  });

  it('fixes Phase 19 theme token inheritance bug WITH inherited settingsSchema still present', async () => {
    await themeEngineService.initialize();
    const classic = await themeEngineService.getThemeDetail(COLORLAB_CLASSIC_THEME_ID);
    const refChildManifest = {
      ...classic.manifestJson,
      id: 'phase20-child-regression',
      slug: 'phase20-child-regression',
      name: 'Phase 20 Child Regression',
      classification: 'child' as const,
      bundled: false,
      parentTheme: { id: COLORLAB_CLASSIC_THEME_ID, versionRange: '>=2.0.0-alpha.1' },
      tokens: {
        ...classic.manifestJson.tokens,
        colors: {
          ...classic.manifestJson.tokens.colors,
          primary: '#0F3D5E',
        },
      },
      // Keep classic settingsSchema where color_primary defaultValue is '#142B4A'
      settingsSchema: classic.manifestJson.settingsSchema,
    };

    themeEngineService.__registerThemeForTesting({
      themeId: 'phase20-child-regression',
      slug: 'phase20-child-regression',
      name: 'Phase 20 Child Regression',
      displayNameEn: 'Phase 20 Child Regression',
      displayNameBn: 'ফেজ ২০ চাইল্ড রিগ্রেশন',
      description: 'Regression test theme',
      author: 'ColorLab Tests',
      installedVersion: '1.0.0',
      classification: 'child',
      installSource: 'bundled',
      lifecycleState: 'installed',
      isConfiguredActive: false,
      runtimeStatus: 'standby',
      compatibilityStatus: 'compatible',
      parentThemeId: COLORLAB_CLASSIC_THEME_ID,
      manifestChecksum: '0'.repeat(64),
      manifestJson: refChildManifest,
      pendingRestart: false,
      pendingRebuild: false,
      installedAt: new Date().toISOString(),
      activatedAt: null,
      deactivatedAt: null,
      lastUpdatedAt: new Date().toISOString(),
      lastHealthCheckAt: null,
      lastHealthStatus: 'healthy',
      lastErrorCode: null,
      lastErrorMessage: null,
    });

    const resolved = await themeEngineService.resolveStorefrontTheme({
      overrideThemeId: 'phase20-child-regression',
    });
    expect(resolved.themeId).toBe('phase20-child-regression');
    expect(resolved.tokens.colors.primary.toUpperCase()).toBe('#0F3D5E');
    expect(resolved.cssVariables['--brand-navy'].toUpperCase()).toBe('#0F3D5E');
  });

  it('validates migration 0032, seeder 0019, and colorlab_printers_phase20_upgrade.sql exact checksums', async () => {
    const migPath = path.resolve(process.cwd(), 'backend/database/migrations/0032_phase20_update_engine.sql');
    const seedPath = path.resolve(
      process.cwd(),
      'backend/database/seeds/0019_phase20_update_engine_permissions_and_defaults.sql',
    );
    const upgradePath = path.resolve(
      process.cwd(),
      'deployment/sql/colorlab_printers_phase20_upgrade.sql',
    );

    const migSql = await fs.readFile(migPath, 'utf8');
    const seedSql = await fs.readFile(seedPath, 'utf8');
    const upgradeSql = await fs.readFile(upgradePath, 'utf8');

    expect(migSql).toContain('CREATE TABLE IF NOT EXISTS update_providers');
    expect(migSql).toContain('CREATE TABLE IF NOT EXISTS update_trusted_publishers');
    expect(migSql).toContain('CREATE TABLE IF NOT EXISTS update_releases');
    expect(migSql).toContain('CREATE TABLE IF NOT EXISTS update_plans');
    expect(migSql).toContain('CREATE TABLE IF NOT EXISTS update_backup_references');
    expect(migSql).toContain('CREATE TABLE IF NOT EXISTS update_operations');
    expect(migSql).toContain('CREATE TABLE IF NOT EXISTS update_operation_steps');
    expect(migSql).toContain('CREATE TABLE IF NOT EXISTS update_recovery_records');
    expect(migSql).toContain('ENGINE=InnoDB');
    expect(migSql).toContain('utf8mb4_unicode_ci');

    expect(seedSql).toContain("'updates.view'");
    expect(seedSql).toContain('INSERT IGNORE INTO permission_role');
    expect(seedSql).not.toContain('http://');
    expect(seedSql).not.toContain('https://');

    const migChecksum = computeSqlChecksum(migSql);
    const seedChecksum = computeSqlChecksum(seedSql);
    expect(upgradeSql).toContain(migChecksum);
    expect(upgradeSql).toContain(seedChecksum);
  });
});
