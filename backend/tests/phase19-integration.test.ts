import fs from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { COLORLAB_CLASSIC_THEME_ID } from '../src/core/themes/classicCatalog.js';
import { computeThemeManifestChecksum } from '../src/core/themes/manifest.js';
import { themeEngineService } from '../src/core/themes/themeEngine.service.js';
import type { ThemeManifestV2, ThemeRegistryRecord } from '../src/core/themes/types.js';
import { computeSqlChecksum } from '../src/utils/migrationRunner.js';

function makeTestThemeRecord(
  themeId: string,
  overrides: {
    lifecycleState?: ThemeRegistryRecord['lifecycleState'];
    classification?: ThemeManifestV2['classification'];
    parentThemeId?: string | null;
    coreMinVersion?: string;
    isConfiguredActive?: boolean;
    uninstallable?: boolean;
  } = {},
): ThemeRegistryRecord {
  const refBase = themeEngineService.getActiveThemeRecord().manifestJson;
  const manifest: ThemeManifestV2 = {
    ...refBase,
    id: themeId,
    slug: themeId,
    name: `Test Theme ${themeId}`,
    displayName: { en: `Test ${themeId}`, bn: `টেস্ট ${themeId}` },
    classification: overrides.classification ?? (overrides.parentThemeId ? 'child' : 'standard'),
    bundled: false,
    uninstallable: overrides.uninstallable ?? true,
    version: '1.0.0',
    compatibility: {
      ...refBase.compatibility,
      minCoreVersion: overrides.coreMinVersion ?? refBase.compatibility.minCoreVersion,
    },
    ...(overrides.parentThemeId
      ? { parentTheme: { id: overrides.parentThemeId, versionRange: '>=1.0.0' } }
      : { parentTheme: undefined }),
    tokens: {
      colors: {
        primary: '#0F3D5E',
        accent: '#0EA5A4',
      },
    },
    settingsSchema: [],
  };
  const now = new Date().toISOString();
  return {
    themeId,
    slug: themeId,
    name: manifest.name,
    displayNameEn: manifest.displayName.en,
    displayNameBn: manifest.displayName.bn,
    description: manifest.description,
    author: manifest.author,
    installedVersion: manifest.version,
    classification: manifest.classification,
    installSource: 'package_upload',
    lifecycleState: overrides.lifecycleState ?? 'inactive',
    isConfiguredActive: overrides.isConfiguredActive ?? false,
    runtimeStatus: overrides.isConfiguredActive ? 'serving' : 'standby',
    compatibilityStatus: 'compatible',
    parentThemeId: overrides.parentThemeId ?? null,
    manifestChecksum: computeThemeManifestChecksum(manifest),
    manifestJson: manifest,
    pendingRestart: false,
    pendingRebuild: false,
    installedAt: now,
    activatedAt: overrides.isConfiguredActive ? now : null,
    deactivatedAt: null,
    lastUpdatedAt: now,
    lastHealthCheckAt: now,
    lastHealthStatus: 'healthy',
    lastErrorCode: null,
    lastErrorMessage: null,
  };
}

afterEach(() => {
  themeEngineService.__resetForTesting();
});

describe('Phase 19 — Theme Engine API, Security, Lifecycle & SQL Integration', () => {
  it('serves active storefront theme payload safely with CSS variables and no drafts or secrets', async () => {
    const app = await createApp();
    const res = await request(app).get('/api/v1/public/theme/active');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.themeId).toBe(COLORLAB_CLASSIC_THEME_ID);
    expect(res.body.data.cssVariables['--brand-navy']).toBe('#142B4A');
    expect(res.body.data.cssVariables['--clp-color-accent']).toBe('#F28C28');
    expect(res.body.data.isPreview).toBe(false);
    expect(JSON.stringify(res.body.data)).not.toContain('DB_PASSWORD');
  });

  it('rejects invalid preview tokens and sets strict noindex/no-store headers on valid previews', async () => {
    const app = await createApp();
    const badRes = await request(app).get('/api/v1/public/theme/preview/invalid-token-123456789');
    expect(badRes.status).toBe(401);
    expect(badRes.headers['cache-control']).toContain('no-store');
    expect(badRes.headers['x-robots-tag']).toContain('noindex');

    await themeEngineService.saveSettingsDraft(
      COLORLAB_CLASSIC_THEME_ID,
      { color_primary: '#0F3D5E' },
      1,
    );
    const preview = await themeEngineService.createPreviewSession({
      themeId: COLORLAB_CLASSIC_THEME_ID,
      actorId: 1,
      useDraftSettings: true,
    });

    // Live public endpoint must NOT expose draft color
    const liveRes = await request(app).get('/api/v1/public/theme/active');
    expect(liveRes.body.data.cssVariables['--brand-navy']).toBe('#142B4A');

    // Preview endpoint MUST expose draft color with no-store & noindex headers
    const previewRes = await request(app).get(`/api/v1/public/theme/preview/${preview.token}`);
    expect(previewRes.status).toBe(200);
    expect(previewRes.body.data.isPreview).toBe(true);
    expect(previewRes.body.data.cssVariables['--brand-navy']).toBe('#0F3D5E');
    expect(previewRes.headers['cache-control']).toContain('no-store');
    expect(previewRes.headers['x-robots-tag']).toContain('noindex');

    // Revoking preview invalidates token immediately
    await themeEngineService.revokePreviewSession(preview.previewId);
    const revokedRes = await request(app).get(`/api/v1/public/theme/preview/${preview.token}`);
    expect(revokedRes.status).toBe(401);
  });

  it('enforces isolated admin authentication on /api/v1/admin/themes endpoints', async () => {
    const app = await createApp();
    expect((await request(app).get('/api/v1/admin/themes')).status).toBe(401);
    expect((await request(app).get('/api/v1/admin/themes/health')).status).toBe(401);
    expect((await request(app).get('/api/v1/admin/themes/history')).status).toBe(401);

    // Customer-only cookie must NOT grant access to Appearance Manager
    const spoofed = await request(app)
      .get('/api/v1/admin/themes')
      .set('Cookie', ['cl_sid=' + 'b'.repeat(48)]);
    expect(spoofed.status).toBe(401);

    const switchRes = await request(app).post('/api/v1/admin/themes/colorlab-classic/activate');
    expect([401, 403]).toContain(switchRes.status);
  });

  it('serves theme preview SVG safely with nosniff and blocks path traversal attacks', async () => {
    const app = await createApp();
    const okRes = await request(app).get('/api/v1/public/theme/assets/colorlab-classic/preview/screenshot.svg');
    expect(okRes.status).toBe(200);
    expect(okRes.headers['x-content-type-options']).toBe('nosniff');
    expect(okRes.headers['content-type']).toContain('image/svg+xml');

    const travRes = await request(app).get('/api/v1/public/theme/assets/colorlab-classic/..%2F..%2Fpackage.json');
    expect([400, 403, 404]).toContain(travRes.status);
  });

  it('protects fallback, active, and parent themes from unsafe uninstallation', async () => {
    await expect(
      themeEngineService.uninstallTheme(COLORLAB_CLASSIC_THEME_ID, 1),
    ).rejects.toThrow(/Protected fallback/i);

    const parent = makeTestThemeRecord('parent-slate', { classification: 'parent' });
    const child = makeTestThemeRecord('child-slate', {
      classification: 'child',
      parentThemeId: 'parent-slate',
    });
    themeEngineService.__registerThemeForTesting(parent);
    themeEngineService.__registerThemeForTesting(child);

    // Cannot uninstall parent while child is installed
    await expect(themeEngineService.uninstallTheme('parent-slate', 1)).rejects.toThrow(
      /child theme/i,
    );

    // Activate parent; cannot uninstall active theme
    await themeEngineService.activateTheme('parent-slate', 1);
    await expect(themeEngineService.uninstallTheme('parent-slate', 1)).rejects.toThrow(
      /active theme/i,
    );

    // Switch back to classic, uninstall child first, then parent succeeds
    await themeEngineService.activateTheme(COLORLAB_CLASSIC_THEME_ID, 1);
    const uninstallChild = await themeEngineService.uninstallTheme('child-slate', 1);
    expect(uninstallChild.customizationsRetained).toBe(true);
    const uninstallParent = await themeEngineService.uninstallTheme('parent-slate', 1);
    expect(uninstallParent.customizationsRetained).toBe(true);
  });

  it('switches themes atomically, preserves settings across switches, and rolls back on incompatible targets', async () => {
    const child = makeTestThemeRecord('child-switch-test', {
      classification: 'child',
      parentThemeId: COLORLAB_CLASSIC_THEME_ID,
    });
    const incompatible = makeTestThemeRecord('bad-core-theme', {
      coreMinVersion: '9.9.9',
    });
    themeEngineService.__registerThemeForTesting(child);
    themeEngineService.__registerThemeForTesting(incompatible);

    // Customize classic before switching away
    await themeEngineService.publishSettings(COLORLAB_CLASSIC_THEME_ID, 1, {
      color_accent: '#D97706',
    });

    // Switch to child succeeds
    await themeEngineService.activateTheme('child-switch-test', 1);
    const activeChild = await themeEngineService.resolveStorefrontTheme();
    expect(activeChild.themeId).toBe('child-switch-test');
    expect(activeChild.cssVariables['--brand-navy']).toBe('#0F3D5E');

    // Attempt to switch to incompatible theme MUST fail and keep child active
    await expect(themeEngineService.activateTheme('bad-core-theme', 1)).rejects.toThrow();
    const stillChild = await themeEngineService.resolveStorefrontTheme();
    expect(stillChild.themeId).toBe('child-switch-test');

    // Switch back to classic restores preserved published settings
    await themeEngineService.activateTheme(COLORLAB_CLASSIC_THEME_ID, 1);
    const backClassic = await themeEngineService.resolveStorefrontTheme();
    expect(backClassic.themeId).toBe(COLORLAB_CLASSIC_THEME_ID);
    expect(backClassic.cssVariables['--brand-orange']).toBe('#D97706');
  });

  it('validates migration 0031, seeder 0018, and phase19 upgrade SQL checksums and conventions', async () => {
    const migSql = await fs.readFile(
      path.resolve(process.cwd(), 'backend/database/migrations/0031_phase19_theme_engine.sql'),
      'utf8',
    );
    expect(migSql).toContain('CREATE TABLE IF NOT EXISTS theme_registry');
    expect(migSql).toContain('CREATE TABLE IF NOT EXISTS theme_settings');
    expect(migSql).toContain('CREATE TABLE IF NOT EXISTS theme_preview_sessions');
    expect(migSql).toContain('CREATE TABLE IF NOT EXISTS theme_lifecycle_history');
    expect(migSql).toContain('ENGINE=InnoDB');
    expect(migSql).toContain('utf8mb4_unicode_ci');

    const seedSql = await fs.readFile(
      path.resolve(
        process.cwd(),
        'backend/database/seeds/0018_phase19_theme_engine_permissions_and_defaults.sql',
      ),
      'utf8',
    );
    expect(seedSql).toContain('INSERT IGNORE INTO permission_role');
    expect(seedSql).not.toContain('role_permissions');
    expect(seedSql).not.toContain('user_roles');
    expect(seedSql).not.toMatch(/INSERT INTO theme_registry\b/i);
    for (const perm of [
      'themes.view',
      'themes.manage',
      'themes.install',
      'themes.activate',
      'themes.switch',
      'themes.uninstall',
      'themes.customize',
      'themes.preview',
      'themes.health',
      'themes.update',
      'themes.view_history',
    ]) {
      expect(seedSql).toContain(`'${perm}'`);
    }

    const upgradeSql = await fs.readFile(
      path.resolve(process.cwd(), 'deployment/sql/colorlab_printers_phase19_upgrade.sql'),
      'utf8',
    );
    const expectedMigChecksum = computeSqlChecksum(migSql);
    const expectedSeedChecksum = computeSqlChecksum(seedSql);
    expect(upgradeSql).toContain(expectedMigChecksum);
    expect(upgradeSql).toContain(expectedSeedChecksum);
    expect(upgradeSql).not.toContain('role_permissions');
    expect(upgradeSql).not.toMatch(/DROP\s+TABLE/i);
  });
});
