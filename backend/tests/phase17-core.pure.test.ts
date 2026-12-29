import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  DEFAULT_ADMIN_BASE_PATH,
  isAdminRoutePath,
  isCustomerPortalRoutePath,
  normalizeAdminBasePath,
  resolveAdminRouteUrl,
  resolveSafeInternalRedirect,
  validateAdminBasePath,
} from '../src/core/configuration/adminPath.js';
import {
  isSensitiveConfigKey,
  redactSecrets,
} from '../src/core/configuration/configManager.js';
import { DomainEventBus } from '../src/core/events/eventBus.js';
import { BUNDLED_STOREFRONT_THEME } from '../src/core/extensions/bundledTheme.js';
import { BUILTIN_MODULES } from '../src/core/extensions/builtinModules.js';
import {
  validateModuleManifest,
  validateThemeManifest,
  validateUpdatePackageManifest,
} from '../src/core/extensions/extensionContracts.js';
import { evaluateApplicationReadiness } from '../src/core/health/readiness.js';
import { HookRegistry } from '../src/core/hooks/hookRegistry.js';
import { AdminNavigationRegistry } from '../src/core/navigation/adminNavigation.js';
import { ServiceRegistry, ServiceRegistryError } from '../src/core/services/serviceRegistry.js';
import {
  CORE_VERSION_INFO,
  compareSemver,
  isValidSemver,
  isVersionCompatible,
} from '../src/core/versioning/version.js';

describe('Phase 17 — Configurable Admin Path & Redirect Security', () => {
  it('normalizes and validates default and custom admin paths', () => {
    assert.equal(normalizeAdminBasePath(''), DEFAULT_ADMIN_BASE_PATH);
    assert.equal(normalizeAdminBasePath('CLP-Admin/'), '/clp-admin');
    assert.equal(normalizeAdminBasePath('//studio-panel///'), '/studio-panel');

    const okDefault = validateAdminBasePath(undefined);
    assert.equal(okDefault.valid, true);
    assert.equal(okDefault.normalized, '/clp-admin');

    const okCustom = validateAdminBasePath('/studio-ops');
    assert.equal(okCustom.valid, true);
    assert.equal(okCustom.normalized, '/studio-ops');
    assert.equal(okCustom.usedFallback, false);
  });

  it('rejects reserved, traversal, root, and malformed admin paths with safe fallback', () => {
    for (const bad of ['/', '/api', '/admin', '/my-account', '/products', '/install', '/login', '/bn', '/../secret', '/a', '/foo/bar/baz', '/bad?x=1']) {
      const res = validateAdminBasePath(bad);
      assert.equal(res.valid, false, `Expected "${bad}" to be rejected`);
      assert.equal(res.usedFallback, true);
      assert.equal(res.normalized, DEFAULT_ADMIN_BASE_PATH);
    }
  });

  it('matches admin and customer portal routes accurately', () => {
    assert.equal(isAdminRoutePath('/clp-admin', '/clp-admin'), true);
    assert.equal(isAdminRoutePath('/clp-admin/orders?page=2', '/clp-admin'), true);
    assert.equal(isAdminRoutePath('/clp-administrator', '/clp-admin'), false);
    assert.equal(isAdminRoutePath('/admin', '/clp-admin'), false);
    assert.equal(isAdminRoutePath('/my-account', '/clp-admin'), false);

    assert.equal(isCustomerPortalRoutePath('/my-account'), true);
    assert.equal(isCustomerPortalRoutePath('/my-account/orders'), true);
    assert.equal(isCustomerPortalRoutePath('/customer'), true);
    assert.equal(isCustomerPortalRoutePath('/products'), false);

    assert.equal(resolveAdminRouteUrl('/studio-ops', ''), '/studio-ops');
    assert.equal(resolveAdminRouteUrl('/studio-ops', '/orders'), '/studio-ops/orders');
    assert.equal(resolveAdminRouteUrl('/studio-ops/', 'customers/42'), '/studio-ops/customers/42');
  });

  it('blocks open redirects, protocol-relative URLs, and cross-surface escapes', () => {
    assert.equal(resolveSafeInternalRedirect('https://evil.com', '/clp-admin'), '/clp-admin');
    assert.equal(resolveSafeInternalRedirect('//evil.com', '/clp-admin'), '/clp-admin');
    assert.equal(resolveSafeInternalRedirect('/\\evil.com', '/clp-admin'), '/clp-admin');
    assert.equal(resolveSafeInternalRedirect('javascript:alert(1)', '/clp-admin'), '/clp-admin');
    assert.equal(
      resolveSafeInternalRedirect('/products', '/clp-admin', { requiredPrefix: '/clp-admin' }),
      '/clp-admin',
    );
    assert.equal(
      resolveSafeInternalRedirect('/clp-admin/orders?status=open', '/clp-admin', {
        requiredPrefix: '/clp-admin',
      }),
      '/clp-admin/orders?status=open',
    );
  });
});

describe('Phase 17 — Configuration Redaction & Versioning', () => {
  it('redacts sensitive configuration keys including ADMIN_BASE_PATH', () => {
    assert.equal(isSensitiveConfigKey('DB_PASSWORD'), true);
    assert.equal(isSensitiveConfigKey('SETTINGS_ENCRYPTION_KEY'), true);
    assert.equal(isSensitiveConfigKey('ADMIN_BASE_PATH'), true);
    assert.equal(isSensitiveConfigKey('PORT'), false);

    const redacted = redactSecrets({
      port: 3000,
      dbPassword: 'super-secret-password',
      nested: {
        apiToken: 'tok_123',
        ADMIN_BASE_PATH: '/secret-ops',
        publicTitle: 'ColorLab',
      },
    });
    assert.equal(redacted.port, 3000);
    assert.equal(redacted.dbPassword, '[REDACTED]');
    assert.equal(redacted.nested.apiToken, '[REDACTED]');
    assert.equal(redacted.nested.ADMIN_BASE_PATH, '[REDACTED]');
    assert.equal(redacted.nested.publicTitle, 'ColorLab');
  });

  it('exposes valid prerelease core version metadata and accurate semver comparisons', () => {
    assert.equal(isValidSemver(CORE_VERSION_INFO.appVersion), true);
    assert.equal(CORE_VERSION_INFO.appVersion, '2.0.0-alpha.1');
    assert.equal(CORE_VERSION_INFO.releaseChannel, 'prerelease');
    assert.equal(CORE_VERSION_INFO.schemaVersion, '0032');

    assert.equal(compareSemver('2.0.0-alpha.1', '2.0.0-alpha.2'), -1);
    assert.equal(compareSemver('2.0.0-alpha.1', '2.0.0'), -1);
    assert.equal(compareSemver('2.0.0', '2.0.0'), 0);
    assert.equal(compareSemver('2.1.0', '2.0.9'), 1);

    assert.equal(isVersionCompatible('2.0.0-alpha.1', '2.0.0-alpha.1'), true);
    assert.equal(isVersionCompatible('1.9.9', '2.0.0-alpha.1'), false);
    assert.equal(isVersionCompatible('2.0.0', '1.0.0', '2.0.0'), true);
    assert.equal(isVersionCompatible('2.0.1', '1.0.0', '2.0.0'), false);
  });
});

describe('Phase 17 — Service Registry', () => {
  it('resolves topological dependency order and supports test overrides', async () => {
    const reg = new ServiceRegistry();
    const order: string[] = [];

    reg.register({
      id: 'b',
      name: 'Service B',
      required: true,
      dependencies: ['a'],
      factory: (r) => {
        order.push('b');
        return { value: r.get<{ value: number }>('a').value + 1 };
      },
    });
    reg.register({
      id: 'a',
      name: 'Service A',
      required: true,
      factory: () => {
        order.push('a');
        return { value: 41 };
      },
    });

    await reg.initializeAll();
    assert.deepEqual(order, ['a', 'b']);
    assert.equal(reg.get<{ value: number }>('b').value, 42);

    assert.throws(
      () => reg.register({ id: 'a', name: 'Dup', required: true, factory: () => ({}) }),
      (err: unknown) => err instanceof ServiceRegistryError && err.code === 'DUPLICATE_SERVICE',
    );

    reg.override('b', { value: 99 });
    assert.equal(reg.get<{ value: number }>('b').value, 99);
    reg.clearOverrides();
    assert.equal(reg.get<{ value: number }>('b').value, 42);
  });

  it('detects missing and circular service dependencies', () => {
    const missing = new ServiceRegistry();
    missing.register({
      id: 'x',
      name: 'X',
      required: true,
      dependencies: ['ghost'],
      factory: () => ({}),
    });
    assert.throws(
      () => missing.resolveInitializationOrder(),
      (err: unknown) => err instanceof ServiceRegistryError && err.code === 'MISSING_DEPENDENCY',
    );

    const cyclic = new ServiceRegistry();
    cyclic.register({ id: 'c1', name: 'C1', required: true, dependencies: ['c2'], factory: () => ({}) });
    cyclic.register({ id: 'c2', name: 'C2', required: true, dependencies: ['c1'], factory: () => ({}) });
    assert.throws(
      () => cyclic.resolveInitializationOrder(),
      (err: unknown) => err instanceof ServiceRegistryError && err.code === 'CIRCULAR_DEPENDENCY',
    );
  });
});

describe('Phase 17 — WordPress-Inspired Hooks & Domain Event Bus', () => {
  it('executes actions in priority order with error isolation and supports unregister', async () => {
    const hooks = new HookRegistry();
    const calls: string[] = [];

    hooks.addAction('order.created', 'late', () => { calls.push('late'); }, { priority: 20 });
    hooks.addAction('order.created', 'boom', () => { throw new Error('isolated failure'); }, { priority: 10 });
    const removeFirst = hooks.addAction('order.created', 'first', () => { calls.push('first'); }, { priority: 1 });

    const res = await hooks.doAction('order.created', { orderId: 101 });
    assert.deepEqual(calls, ['first', 'late']);
    assert.equal(res.executedCount, 3);
    assert.equal(res.failures.length, 1);
    assert.equal(res.failures[0].listenerId, 'boom');

    removeFirst();
    calls.length = 0;
    await hooks.doAction('order.created', { orderId: 102 });
    assert.deepEqual(calls, ['late']);
  });

  it('applies filters with priority and rejects invalid output via validator', async () => {
    const hooks = new HookRegistry();
    hooks.addFilter<number>('pricing.quote.filter', 'add-fee', (v) => v + 50, { priority: 5 });
    hooks.addFilter<number>('pricing.quote.filter', 'bad-negative', () => -10, { priority: 10 });

    const res = await hooks.applyFilters<number>(
      'pricing.quote.filter',
      100,
      undefined,
      (val): val is number => typeof val === 'number' && val >= 0,
    );
    assert.equal(res.value, 150);
    assert.equal(res.failures.length, 1);
  });

  it('dispatches domain events with correlation IDs and supports transaction buffers', async () => {
    const bus = new DomainEventBus();
    const received: string[] = [];
    bus.subscribe<{ code: string }>('invoice.issued', 'sub-ok', (ev) => {
      received.push(`${ev.correlationId}:${ev.payload.code}`);
    });
    bus.subscribe('invoice.issued', 'sub-fail', () => {
      throw new Error('non-fatal subscriber error');
    });

    const buf = bus.createTransactionBuffer();
    buf.enqueue({
      eventName: 'invoice.issued',
      payload: { code: 'INV-1' },
      sourceModule: 'accounting',
      correlationId: 'corr-1',
    });
    assert.equal(received.length, 0);

    await buf.flushAfterCommit();
    assert.deepEqual(received, ['corr-1:INV-1']);

    buf.enqueue({
      eventName: 'invoice.issued',
      payload: { code: 'INV-2' },
      sourceModule: 'accounting',
      correlationId: 'corr-2',
    });
    buf.discardOnRollback();
    await buf.flushAfterCommit();
    assert.deepEqual(received, ['corr-1:INV-1']);
  });
});

describe('Phase 17 — Extension, Theme, Update & Navigation Contracts', () => {
  it('validates all 19 built-in module manifests and bundled theme contract', () => {
    assert.equal(BUILTIN_MODULES.length, 19);
    for (const mod of BUILTIN_MODULES) {
      const check = validateModuleManifest(mod);
      assert.equal(check.valid, true, `Module ${mod.id} invalid: ${check.errors.join(', ')}`);
      assert.equal(check.compatibleWithCore, true);
    }

    const themeCheck = validateThemeManifest(BUNDLED_STOREFRONT_THEME);
    assert.equal(themeCheck.valid, true, themeCheck.errors.join(', '));
    assert.equal(themeCheck.compatibleWithCore, true);

    const invalidEssential = validateModuleManifest({
      ...BUILTIN_MODULES[0],
      essential: true,
      uninstallable: true,
    });
    assert.equal(invalidEssential.valid, false);
  });

  it('validates update package manifests and rejects incompatible targets', () => {
    const valid = validateUpdatePackageManifest({
      packageId: 'core-2-0-0-alpha-2',
      targetType: 'core',
      targetId: 'colorlab-core',
      currentVersion: '2.0.0-alpha.1',
      nextVersion: '2.0.0-alpha.2',
      releaseChannel: 'prerelease',
      minCoreVersion: '2.0.0-alpha.1',
      requiresMigration: false,
      checksumSha256: 'a'.repeat(64),
      signatureAlgorithm: 'ed25519',
      releaseNotesSummary: 'Architectural patch.',
      rollbackSupported: true,
    });
    assert.equal(valid.valid, true);

    const futureOnly = validateUpdatePackageManifest({
      packageId: 'future-mod',
      targetType: 'module',
      targetId: 'sample-mod',
      currentVersion: '1.0.0',
      nextVersion: '1.1.0',
      releaseChannel: 'stable',
      minCoreVersion: '9.0.0',
      requiresMigration: false,
      checksumSha256: 'b'.repeat(64),
      signatureAlgorithm: 'none',
      releaseNotesSummary: 'Requires future core.',
      rollbackSupported: false,
    });
    assert.equal(futureOnly.valid, false);
    assert.equal(futureOnly.compatibleWithCore, false);
  });

  it('filters admin navigation by RBAC permissions and builds URLs with custom adminBasePath', () => {
    const nav = new AdminNavigationRegistry();

    const superGroups = nav.buildForUser({
      roles: ['super_admin'],
      permissions: [],
      adminBasePath: '/studio-ops',
      currentPath: '/studio-ops/orders',
    });
    const superItems = superGroups.flatMap((g) => g.items);
    assert.ok(superItems.length >= 25);
    const ordersItem = superItems.find((i) => i.sectionKey === 'orders');
    assert.equal(ordersItem?.url, '/studio-ops/orders');
    assert.equal(ordersItem?.active, true);

    const designerGroups = nav.buildForUser({
      roles: ['designer'],
      permissions: ['artwork.view'],
      adminBasePath: '/studio-ops',
    });
    const designerKeys = designerGroups.flatMap((g) => g.items).map((i) => i.sectionKey);
    assert.ok(designerKeys.includes('artwork'));
    assert.ok(designerKeys.includes('dashboard'));
    assert.ok(!designerKeys.includes('accounting'));
    assert.ok(!designerKeys.includes('roles'));
  });

  it('evaluates all runtime readiness states cleanly', () => {
    assert.equal(evaluateApplicationReadiness({ bootstrapState: 'failed', installed: true, maintenanceMode: false, databaseStatus: 'ready' }).status, 'failed');
    assert.equal(evaluateApplicationReadiness({ bootstrapState: 'initializing', installed: true, maintenanceMode: false, databaseStatus: 'ready' }).status, 'initializing');
    assert.equal(evaluateApplicationReadiness({ bootstrapState: 'ready', installed: true, maintenanceMode: true, databaseStatus: 'ready' }).status, 'maintenance');
    assert.equal(evaluateApplicationReadiness({ bootstrapState: 'ready', installed: false, maintenanceMode: false, databaseStatus: 'not_configured' }).status, 'uninstalled');
    assert.equal(evaluateApplicationReadiness({ bootstrapState: 'ready', installed: true, maintenanceMode: false, databaseStatus: 'unreachable' }).status, 'database_unavailable');
    assert.equal(evaluateApplicationReadiness({ bootstrapState: 'ready', installed: true, maintenanceMode: false, databaseStatus: 'ready' }).httpStatus, 200);
  });
});

describe('Phase 17 — Static Isolation & Public Exposure Audit', () => {
  it('ensures PublicLayout, CustomerLayout, and AuthPages expose zero admin links or paths', () => {
    const root = process.cwd();
    const filesToCheck = [
      'frontend/src/layouts/PublicLayout.tsx',
      'frontend/src/layouts/CustomerLayout.tsx',
      'frontend/src/pages/auth/AuthPages.tsx',
    ];
    for (const rel of filesToCheck) {
      const content = fs.readFileSync(path.join(root, rel), 'utf8');
      assert.equal(content.includes('to="/admin"'), false, `${rel} must not link to /admin`);
      assert.equal(content.includes('to="/clp-admin"'), false, `${rel} must not link to /clp-admin`);
      assert.equal(content.includes('t.nav.adminErp'), false, `${rel} must not render Admin ERP nav label`);
    }
  });
});
