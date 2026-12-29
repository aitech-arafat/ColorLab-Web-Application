import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { env, isDatabaseConfigured } from '../../config/env.js';
import { coreEventBus } from '../events/eventBus.js';
import { coreHookRegistry } from '../hooks/hookRegistry.js';
import { coreAdminNavigationRegistry } from '../navigation/adminNavigation.js';
import { CORE_VERSION_INFO } from '../versioning/version.js';
import { BUILTIN_MODULE_MANIFESTS_V2 } from './catalog.js';
import {
  getDependentModules,
  manifestsToDependencyNodes,
  resolveModuleDependencies,
} from './dependencies.js';
import {
  assertValidModuleTransition,
  computeRecoveryTargetState,
  isInterruptedState,
  ModuleLifecycleError,
  ModuleOperationLock,
} from './lifecycle.js';
import {
  computeManifestChecksum,
  isClassificationProtected,
  isClassificationUninstallable,
  validateModuleManifestV2,
} from './manifest.js';
import {
  parseTrustedPublicKeysJson,
  validateModuleZipPackage,
  type ParsedZipArchive,
} from './packageSecurity.js';
import { moduleRegistryRepository } from './registry.repository.js';
import {
  mergeSettingDefaults,
  validateModuleSettingsInput,
  type ModuleSettingView,
  type StoredModuleSettingRow,
} from './settings.js';
import type {
  ModuleHealthCheckItem,
  ModuleHealthReport,
  ModuleLifecycleOperationRecord,
  ModuleLifecycleState,
  ModuleManifestV2,
  ModulePackageValidationReport,
  ModuleRegistryRecord,
  ModuleRuntimeStatus,
} from './types.js';

interface StagedPackage {
  stagingId: string;
  createdAt: number;
  manifest: ModuleManifestV2;
  archive: ParsedZipArchive;
  report: ModulePackageValidationReport;
  stagingPath: string;
}

export interface ModuleListItem extends ModuleRegistryRecord {
  protected: boolean;
  uninstallable: boolean;
  canToggle: boolean;
  disabledReason: string | null;
  dependents: string[];
  activeDependents: string[];
  requiredDependencies: string[];
}

export interface ModuleDetailResponse extends ModuleListItem {
  dependencyResolution: ReturnType<typeof resolveModuleDependencies>;
  settings: ModuleSettingView[];
  health: ModuleHealthReport;
  recentHistory: ModuleLifecycleOperationRecord[];
}

export interface RuntimeAccessCheck {
  allowed: boolean;
  httpStatus: number;
  code: string;
  message: string;
}

const STAGING_TTL_MS = 30 * 60 * 1000;
const MAX_HISTORY_BUFFER = 200;

export class ModuleEngineService {
  private readonly records = new Map<string, ModuleRegistryRecord>();
  private readonly inMemorySettings = new Map<string, StoredModuleSettingRow[]>();
  private readonly historyBuffer: ModuleLifecycleOperationRecord[] = [];
  private readonly stagedPackages = new Map<string, StagedPackage>();
  private readonly operationLock = new ModuleOperationLock();
  private initialized = false;
  private dbSynced = false;

  constructor() {
    this.seedBuiltinRecordsIntoMemory();
  }

  private seedBuiltinRecordsIntoMemory(): void {
    const now = new Date().toISOString();
    for (const manifest of BUILTIN_MODULE_MANIFESTS_V2) {
      if (this.records.has(manifest.id)) continue;
      this.records.set(manifest.id, {
        moduleId: manifest.id,
        slug: manifest.slug,
        name: manifest.name,
        displayNameEn: manifest.displayName.en,
        displayNameBn: manifest.displayName.bn,
        description: manifest.description,
        author: manifest.author,
        installedVersion: manifest.version,
        classification: manifest.classification,
        installSource: 'builtin',
        lifecycleState: 'active',
        desiredActive: true,
        runtimeStatus: 'operational',
        compatibilityStatus: 'compatible',
        dependencyStatus: 'satisfied',
        manifestChecksum: computeManifestChecksum(manifest),
        manifestJson: manifest,
        pendingRestart: false,
        installedAt: now,
        activatedAt: now,
        deactivatedAt: null,
        lastUpdatedAt: now,
        lastHealthCheckAt: null,
        lastHealthStatus: 'healthy',
        lastErrorCode: null,
        lastErrorMessage: null,
      });
    }
  }

  /**
   * Initializes the Module Engine:
   * 1. Ensures all 19 built-in domain manifests are registered
   * 2. Scans optional filesystem modules directory (discovered-only, NEVER auto-installed)
   * 3. Synchronizes persisted lifecycle state from MySQL when configured
   * 4. Reconciles interrupted operations safely
   */
  async initialize(): Promise<{
    totalDiscovered: number;
    dbSynced: boolean;
    warnings: string[];
  }> {
    this.seedBuiltinRecordsIntoMemory();
    const warnings: string[] = [];

    // Scan local /modules directory (discovered only; does NOT auto-install or auto-activate)
    const modulesDir = path.resolve(process.cwd(), 'modules');
    await this.discoverFilesystemModules(modulesDir, warnings);

    if (isDatabaseConfigured() && env.NODE_ENV !== 'test' && !process.env.VITEST) {
      try {
        await this.syncRegistryWithDb();
        this.dbSynced = true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to sync module registry from database.';
        warnings.push(`Module registry database sync skipped: ${msg}`);
        this.dbSynced = false;
      }
    }

    this.recomputeDependencyStatuses();
    this.initialized = true;
    return {
      totalDiscovered: this.records.size,
      dbSynced: this.dbSynced,
      warnings,
    };
  }

  private async discoverFilesystemModules(dir: string, warnings: string[]): Promise<void> {
    let entries: string[];
    try {
      entries = await fs.readdir(dir);
    } catch {
      return;
    }

    for (const folder of entries.sort()) {
      const manifestPath = path.join(dir, folder, 'module.json');
      let rawText: string;
      try {
        rawText = await fs.readFile(manifestPath, 'utf8');
      } catch {
        continue;
      }
      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(rawText);
      } catch {
        warnings.push(`Invalid JSON in discovered module manifest: modules/${folder}/module.json`);
        continue;
      }

      const validation = validateModuleManifestV2(parsedJson);
      if (!validation.manifest) {
        warnings.push(
          `Skipped invalid discovered module modules/${folder}: ${validation.errors.join('; ')}`,
        );
        continue;
      }

      const manifest = validation.manifest;
      if (this.records.has(manifest.id)) {
        continue;
      }

      const incompatible = !validation.compatibleWithCore || !validation.compatibleWithExtensionApi;
      this.records.set(manifest.id, {
        moduleId: manifest.id,
        slug: manifest.slug,
        name: manifest.name,
        displayNameEn: manifest.displayName.en,
        displayNameBn: manifest.displayName.bn,
        description: manifest.description,
        author: manifest.author,
        installedVersion: manifest.version,
        classification: manifest.classification,
        installSource: 'filesystem',
        lifecycleState: incompatible ? 'incompatible' : 'discovered',
        desiredActive: false,
        runtimeStatus: 'not_installed',
        compatibilityStatus: incompatible ? 'incompatible' : 'compatible',
        dependencyStatus: 'satisfied',
        manifestChecksum: validation.checksum ?? computeManifestChecksum(manifest),
        manifestJson: manifest,
        pendingRestart: false,
        installedAt: null,
        activatedAt: null,
        deactivatedAt: null,
        lastUpdatedAt: null,
        lastHealthCheckAt: null,
        lastHealthStatus: incompatible ? 'unhealthy' : 'unknown',
        lastErrorCode: incompatible ? 'MODULE_INCOMPATIBLE' : null,
        lastErrorMessage: incompatible ? validation.errors.join('; ') : null,
      });
    }
  }

  async syncRegistryWithDb(): Promise<void> {
    if (!moduleRegistryRepository.isAvailable()) return;
    const dbRecords = await moduleRegistryRepository.listAll();
    const dbById = new Map(dbRecords.map((r) => [r.moduleId, r]));

    for (const [id, memRecord] of this.records.entries()) {
      const persisted = dbById.get(id);
      if (!persisted) {
        // Persist newly discovered built-in modules safely without overriding existing rows
        if (memRecord.installSource === 'builtin') {
          await moduleRegistryRepository.upsertModule(memRecord);
        }
        continue;
      }

      // Recover interrupted states conservatively on startup
      let nextState = persisted.lifecycleState;
      let nextRuntime = persisted.runtimeStatus;
      let lastErrorCode = persisted.lastErrorCode;
      let lastErrorMessage = persisted.lastErrorMessage;
      if (isInterruptedState(nextState)) {
        nextState = computeRecoveryTargetState(nextState, persisted.desiredActive);
        nextRuntime = nextState === 'active' ? 'operational' : 'degraded';
        lastErrorCode = 'MODULE_RECOVERY_REQUIRED';
        lastErrorMessage = `Previous operation interrupted during "${persisted.lifecycleState}". Recovered to "${nextState}".`;
      } else {
        nextRuntime = this.deriveRuntimeStatus(nextState, persisted.pendingRestart);
      }

      this.records.set(id, {
        ...memRecord,
        lifecycleState: nextState,
        desiredActive: persisted.desiredActive,
        runtimeStatus: nextRuntime,
        pendingRestart: persisted.pendingRestart,
        installedAt: persisted.installedAt ?? memRecord.installedAt,
        activatedAt: persisted.activatedAt,
        deactivatedAt: persisted.deactivatedAt,
        lastUpdatedAt: persisted.lastUpdatedAt,
        lastHealthCheckAt: persisted.lastHealthCheckAt,
        lastHealthStatus: persisted.lastHealthStatus,
        lastErrorCode,
        lastErrorMessage,
      });
    }

    // Load any DB-installed external modules not on disk
    for (const persisted of dbRecords) {
      if (!this.records.has(persisted.moduleId)) {
        this.records.set(persisted.moduleId, persisted);
      }
    }

    this.recomputeDependencyStatuses();
    this.dbSynced = true;
  }

  private deriveRuntimeStatus(state: ModuleLifecycleState, pendingRestart: boolean): ModuleRuntimeStatus {
    if (pendingRestart && (state === 'active' || state === 'installed')) return 'pending_restart';
    if (state === 'active') return 'operational';
    if (state === 'inactive' || state === 'installed') return 'disabled';
    if (state === 'discovered') return 'not_installed';
    if (state === 'incompatible' || state === 'failed') return 'unavailable';
    if (state === 'recovery_required') return 'degraded';
    return 'disabled';
  }

  private buildDependencyNodes() {
    const manifests = Array.from(this.records.values()).map((r) => r.manifestJson);
    const stateMap = new Map<string, { state: ModuleLifecycleState; active: boolean }>();
    for (const r of this.records.values()) {
      stateMap.set(r.moduleId, {
        state: r.lifecycleState,
        active: r.lifecycleState === 'active',
      });
    }
    return manifestsToDependencyNodes(manifests, stateMap);
  }

  private recomputeDependencyStatuses(): void {
    const nodes = this.buildDependencyNodes();
    for (const record of this.records.values()) {
      const res = resolveModuleDependencies([record.moduleId], nodes, {
        requireDependenciesActive: record.lifecycleState === 'active',
      });
      if (res.satisfied) {
        record.dependencyStatus = 'satisfied';
      } else if (res.issues.some((i) => i.code === 'CIRCULAR')) {
        record.dependencyStatus = 'circular';
      } else if (res.issues.some((i) => i.code === 'CONFLICT')) {
        record.dependencyStatus = 'conflict';
      } else {
        record.dependencyStatus = 'missing';
      }
    }
  }

  private toListItem(record: ModuleRegistryRecord): ModuleListItem {
    const nodes = this.buildDependencyNodes();
    const isProtected = isClassificationProtected(record.classification);
    const isRequired = record.classification === 'required_business';
    const uninstallable = isClassificationUninstallable(record.manifestJson);
    const dependents = getDependentModules(record.moduleId, nodes);
    const activeDependents = getDependentModules(record.moduleId, nodes, { onlyActive: true });

    let disabledReason: string | null = null;
    let canToggle = true;
    if (isProtected) {
      canToggle = false;
      disabledReason = 'Protected core module cannot be deactivated.';
    } else if (isRequired) {
      canToggle = false;
      disabledReason = 'Required business module cannot be deactivated during normal operations.';
    } else if (record.lifecycleState === 'discovered') {
      canToggle = false;
      disabledReason = 'Discovered package is not installed yet.';
    } else if (record.lifecycleState === 'incompatible') {
      canToggle = false;
      disabledReason = record.lastErrorMessage || 'Module is incompatible with current core version.';
    } else if (record.lifecycleState === 'active' && activeDependents.length > 0) {
      canToggle = false;
      disabledReason = `Active dependent module(s) require this module: ${activeDependents.join(', ')}.`;
    }

    return {
      ...record,
      protected: isProtected,
      uninstallable,
      canToggle,
      disabledReason,
      dependents,
      activeDependents,
      requiredDependencies: record.manifestJson.dependencies.required.map((d) => d.id),
    };
  }

  private async recordOperation(op: ModuleLifecycleOperationRecord): Promise<void> {
    this.historyBuffer.unshift(op);
    if (this.historyBuffer.length > MAX_HISTORY_BUFFER) {
      this.historyBuffer.length = MAX_HISTORY_BUFFER;
    }
    if (moduleRegistryRepository.isAvailable() && this.dbSynced) {
      await moduleRegistryRepository.recordLifecycleOperation(op).catch(() => {});
    }
  }

  /**
   * Runtime check invoked by `requireModuleActive()` middleware and navigation gating.
   */
  checkRuntimeAccess(moduleId: string): RuntimeAccessCheck {
    const record = this.records.get(moduleId);
    if (!record) {
      return {
        allowed: false,
        httpStatus: 404,
        code: 'MODULE_NOT_INSTALLED',
        message: `Module "${moduleId}" is not installed.`,
      };
    }
    if (record.lifecycleState === 'discovered') {
      return {
        allowed: false,
        httpStatus: 404,
        code: 'MODULE_NOT_INSTALLED',
        message: `Module "${moduleId}" is discovered but not installed.`,
      };
    }
    if (record.lifecycleState === 'incompatible') {
      return {
        allowed: false,
        httpStatus: 422,
        code: 'MODULE_INCOMPATIBLE',
        message: `Module "${moduleId}" is incompatible with Core v${CORE_VERSION_INFO.coreVersion}.`,
      };
    }
    if (record.lifecycleState !== 'active') {
      return {
        allowed: false,
        httpStatus: 423,
        code: 'MODULE_DISABLED',
        message: `Module "${moduleId}" is currently deactivated.`,
      };
    }
    return {
      allowed: true,
      httpStatus: 200,
      code: 'OK',
      message: 'OK',
    };
  }

  isModuleRuntimeActive(moduleId: string): boolean {
    return this.checkRuntimeAccess(moduleId).allowed;
  }

  getActiveModuleIds(): Set<string> {
    const set = new Set<string>();
    for (const r of this.records.values()) {
      if (r.lifecycleState === 'active') set.add(r.moduleId);
    }
    return set;
  }

  listModules(filters: {
    search?: string;
    classification?: string;
    state?: string;
    sortBy?: 'name' | 'classification' | 'state' | 'version';
    sortDir?: 'asc' | 'desc';
  } = {}): ModuleListItem[] {
    let items = Array.from(this.records.values()).map((r) => this.toListItem(r));

    if (filters.classification && filters.classification !== 'all') {
      items = items.filter((i) => i.classification === filters.classification);
    }
    if (filters.state && filters.state !== 'all') {
      if (filters.state === 'active') {
        items = items.filter((i) => i.lifecycleState === 'active');
      } else if (filters.state === 'inactive') {
        items = items.filter((i) => i.lifecycleState === 'inactive' || i.lifecycleState === 'installed');
      } else {
        items = items.filter((i) => i.lifecycleState === filters.state);
      }
    }
    if (filters.search && filters.search.trim()) {
      const q = filters.search.trim().toLowerCase();
      items = items.filter(
        (i) =>
          i.moduleId.toLowerCase().includes(q) ||
          i.name.toLowerCase().includes(q) ||
          i.displayNameEn.toLowerCase().includes(q) ||
          i.displayNameBn.toLowerCase().includes(q) ||
          i.description.toLowerCase().includes(q),
      );
    }

    const dir = filters.sortDir === 'desc' ? -1 : 1;
    const rankOrder: Record<string, number> = {
      protected_core: 0,
      required_business: 1,
      optional_business: 2,
      external_extension: 3,
    };

    items.sort((a, b) => {
      switch (filters.sortBy) {
        case 'name':
          return a.name.localeCompare(b.name) * dir;
        case 'state':
          return a.lifecycleState.localeCompare(b.lifecycleState) * dir;
        case 'version':
          return a.installedVersion.localeCompare(b.installedVersion) * dir;
        case 'classification':
        default: {
          const cmp = (rankOrder[a.classification] ?? 9) - (rankOrder[b.classification] ?? 9);
          return (cmp !== 0 ? cmp : a.name.localeCompare(b.name)) * dir;
        }
      }
    });

    return items;
  }

  getSummaryCounts() {
    const items = Array.from(this.records.values());
    return {
      total: items.length,
      active: items.filter((i) => i.lifecycleState === 'active').length,
      inactive: items.filter((i) => i.lifecycleState === 'inactive' || i.lifecycleState === 'installed').length,
      discovered: items.filter((i) => i.lifecycleState === 'discovered').length,
      incompatible: items.filter((i) => i.lifecycleState === 'incompatible').length,
      failedOrRecovery: items.filter(
        (i) => i.lifecycleState === 'failed' || i.lifecycleState === 'recovery_required',
      ).length,
      protectedCore: items.filter((i) => i.classification === 'protected_core').length,
      requiredBusiness: items.filter((i) => i.classification === 'required_business').length,
      optionalBusiness: items.filter((i) => i.classification === 'optional_business').length,
      externalExtensions: items.filter((i) => i.classification === 'external_extension').length,
      pendingRestart: items.filter((i) => i.pendingRestart).length,
      dbSynced: this.dbSynced,
      initialized: this.initialized,
    };
  }

  async getModuleDetail(moduleId: string): Promise<ModuleDetailResponse> {
    const record = this.records.get(moduleId);
    if (!record) {
      throw new ModuleLifecycleError('MODULE_NOT_INSTALLED', `Module "${moduleId}" not found.`, 404);
    }
    const nodes = this.buildDependencyNodes();
    const depRes = resolveModuleDependencies([moduleId], nodes);
    const settings = await this.getModuleSettings(moduleId);
    const health = this.getModuleHealth(moduleId);
    const recentHistory = await this.listHistory(moduleId, 20);
    return {
      ...this.toListItem(record),
      dependencyResolution: depRes,
      settings,
      health,
      recentHistory,
    };
  }

  getDependencyGraph(moduleId?: string) {
    const nodes = this.buildDependencyNodes();
    if (moduleId) {
      if (!this.records.has(moduleId)) {
        throw new ModuleLifecycleError('MODULE_NOT_INSTALLED', `Module "${moduleId}" not found.`, 404);
      }
      return {
        moduleId,
        resolution: resolveModuleDependencies([moduleId], nodes, { requireDependenciesActive: true }),
        dependents: getDependentModules(moduleId, nodes),
        activeDependents: getDependentModules(moduleId, nodes, { onlyActive: true }),
      };
    }

    return {
      nodes: Array.from(nodes.values()).map((n) => ({
        id: n.id,
        version: n.version,
        state: n.state,
        active: n.active,
        required: n.required.map((d) => d.id),
        conflicts: n.conflicts,
        dependents: getDependentModules(n.id, nodes),
      })),
    };
  }

  getDependents(moduleId: string) {
    if (!this.records.has(moduleId)) {
      throw new ModuleLifecycleError('MODULE_NOT_INSTALLED', `Module "${moduleId}" not found.`, 404);
    }
    const nodes = this.buildDependencyNodes();
    return {
      moduleId,
      all: getDependentModules(moduleId, nodes),
      active: getDependentModules(moduleId, nodes, { onlyActive: true }),
    };
  }

  getModuleHealth(moduleId: string): ModuleHealthReport {
    const record = this.records.get(moduleId);
    if (!record) {
      throw new ModuleLifecycleError('MODULE_NOT_INSTALLED', `Module "${moduleId}" not found.`, 404);
    }

    const checks: ModuleHealthCheckItem[] = [];
    const manifestValid = validateModuleManifestV2(record.manifestJson);
    checks.push({
      checkKey: 'manifest_valid',
      status: manifestValid.valid ? 'pass' : 'fail',
      message: manifestValid.valid
        ? `Manifest v2 valid (checksum ${record.manifestChecksum.slice(0, 12)}...).`
        : manifestValid.errors.join('; '),
    });

    checks.push({
      checkKey: 'core_compatibility',
      status: manifestValid.compatibleWithCore && manifestValid.compatibleWithExtensionApi ? 'pass' : 'fail',
      message:
        manifestValid.compatibleWithCore && manifestValid.compatibleWithExtensionApi
          ? `Compatible with Core v${CORE_VERSION_INFO.coreVersion} & Extension API v${CORE_VERSION_INFO.extensionApiVersion}.`
          : `Incompatible with Core v${CORE_VERSION_INFO.coreVersion}.`,
    });

    const nodes = this.buildDependencyNodes();
    const depCheck = resolveModuleDependencies([moduleId], nodes, {
      requireDependenciesActive: record.lifecycleState === 'active',
    });
    checks.push({
      checkKey: 'dependencies',
      status: depCheck.satisfied ? 'pass' : 'fail',
      message: depCheck.satisfied
        ? 'All required dependencies are satisfied.'
        : depCheck.issues.map((i) => i.messageEn).join('; '),
    });

    if (record.pendingRestart) {
      checks.push({
        checkKey: 'runtime_sync',
        status: 'warn',
        message: 'Application restart is required to fully synchronize runtime state.',
      });
    } else if (isInterruptedState(record.lifecycleState) || record.lifecycleState === 'recovery_required') {
      checks.push({
        checkKey: 'lifecycle_integrity',
        status: 'warn',
        message: `Module state "${record.lifecycleState}" requires administrative inspection/recovery.`,
      });
    } else {
      checks.push({
        checkKey: 'lifecycle_integrity',
        status: 'pass',
        message: `Lifecycle state "${record.lifecycleState}" (${record.runtimeStatus}).`,
      });
    }

    const overallStatus: ModuleHealthReport['overallStatus'] = checks.some((c) => c.status === 'fail')
      ? 'unhealthy'
      : checks.some((c) => c.status === 'warn')
        ? 'warning'
        : 'healthy';

    record.lastHealthCheckAt = new Date().toISOString();
    record.lastHealthStatus = overallStatus;

    return {
      moduleId,
      overallStatus,
      checkedAt: record.lastHealthCheckAt,
      checks,
      pendingRestart: record.pendingRestart,
    };
  }

  getAllHealthReports() {
    const reports = Array.from(this.records.keys())
      .sort()
      .map((id) => this.getModuleHealth(id));
    return {
      checkedAt: new Date().toISOString(),
      overallStatus: reports.some((r) => r.overallStatus === 'unhealthy')
        ? 'unhealthy'
        : reports.some((r) => r.overallStatus === 'warning')
          ? 'warning'
          : 'healthy',
      summary: {
        healthy: reports.filter((r) => r.overallStatus === 'healthy').length,
        warning: reports.filter((r) => r.overallStatus === 'warning').length,
        unhealthy: reports.filter((r) => r.overallStatus === 'unhealthy').length,
      },
      modules: reports,
    };
  }

  async getModuleSettings(moduleId: string): Promise<ModuleSettingView[]> {
    const record = this.records.get(moduleId);
    if (!record) {
      throw new ModuleLifecycleError('MODULE_NOT_INSTALLED', `Module "${moduleId}" not found.`, 404);
    }
    const stored =
      moduleRegistryRepository.isAvailable() && this.dbSynced
        ? await moduleRegistryRepository.getSettings(moduleId)
        : (this.inMemorySettings.get(moduleId) ?? []);
    return mergeSettingDefaults(record.manifestJson.settingsSchema, stored, {
      encryptionKey: env.SETTINGS_ENCRYPTION_KEY,
    });
  }

  async updateModuleSettings(
    moduleId: string,
    input: Record<string, unknown>,
    actorId: number | null,
  ): Promise<ModuleSettingView[]> {
    const record = this.records.get(moduleId);
    if (!record) {
      throw new ModuleLifecycleError('MODULE_NOT_INSTALLED', `Module "${moduleId}" not found.`, 404);
    }
    const validation = validateModuleSettingsInput(record.manifestJson.settingsSchema, input, {
      encryptionKey: env.SETTINGS_ENCRYPTION_KEY,
    });
    if (!validation.valid) {
      throw new ModuleLifecycleError(
        'MODULE_SETTINGS_INVALID',
        validation.errors.map((e) => `${e.key}: ${e.message}`).join('; '),
        422,
      );
    }

    if (moduleRegistryRepository.isAvailable() && this.dbSynced) {
      await moduleRegistryRepository.saveSettings(moduleId, validation.writes, actorId);
    } else {
      const existing = this.inMemorySettings.get(moduleId) ?? [];
      const map = new Map(existing.map((r) => [r.settingKey, r]));
      for (const w of validation.writes) {
        map.set(w.key, {
          settingKey: w.key,
          settingValue: w.storedValue,
          valueType: w.valueType,
          isSecret: w.isSecret,
          isEncrypted: w.isEncrypted,
        });
      }
      this.inMemorySettings.set(moduleId, Array.from(map.values()));
    }

    const now = new Date().toISOString();
    await this.recordOperation({
      operationId: crypto.randomUUID(),
      moduleId,
      operation: 'settings_update',
      fromState: record.lifecycleState,
      toState: record.lifecycleState,
      status: 'completed',
      progressPct: 100,
      initiatedBy: actorId,
      summary: `Updated ${validation.writes.length} module setting(s).`,
      errorCode: null,
      errorMessage: null,
      startedAt: now,
      completedAt: now,
    });

    return this.getModuleSettings(moduleId);
  }

  async activateModule(moduleId: string, actorId: number | null): Promise<ModuleListItem> {
    const record = this.records.get(moduleId);
    if (!record) {
      throw new ModuleLifecycleError('MODULE_NOT_INSTALLED', `Module "${moduleId}" is not installed.`, 404);
    }
    if (record.lifecycleState === 'discovered') {
      throw new ModuleLifecycleError(
        'MODULE_NOT_INSTALLED',
        `Module "${moduleId}" must be installed before it can be activated.`,
        404,
      );
    }
    if (record.lifecycleState === 'active') {
      return this.toListItem(record);
    }

    const operationId = crypto.randomUUID();
    const startedAt = new Date().toISOString();
    this.operationLock.acquire([moduleId], operationId, 'activate');
    const prevState = record.lifecycleState;

    try {
      assertValidModuleTransition(moduleId, prevState, 'activating');

      const nodes = this.buildDependencyNodes();
      const depEval = resolveModuleDependencies([moduleId], nodes, {
        requireDependenciesActive: true,
      });
      if (!depEval.satisfied) {
        throw new ModuleLifecycleError(
          'MODULE_DEPENDENCY_MISSING',
          depEval.issues.map((i) => i.messageEn).join(' '),
          422,
        );
      }

      const now = new Date().toISOString();
      record.lifecycleState = 'active';
      record.desiredActive = true;
      record.runtimeStatus = this.deriveRuntimeStatus('active', record.pendingRestart);
      record.activatedAt = now;
      record.lastErrorCode = null;
      record.lastErrorMessage = null;
      this.recomputeDependencyStatuses();

      if (moduleRegistryRepository.isAvailable() && this.dbSynced) {
        await moduleRegistryRepository.upsertModule(record);
      }

      await this.recordOperation({
        operationId,
        moduleId,
        operation: 'activate',
        fromState: prevState,
        toState: 'active',
        status: record.pendingRestart ? 'pending_restart' : 'completed',
        progressPct: 100,
        initiatedBy: actorId,
        summary: `Activated module "${record.name}" (v${record.installedVersion}).`,
        errorCode: null,
        errorMessage: null,
        startedAt,
        completedAt: now,
      });

      await coreHookRegistry.doAction('module.lifecycle.activated', {
        moduleId,
        version: record.installedVersion,
      });
      await coreEventBus.publish({
        eventName: 'module.activated',
        sourceModule: 'core.modules',
        actorUserId: actorId,
        payload: {
          moduleId,
          version: record.installedVersion,
          timestamp: now,
        },
      });

      return this.toListItem(record);
    } catch (err) {
      const code = err instanceof ModuleLifecycleError ? err.code : 'MODULE_ACTIVATION_FAILED';
      const msg = err instanceof Error ? err.message : 'Activation failed.';
      await this.recordOperation({
        operationId,
        moduleId,
        operation: 'activate',
        fromState: prevState,
        toState: record.lifecycleState,
        status: 'failed',
        progressPct: 100,
        initiatedBy: actorId,
        summary: `Failed to activate module "${moduleId}".`,
        errorCode: code,
        errorMessage: msg,
        startedAt,
        completedAt: new Date().toISOString(),
      });
      throw err;
    } finally {
      this.operationLock.release([moduleId], operationId);
    }
  }

  async deactivateModule(moduleId: string, actorId: number | null): Promise<ModuleListItem> {
    const record = this.records.get(moduleId);
    if (!record) {
      throw new ModuleLifecycleError('MODULE_NOT_INSTALLED', `Module "${moduleId}" is not installed.`, 404);
    }
    if (isClassificationProtected(record.classification)) {
      throw new ModuleLifecycleError(
        'MODULE_PROTECTED',
        `Protected core module "${moduleId}" cannot be deactivated.`,
        403,
      );
    }
    if (record.classification === 'required_business') {
      throw new ModuleLifecycleError(
        'MODULE_PROTECTED',
        `Required business module "${moduleId}" cannot be deactivated.`,
        403,
      );
    }
    if (record.lifecycleState === 'inactive') {
      return this.toListItem(record);
    }

    const operationId = crypto.randomUUID();
    const startedAt = new Date().toISOString();
    this.operationLock.acquire([moduleId], operationId, 'deactivate');
    const prevState = record.lifecycleState;

    try {
      assertValidModuleTransition(moduleId, prevState, 'deactivating');

      const nodes = this.buildDependencyNodes();
      const activeDependents = getDependentModules(moduleId, nodes, { onlyActive: true });
      if (activeDependents.length > 0) {
        throw new ModuleLifecycleError(
          'MODULE_DEPENDENTS_ACTIVE',
          `Cannot deactivate "${moduleId}" while dependent module(s) are active: ${activeDependents.join(', ')}.`,
          409,
        );
      }

      const now = new Date().toISOString();
      record.lifecycleState = 'inactive';
      record.desiredActive = false;
      record.runtimeStatus = 'disabled';
      record.deactivatedAt = now;
      record.lastErrorCode = null;
      record.lastErrorMessage = null;
      this.recomputeDependencyStatuses();

      if (moduleRegistryRepository.isAvailable() && this.dbSynced) {
        await moduleRegistryRepository.upsertModule(record);
      }

      await this.recordOperation({
        operationId,
        moduleId,
        operation: 'deactivate',
        fromState: prevState,
        toState: 'inactive',
        status: 'completed',
        progressPct: 100,
        initiatedBy: actorId,
        summary: `Deactivated module "${record.name}". Business data retained.`,
        errorCode: null,
        errorMessage: null,
        startedAt,
        completedAt: now,
      });

      await coreHookRegistry.doAction('module.lifecycle.deactivated', {
        moduleId,
        version: record.installedVersion,
      });
      await coreEventBus.publish({
        eventName: 'module.deactivated',
        sourceModule: 'core.modules',
        actorUserId: actorId,
        payload: {
          moduleId,
          version: record.installedVersion,
          timestamp: now,
        },
      });

      return this.toListItem(record);
    } catch (err) {
      const code = err instanceof ModuleLifecycleError ? err.code : 'MODULE_DEACTIVATION_FAILED';
      const msg = err instanceof Error ? err.message : 'Deactivation failed.';
      await this.recordOperation({
        operationId,
        moduleId,
        operation: 'deactivate',
        fromState: prevState,
        toState: record.lifecycleState,
        status: 'failed',
        progressPct: 100,
        initiatedBy: actorId,
        summary: `Failed to deactivate module "${moduleId}".`,
        errorCode: code,
        errorMessage: msg,
        startedAt,
        completedAt: new Date().toISOString(),
      });
      throw err;
    } finally {
      this.operationLock.release([moduleId], operationId);
    }
  }

  async bulkToggleModules(
    moduleIds: readonly string[],
    action: 'activate' | 'deactivate',
    actorId: number | null,
  ): Promise<{ succeeded: string[]; failed: Array<{ moduleId: string; code: string; message: string }> }> {
    const succeeded: string[] = [];
    const failed: Array<{ moduleId: string; code: string; message: string }> = [];

    // Order intelligently: dependencies first when activating, reverse order when deactivating
    const nodes = this.buildDependencyNodes();
    let ordered = [...new Set(moduleIds)];
    if (action === 'activate') {
      const res = resolveModuleDependencies(ordered, nodes);
      ordered = res.activationOrder.filter((id) => ordered.includes(id));
    } else {
      ordered.reverse();
    }

    for (const id of ordered) {
      try {
        if (action === 'activate') {
          await this.activateModule(id, actorId);
        } else {
          await this.deactivateModule(id, actorId);
        }
        succeeded.push(id);
      } catch (err) {
        failed.push({
          moduleId: id,
          code: err instanceof ModuleLifecycleError ? err.code : 'MODULE_ERROR',
          message: err instanceof Error ? err.message : 'Operation failed.',
        });
      }
    }

    return { succeeded, failed };
  }

  async uninstallModule(moduleId: string, actorId: number | null): Promise<{ moduleId: string; dataRetained: true }> {
    const record = this.records.get(moduleId);
    if (!record) {
      throw new ModuleLifecycleError('MODULE_NOT_INSTALLED', `Module "${moduleId}" is not installed.`, 404);
    }
    if (!isClassificationUninstallable(record.manifestJson)) {
      throw new ModuleLifecycleError(
        'MODULE_PROTECTED',
        `Module "${moduleId}" (${record.classification}) is not uninstallable.`,
        403,
      );
    }
    if (record.lifecycleState === 'active') {
      throw new ModuleLifecycleError(
        'MODULE_INVALID_TRANSITION',
        `Deactivate "${moduleId}" before uninstalling.`,
        409,
      );
    }
    const nodes = this.buildDependencyNodes();
    const dependents = getDependentModules(moduleId, nodes);
    if (dependents.length > 0) {
      throw new ModuleLifecycleError(
        'MODULE_DEPENDENTS_ACTIVE',
        `Cannot uninstall "${moduleId}" because other modules depend on it: ${dependents.join(', ')}.`,
        409,
      );
    }

    const operationId = crypto.randomUUID();
    const startedAt = new Date().toISOString();
    const prevState = record.lifecycleState;
    this.operationLock.acquire([moduleId], operationId, 'uninstall');

    try {
      assertValidModuleTransition(moduleId, prevState, 'uninstalling');
      record.lifecycleState = 'discovered';
      record.desiredActive = false;
      record.runtimeStatus = 'not_installed';
      record.pendingRestart = false;
      if (moduleRegistryRepository.isAvailable() && this.dbSynced) {
        await moduleRegistryRepository.upsertModule(record);
      }

      // Unregister dynamic nav items contributed by this module
      for (const nav of record.manifestJson.navigation) {
        coreAdminNavigationRegistry.unregister(nav.id);
      }

      await this.recordOperation({
        operationId,
        moduleId,
        operation: 'uninstall',
        fromState: prevState,
        toState: 'discovered',
        status: 'completed',
        progressPct: 100,
        initiatedBy: actorId,
        summary: `Uninstalled "${record.name}". All business data & settings retained safely (policy: ${record.manifestJson.dataRetentionPolicy}).`,
        errorCode: null,
        errorMessage: null,
        startedAt,
        completedAt: new Date().toISOString(),
      });

      return { moduleId, dataRetained: true };
    } finally {
      this.operationLock.release([moduleId], operationId);
    }
  }

  private pruneExpiredStaging(): void {
    const now = Date.now();
    for (const [id, staged] of this.stagedPackages.entries()) {
      if (now - staged.createdAt > STAGING_TTL_MS) {
        this.stagedPackages.delete(id);
        fs.rm(staged.stagingPath, { recursive: true, force: true }).catch(() => {});
      }
    }
  }

  async validateAndStagePackage(zipBuffer: Buffer): Promise<ModulePackageValidationReport> {
    this.pruneExpiredStaging();
    const existingIds = new Set(
      Array.from(this.records.values())
        .filter((r) => r.lifecycleState !== 'discovered')
        .map((r) => r.moduleId),
    );
    const trustedKeys = parseTrustedPublicKeysJson(env.MODULE_TRUSTED_PUBLIC_KEYS);

    const { report, archive, manifest } = validateModuleZipPackage(zipBuffer, {
      maxPackageBytes: env.MODULE_MAX_PACKAGE_BYTES,
      requireSignature: env.MODULE_REQUIRE_SIGNATURE,
      trustedPublicKeys: trustedKeys,
      existingModuleIds: existingIds,
    });

    if (manifest) {
      const nodes = this.buildDependencyNodes();
      const depEval = resolveModuleDependencies(
        manifest.dependencies.required.map((d) => d.id),
        nodes,
      );
      report.dependencies = {
        satisfied: depEval.satisfied,
        missing: depEval.issues.filter((i) => i.code === 'MISSING').map((i) => i.targetId),
        conflicts: depEval.issues.filter((i) => i.code === 'CONFLICT').map((i) => i.targetId),
        errors: depEval.issues.map((i) => i.messageEn),
      };
      if (!depEval.satisfied) {
        report.valid = false;
        report.errors.push(...depEval.issues.map((i) => i.messageEn));
      }
    }

    if (!report.valid || !archive || !manifest) {
      return report;
    }

    const stagingId = crypto.randomUUID();
    const stagingPath = path.resolve(process.cwd(), env.MODULE_STAGING_DIR, stagingId);
    report.stagingId = stagingId;

    this.stagedPackages.set(stagingId, {
      stagingId,
      createdAt: Date.now(),
      manifest,
      archive,
      report,
      stagingPath,
    });

    return report;
  }

  async installStagedPackage(
    stagingId: string,
    actorId: number | null,
    options: { activateAfterInstall?: boolean } = {},
  ): Promise<ModuleListItem> {
    this.pruneExpiredStaging();
    const staged = this.stagedPackages.get(stagingId);
    if (!staged) {
      throw new ModuleLifecycleError(
        'MODULE_PACKAGE_INVALID',
        'Staging session not found or expired. Please re-upload and validate the package.',
        404,
      );
    }

    const { manifest } = staged;
    if (this.records.get(manifest.id)?.lifecycleState === 'active') {
      throw new ModuleLifecycleError(
        'MODULE_ALREADY_INSTALLED',
        `Module "${manifest.id}" is already installed and active.`,
        409,
      );
    }

    const operationId = crypto.randomUUID();
    const startedAt = new Date().toISOString();
    this.operationLock.acquire([manifest.id], operationId, 'install');

    try {
      const targetDir = path.resolve(process.cwd(), env.MODULE_STORAGE_DIR, manifest.id);
      await fs.mkdir(targetDir, { recursive: true });
      // Write strictly validated non-executable package assets inside private storage directory
      for (const entry of staged.archive.entries) {
        const dest = path.resolve(targetDir, entry.path);
        if (!dest.startsWith(`${targetDir}${path.sep}`)) {
          throw new ModuleLifecycleError('MODULE_PACKAGE_INVALID', `Unsafe target path rejected: ${entry.path}`, 400);
        }
        await fs.mkdir(path.dirname(dest), { recursive: true });
        await fs.writeFile(dest, entry.content);
      }

      const requiresRestart = Boolean(manifest.lifecycle.requiresRestartOnInstall);
      const now = new Date().toISOString();
      const record: ModuleRegistryRecord = {
        moduleId: manifest.id,
        slug: manifest.slug,
        name: manifest.name,
        displayNameEn: manifest.displayName.en,
        displayNameBn: manifest.displayName.bn,
        description: manifest.description,
        author: manifest.author,
        installedVersion: manifest.version,
        classification: manifest.classification,
        installSource: 'package_upload',
        lifecycleState: 'inactive',
        desiredActive: false,
        runtimeStatus: requiresRestart ? 'pending_restart' : 'disabled',
        compatibilityStatus: 'compatible',
        dependencyStatus: 'satisfied',
        manifestChecksum: computeManifestChecksum(manifest),
        manifestJson: manifest,
        pendingRestart: requiresRestart,
        installedAt: now,
        activatedAt: null,
        deactivatedAt: null,
        lastUpdatedAt: now,
        lastHealthCheckAt: now,
        lastHealthStatus: 'healthy',
        lastErrorCode: null,
        lastErrorMessage: null,
      };
      this.records.set(manifest.id, record);
      if (moduleRegistryRepository.isAvailable() && this.dbSynced) {
        await moduleRegistryRepository.upsertModule(record);
      }

      await this.recordOperation({
        operationId,
        moduleId: manifest.id,
        operation: 'install',
        fromState: 'discovered',
        toState: 'inactive',
        status: requiresRestart ? 'pending_restart' : 'completed',
        progressPct: 100,
        initiatedBy: actorId,
        summary: `Installed signed package "${manifest.name}" v${manifest.version} in inactive state.`,
        errorCode: null,
        errorMessage: null,
        startedAt,
        completedAt: now,
      });

      this.stagedPackages.delete(stagingId);

      // Never auto-activate unless administrator explicitly requests it and restart is not required
      if (options.activateAfterInstall && !requiresRestart) {
        return this.activateModule(manifest.id, actorId);
      }
      return this.toListItem(record);
    } finally {
      this.operationLock.release([manifest.id], operationId);
    }
  }

  async listHistory(moduleId?: string, limit = 50): Promise<ModuleLifecycleOperationRecord[]> {
    if (moduleRegistryRepository.isAvailable() && this.dbSynced) {
      const rows = await moduleRegistryRepository.listHistory(moduleId, limit);
      if (rows.length > 0) return rows;
    }
    const filtered = moduleId
      ? this.historyBuffer.filter((h) => h.moduleId === moduleId)
      : this.historyBuffer;
    return filtered.slice(0, Math.min(200, Math.max(1, limit)));
  }

  async getOperationStatus(operationId: string): Promise<ModuleLifecycleOperationRecord | null> {
    if (moduleRegistryRepository.isAvailable() && this.dbSynced) {
      const row = await moduleRegistryRepository.findOperation(operationId);
      if (row) return row;
    }
    return this.historyBuffer.find((h) => h.operationId === operationId) ?? null;
  }

  /**
   * Test-only state helper for verifying runtime guards cleanly without touching DB.
   */
  __setStateForTesting(moduleId: string, state: ModuleLifecycleState): void {
    if (env.NODE_ENV !== 'test' && !process.env.VITEST) {
      throw new Error('__setStateForTesting is strictly restricted to automated tests.');
    }
    const record = this.records.get(moduleId);
    if (!record) return;
    record.lifecycleState = state;
    record.desiredActive = state === 'active';
    record.runtimeStatus = this.deriveRuntimeStatus(state, record.pendingRestart);
    this.recomputeDependencyStatuses();
  }
}

export const moduleEngineService = new ModuleEngineService();
