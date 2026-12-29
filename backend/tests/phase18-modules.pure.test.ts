import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';
import { BUILTIN_MODULE_MANIFESTS_V2, getBuiltinModuleCounts } from '../src/core/modules/catalog.js';
import {
  getDependentModules,
  isValidSemverRange,
  manifestsToDependencyNodes,
  resolveModuleDependencies,
  satisfiesSemverRange,
} from '../src/core/modules/dependencies.js';
import {
  assertValidModuleTransition,
  canTransitionModuleState,
  computeRecoveryTargetState,
  isInterruptedState,
  ModuleLifecycleError,
  ModuleOperationLock,
} from '../src/core/modules/lifecycle.js';
import { validateModuleManifestV2 } from '../src/core/modules/manifest.js';
import {
  buildNamespacedVersionKey,
  inspectModuleMigrationSql,
  inspectModuleSeederSql,
} from '../src/core/modules/migrations.js';
import {
  buildModuleZipBuffer,
  validateArchiveEntryPath,
  validateModuleZipPackage,
} from '../src/core/modules/packageSecurity.js';
import {
  mergeSettingDefaults,
  validateModuleSettingsInput,
} from '../src/core/modules/settings.js';
import type { ModuleManifestV2 } from '../src/core/modules/types.js';

function createSampleManifest(overrides: Partial<ModuleManifestV2> = {}): ModuleManifestV2 {
  return {
    manifestVersion: '2.0',
    id: 'sample_addon',
    slug: 'sample-addon',
    name: 'Sample Addon',
    displayName: { en: 'Sample Addon', bn: 'স্যাম্পল অ্যাডঅন' },
    description: 'Unit test extension manifest.',
    author: 'ColorLab Test Suite',
    version: '1.0.0',
    classification: 'external_extension',
    essential: false,
    uninstallable: true,
    compatibility: {
      extensionApiVersion: '1.0.0',
      minCoreVersion: '2.0.0-alpha.1',
      schemaVersion: '0030',
    },
    dependencies: {
      required: [{ id: 'system_settings', versionRange: '>=2.0.0-alpha.1' }],
      optional: [],
      conflicts: [],
    },
    capabilities: ['sample'],
    permissions: [{ key: 'sample.view', name: { en: 'View Sample', bn: 'স্যাম্পল দেখুন' } }],
    routePrefixes: [],
    entryPoints: {},
    navigation: [],
    settingsSchema: [],
    migrations: [],
    seeders: [],
    locales: {},
    assets: [],
    hooksProvided: [],
    lifecycle: { supportsHotToggle: true, requiresRestartOnInstall: false },
    integrity: { signatureAlgorithm: 'ed25519', publisherId: 'test-pub', keyId: 'test-key-1' },
    update: {
      providerId: 'colorlab-update-center',
      channel: 'prerelease',
      rollbackSupported: true,
      requiresBackup: true,
    },
    dataRetentionPolicy: 'retain_all',
    ...overrides,
  };
}

test('catalog integrates all 19 built-in domains with exact classification counts', () => {
  const counts = getBuiltinModuleCounts();
  assert.equal(counts.total, 19);
  assert.equal(counts.protected_core, 3);
  assert.equal(counts.required_business, 5);
  assert.equal(counts.optional_business, 11);

  for (const manifest of BUILTIN_MODULE_MANIFESTS_V2) {
    const res = validateModuleManifestV2(manifest);
    assert.equal(res.valid, true, `Built-in manifest "${manifest.id}" failed: ${res.errors.join('; ')}`);
  }
});

test('manifest v2 validator rejects traversal paths, duplicate IDs, and secret defaults', () => {
  const valid = validateModuleManifestV2(createSampleManifest());
  assert.equal(valid.valid, true);

  const dup = validateModuleManifestV2(createSampleManifest(), {
    existingIds: new Set(['sample_addon']),
  });
  assert.equal(dup.valid, false);
  assert.match(dup.errors.join(' '), /Duplicate module identifier/);

  const traversal = validateModuleManifestV2(
    createSampleManifest({ entryPoints: { backend: '../core/hack.ts' } }),
  );
  assert.equal(traversal.valid, false);

  const secretDefault = validateModuleManifestV2(
    createSampleManifest({
      settingsSchema: [
        {
          key: 'api_secret',
          type: 'secret',
          label: { en: 'API Secret', bn: 'এপিআই সিক্রেট' },
          defaultValue: 'hardcoded-leak',
        },
      ],
    }),
  );
  assert.equal(secretDefault.valid, false);
  assert.match(secretDefault.errors.join(' '), /hardcoded default/);

  const protectedUninstallable = validateModuleManifestV2(
    createSampleManifest({
      classification: 'protected_core',
      essential: true,
      uninstallable: true,
    }),
  );
  assert.equal(protectedUninstallable.valid, false);

  const badApi = validateModuleManifestV2(
    createSampleManifest({
      compatibility: { extensionApiVersion: '9.0.0', minCoreVersion: '2.0.0-alpha.1' },
    }),
  );
  assert.equal(badApi.valid, false);
});

test('semver range matching handles exact, caret, tilde, wildcard, and AND clauses', () => {
  assert.equal(isValidSemverRange('>=1.0.0 <2.0.0'), true);
  assert.equal(isValidSemverRange('not-a-range'), false);
  assert.equal(satisfiesSemverRange('2.0.0-alpha.1', '>=2.0.0-alpha.1'), true);
  assert.equal(satisfiesSemverRange('1.4.2', '^1.2.0'), true);
  assert.equal(satisfiesSemverRange('2.0.0', '^1.2.0'), false);
  assert.equal(satisfiesSemverRange('1.2.9', '~1.2.0'), true);
  assert.equal(satisfiesSemverRange('1.3.0', '~1.2.0'), false);
  assert.equal(satisfiesSemverRange('3.0.0', '*'), true);
  assert.equal(satisfiesSemverRange('1.5.0', '>=1.0.0 <2.0.0'), true);
  assert.equal(satisfiesSemverRange('2.0.0', '>=1.0.0 <2.0.0'), false);
});

test('dependency engine detects missing, version mismatch, conflicts, cycles, and reverse dependents', () => {
  const modA = createSampleManifest({
    id: 'mod_a',
    dependencies: { required: [{ id: 'mod_b', versionRange: '>=1.0.0' }], optional: [], conflicts: [] },
  });
  const modB = createSampleManifest({
    id: 'mod_b',
    dependencies: { required: [{ id: 'mod_a', versionRange: '>=1.0.0' }], optional: [], conflicts: [] },
  });
  const cycleNodes = manifestsToDependencyNodes(
    [modA, modB],
    new Map([
      ['mod_a', { state: 'inactive', active: false }],
      ['mod_b', { state: 'inactive', active: false }],
    ]),
  );
  const cycleRes = resolveModuleDependencies(['mod_a'], cycleNodes);
  assert.equal(cycleRes.satisfied, false);
  assert.ok(cycleRes.issues.some((i) => i.code === 'CIRCULAR'));

  const modC = createSampleManifest({
    id: 'mod_c',
    dependencies: {
      required: [{ id: 'missing_mod', versionRange: '>=1.0.0' }],
      optional: [],
      conflicts: ['mod_d'],
    },
  });
  const modD = createSampleManifest({
    id: 'mod_d',
    dependencies: { required: [], optional: [], conflicts: [] },
  });
  const conflictNodes = manifestsToDependencyNodes(
    [modC, modD],
    new Map([
      ['mod_c', { state: 'inactive', active: false }],
      ['mod_d', { state: 'active', active: true }],
    ]),
  );
  const conflictRes = resolveModuleDependencies(['mod_c'], conflictNodes);
  assert.equal(conflictRes.satisfied, false);
  assert.ok(conflictRes.issues.some((i) => i.code === 'MISSING'));
  assert.ok(conflictRes.issues.some((i) => i.code === 'CONFLICT'));

  assert.deepEqual(getDependentModules('mod_b', cycleNodes), ['mod_a']);
});

test('lifecycle state machine, concurrency lock, and interrupted recovery behave strictly', () => {
  assert.equal(canTransitionModuleState('inactive', 'activating'), true);
  assert.equal(canTransitionModuleState('discovered', 'active'), false);
  assert.throws(
    () => assertValidModuleTransition('seo_management', 'discovered', 'active'),
    (err: unknown) => err instanceof ModuleLifecycleError && err.code === 'MODULE_INVALID_TRANSITION',
  );

  const lock = new ModuleOperationLock();
  lock.acquire(['seo_management'], 'op-1', 'deactivate');
  assert.equal(lock.isLocked('seo_management'), true);
  assert.throws(
    () => lock.acquire(['seo_management'], 'op-2', 'activate'),
    (err: unknown) => err instanceof ModuleLifecycleError && err.code === 'MODULE_OPERATION_IN_PROGRESS',
  );
  lock.release(['seo_management'], 'op-1');
  assert.equal(lock.isLocked('seo_management'), false);

  assert.equal(isInterruptedState('activating'), true);
  assert.equal(isInterruptedState('active'), false);
  assert.equal(computeRecoveryTargetState('activating', false), 'inactive');
  assert.equal(computeRecoveryTargetState('deactivating', true), 'active');
  assert.equal(computeRecoveryTargetState('installing', false), 'failed');
});

test('module settings validation, default merge, and AES-256-GCM secret masking work properly', () => {
  const masterKey = 'x'.repeat(40);
  const schema = [
    {
      key: 'enabled',
      type: 'boolean' as const,
      label: { en: 'Enabled', bn: 'চালু' },
      defaultValue: true,
    },
    {
      key: 'retry_limit',
      type: 'number' as const,
      label: { en: 'Retry Limit', bn: 'রিট্রাই সীমা' },
      min: 1,
      max: 10,
      defaultValue: 3,
    },
    {
      key: 'api_key',
      type: 'secret' as const,
      label: { en: 'API Key', bn: 'এপিআই কী' },
      sensitive: true,
    },
  ];

  const bad = validateModuleSettingsInput(schema, { retry_limit: 99 }, { encryptionKey: masterKey });
  assert.equal(bad.valid, false);

  const good = validateModuleSettingsInput(
    schema,
    { enabled: false, retry_limit: 5, api_key: 'sk_live_secret_9876' },
    { encryptionKey: masterKey },
  );
  assert.equal(good.valid, true);
  const secretWrite = good.writes.find((w) => w.key === 'api_key')!;
  assert.equal(secretWrite.isEncrypted, true);
  assert.ok(!secretWrite.storedValue?.includes('sk_live_secret_9876'));

  // Merging defaults must preserve admin-customized values & mask secrets
  const merged = mergeSettingDefaults(
    schema,
    good.writes.map((w) => ({
      settingKey: w.key,
      settingValue: w.storedValue,
      valueType: w.valueType,
      isSecret: w.isSecret,
      isEncrypted: w.isEncrypted,
    })),
    { encryptionKey: masterKey },
  );
  assert.equal(merged.find((m) => m.key === 'enabled')?.value, false);
  assert.equal(merged.find((m) => m.key === 'enabled')?.source, 'database');
  assert.equal(merged.find((m) => m.key === 'retry_limit')?.value, 5);
  assert.equal(merged.find((m) => m.key === 'api_key')?.value, '••••9876');
});

test('ZIP security validator accepts Ed25519 signed package and blocks attacks', () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const pubPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
  const privPem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
  const trustStore = new Map([['test-key-1', pubPem]]);
  const manifestJson = JSON.stringify(createSampleManifest(), null, 2);

  // 1. Valid signed package
  const validZip = buildModuleZipBuffer(
    [
      { path: 'module.json', content: manifestJson },
      { path: 'README.md', content: '# Valid Module' },
    ],
    {
      includeChecksums: true,
      signWith: { keyId: 'test-key-1', publisherId: 'test-pub', privateKeyPem: privPem },
    },
  );
  const validRes = validateModuleZipPackage(validZip, {
    requireSignature: true,
    trustedPublicKeys: trustStore,
  });
  assert.equal(validRes.report.valid, true);
  assert.equal(validRes.report.trust.status, 'trusted_signed');
  assert.equal(validRes.report.checksumsValid, true);

  // 2. Unsigned package rejected when signature required
  const unsignedZip = buildModuleZipBuffer([{ path: 'module.json', content: manifestJson }], {
    includeChecksums: true,
  });
  const unsignedRes = validateModuleZipPackage(unsignedZip, {
    requireSignature: true,
    trustedPublicKeys: trustStore,
  });
  assert.equal(unsignedRes.report.valid, false);
  assert.equal(unsignedRes.report.trust.status, 'unsigned_rejected');

  // 3. Untrusted signer rejected
  const otherKeys = crypto.generateKeyPairSync('ed25519');
  const untrustedZip = buildModuleZipBuffer([{ path: 'module.json', content: manifestJson }], {
    includeChecksums: true,
    signWith: {
      keyId: 'unknown-key',
      publisherId: 'stranger',
      privateKeyPem: otherKeys.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
    },
  });
  const untrustedRes = validateModuleZipPackage(untrustedZip, {
    requireSignature: true,
    trustedPublicKeys: trustStore,
  });
  assert.equal(untrustedRes.report.valid, false);
  assert.equal(untrustedRes.report.trust.status, 'untrusted_signer');

  // 4. ZIP Slip traversal blocked
  const slipZip = buildModuleZipBuffer([
    { path: 'module.json', content: manifestJson },
    { path: '../evil.txt', content: 'pwn' },
  ]);
  const slipRes = validateModuleZipPackage(slipZip, {
    requireSignature: false,
    trustedPublicKeys: trustStore,
  });
  assert.equal(slipRes.report.valid, false);
  assert.match(slipRes.report.errors.join(' '), /ZIP Slip/);

  // 5. Absolute path, executable, core overwrite, and symlink blocked
  assert.equal(validateArchiveEntryPath('/etc/passwd').safe, false);
  assert.equal(validateArchiveEntryPath('scripts/run.sh').safe, false);
  assert.equal(validateArchiveEntryPath('package.json').safe, false);
  assert.equal(validateArchiveEntryPath('.env').safe, false);
  assert.equal(validateArchiveEntryPath('backend/src/server.ts').safe, false);

  const symlinkZip = buildModuleZipBuffer([
    { path: 'module.json', content: manifestJson },
    { path: 'link_to_env', content: '.env', unixMode: 0o120777 },
  ]);
  const symlinkRes = validateModuleZipPackage(symlinkZip, {
    requireSignature: false,
    trustedPublicKeys: trustStore,
  });
  assert.equal(symlinkRes.report.valid, false);
  assert.match(symlinkRes.report.errors.join(' '), /Symbolic link/);

  // 6. Excessive compression ratio (ZIP bomb) blocked
  const hugeRepetitive = Buffer.alloc(120 * 1024, 'A');
  const bombZip = buildModuleZipBuffer([
    { path: 'module.json', content: manifestJson },
    { path: 'bomb.txt', content: hugeRepetitive },
  ]);
  const bombRes = validateModuleZipPackage(bombZip, {
    requireSignature: false,
    maxCompressionRatio: 20,
    trustedPublicKeys: trustStore,
  });
  assert.equal(bombRes.report.valid, false);
  assert.match(bombRes.report.errors.join(' '), /compression ratio|ZIP bomb/i);
});

test('module migration/seeder helpers enforce namespacing, core protection, and demo prod guard', () => {
  assert.equal(buildNamespacedVersionKey('sample_addon', '0001'), 'sample_addon:0001');

  const safeMig = inspectModuleMigrationSql(
    'sample_addon',
    { version: '0001', file: 'migrations/0001_init.sql' },
    'CREATE TABLE IF NOT EXISTS ext_sample (id INT PRIMARY KEY);',
  );
  assert.equal(safeMig.valid, true);
  assert.equal(safeMig.hasImplicitCommitDdl, true);

  const badMig = inspectModuleMigrationSql(
    'sample_addon',
    { version: '0002', file: 'migrations/0002_bad.sql' },
    'DROP TABLE users;',
  );
  assert.equal(badMig.valid, false);

  const blockedDemo = inspectModuleSeederSql(
    'sample_addon',
    { version: '0001', file: 'seeders/0001_demo.sql', category: 'demo_dev' },
    'INSERT IGNORE INTO ext_sample (id) VALUES (1);',
    { nodeEnv: 'production' },
  );
  assert.equal(blockedDemo.valid, false);

  const legacyTable = inspectModuleSeederSql(
    'sample_addon',
    { version: '0002', file: 'seeders/0002_legacy.sql', category: 'optional_business' },
    'INSERT IGNORE INTO role_permissions (role_id, permission_id) VALUES (1, 1);',
    { nodeEnv: 'development' },
  );
  assert.equal(legacyTable.valid, false);
});

test('reference extension manifest validates cleanly against v2 specification', async () => {
  const refPath = path.resolve(process.cwd(), 'modules/reference-badge-extension/module.json');
  const raw = JSON.parse(await fs.readFile(refPath, 'utf8'));
  const result = validateModuleManifestV2(raw);
  assert.equal(result.valid, true, result.errors.join('; '));
  assert.equal(result.manifest?.classification, 'external_extension');
  assert.equal(result.manifest?.uninstallable, true);
});
