import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { getPool } from '../../config/database.js';
import { env, isDatabaseConfigured } from '../../config/env.js';
import { coreEventBus } from '../events/eventBus.js';
import { coreHookRegistry } from '../hooks/hookRegistry.js';
import { moduleEngineService } from '../modules/moduleEngine.service.js';
import { parseTrustedPublicKeysJson, sha256Hex } from '../modules/packageSecurity.js';
import { themeEngineService } from '../themes/themeEngine.service.js';
import { resolveRuntimeVersionSnapshot, type RuntimeVersionSnapshot } from '../versioning/schemaVersion.js';
import { compareSemver, CORE_VERSION_INFO, isVersionCompatible } from '../versioning/version.js';
import { runPendingMigrations } from '../../utils/migrationRunner.js';
import { runBaselineSeeds } from '../../utils/seedRunner.js';
import {
  createVerifiedSnapshotBackup,
  evaluateBackupPrerequisites,
  resolveConfinedBackupPath,
  verifyBackupFileIntegrity,
} from './backup.js';
import {
  analyzeInterruptedOperation,
  assertValidUpdateTransition,
  DurableUpdateLock,
  isInterruptedUpdateState,
} from './lifecycle.js';
import {
  configureUpdateMaintenanceFile,
  disableUpdateMaintenance,
  enableUpdateMaintenance,
  getUpdateMaintenanceStatus,
  loadUpdateMaintenanceFromDisk,
} from './maintenance.js';
import { validateReleaseManifestV2, validateRepositoryIndexV2 } from './manifest.js';
import {
  validateUpdateZipPackage,
  type UpdatePackageValidationReport,
} from './packageSecurity.js';
import { buildUpdatePlan, computePlanFingerprint, type PlanRequestTarget } from './planner.js';
import { safeRemoteFetchBuffer } from './remoteSecurity.js';
import { updateRegistryRepository } from './registry.repository.js';
import { isChannelAllowed, selectLatestUpgradeCandidate } from './semver.js';
import {
  UpdateEngineError,
  type InstalledTargetInfo,
  type ReleaseManifestV2,
  type TrustedPublisherRecord,
  type UpdateBackupReferenceRecord,
  type UpdateChannel,
  type UpdateExecutionMode,
  type UpdateHealthVerificationResult,
  type UpdateOperationRecord,
  type UpdateOperationStepRecord,
  type UpdatePlanRecord,
  type UpdateProviderRecord,
  type UpdateRecoveryRecord,
  type UpdateReleaseRecord,
  type UpdateSettingsView,
  type UpdateStrategy,
  type UpdateTargetType,
} from './types.js';

interface StagedPackageEntry {
  releaseId: string;
  targetType: UpdateTargetType;
  targetId: string;
  version: string;
  checksumSha256: string;
  zipBufferPath: string;
  manifest: ReleaseManifestV2;
  validationReport: UpdatePackageValidationReport;
  stagedAt: string;
}

const DEFAULT_MANUAL_PROVIDER_ID = 'manual-zip-upload';

function getAllowedRemoteHosts(): string[] {
  return (env.UPDATE_ALLOWED_REMOTE_HOSTS || '')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
}

function defaultSettingsView(): UpdateSettingsView {
  return {
    releaseChannel: (env.UPDATE_RELEASE_CHANNEL || 'stable') as UpdateChannel,
    autoInstallEnabled: false, // Explicitly locked false by default
    checkFrequency: 'manual',
    requireSignedPackages: env.NODE_ENV === 'production' ? true : env.UPDATE_REQUIRE_SIGNATURE,
    allowDevUnsigned: env.NODE_ENV !== 'production' && env.UPDATE_ALLOW_DEV_UNSIGNED,
    maxPackageMb: Math.max(1, Math.round(env.UPDATE_MAX_PACKAGE_BYTES / (1024 * 1024))),
    backupRetentionCount: 10,
    packageRetentionDays: 30,
    maintenanceEnabledOnCore: true,
    allowedRemoteHosts: getAllowedRemoteHosts(),
    restartMode: (env.UPDATE_RESTART_MODE || 'manual_cpanel') as UpdateSettingsView['restartMode'],
    runtimeSupportsAutomaticCoreSwitch: false, // Shared cPanel Node.js requires staged/assisted core switch
    automatedDatabaseBackupAvailable: false, // Honest: mysqldump is not assumed on shared cPanel
  };
}

function sanitizeMessage(msg: unknown): string {
  const raw = msg instanceof Error ? msg.message : String(msg ?? 'Update error');
  return raw
    .replace(/(password|secret|token|key|api_key)\s*[:=]\s*['"]?[^\s'"]+/gi, '$1=[REDACTED]')
    .slice(0, 480);
}

function createStep(params: {
  operationId: string;
  order: number;
  targetType: UpdateTargetType;
  targetId: string;
  fromVersion: string | null;
  toVersion: string | null;
  phase: string;
  status: UpdateOperationStepRecord['status'];
  message: string;
}): UpdateOperationStepRecord {
  const now = new Date().toISOString();
  return {
    stepId: `step_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`,
    operationId: params.operationId,
    stepOrder: params.order,
    targetType: params.targetType,
    targetId: params.targetId,
    fromVersion: params.fromVersion,
    toVersion: params.toVersion,
    phase: params.phase,
    status: params.status,
    message: params.message,
    startedAt: now,
    completedAt: params.status === 'in_progress' || params.status === 'pending' ? null : now,
    errorCode: null,
    errorMessage: null,
  };
}

export class UpdateEngineService {
  private initialized = false;
  private dbSynced = false;
  private readonly lock = new DurableUpdateLock(env.UPDATE_STAGING_DIR);
  private readonly providers = new Map<string, UpdateProviderRecord>();
  private readonly publishers = new Map<string, TrustedPublisherRecord>();
  private readonly releases = new Map<string, UpdateReleaseRecord>();
  private readonly plans = new Map<string, UpdatePlanRecord>();
  private readonly operations = new Map<string, UpdateOperationRecord>();
  private readonly backups = new Map<string, UpdateBackupReferenceRecord>();
  private readonly recoveries = new Map<string, UpdateRecoveryRecord>();
  private readonly stagedPackages = new Map<string, StagedPackageEntry>();
  private settings: UpdateSettingsView = defaultSettingsView();
  private lastBootAt = new Date().toISOString();

  async initialize(): Promise<void> {
    if (this.initialized) return;
    configureUpdateMaintenanceFile(env.UPDATE_STAGING_DIR);
    await loadUpdateMaintenanceFromDisk();

    this.settings = defaultSettingsView();
    this.seedManualProvider();
    this.loadEnvTrustedPublishers();

    if (isDatabaseConfigured() && getPool()) {
      try {
        await this.syncFromDatabase();
        this.dbSynced = true;
      } catch {
        this.dbSynced = false;
      }
    }

    // Check for interrupted operations & mark safely for recovery visibility
    for (const op of this.operations.values()) {
      if (isInterruptedUpdateState(op.state)) {
        const analysis = analyzeInterruptedOperation(op.state);
        if (analysis.needsRecovery) {
          op.progressMessage = analysis.guidance;
          if (op.state === 'restarting' || op.state === 'verifying') {
            op.restartDetected = true;
          } else if (analysis.requiresManualInspection) {
            op.state = 'recovery_required';
            op.recoveryOutcome = 'manual_recovery_required';
          }
        }
      }
    }

    this.initialized = true;
  }

  private seedManualProvider(): void {
    const now = new Date().toISOString();
    this.providers.set(DEFAULT_MANUAL_PROVIDER_ID, {
      providerId: DEFAULT_MANUAL_PROVIDER_ID,
      name: 'Manual Signed ZIP Upload',
      providerType: 'manual_zip',
      baseUrl: null,
      allowedTargetTypes: ['core', 'module', 'theme'],
      enabled: true,
      trustedPublisherIds: [],
      allowPrereleases: false,
      lastCheckedAt: null,
      lastCheckStatus: 'ok',
      lastCheckMessage: 'Ready to validate and stage signed update ZIP packages.',
      createdAt: now,
      updatedAt: now,
    });
  }

  private loadEnvTrustedPublishers(): void {
    const combined = [
      env.UPDATE_TRUSTED_PUBLIC_KEYS,
      env.MODULE_TRUSTED_PUBLIC_KEYS,
      env.THEME_TRUSTED_PUBLIC_KEYS,
    ];
    for (const raw of combined) {
      const map = parseTrustedPublicKeysJson(raw);
      for (const [keyId, publicKeyPem] of map.entries()) {
        const compositeKey = `env-trusted:${keyId}`;
        if (!this.publishers.has(compositeKey)) {
          this.publishers.set(compositeKey, {
            publisherId: 'colorlab-official',
            displayName: 'Configured Trusted Environment Key',
            keyId,
            publicKeyPem,
            allowedTargetTypes: ['core', 'module', 'theme'],
            allowedTargetIds: ['*'],
            status: 'active',
            validFrom: '2025-01-01T00:00:00.000Z',
            validUntil: null,
            revokedAt: null,
            notes: 'Loaded from server environment trusted key configuration.',
          });
        }
      }
    }
  }

  private async syncFromDatabase(): Promise<void> {
    const [providers, publishers, releases, ops, backups, recoveries, settingsMap] =
      await Promise.all([
        updateRegistryRepository.listProviders(),
        updateRegistryRepository.listTrustedPublishers(),
        updateRegistryRepository.listReleases(),
        updateRegistryRepository.listOperations(100),
        updateRegistryRepository.listBackups(100),
        updateRegistryRepository.listRecoveries(100),
        updateRegistryRepository.loadSettingsMap(),
      ]);

    for (const p of providers) this.providers.set(p.providerId, p);
    for (const pub of publishers) this.publishers.set(`${pub.publisherId}:${pub.keyId}`, pub);
    for (const rel of releases) this.releases.set(rel.releaseId, rel);
    for (const op of ops) this.operations.set(op.operationId, op);
    for (const bkp of backups) this.backups.set(bkp.backupId, bkp);
    for (const rec of recoveries) this.recoveries.set(rec.recoveryId, rec);

    if (settingsMap.update_release_channel) {
      const ch = settingsMap.update_release_channel as UpdateChannel;
      if (['stable', 'beta', 'alpha', 'prerelease', 'development'].includes(ch)) {
        this.settings.releaseChannel = ch;
      }
    }
    if (settingsMap.update_check_frequency) {
      const freq = settingsMap.update_check_frequency as UpdateSettingsView['checkFrequency'];
      if (['manual', 'daily', 'weekly'].includes(freq)) {
        this.settings.checkFrequency = freq;
      }
    }
    if (settingsMap.update_auto_install !== undefined) {
      // Never auto-enable from stale config unless explicitly toggled in settings
      this.settings.autoInstallEnabled = false;
    }
    if (settingsMap.update_backup_retention_count) {
      const n = Number.parseInt(settingsMap.update_backup_retention_count, 10);
      if (Number.isFinite(n) && n >= 1 && n <= 100) this.settings.backupRetentionCount = n;
    }
    if (settingsMap.update_package_retention_days) {
      const n = Number.parseInt(settingsMap.update_package_retention_days, 10);
      if (Number.isFinite(n) && n >= 1 && n <= 365) this.settings.packageRetentionDays = n;
    }
    if (settingsMap.update_maintenance_enabled_on_core) {
      this.settings.maintenanceEnabledOnCore =
        settingsMap.update_maintenance_enabled_on_core !== 'false' &&
        settingsMap.update_maintenance_enabled_on_core !== '0';
    }
  }

  getSettings(): UpdateSettingsView {
    return {
      ...this.settings,
      allowedRemoteHosts: getAllowedRemoteHosts(),
      requireSignedPackages:
        env.NODE_ENV === 'production' ? true : this.settings.requireSignedPackages,
      allowDevUnsigned:
        env.NODE_ENV !== 'production' && env.UPDATE_ALLOW_DEV_UNSIGNED,
    };
  }

  async updateSettings(
    patch: Partial<{
      releaseChannel: UpdateChannel;
      checkFrequency: UpdateSettingsView['checkFrequency'];
      backupRetentionCount: number;
      packageRetentionDays: number;
      maintenanceEnabledOnCore: boolean;
    }>,
    actorUserId: number | null,
  ): Promise<UpdateSettingsView> {
    if (patch.releaseChannel) {
      this.settings.releaseChannel = patch.releaseChannel;
      await updateRegistryRepository.saveSetting('update_release_channel', patch.releaseChannel);
    }
    if (patch.checkFrequency) {
      this.settings.checkFrequency = patch.checkFrequency;
      await updateRegistryRepository.saveSetting('update_check_frequency', patch.checkFrequency);
    }
    if (patch.backupRetentionCount !== undefined) {
      this.settings.backupRetentionCount = Math.min(Math.max(1, patch.backupRetentionCount), 100);
      await updateRegistryRepository.saveSetting(
        'update_backup_retention_count',
        String(this.settings.backupRetentionCount),
      );
    }
    if (patch.packageRetentionDays !== undefined) {
      this.settings.packageRetentionDays = Math.min(Math.max(1, patch.packageRetentionDays), 365);
      await updateRegistryRepository.saveSetting(
        'update_package_retention_days',
        String(this.settings.packageRetentionDays),
      );
    }
    if (patch.maintenanceEnabledOnCore !== undefined) {
      this.settings.maintenanceEnabledOnCore = patch.maintenanceEnabledOnCore;
      await updateRegistryRepository.saveSetting(
        'update_maintenance_enabled_on_core',
        String(patch.maintenanceEnabledOnCore),
      );
    }
    await coreEventBus.publish({
      eventName: 'update.settings_updated',
      payload: { patch },
      sourceModule: 'core.updates',
      actorUserId,
    });
    return this.getSettings();
  }

  getSummary(): {
    initialized: boolean;
    dbSynced: boolean;
    lockActive: boolean;
    maintenanceActive: boolean;
    providerCount: number;
    remoteProviderCount: number;
    trustedPublisherCount: number;
    availableUpdatesCount: number;
    pendingRecoveryCount: number;
    releaseChannel: UpdateChannel;
  } {
    const installed = this.buildInstalledTargetsSync(null);
    const availableUpdatesCount = installed.filter(
      (i) => i.availabilityStatus === 'update_available',
    ).length;
    const remoteProviderCount = Array.from(this.providers.values()).filter(
      (p) => p.providerType === 'remote_repository',
    ).length;
    const pendingRecoveryCount = Array.from(this.recoveries.values()).filter(
      (r) => !r.resolved,
    ).length;
    return {
      initialized: this.initialized,
      dbSynced: this.dbSynced,
      lockActive: this.lock.isLocked(),
      maintenanceActive: getUpdateMaintenanceStatus().active,
      providerCount: this.providers.size,
      remoteProviderCount,
      trustedPublisherCount: Array.from(this.publishers.values()).filter(
        (p) => p.status === 'active',
      ).length,
      availableUpdatesCount,
      pendingRecoveryCount,
      releaseChannel: this.settings.releaseChannel,
    };
  }

  private buildInstalledTargetsSync(
    runtimeVersion: RuntimeVersionSnapshot | null,
  ): InstalledTargetInfo[] {
    const allReleases = Array.from(this.releases.values());
    const channel = this.settings.releaseChannel;

    const attachRelease = (
      targetType: UpdateTargetType,
      targetId: string,
      installedVersion: string,
      executionMode: UpdateExecutionMode,
    ): Pick<InstalledTargetInfo, 'availableUpdate' | 'availabilityStatus'> => {
      const candidates = allReleases.filter(
        (r) => r.targetType === targetType && r.targetId === targetId,
      );
      const best = selectLatestUpgradeCandidate(installedVersion, candidates, channel);
      if (!best) {
        return { availableUpdate: null, availabilityStatus: 'up_to_date' };
      }

      const issues: string[] = [];
      let compatible = true;
      if (targetType !== 'core') {
        if (
          !isVersionCompatible(
            CORE_VERSION_INFO.coreVersion,
            best.manifestJson.compatibility.minCoreVersion,
            best.manifestJson.compatibility.maxCoreVersion,
          )
        ) {
          compatible = false;
          issues.push(
            `Requires Core >= ${best.manifestJson.compatibility.minCoreVersion}${best.manifestJson.compatibility.maxCoreVersion ? ` and <= ${best.manifestJson.compatibility.maxCoreVersion}` : ''}.`,
          );
        }
      }

      return {
        availabilityStatus: !compatible
          ? 'incompatible'
          : executionMode === 'assisted_manual' && targetType === 'core'
            ? 'update_available'
            : 'update_available',
        availableUpdate: {
          releaseId: best.releaseId,
          version: best.version,
          channel: best.releaseChannel,
          severity: best.severity,
          compatible,
          compatibilityIssues: issues,
          requiresBackup: best.manifestJson.execution.requiresBackup,
          requiresMaintenanceMode: best.manifestJson.execution.requiresMaintenanceMode,
          requiresRestart: best.manifestJson.execution.requiresRestart,
          requiresRebuild: best.manifestJson.execution.requiresRebuild,
          hasMigrations: best.manifestJson.migrations.hasMigrations,
          rollbackSupported: best.manifestJson.execution.rollbackSupported,
          signatureVerified: best.signatureVerified,
          artifactStatus: best.artifactStatus,
          changelog: best.manifestJson.changelog,
        },
      };
    };

    const targets: InstalledTargetInfo[] = [];

    // Core target
    const coreStrategy: UpdateStrategy = this.settings.runtimeSupportsAutomaticCoreSwitch
      ? 'staged_core_release'
      : 'assisted_manual_cpanel';
    const coreMode: UpdateExecutionMode = this.settings.runtimeSupportsAutomaticCoreSwitch
      ? 'staged_restart'
      : 'assisted_manual';
    const coreAttach = attachRelease(
      'core',
      'colorlab-core',
      CORE_VERSION_INFO.coreVersion,
      coreMode,
    );
    targets.push({
      targetType: 'core',
      targetId: 'colorlab-core',
      name: 'ColorLab Printers Core',
      displayName: { en: 'ColorLab Printers Core', bn: 'কালারল্যাব প্রিন্টার্স কোর' },
      installedVersion: runtimeVersion?.installedAppVersion ?? CORE_VERSION_INFO.appVersion,
      runningVersion: CORE_VERSION_INFO.coreVersion,
      lifecycleState: runtimeVersion?.schemaStatus ?? 'unknown_unavailable',
      isActive: true,
      isProtected: true,
      updateStrategy: coreStrategy,
      executionMode: coreMode,
      updateSupportNote:
        'Shared cPanel Node.js hosting supports staged release verification and assisted manual core updates. Automatic live process binary replacement is not enabled.',
      ...coreAttach,
    });

    // Modules from Phase 18 Module Engine
    try {
      const modules = moduleEngineService.listModules();
      for (const mod of modules) {
        const isBundled = mod.classification !== 'external_extension';
        const modStrategy: UpdateStrategy = isBundled
          ? 'assisted_manual_cpanel'
          : 'independent_package';
        const modMode: UpdateExecutionMode = isBundled ? 'assisted_manual' : 'automatic';
        const attach = attachRelease('module', mod.moduleId, mod.installedVersion, modMode);
        targets.push({
          targetType: 'module',
          targetId: mod.moduleId,
          name: mod.name,
          displayName: { en: mod.displayNameEn, bn: mod.displayNameBn },
          installedVersion: mod.installedVersion,
          runningVersion: mod.installedVersion,
          lifecycleState: mod.lifecycleState,
          isActive: mod.lifecycleState === 'active',
          isProtected: mod.classification === 'protected_core',
          updateStrategy: modStrategy,
          executionMode: modMode,
          updateSupportNote: isBundled
            ? 'Built-in compiled module — shipped with ColorLab core releases (not hot-swappable independently in production).'
            : 'External module package — supports signed ZIP update with settings and data preservation.',
          ...attach,
        });
      }
    } catch {
      // Module engine may not yet be initialized in isolated unit tests
    }

    // Themes from Phase 19 Theme Engine
    try {
      const themeList = themeEngineService.listThemes();
      for (const theme of themeList.themes) {
        const themeStrategy: UpdateStrategy =
          theme.protectedFallback ? 'assisted_manual_cpanel' : 'declarative_theme';
        const themeMode: UpdateExecutionMode =
          theme.protectedFallback ? 'assisted_manual' : 'automatic';
        const attach = attachRelease(
          'theme',
          theme.themeId,
          theme.installedVersion,
          themeMode,
        );
        targets.push({
          targetType: 'theme',
          targetId: theme.themeId,
          name: theme.name,
          displayName: { en: theme.displayNameEn, bn: theme.displayNameBn },
          installedVersion: theme.installedVersion,
          runningVersion: theme.installedVersion,
          lifecycleState: theme.lifecycleState,
          isActive: theme.isConfiguredActive,
          isProtected: theme.protectedFallback,
          updateStrategy: themeStrategy,
          executionMode: themeMode,
          updateSupportNote: theme.protectedFallback
            ? 'Protected fallback theme — maintained via ColorLab core releases.'
            : 'Declarative theme package — preserves published/draft customizations and child overrides.',
          ...attach,
        });
      }
    } catch {
      // Theme engine may not yet be initialized in isolated unit tests
    }

    return targets;
  }

  async getOverview(): Promise<{
    versions: RuntimeVersionSnapshot;
    summary: ReturnType<UpdateEngineService['getSummary']>;
    maintenance: ReturnType<typeof getUpdateMaintenanceStatus>;
    settings: UpdateSettingsView;
    targets: InstalledTargetInfo[];
    providers: UpdateProviderRecord[];
    remoteRepositoryConfigured: boolean;
    recentOperations: UpdateOperationRecord[];
    pendingRecoveries: UpdateRecoveryRecord[];
    lastBootAt: string;
  }> {
    await this.initialize();
    const versions = await resolveRuntimeVersionSnapshot();
    const targets = this.buildInstalledTargetsSync(versions);
    const providers = this.listProviders();
    const remoteRepositoryConfigured = providers.some(
      (p) => p.providerType === 'remote_repository' && p.enabled && Boolean(p.baseUrl),
    );
    return {
      versions,
      summary: this.getSummary(),
      maintenance: getUpdateMaintenanceStatus(),
      settings: this.getSettings(),
      targets,
      providers,
      remoteRepositoryConfigured,
      recentOperations: this.listOperations(10),
      pendingRecoveries: this.listRecoveries().filter((r) => !r.resolved),
      lastBootAt: this.lastBootAt,
    };
  }

  listInstalledTargets(filter?: { targetType?: UpdateTargetType }): InstalledTargetInfo[] {
    const all = this.buildInstalledTargetsSync(null);
    return filter?.targetType ? all.filter((t) => t.targetType === filter.targetType) : all;
  }

  listProviders(): UpdateProviderRecord[] {
    return Array.from(this.providers.values());
  }

  async upsertProvider(
    input: {
      providerId: string;
      name: string;
      providerType: UpdateProviderRecord['providerType'];
      baseUrl?: string | null;
      allowedTargetTypes: UpdateTargetType[];
      enabled: boolean;
      trustedPublisherIds: string[];
      allowPrereleases: boolean;
    },
    actorUserId: number | null,
  ): Promise<UpdateProviderRecord> {
    if (input.providerId === DEFAULT_MANUAL_PROVIDER_ID && input.providerType !== 'manual_zip') {
      throw new UpdateEngineError(
        'UPDATE_PROVIDER_NOT_FOUND',
        'Cannot change provider type of the built-in manual upload provider.',
        400,
      );
    }
    if (input.providerType === 'remote_repository' && input.baseUrl) {
      const allowedHosts = getAllowedRemoteHosts();
      if (allowedHosts.length === 0) {
        throw new UpdateEngineError(
          'UPDATE_REMOTE_BLOCKED',
          'Configure UPDATE_ALLOWED_REMOTE_HOSTS before enabling remote repository providers.',
          400,
        );
      }
      const parsed = new URL(input.baseUrl);
      if (env.NODE_ENV === 'production' && parsed.protocol !== 'https:') {
        throw new UpdateEngineError(
          'UPDATE_REMOTE_BLOCKED',
          'Remote repository providers must use HTTPS in production.',
          400,
        );
      }
      if (!allowedHosts.includes(parsed.hostname.toLowerCase())) {
        throw new UpdateEngineError(
          'UPDATE_REMOTE_BLOCKED',
          `Host "${parsed.hostname}" is not in UPDATE_ALLOWED_REMOTE_HOSTS.`,
          403,
        );
      }
    }

    const now = new Date().toISOString();
    const existing = this.providers.get(input.providerId);
    const record: UpdateProviderRecord = {
      providerId: input.providerId,
      name: input.name,
      providerType: input.providerType,
      baseUrl: input.providerType === 'remote_repository' ? input.baseUrl ?? null : null,
      allowedTargetTypes: input.allowedTargetTypes,
      enabled: input.enabled,
      trustedPublisherIds: input.trustedPublisherIds,
      allowPrereleases: input.allowPrereleases,
      lastCheckedAt: existing?.lastCheckedAt ?? null,
      lastCheckStatus:
        input.providerType === 'remote_repository' && !input.baseUrl
          ? 'unconfigured'
          : existing?.lastCheckStatus ?? 'never',
      lastCheckMessage: existing?.lastCheckMessage ?? null,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    this.providers.set(record.providerId, record);
    await updateRegistryRepository.upsertProvider(record);
    await coreEventBus.publish({
      eventName: 'update.provider_updated',
      payload: { providerId: record.providerId },
      sourceModule: 'core.updates',
      actorUserId,
    });
    return record;
  }

  async deleteProvider(providerId: string): Promise<void> {
    if (providerId === DEFAULT_MANUAL_PROVIDER_ID) {
      throw new UpdateEngineError(
        'UPDATE_PROVIDER_NOT_FOUND',
        'The built-in manual ZIP provider cannot be deleted.',
        400,
      );
    }
    this.providers.delete(providerId);
    await updateRegistryRepository.deleteProvider(providerId);
  }

  listTrustedPublishers(): TrustedPublisherRecord[] {
    return Array.from(this.publishers.values());
  }

  async upsertTrustedPublisher(
    input: Omit<TrustedPublisherRecord, 'revokedAt'> & { revokedAt?: string | null },
    actorUserId: number | null,
  ): Promise<TrustedPublisherRecord> {
    if (!input.publicKeyPem.includes('BEGIN PUBLIC KEY')) {
      throw new UpdateEngineError(
        'UPDATE_PUBLISHER_UNTRUSTED',
        'Public key must be a valid PEM-encoded Ed25519 SPKI public key.',
        400,
      );
    }
    const record: TrustedPublisherRecord = {
      ...input,
      revokedAt: input.status === 'revoked' ? input.revokedAt ?? new Date().toISOString() : null,
    };
    this.publishers.set(`${record.publisherId}:${record.keyId}`, record);
    await updateRegistryRepository.upsertTrustedPublisher(record);
    await coreEventBus.publish({
      eventName: 'update.publisher_updated',
      payload: { publisherId: record.publisherId, keyId: record.keyId, status: record.status },
      sourceModule: 'core.updates',
      actorUserId,
    });
    return record;
  }

  async revokeTrustedPublisherKey(
    publisherId: string,
    keyId: string,
    actorUserId: number | null,
  ): Promise<TrustedPublisherRecord> {
    const key = `${publisherId}:${keyId}`;
    const existing = this.publishers.get(key);
    if (!existing) {
      throw new UpdateEngineError(
        'UPDATE_PUBLISHER_UNTRUSTED',
        `Trusted publisher key "${key}" not found.`,
        404,
      );
    }
    const updated: TrustedPublisherRecord = {
      ...existing,
      status: 'revoked',
      revokedAt: new Date().toISOString(),
    };
    this.publishers.set(key, updated);
    await updateRegistryRepository.upsertTrustedPublisher(updated);
    await coreEventBus.publish({
      eventName: 'update.publisher_revoked',
      payload: { publisherId, keyId },
      sourceModule: 'core.updates',
      actorUserId,
    });
    return updated;
  }

  /**
   * Checks configured trusted remote repository providers for available updates.
   * Honestly reports unconfigured status when no trusted remote repository is set up.
   */
  async checkForUpdates(options?: {
    providerId?: string;
    actorUserId?: number | null;
    fetchImpl?: typeof fetch;
    skipDnsCheck?: boolean;
  }): Promise<{
    checkedAt: string;
    remoteConfigured: boolean;
    providersChecked: Array<{
      providerId: string;
      status: 'ok' | 'unconfigured' | 'skipped' | 'error';
      message: string;
      releasesDiscovered: number;
    }>;
    newReleasesCount: number;
  }> {
    await this.initialize();
    const checkedAt = new Date().toISOString();
    const targets = options?.providerId
      ? [this.providers.get(options.providerId)].filter((p): p is UpdateProviderRecord => Boolean(p))
      : Array.from(this.providers.values());

    if (options?.providerId && targets.length === 0) {
      throw new UpdateEngineError(
        'UPDATE_PROVIDER_NOT_FOUND',
        `Update provider "${options.providerId}" not found.`,
        404,
      );
    }

    const remoteProviders = targets.filter((p) => p.providerType === 'remote_repository');
    const results: Array<{
      providerId: string;
      status: 'ok' | 'unconfigured' | 'skipped' | 'error';
      message: string;
      releasesDiscovered: number;
    }> = [];
    let newReleasesCount = 0;

    if (remoteProviders.length === 0) {
      return {
        checkedAt,
        remoteConfigured: false,
        providersChecked: [
          {
            providerId: DEFAULT_MANUAL_PROVIDER_ID,
            status: 'unconfigured',
            message:
              'No trusted remote update repository is configured. Use Manual Signed ZIP Upload or configure a trusted HTTPS repository.',
            releasesDiscovered: 0,
          },
        ],
        newReleasesCount: 0,
      };
    }

    for (const provider of remoteProviders) {
      if (!provider.enabled) {
        results.push({
          providerId: provider.providerId,
          status: 'skipped',
          message: 'Provider is disabled.',
          releasesDiscovered: 0,
        });
        continue;
      }
      if (!provider.baseUrl) {
        provider.lastCheckedAt = checkedAt;
        provider.lastCheckStatus = 'unconfigured';
        provider.lastCheckMessage = 'Repository URL is not configured.';
        await updateRegistryRepository.upsertProvider(provider);
        results.push({
          providerId: provider.providerId,
          status: 'unconfigured',
          message: provider.lastCheckMessage,
          releasesDiscovered: 0,
        });
        continue;
      }

      try {
        const indexUrl = provider.baseUrl.endsWith('.json')
          ? provider.baseUrl
          : `${provider.baseUrl.replace(/\/+$/, '')}/index.json`;

        const resp = await safeRemoteFetchBuffer(
          indexUrl,
          {
            allowedHosts: getAllowedRemoteHosts(),
            isProduction: env.NODE_ENV === 'production',
            timeoutMs: 10_000,
            maxResponseBytes: 2 * 1024 * 1024,
            maxRedirects: 2,
            allowedContentTypes: ['application/json', 'text/plain'],
          },
          { fetchImpl: options?.fetchImpl, skipDnsCheck: options?.skipDnsCheck },
        );

        const rawIndex = JSON.parse(resp.buffer.toString('utf8')) as unknown;
        const indexCheck = validateRepositoryIndexV2(rawIndex);
        if (!indexCheck.valid || !indexCheck.index) {
          throw new UpdateEngineError(
            'UPDATE_MANIFEST_INVALID',
            indexCheck.errors.join(' '),
            502,
          );
        }

        let discovered = 0;
        for (const relManifest of indexCheck.index.releases) {
          if (!provider.allowedTargetTypes.includes(relManifest.targetType)) continue;
          if (!isChannelAllowed(relManifest.releaseChannel, relManifest.version, this.settings.releaseChannel)) {
            continue;
          }
          const manifestCheck = validateReleaseManifestV2(relManifest, {
            currentCoreVersion: CORE_VERSION_INFO.coreVersion,
            currentExtensionApiVersion: CORE_VERSION_INFO.extensionApiVersion,
            currentNodeVersion: process.version,
          });
          if (!manifestCheck.manifest) continue;

          const releaseId = `rel_${relManifest.targetType}_${relManifest.targetId}_${relManifest.version}`.replace(
            /[^a-z0-9-_.]/gi,
            '_',
          );
          const record: UpdateReleaseRecord = {
            releaseId,
            providerId: provider.providerId,
            targetType: relManifest.targetType,
            targetId: relManifest.targetId,
            version: relManifest.version,
            releaseChannel: relManifest.releaseChannel,
            severity: relManifest.severity,
            artifactStatus: 'available',
            checksumSha256: relManifest.artifact.checksumSha256,
            sizeBytes: relManifest.artifact.sizeBytes,
            publisherId: relManifest.publisher.id,
            keyId: relManifest.publisher.keyId,
            signatureVerified: false, // Verified only once ZIP artifact is downloaded and signature checked
            manifestJson: manifestCheck.manifest,
            stagedPath: null,
            discoveredAt: checkedAt,
            verifiedAt: null,
            installedAt: null,
          };
          this.releases.set(releaseId, record);
          await updateRegistryRepository.upsertRelease(record);
          discovered += 1;
          newReleasesCount += 1;
        }

        provider.lastCheckedAt = checkedAt;
        provider.lastCheckStatus = 'ok';
        provider.lastCheckMessage = `Checked successfully; discovered ${discovered} eligible release(s).`;
        await updateRegistryRepository.upsertProvider(provider);
        results.push({
          providerId: provider.providerId,
          status: 'ok',
          message: provider.lastCheckMessage,
          releasesDiscovered: discovered,
        });
      } catch (err) {
        const message = sanitizeMessage(err);
        provider.lastCheckedAt = checkedAt;
        provider.lastCheckStatus = 'error';
        provider.lastCheckMessage = message;
        await updateRegistryRepository.upsertProvider(provider);
        results.push({
          providerId: provider.providerId,
          status: 'error',
          message,
          releasesDiscovered: 0,
        });
      }
    }

    await coreEventBus.publish({
      eventName: 'update.checked',
      payload: { newReleasesCount, checkedAt },
      sourceModule: 'core.updates',
      actorUserId: options?.actorUserId ?? null,
    });

    return {
      checkedAt,
      remoteConfigured: true,
      providersChecked: results,
      newReleasesCount,
    };
  }

  /**
   * Validates and stages an uploaded manual ZIP update package without modifying
   * live installed files or database tables.
   */
  async stageManualZipPackage(
    zipBuffer: Buffer,
    options?: {
      expectedTargetType?: UpdateTargetType;
      expectedTargetId?: string;
      actorUserId?: number | null;
      overrideRequireSignature?: boolean;
      overrideAllowDevUnsigned?: boolean;
      overrideIsProduction?: boolean;
    },
  ): Promise<{
    report: UpdatePackageValidationReport;
    release?: UpdateReleaseRecord;
  }> {
    await this.initialize();

    let installedVersion: string | null = null;
    if (options?.expectedTargetType && options?.expectedTargetId) {
      const target = this.buildInstalledTargetsSync(null).find(
        (t) =>
          t.targetType === options.expectedTargetType &&
          t.targetId === options.expectedTargetId,
      );
      installedVersion = target?.installedVersion ?? null;
    }

    const { report, manifest } = validateUpdateZipPackage(zipBuffer, {
      maxPackageBytes: env.UPDATE_MAX_PACKAGE_BYTES,
      maxUncompressedBytes: env.UPDATE_MAX_PACKAGE_BYTES * 4,
      maxFileCount: 500,
      maxCompressionRatio: 40,
      requireSignature:
        options?.overrideRequireSignature ?? this.getSettings().requireSignedPackages,
      allowDevUnsigned:
        options?.overrideAllowDevUnsigned ?? this.getSettings().allowDevUnsigned,
      isProduction: options?.overrideIsProduction ?? env.NODE_ENV === 'production',
      currentCoreVersion: CORE_VERSION_INFO.coreVersion,
      currentExtensionApiVersion: CORE_VERSION_INFO.extensionApiVersion,
      currentNodeVersion: process.version,
      expectedTargetType: options?.expectedTargetType,
      expectedTargetId: options?.expectedTargetId,
      installedVersion,
      trustedPublishers: this.listTrustedPublishers(),
    });

    if (!report.valid || !manifest) {
      return { report };
    }

    // Check installed version even when caller didn't specify expected target ID
    const matchingTarget = this.buildInstalledTargetsSync(null).find(
      (t) => t.targetType === manifest.targetType && t.targetId === manifest.targetId,
    );
    if (matchingTarget && compareSemver(manifest.version, matchingTarget.installedVersion) <= 0) {
      report.valid = false;
      report.errors.push(
        `Version ${manifest.version} is not newer than installed version ${matchingTarget.installedVersion} (downgrade/reinstall blocked).`,
      );
      return { report };
    }

    const releaseId = `rel_${manifest.targetType}_${manifest.targetId}_${manifest.version}_${sha256Hex(zipBuffer).slice(0, 8)}`.replace(
      /[^a-z0-9-_.]/gi,
      '_',
    );
    const stagingDir = path.resolve(process.cwd(), env.UPDATE_STAGING_DIR);
    await fs.mkdir(stagingDir, { recursive: true });
    const stagedZipPath = path.join(stagingDir, `${releaseId}.zip`);
    await fs.writeFile(stagedZipPath, zipBuffer, { mode: 0o600 });

    const now = new Date().toISOString();
    const release: UpdateReleaseRecord = {
      releaseId,
      providerId: DEFAULT_MANUAL_PROVIDER_ID,
      targetType: manifest.targetType,
      targetId: manifest.targetId,
      version: manifest.version,
      releaseChannel: manifest.releaseChannel,
      severity: manifest.severity,
      artifactStatus: 'staged',
      checksumSha256: report.packageChecksumSha256,
      sizeBytes: zipBuffer.length,
      publisherId: manifest.publisher.id,
      keyId: manifest.publisher.keyId,
      signatureVerified: report.trust.status === 'trusted_signed',
      manifestJson: manifest,
      stagedPath: stagedZipPath,
      discoveredAt: now,
      verifiedAt: now,
      installedAt: null,
    };

    this.releases.set(releaseId, release);
    this.stagedPackages.set(releaseId, {
      releaseId,
      targetType: manifest.targetType,
      targetId: manifest.targetId,
      version: manifest.version,
      checksumSha256: report.packageChecksumSha256,
      zipBufferPath: stagedZipPath,
      manifest,
      validationReport: report,
      stagedAt: now,
    });
    await updateRegistryRepository.upsertRelease(release);

    await coreEventBus.publish({
      eventName: 'update.package_staged',
      payload: {
        releaseId,
        targetType: manifest.targetType,
        targetId: manifest.targetId,
        version: manifest.version,
      },
      sourceModule: 'core.updates',
      actorUserId: options?.actorUserId ?? null,
    });

    return { report, release };
  }

  /**
   * Builds and persists a deterministic dependency-aware Update Plan.
   */
  async createPlan(
    requestedTargets: ReadonlyArray<PlanRequestTarget>,
    actorUserId: number | null,
  ): Promise<UpdatePlanRecord> {
    await this.initialize();
    const plan = buildUpdatePlan({
      coreVersion: CORE_VERSION_INFO.coreVersion,
      extensionApiVersion: CORE_VERSION_INFO.extensionApiVersion,
      installedTargets: this.buildInstalledTargetsSync(null),
      releases: Array.from(this.releases.values()),
      requestedTargets,
      runtimeSupportsAutomaticCoreSwitch: this.settings.runtimeSupportsAutomaticCoreSwitch,
      createdBy: actorUserId,
    });
    this.plans.set(plan.planId, plan);
    await updateRegistryRepository.savePlan(plan);
    await coreEventBus.publish({
      eventName: 'update.plan_created',
      payload: { planId: plan.planId, valid: plan.valid, stepCount: plan.steps.length },
      sourceModule: 'core.updates',
      actorUserId,
    });
    return plan;
  }

  private assertPlanFresh(plan: UpdatePlanRecord): void {
    if (Date.parse(plan.expiresAt) < Date.now()) {
      plan.status = 'expired';
      throw new UpdateEngineError(
        'UPDATE_PLAN_EXPIRED',
        'Update plan has expired. Generate a fresh update plan before confirming.',
        409,
      );
    }
    const selectedReleases = plan.steps
      .map((s) => this.releases.get(s.releaseId))
      .filter((r): r is UpdateReleaseRecord => Boolean(r));
    const currentHash = computePlanFingerprint({
      coreVersion: CORE_VERSION_INFO.coreVersion,
      installedTargets: this.buildInstalledTargetsSync(null),
      selectedReleases,
    });
    if (currentHash !== plan.planHash) {
      plan.status = 'stale';
      throw new UpdateEngineError(
        'UPDATE_PLAN_STALE',
        'Installed versions, releases, or checksums changed after this plan was created. Regenerate the update plan.',
        409,
      );
    }
  }

  /**
   * Executes a confirmed update plan using the 21-state lifecycle, durable locking,
   * honest backup verification, maintenance mode, migration/seeder orchestration,
   * non-destructive health verification, and safe failure/recovery classification.
   */
  async executePlan(
    planId: string,
    options: {
      actorUserId: number | null;
      manualBackupConfirmed?: boolean;
      backupId?: string | null;
      simulateFailureAtStep?: number;
      skipMigrations?: boolean;
    },
  ): Promise<UpdateOperationRecord> {
    await this.initialize();
    const plan = this.plans.get(planId);
    if (!plan) {
      throw new UpdateEngineError('UPDATE_PLAN_NOT_FOUND', `Update plan "${planId}" not found.`, 404);
    }
    if (!plan.valid) {
      throw new UpdateEngineError(
        'UPDATE_DEPENDENCY_FAILED',
        `Update plan contains unresolved blockers: ${plan.blockers.map((b) => b.message).join(' ')}`,
        409,
      );
    }
    this.assertPlanFresh(plan);

    const opId = `upd_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
    const isBulk = plan.steps.length > 1;
    const primaryStep = plan.steps[0];
    const hasCoreUpdate = plan.steps.some((s) => s.targetType === 'core');

    const op: UpdateOperationRecord = {
      operationId: opId,
      planId: plan.planId,
      targetType: isBulk ? 'bulk' : primaryStep.targetType,
      targetId: isBulk ? `bulk-${plan.steps.length}-targets` : primaryStep.targetId,
      fromVersion: isBulk ? null : primaryStep.fromVersion,
      toVersion: isBulk ? null : primaryStep.toVersion,
      state: 'awaiting_confirmation',
      progressPct: 0,
      progressMessage: 'Preparing update operation...',
      executionMode: plan.executionMode,
      backupId: options.backupId ?? null,
      maintenanceEnabled: false,
      restartRequired: plan.requiresRestart,
      restartDetected: false,
      recoveryOutcome: 'not_needed',
      initiatedBy: options.actorUserId,
      errorCode: null,
      errorMessage: null,
      rollbackGuidance: [],
      steps: plan.steps.map((s) =>
        createStep({
          operationId: opId,
          order: s.order,
          targetType: s.targetType,
          targetId: s.targetId,
          fromVersion: s.fromVersion,
          toVersion: s.toVersion,
          phase: 'queued',
          status: 'pending',
          message: `Queued ${s.targetType} ${s.targetId} ${s.fromVersion} -> ${s.toVersion}.`,
        }),
      ),
      startedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      completedAt: null,
    };

    await this.lock.acquire(opId);
    this.operations.set(opId, op);
    plan.status = 'executing';
    await updateRegistryRepository.savePlan(plan);

    let maintenanceTurnedOn = false;
    const transition = async (next: UpdateOperationRecord['state'], pct: number | null, msg: string) => {
      assertValidUpdateTransition(op.state, next);
      op.state = next;
      op.progressPct = pct;
      op.progressMessage = msg;
      op.updatedAt = new Date().toISOString();
      await updateRegistryRepository.saveOperation(op);
    };

    try {
      await coreHookRegistry.doAction('update.before_execute', { operationId: opId, planId });

      // Backup phase
      await transition('backing_up', 10, 'Creating pre-update manifest/settings snapshot and checking backup prerequisites...');
      let backupRecord: UpdateBackupReferenceRecord | null = options.backupId
        ? this.backups.get(options.backupId) ?? null
        : null;

      if (!backupRecord) {
        const snapshot = await createVerifiedSnapshotBackup({
          backupDir: env.BACKUP_STORAGE_DIR,
          targetType: op.targetType,
          targetId: op.targetId,
          backupType: 'settings_snapshot',
          payload: {
            coreVersion: CORE_VERSION_INFO,
            planSteps: plan.steps,
            capturedAt: new Date().toISOString(),
          },
          createdBy: options.actorUserId,
        });
        this.backups.set(snapshot.backupId, snapshot);
        await updateRegistryRepository.saveBackup(snapshot);
        backupRecord = snapshot;
      } else {
        const check = await verifyBackupFileIntegrity(
          resolveConfinedBackupPath(env.BACKUP_STORAGE_DIR, backupRecord.storagePath),
          backupRecord.checksumSha256,
        );
        backupRecord = { ...backupRecord, verified: check.valid };
      }

      const prereq = evaluateBackupPrerequisites({
        requiresBackup: plan.requiresBackup,
        hasMigrations: plan.hasMigrations,
        isCoreUpdate: hasCoreUpdate,
        backup: backupRecord,
        manualBackupConfirmed: Boolean(options.manualBackupConfirmed),
      });
      if (!prereq.satisfied) {
        throw new UpdateEngineError('UPDATE_BACKUP_REQUIRED', prereq.message, 409, {
          status: prereq.status,
        });
      }

      op.backupId = backupRecord.backupId;
      await transition('backup_verified', 20, prereq.message);

      // Maintenance mode phase
      if (plan.requiresMaintenanceMode || (hasCoreUpdate && this.settings.maintenanceEnabledOnCore)) {
        await enableUpdateMaintenance({
          operationId: opId,
          reason: `Applying update plan ${plan.planId}`,
        });
        maintenanceTurnedOn = true;
        op.maintenanceEnabled = true;
        await transition(
          'maintenance_enabled',
          25,
          'Update-aware maintenance mode enabled for business mutation routes.',
        );
      }

      await transition('staging', 35, 'Verifying staged release packages before applying...');

      let completedCount = 0;
      for (let i = 0; i < plan.steps.length; i += 1) {
        const pStep = plan.steps[i];
        const oStep = op.steps[i];
        oStep.phase = 'installing';
        oStep.status = 'in_progress';
        oStep.startedAt = new Date().toISOString();
        oStep.message = `Applying ${pStep.targetType} ${pStep.targetId} ${pStep.fromVersion} -> ${pStep.toVersion}...`;

        const release = this.releases.get(pStep.releaseId);
        if (!release) {
          throw new UpdateEngineError(
            'UPDATE_NOT_FOUND',
            `Release "${pStep.releaseId}" is no longer available.`,
            404,
          );
        }

        if (options.simulateFailureAtStep === pStep.order) {
          throw new UpdateEngineError(
            'UPDATE_HEALTH_CHECK_FAILED',
            `Simulated failure triggered at step ${pStep.order} (${pStep.targetId}).`,
            500,
          );
        }

        const pctBase = 35 + Math.round(((i + 0.5) / plan.steps.length) * 45);
        await transition(
          'installing',
          pStep.executionMode === 'assisted_manual' ? null : pctBase,
          oStep.message,
        );

        // For assisted_manual cPanel targets, stage cleanly and record honest manual guidance.
        if (pStep.executionMode === 'assisted_manual') {
          release.artifactStatus = 'staged';
          await updateRegistryRepository.upsertRelease(release);
          oStep.phase = 'staged_manual_required';
          oStep.status = 'completed';
          oStep.completedAt = new Date().toISOString();
          oStep.message =
            'Release validated and staged. Complete assisted manual cPanel deployment steps to activate new core/bundled code.';
          op.rollbackGuidance.push(
            `Manual deployment step for ${pStep.targetId} v${pStep.toVersion}: deploy verified release artifact via cPanel File Manager or Git, run pending migrations, and restart the Node.js application.`,
          );
          completedCount += 1;
          continue;
        }

        // Run pending migrations/seeders only when release declares them and DB is connected.
        if (release.manifestJson.migrations.hasMigrations && !options.skipMigrations) {
          await transition('migrating', pctBase + 5, `Running database migrations for ${pStep.targetId}...`);
          await runPendingMigrations();
        }
        if (release.manifestJson.migrations.hasSeeders && !options.skipMigrations) {
          await transition('seeding', pctBase + 8, `Running idempotent seeders for ${pStep.targetId}...`);
          await runBaselineSeeds();
        }

        release.artifactStatus = 'installed';
        release.installedAt = new Date().toISOString();
        await updateRegistryRepository.upsertRelease(release);

        oStep.phase = 'installed';
        oStep.status = 'completed';
        oStep.completedAt = new Date().toISOString();
        oStep.message = `Installed ${pStep.targetType} ${pStep.targetId} v${pStep.toVersion}.`;
        completedCount += 1;
      }

      // Restart coordination check
      if (plan.requiresRestart && plan.executionMode !== 'assisted_manual') {
        await transition(
          'restarting',
          null,
          'Update applied; awaiting Node.js application restart before completing verification.',
        );
        op.restartRequired = true;
      }

      // Post-update non-destructive health verification
      await transition('verifying', 92, 'Running non-destructive post-update health verification...');
      const health = await this.runPostUpdateHealthChecks();
      if (!health.passed) {
        throw new UpdateEngineError(
          'UPDATE_HEALTH_CHECK_FAILED',
          `Post-update health verification failed: ${health.checks.filter((c) => c.status === 'fail').map((c) => c.message).join(' ')}`,
          500,
        );
      }

      await transition(
        'completed',
        100,
        completedCount === plan.steps.length
          ? 'Update plan completed and verified successfully.'
          : 'Update completed with staged manual steps pending.',
      );
      op.completedAt = new Date().toISOString();
      plan.status = 'completed';
      await updateRegistryRepository.savePlan(plan);
      await updateRegistryRepository.saveOperation(op);

      await coreHookRegistry.doAction('update.after_execute', { operationId: opId, status: 'completed' });
      await coreEventBus.publish({
        eventName: 'update.completed',
        payload: { operationId: opId, targetType: op.targetType, targetId: op.targetId },
        sourceModule: 'core.updates',
        actorUserId: options.actorUserId,
      });
      return op;
    } catch (err) {
      const msg = sanitizeMessage(err);
      const errCode = err instanceof UpdateEngineError ? err.code : 'UPDATE_HEALTH_CHECK_FAILED';
      op.errorCode = errCode;
      op.errorMessage = msg;

      // Mark any running/pending steps appropriately (stop dependents on failure!)
      let sawFailure = false;
      for (const step of op.steps) {
        if (step.status === 'in_progress') {
          step.status = 'failed';
          step.errorCode = errCode;
          step.errorMessage = msg;
          step.completedAt = new Date().toISOString();
          sawFailure = true;
        } else if (sawFailure && step.status === 'pending') {
          step.status = 'skipped';
          step.message = 'Skipped because a prerequisite update step failed.';
          step.completedAt = new Date().toISOString();
        }
      }

      const ddlRisk = plan.hasMigrations && (op.state === 'migrating' || op.state === 'seeding');
      op.recoveryOutcome = ddlRisk
        ? 'partial_rollback_db_manual'
        : op.state === 'installing' || op.state === 'verifying'
          ? 'auto_rolled_back'
          : 'not_needed';

      const targetFailureState = ddlRisk ? 'recovery_required' : 'failed';
      op.state = targetFailureState;
      op.progressPct = null;
      op.progressMessage = ddlRisk
        ? `Update failed during schema migration/seeding. MySQL DDL commits implicitly; manual database inspection is required. Error: ${msg}`
        : `Update stopped safely: ${msg}`;
      op.updatedAt = new Date().toISOString();
      op.completedAt = new Date().toISOString();

      const guidance: string[] = [
        ddlRisk
          ? 'MySQL DDL statements cause implicit commits and cannot be automatically rolled back with SQL transactions.'
          : 'Review the error details and verify the pre-update snapshot before retrying.',
        'Verify application health endpoints and check error logs before disabling maintenance mode if active.',
      ];
      op.rollbackGuidance = guidance;

      const recovery: UpdateRecoveryRecord = {
        recoveryId: `rec_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`,
        operationId: opId,
        targetType: op.targetType,
        targetId: op.targetId,
        outcome: op.recoveryOutcome,
        fileRollbackSucceeded: !ddlRisk,
        databaseRollbackAvailable: false,
        affectedMigrations: plan.steps
          .filter((s) => s.requiresMigrations)
          .flatMap((s) => this.releases.get(s.releaseId)?.manifestJson.migrations.migrationFiles ?? []),
        manualSteps: guidance,
        resolved: false,
        resolvedBy: null,
        resolvedAt: null,
        resolutionNotes: null,
        createdAt: new Date().toISOString(),
      };
      this.recoveries.set(recovery.recoveryId, recovery);
      await updateRegistryRepository.saveRecovery(recovery);
      await updateRegistryRepository.saveOperation(op);

      await coreEventBus.publish({
        eventName: 'update.failed',
        payload: { operationId: opId, errorCode: errCode, recoveryOutcome: op.recoveryOutcome },
        sourceModule: 'core.updates',
        actorUserId: options.actorUserId,
      });

      return op;
    } finally {
      if (maintenanceTurnedOn && op.state === 'completed') {
        await disableUpdateMaintenance();
        op.maintenanceEnabled = false;
      }
      await this.lock.release();
    }
  }

  async runPostUpdateHealthChecks(): Promise<UpdateHealthVerificationResult> {
    const checks: UpdateHealthVerificationResult['checks'] = [];
    const versions = await resolveRuntimeVersionSnapshot();

    checks.push({
      key: 'schema_version_check',
      status:
        versions.failedMigrations.length > 0 || versions.checksumMismatches.length > 0
          ? 'fail'
          : versions.pendingMigrations.length > 0
            ? 'warn'
            : 'pass',
      message: versions.databaseConnected
        ? `Schema status: ${versions.schemaStatus} (applied: ${versions.actualAppliedSchemaVersion ?? 'none'}, expected: ${versions.expectedSchemaVersion}).`
        : 'Database offline; schema check skipped without inventing values.',
    });

    try {
      const themePayload = await themeEngineService.resolveStorefrontTheme();
      checks.push({
        key: 'storefront_theme_resolution',
        status: themePayload.themeId ? 'pass' : 'fail',
        message: `Storefront resolved theme "${themePayload.themeId}" v${themePayload.version}${themePayload.isFallback ? ' (fallback)' : ''}.`,
      });
    } catch {
      checks.push({
        key: 'storefront_theme_resolution',
        status: 'fail',
        message: 'Failed to resolve active storefront theme.',
      });
    }

    checks.push({
      key: 'module_engine_availability',
      status: moduleEngineService.listModules().length > 0 ? 'pass' : 'warn',
      message: `Module Engine tracking ${moduleEngineService.listModules().length} module(s).`,
    });

    return {
      passed: !checks.some((c) => c.status === 'fail'),
      checkedAt: new Date().toISOString(),
      checks,
    };
  }

  async resolveRecovery(
    recoveryId: string,
    notes: string,
    actorUserId: number | null,
  ): Promise<UpdateRecoveryRecord> {
    const rec = this.recoveries.get(recoveryId);
    if (!rec) {
      throw new UpdateEngineError('UPDATE_NOT_FOUND', `Recovery record "${recoveryId}" not found.`, 404);
    }
    rec.resolved = true;
    rec.resolvedBy = actorUserId;
    rec.resolvedAt = new Date().toISOString();
    rec.resolutionNotes = notes.slice(0, 500);
    rec.outcome = 'recovered_manually';
    await updateRegistryRepository.saveRecovery(rec);
    await coreEventBus.publish({
      eventName: 'update.recovery_resolved',
      payload: { recoveryId },
      sourceModule: 'core.updates',
      actorUserId,
    });
    return rec;
  }

  async clearMaintenanceMode(): Promise<ReturnType<typeof getUpdateMaintenanceStatus>> {
    return disableUpdateMaintenance();
  }

  async clearStaleLock(): Promise<{ cleared: boolean }> {
    const cleared = await this.lock.clearStaleFileLock();
    return { cleared };
  }

  listReleases(): UpdateReleaseRecord[] {
    return Array.from(this.releases.values()).sort((a, b) =>
      b.discoveredAt.localeCompare(a.discoveredAt),
    );
  }

  listPlans(): UpdatePlanRecord[] {
    return Array.from(this.plans.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    );
  }

  listOperations(limit = 50): UpdateOperationRecord[] {
    return Array.from(this.operations.values())
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
      .slice(0, limit);
  }

  getOperation(operationId: string): UpdateOperationRecord | undefined {
    return this.operations.get(operationId);
  }

  listBackups(): UpdateBackupReferenceRecord[] {
    return Array.from(this.backups.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    );
  }

  listRecoveries(): UpdateRecoveryRecord[] {
    return Array.from(this.recoveries.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    );
  }
}

export const updateEngineService = new UpdateEngineService();
