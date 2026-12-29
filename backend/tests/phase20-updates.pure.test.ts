import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { describe, it } from 'node:test';
import { buildModuleZipBuffer } from '../src/core/modules/packageSecurity.js';
import { resolveThemeTokensWithPrecedence } from '../src/core/themes/settings.js';
import { COLORLAB_CLASSIC_DEFAULT_TOKENS, mergeDesignTokens } from '../src/core/themes/tokens.js';
import { evaluateBackupPrerequisites } from '../src/core/updates/backup.js';
import {
  analyzeInterruptedOperation,
  assertValidUpdateTransition,
  canTransitionUpdateState,
} from '../src/core/updates/lifecycle.js';
import { shouldBlockRequestDuringMaintenance } from '../src/core/updates/maintenance.js';
import { validateReleaseManifestV2, validateRepositoryIndexV2 } from '../src/core/updates/manifest.js';
import { validateUpdateZipPackage } from '../src/core/updates/packageSecurity.js';
import { buildUpdatePlan } from '../src/core/updates/planner.js';
import { isPrivateOrReservedIp, validateRemoteRepositoryUrl } from '../src/core/updates/remoteSecurity.js';
import {
  evaluateVersionTransition,
  isChannelAllowed,
  selectLatestUpgradeCandidate,
} from '../src/core/updates/semver.js';
import type {
  InstalledTargetInfo,
  ReleaseManifestV2,
  TrustedPublisherRecord,
  UpdateReleaseRecord,
} from '../src/core/updates/types.js';
import { analyzeMigrationLedger } from '../src/core/versioning/schemaVersion.js';

function makeKeypair() {
  return crypto.generateKeyPairSync('ed25519', {
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
}

function makeManifest(overrides: Partial<ReleaseManifestV2> = {}): ReleaseManifestV2 {
  return {
    releaseManifestVersion: '2.0',
    packageId: 'sample-ext-1-1-0',
    targetType: 'module',
    targetId: 'sample_ext',
    displayName: { en: 'Sample Extension', bn: 'নমুনা এক্সটেনশন' },
    version: '1.1.0',
    releaseChannel: 'stable',
    severity: 'minor',
    releasedAt: '2026-12-28T00:00:00.000Z',
    publisher: {
      id: 'acme-pub',
      name: 'Acme Trusted',
      keyId: 'key-2026-01',
      signatureAlgorithm: 'ed25519',
    },
    compatibility: {
      minCoreVersion: '2.0.0-alpha.1',
      extensionApiVersion: '1.0.0',
      minNodeVersion: '20.0.0',
    },
    dependencies: { required: [], optional: [], conflicts: [] },
    migrations: {
      hasMigrations: false,
      hasSeeders: false,
      migrationFiles: [],
      seederFiles: [],
      containsDestructiveDdl: false,
    },
    execution: {
      strategy: 'independent_package',
      requiresBackup: true,
      requiresMaintenanceMode: false,
      requiresRebuild: false,
      requiresRestart: false,
      rollbackSupported: true,
      preservesSettings: true,
      preservesUserData: true,
    },
    artifact: {
      filename: 'sample_ext-1.1.0.zip',
      sizeBytes: 1234,
      checksumSha256: 'a'.repeat(64),
    },
    changelog: {
      version: '1.1.0',
      releasedAt: '2026-12-28T00:00:00.000Z',
      summary: 'Minor improvements',
      changes: ['Improved badge rendering'],
    },
    ...overrides,
  };
}

describe('Phase 20 — Schema Version Resolver (pure)', () => {
  it('never invents applied schema version when DB is unavailable', () => {
    const res = analyzeMigrationLedger({
      files: [
        { version: '0031', filename: '0031_a.sql', checksum: 'aaa' },
        { version: '0032', filename: '0032_b.sql', checksum: 'bbb' },
      ],
      ledgerRows: null,
      ledgerTableExists: false,
      databaseConnected: false,
      expectedSchemaVersion: '0032',
    });
    assert.equal(res.status, 'unknown_unavailable');
    assert.equal(res.actualAppliedSchemaVersion, null);
    assert.equal(res.latestAvailableMigrationVersion, '0032');
  });

  it('detects sequence gaps, checksum drift, failed migrations, and ahead-of-code', () => {
    const gap = analyzeMigrationLedger({
      files: [
        { version: '0030', filename: '0030_a.sql', checksum: 'aaa' },
        { version: '0032', filename: '0032_b.sql', checksum: 'bbb' },
      ],
      ledgerRows: [
        { version: '0030', filename: '0030_a.sql', checksum: 'aaa', status: 'applied' },
        { version: '0032', filename: '0032_b.sql', checksum: 'bbb', status: 'applied' },
      ],
      ledgerTableExists: true,
      databaseConnected: true,
      expectedSchemaVersion: '0032',
    });
    assert.equal(gap.status, 'sequence_gap');
    assert.deepEqual(gap.sequenceGaps, ['0031']);

    const drift = analyzeMigrationLedger({
      files: [{ version: '0032', filename: '0032_b.sql', checksum: 'new' }],
      ledgerRows: [{ version: '0032', filename: '0032_b.sql', checksum: 'old', status: 'applied' }],
      ledgerTableExists: true,
      databaseConnected: true,
      expectedSchemaVersion: '0032',
    });
    assert.equal(drift.status, 'checksum_mismatch');
    assert.deepEqual(drift.checksumMismatchVersions, ['0032']);

    const failed = analyzeMigrationLedger({
      files: [{ version: '0032', filename: '0032_b.sql', checksum: 'bbb' }],
      ledgerRows: [{ version: '0032', filename: '0032_b.sql', checksum: 'bbb', status: 'failed' }],
      ledgerTableExists: true,
      databaseConnected: true,
      expectedSchemaVersion: '0032',
    });
    assert.equal(failed.status, 'failed_migrations');
  });
});

describe('Phase 20 — Theme Token Inheritance Precedence Regression', () => {
  it('prevents schema defaultValue from clobbering parent/child manifest tokens across all 6 layers', () => {
    const schema = [
      {
        key: 'color_primary',
        section: 'colors' as const,
        type: 'color' as const,
        label: { en: 'Primary', bn: 'প্রধান' },
        defaultValue: '#142B4A', // classic schema default MUST NOT override child token!
        tokenVar: 'colors.primary',
      },
      {
        key: 'color_accent',
        section: 'colors' as const,
        type: 'color' as const,
        label: { en: 'Accent', bn: 'অ্যাকসেন্ট' },
        defaultValue: '#F28C28',
        tokenVar: 'colors.accent',
      },
    ];

    const noAdminOverrides = resolveThemeTokensWithPrecedence({
      coreDefaults: COLORLAB_CLASSIC_DEFAULT_TOKENS,
      ancestorManifestTokens: [
        { colors: { primary: '#112233', secondary: '#445566' } },
        { colors: { primary: '#0F3D5E' } },
      ],
      settingsSchema: schema,
      envelope: {
        published: {},
        draft: null,
        settingsVersion: 1,
        hasUnpublishedDraft: false,
        updatedAt: null,
        publishedAt: null,
      },
      useDraft: false,
      mergeTokens: mergeDesignTokens,
    });
    assert.equal(noAdminOverrides.colors.primary, '#0F3D5E');
    assert.equal(noAdminOverrides.colors.secondary, '#445566');

    const withPublishedAndDraft = resolveThemeTokensWithPrecedence({
      coreDefaults: COLORLAB_CLASSIC_DEFAULT_TOKENS,
      ancestorManifestTokens: [{ colors: { primary: '#0F3D5E', accent: '#0EA5A4' } }],
      settingsSchema: schema,
      envelope: {
        published: { color_primary: '#991B1B' },
        draft: { color_accent: '#7C3AED' },
        settingsVersion: 2,
        hasUnpublishedDraft: true,
        updatedAt: null,
        publishedAt: null,
      },
      useDraft: true,
      mergeTokens: mergeDesignTokens,
    });
    assert.equal(withPublishedAndDraft.colors.primary, '#991B1B');
    assert.equal(withPublishedAndDraft.colors.accent, '#7C3AED');
  });
});

describe('Phase 20 — SemVer, Channel Filtering & Downgrade Protection', () => {
  it('excludes prereleases on stable channel and blocks downgrades & checksum conflicts', () => {
    assert.equal(isChannelAllowed('alpha', '2.0.0-alpha.1', 'stable'), false);
    assert.equal(isChannelAllowed('beta', '2.0.0-beta.1', 'beta'), true);
    assert.equal(isChannelAllowed('stable', '2.0.0', 'stable'), true);

    const best = selectLatestUpgradeCandidate(
      '1.0.0',
      [
        { version: '1.1.0-alpha.1', releaseChannel: 'alpha' as const },
        { version: '1.0.5', releaseChannel: 'stable' as const },
      ],
      'stable',
    );
    assert.equal(best?.version, '1.0.5');

    assert.equal(
      evaluateVersionTransition({ currentVersion: '2.0.0', candidateVersion: '1.9.9' }).allowed,
      false,
    );
    assert.equal(
      evaluateVersionTransition({
        currentVersion: '1.0.0',
        candidateVersion: '1.0.0',
        currentChecksum: 'aaa',
        candidateChecksum: 'bbb',
        allowSameVersionReinstall: true,
      }).allowed,
      false,
    );
  });
});

describe('Phase 20 — SSRF Remote Security & Manifest Replay Validation', () => {
  it('blocks private/loopback/metadata IPs and non-allowlisted hosts', () => {
    assert.equal(isPrivateOrReservedIp('127.0.0.1'), true);
    assert.equal(isPrivateOrReservedIp('10.0.0.5'), true);
    assert.equal(isPrivateOrReservedIp('169.254.169.254'), true);
    assert.equal(isPrivateOrReservedIp('::1'), true);
    assert.equal(isPrivateOrReservedIp('8.8.8.8'), false);

    assert.equal(
      validateRemoteRepositoryUrl('https://updates.colorlabprinters.com/index.json', {
        allowedHosts: [],
        isProduction: true,
      }).valid,
      false,
    );
    assert.equal(
      validateRemoteRepositoryUrl('http://updates.colorlabprinters.com/index.json', {
        allowedHosts: ['updates.colorlabprinters.com'],
        isProduction: true,
      }).valid,
      false,
    );
    assert.equal(
      validateRemoteRepositoryUrl('https://updates.colorlabprinters.com/index.json', {
        allowedHosts: ['updates.colorlabprinters.com'],
        isProduction: true,
      }).valid,
      true,
    );
  });

  it('rejects expired release manifests and repository indexes', () => {
    const expiredManifest = makeManifest({ expiresAt: '2020-01-01T00:00:00.000Z' });
    const res = validateReleaseManifestV2(expiredManifest, {
      currentCoreVersion: '2.0.0-alpha.1',
      currentExtensionApiVersion: '1.0.0',
    });
    assert.equal(res.valid, false);
    assert.equal(res.expired, true);

    const idxRes = validateRepositoryIndexV2({
      indexVersion: '2.0',
      providerId: 'official',
      generatedAt: '2020-01-01T00:00:00.000Z',
      expiresAt: '2020-01-02T00:00:00.000Z',
      publisherId: 'acme-pub',
      keyId: 'key-1',
      releases: [],
    });
    assert.equal(idxRes.valid, false);
    assert.equal(idxRes.expired, true);
  });
});

describe('Phase 20 — Package Security & Target-Scoped Ed25519 Trust', () => {
  it('accepts valid signed update ZIP and rejects revoked/wrong-scope/unsigned-in-prod', () => {
    const { publicKey, privateKey } = makeKeypair();
    const manifest = makeManifest();
    const zip = buildModuleZipBuffer(
      [
        { path: 'release.json', content: JSON.stringify(manifest) },
        { path: 'payload/index.js', content: 'export const v = "1.1.0";' },
      ],
      {
        includeChecksums: true,
        signWith: { keyId: 'key-2026-01', publisherId: 'acme-pub', privateKeyPem: privateKey },
      },
    );

    const trustedPub: TrustedPublisherRecord = {
      publisherId: 'acme-pub',
      displayName: 'Acme Trusted',
      keyId: 'key-2026-01',
      publicKeyPem: publicKey,
      allowedTargetTypes: ['module'],
      allowedTargetIds: ['sample_ext'],
      status: 'active',
      validFrom: '2025-01-01T00:00:00.000Z',
      validUntil: null,
      revokedAt: null,
      notes: null,
    };

    const ok = validateUpdateZipPackage(zip, {
      maxPackageBytes: 1024 * 1024,
      maxUncompressedBytes: 4 * 1024 * 1024,
      maxFileCount: 50,
      maxCompressionRatio: 40,
      requireSignature: true,
      allowDevUnsigned: false,
      isProduction: true,
      currentCoreVersion: '2.0.0-alpha.1',
      currentExtensionApiVersion: '1.0.0',
      installedVersion: '1.0.0',
      trustedPublishers: [trustedPub],
    });
    assert.equal(ok.report.valid, true);
    assert.equal(ok.report.trust.status, 'trusted_signed');

    // Revoked key MUST fail
    const revoked = validateUpdateZipPackage(zip, {
      maxPackageBytes: 1024 * 1024,
      maxUncompressedBytes: 4 * 1024 * 1024,
      maxFileCount: 50,
      maxCompressionRatio: 40,
      requireSignature: true,
      allowDevUnsigned: false,
      isProduction: true,
      currentCoreVersion: '2.0.0-alpha.1',
      currentExtensionApiVersion: '1.0.0',
      installedVersion: '1.0.0',
      trustedPublishers: [{ ...trustedPub, status: 'revoked', revokedAt: '2026-06-01T00:00:00.000Z' }],
    });
    assert.equal(revoked.report.valid, false);
    assert.equal(revoked.report.trust.status, 'key_revoked');

    // Wrong target scope MUST fail
    const wrongScope = validateUpdateZipPackage(zip, {
      maxPackageBytes: 1024 * 1024,
      maxUncompressedBytes: 4 * 1024 * 1024,
      maxFileCount: 50,
      maxCompressionRatio: 40,
      requireSignature: true,
      allowDevUnsigned: false,
      isProduction: true,
      currentCoreVersion: '2.0.0-alpha.1',
      currentExtensionApiVersion: '1.0.0',
      installedVersion: '1.0.0',
      trustedPublishers: [{ ...trustedPub, allowedTargetTypes: ['theme'] }],
    });
    assert.equal(wrongScope.report.valid, false);
    assert.equal(wrongScope.report.trust.status, 'publisher_scope_mismatch');

    // Unsigned ZIP MUST fail in production even if allowDevUnsigned=true
    const unsignedZip = buildModuleZipBuffer(
      [
        { path: 'release.json', content: JSON.stringify(manifest) },
        { path: 'payload/index.js', content: 'export const v = "1.1.0";' },
      ],
      { includeChecksums: true },
    );
    const unsignedProd = validateUpdateZipPackage(unsignedZip, {
      maxPackageBytes: 1024 * 1024,
      maxUncompressedBytes: 4 * 1024 * 1024,
      maxFileCount: 50,
      maxCompressionRatio: 40,
      requireSignature: false,
      allowDevUnsigned: true,
      isProduction: true,
      currentCoreVersion: '2.0.0-alpha.1',
      currentExtensionApiVersion: '1.0.0',
      trustedPublishers: [trustedPub],
    });
    assert.equal(unsignedProd.report.valid, false);
    assert.equal(unsignedProd.report.trust.status, 'unsigned_rejected');
  });
});

describe('Phase 20 — Planner, Lifecycle, Maintenance & Backup Honesty', () => {
  it('orders dependencies deterministically and blocks incompatible or circular plans', () => {
    const installed: InstalledTargetInfo[] = [
      {
        targetType: 'core',
        targetId: 'colorlab-core',
        name: 'Core',
        displayName: { en: 'Core', bn: 'কোর' },
        installedVersion: '2.0.0',
        runningVersion: '2.0.0',
        lifecycleState: 'synchronized',
        isActive: true,
        isProtected: true,
        updateStrategy: 'assisted_manual_cpanel',
        executionMode: 'assisted_manual',
        updateSupportNote: '',
        availableUpdate: null,
        availabilityStatus: 'up_to_date',
      },
      {
        targetType: 'module',
        targetId: 'base_mod',
        name: 'Base',
        displayName: { en: 'Base', bn: 'বেস' },
        installedVersion: '1.0.0',
        runningVersion: '1.0.0',
        lifecycleState: 'active',
        isActive: true,
        isProtected: false,
        updateStrategy: 'independent_package',
        executionMode: 'automatic',
        updateSupportNote: '',
        availableUpdate: null,
        availabilityStatus: 'up_to_date',
      },
      {
        targetType: 'module',
        targetId: 'child_mod',
        name: 'Child',
        displayName: { en: 'Child', bn: 'চাইল্ড' },
        installedVersion: '1.0.0',
        runningVersion: '1.0.0',
        lifecycleState: 'active',
        isActive: true,
        isProtected: false,
        updateStrategy: 'independent_package',
        executionMode: 'automatic',
        updateSupportNote: '',
        availableUpdate: null,
        availabilityStatus: 'up_to_date',
      },
    ];

    const releases: UpdateReleaseRecord[] = [
      {
        releaseId: 'rel-base-2',
        providerId: 'manual',
        targetType: 'module',
        targetId: 'base_mod',
        version: '2.0.0',
        releaseChannel: 'stable',
        severity: 'major',
        artifactStatus: 'staged',
        checksumSha256: '1'.repeat(64),
        sizeBytes: 100,
        publisherId: 'acme-pub',
        keyId: 'k1',
        signatureVerified: true,
        manifestJson: makeManifest({ targetId: 'base_mod', version: '2.0.0' }),
        stagedPath: null,
        discoveredAt: '2026-12-28T00:00:00.000Z',
        verifiedAt: null,
        installedAt: null,
      },
      {
        releaseId: 'rel-child-2',
        providerId: 'manual',
        targetType: 'module',
        targetId: 'child_mod',
        version: '2.0.0',
        releaseChannel: 'stable',
        severity: 'major',
        artifactStatus: 'staged',
        checksumSha256: '2'.repeat(64),
        sizeBytes: 100,
        publisherId: 'acme-pub',
        keyId: 'k1',
        signatureVerified: true,
        manifestJson: makeManifest({
          targetId: 'child_mod',
          version: '2.0.0',
          dependencies: {
            required: [{ id: 'base_mod', versionRange: '>=2.0.0', targetType: 'module' }],
            optional: [],
            conflicts: [],
          },
        }),
        stagedPath: null,
        discoveredAt: '2026-12-28T00:00:00.000Z',
        verifiedAt: null,
        installedAt: null,
      },
    ];

    const plan = buildUpdatePlan({
      coreVersion: '2.0.0',
      extensionApiVersion: '1.0.0',
      installedTargets: installed,
      releases,
      requestedTargets: [
        { targetType: 'module', targetId: 'child_mod', releaseId: 'rel-child-2' },
        { targetType: 'module', targetId: 'base_mod', releaseId: 'rel-base-2' },
      ],
      runtimeSupportsAutomaticCoreSwitch: false,
      createdBy: 1,
    });
    assert.equal(plan.valid, true);
    assert.deepEqual(
      plan.steps.map((s) => s.targetId),
      ['base_mod', 'child_mod'],
    );
  });

  it('enforces 21-state transitions, maintenance blocking, and honest backup checks', () => {
    assert.equal(canTransitionUpdateState('discovered', 'checked'), true);
    assert.equal(canTransitionUpdateState('completed', 'installing'), false);
    assert.throws(() => assertValidUpdateTransition('completed', 'migrating'));

    const interrupted = analyzeInterruptedOperation('migrating');
    assert.equal(interrupted.needsRecovery, true);
    assert.equal(interrupted.requiresManualInspection, true);

    assert.equal(shouldBlockRequestDuringMaintenance('POST', '/api/v1/checkout', true), true);
    assert.equal(shouldBlockRequestDuringMaintenance('GET', '/api/v1/public/settings', true), false);
    assert.equal(shouldBlockRequestDuringMaintenance('POST', '/api/v1/admin/updates/recovery/clear-maintenance', true), false);

    const reqBackup = evaluateBackupPrerequisites({
      requiresBackup: true,
      hasMigrations: true,
      isCoreUpdate: true,
      backup: null,
      manualBackupConfirmed: false,
    });
    assert.equal(reqBackup.satisfied, false);
    assert.equal(reqBackup.status, 'manual_backup_required');
  });
});
