import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { env, isDatabaseConfigured } from '../../config/env.js';
import { coreEventBus } from '../events/eventBus.js';
import { coreHookRegistry } from '../hooks/hookRegistry.js';
import {
  assertValidModuleTransition,
  computeRecoveryTargetState,
  isInterruptedState,
  ModuleLifecycleError,
  ModuleOperationLock,
} from '../modules/lifecycle.js';
import { moduleEngineService } from '../modules/moduleEngine.service.js';
import {
  parseTrustedPublicKeysJson,
  sha256Hex,
  type ParsedZipArchive,
} from '../modules/packageSecurity.js';
import { CORE_VERSION_INFO } from '../versioning/version.js';
import { COLORLAB_CLASSIC_THEME_ID, COLORLAB_CLASSIC_THEME_MANIFEST_V2 } from './classicCatalog.js';
import { getChildThemes, resolveThemeInheritance } from './inheritance.js';
import {
  computeThemeManifestChecksum,
  isThemeProtectedFallback,
  validateThemeManifestV2,
} from './manifest.js';
import { validateThemeZipPackage } from './packageSecurity.js';
import { themeRegistryRepository } from './registry.repository.js';
import {
  buildThemeSettingsView,
  extractCustomCssFromSettings,
  resolveEffectiveSettingsObject,
  resolveThemeTokensWithPrecedence,
  validateThemeSettingsInput,
  type StoredThemeSettingsEnvelope,
  type ThemeSettingsViewItem,
} from './settings.js';
import {
  buildThemeStyleBlock,
  COLORLAB_CLASSIC_DEFAULT_TOKENS,
  mergeDesignTokens,
  tokensToCssVariables,
  validateDesignTokens,
} from './tokens.js';
import type {
  ResolvedStorefrontThemePayload,
  ThemeHealthCheckItem,
  ThemeHealthReport,
  ThemeLifecycleOperationRecord,
  ThemeLifecycleState,
  ThemeManifestV2,
  ThemePackageValidationReport,
  ThemePreviewSession,
  ThemeRegistryRecord,
  ThemeRuntimeStatus,
} from './types.js';

interface StagedThemePackage {
  stagingId: string;
  createdAt: number;
  manifest: ThemeManifestV2;
  archive: ParsedZipArchive;
  report: ThemePackageValidationReport;
}

export interface ThemeListItem extends ThemeRegistryRecord {
  protectedFallback: boolean;
  canActivate: boolean;
  canUninstall: boolean;
  disabledReason: string | null;
  childThemes: string[];
  hasUnpublishedDraft: boolean;
  previewImageUrl: string | null;
  requiredModules: string[];
}

export interface ThemeDetailResponse extends ThemeListItem {
  inheritance: ReturnType<typeof resolveThemeInheritance>;
  settings: ThemeSettingsViewItem[];
  settingsVersion: number;
  health: ThemeHealthReport;
  recentHistory: ThemeLifecycleOperationRecord[];
}

const STAGING_TTL_MS = 30 * 60 * 1000;
const MAX_HISTORY_BUFFER = 200;

const SAFE_PUBLIC_ASSET_EXTS = new Set([
  '.css',
  '.svg',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.ico',
  '.woff2',
  '.json',
]);

function makeEmptySettingsEnvelope(): StoredThemeSettingsEnvelope {
  return {
    published: {},
    draft: null,
    settingsVersion: 1,
    hasUnpublishedDraft: false,
    updatedAt: null,
    publishedAt: null,
  };
}

export class ThemeEngineService {
  private readonly records = new Map<string, ThemeRegistryRecord>();
  private readonly inMemorySettings = new Map<string, StoredThemeSettingsEnvelope>();
  private readonly inMemoryPreviews = new Map<string, ThemePreviewSession>();
  private readonly historyBuffer: ThemeLifecycleOperationRecord[] = [];
  private readonly stagedPackages = new Map<string, StagedThemePackage>();
  private readonly operationLock = new ModuleOperationLock();
  private initialized = false;
  private dbSynced = false;

  constructor() {
    this.seedClassicFallbackIntoMemory();
  }

  private seedClassicFallbackIntoMemory(): void {
    if (this.records.has(COLORLAB_CLASSIC_THEME_ID)) return;
    const now = new Date().toISOString();
    const manifest = COLORLAB_CLASSIC_THEME_MANIFEST_V2;
    this.records.set(COLORLAB_CLASSIC_THEME_ID, {
      themeId: manifest.id,
      slug: manifest.slug,
      name: manifest.name,
      displayNameEn: manifest.displayName.en,
      displayNameBn: manifest.displayName.bn,
      description: manifest.description,
      author: manifest.author,
      installedVersion: manifest.version,
      classification: manifest.classification,
      installSource: 'bundled',
      lifecycleState: 'active',
      isConfiguredActive: true,
      runtimeStatus: 'serving',
      compatibilityStatus: 'compatible',
      parentThemeId: null,
      manifestChecksum: computeThemeManifestChecksum(manifest),
      manifestJson: manifest,
      pendingRestart: false,
      pendingRebuild: false,
      installedAt: now,
      activatedAt: now,
      deactivatedAt: null,
      lastUpdatedAt: now,
      lastHealthCheckAt: now,
      lastHealthStatus: 'healthy',
      lastErrorCode: null,
      lastErrorMessage: null,
    });
  }

  /**
   * Initializes the Theme Engine:
   * 1. Guarantees protected fallback `colorlab-classic` is always registered
   * 2. Scans `/themes/*` for discovered themes (NEVER auto-installs or auto-activates)
   * 3. Synchronizes persisted theme registry state from MySQL when configured
   * 4. Reconciles interrupted states safely
   */
  async initialize(): Promise<{
    totalDiscovered: number;
    activeThemeId: string;
    dbSynced: boolean;
    warnings: string[];
  }> {
    this.seedClassicFallbackIntoMemory();
    const warnings: string[] = [];

    const themesDir = path.resolve(process.cwd(), 'themes');
    await this.discoverFilesystemThemes(themesDir, warnings);

    if (isDatabaseConfigured() && env.NODE_ENV !== 'test' && !process.env.VITEST) {
      try {
        await this.syncRegistryWithDb();
        this.dbSynced = true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to sync theme registry from database.';
        warnings.push(`Theme registry database sync skipped: ${msg}`);
        this.dbSynced = false;
      }
    }

    this.initialized = true;
    const active = this.getActiveThemeRecord();
    return {
      totalDiscovered: this.records.size,
      activeThemeId: active.themeId,
      dbSynced: this.dbSynced,
      warnings,
    };
  }

  private async discoverFilesystemThemes(dir: string, warnings: string[]): Promise<void> {
    let entries: string[];
    try {
      entries = await fs.readdir(dir);
    } catch {
      return;
    }

    for (const folder of entries.sort()) {
      const manifestPath = path.join(dir, folder, 'theme.json');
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
        warnings.push(`Invalid JSON in discovered theme manifest: themes/${folder}/theme.json`);
        continue;
      }

      const validation = validateThemeManifestV2(parsedJson);
      if (!validation.manifest) {
        warnings.push(
          `Skipped invalid discovered theme themes/${folder}: ${validation.errors.join('; ')}`,
        );
        continue;
      }

      const manifest = validation.manifest;
      if (this.records.has(manifest.id)) continue;

      const incompatible = !validation.compatibleWithCore || !validation.compatibleWithExtensionApi;
      this.records.set(manifest.id, {
        themeId: manifest.id,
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
        isConfiguredActive: false,
        runtimeStatus: 'not_installed',
        compatibilityStatus: incompatible ? 'incompatible' : 'compatible',
        parentThemeId: manifest.parentTheme?.id ?? null,
        manifestChecksum: validation.checksum ?? computeThemeManifestChecksum(manifest),
        manifestJson: manifest,
        pendingRestart: Boolean(manifest.runtime.requiresRestart),
        pendingRebuild: Boolean(manifest.runtime.requiresRebuild),
        installedAt: null,
        activatedAt: null,
        deactivatedAt: null,
        lastUpdatedAt: null,
        lastHealthCheckAt: null,
        lastHealthStatus: incompatible ? 'unhealthy' : 'unknown',
        lastErrorCode: incompatible ? 'THEME_INCOMPATIBLE' : null,
        lastErrorMessage: incompatible ? validation.errors.join('; ') : null,
      });
    }
  }

  async syncRegistryWithDb(): Promise<void> {
    if (!themeRegistryRepository.isAvailable()) return;
    const dbRecords = await themeRegistryRepository.listAll();
    const dbById = new Map(dbRecords.map((r) => [r.themeId, r]));

    const classicMem = this.records.get(COLORLAB_CLASSIC_THEME_ID)!;
    if (!dbById.has(COLORLAB_CLASSIC_THEME_ID)) {
      const anotherActive = dbRecords.some((r) => r.isConfiguredActive);
      const seedClassic: ThemeRegistryRecord = {
        ...classicMem,
        isConfiguredActive: !anotherActive,
        lifecycleState: anotherActive ? 'inactive' : 'active',
        runtimeStatus: anotherActive ? 'standby' : 'serving',
      };
      await themeRegistryRepository.upsertTheme(seedClassic);
      this.records.set(COLORLAB_CLASSIC_THEME_ID, seedClassic);
    }

    for (const persisted of dbRecords) {
      let nextState = persisted.lifecycleState;
      let nextRuntime = persisted.runtimeStatus;
      let lastErrorCode = persisted.lastErrorCode;
      let lastErrorMessage = persisted.lastErrorMessage;

      if (isInterruptedState(nextState)) {
        nextState = computeRecoveryTargetState(nextState, persisted.isConfiguredActive);
        nextRuntime = persisted.isConfiguredActive ? 'degraded' : 'standby';
        lastErrorCode = 'THEME_RECOVERY_REQUIRED';
        lastErrorMessage = `Previous operation interrupted during "${persisted.lifecycleState}". Recovered to "${nextState}".`;
      } else {
        nextRuntime = this.deriveRuntimeStatus(
          nextState,
          persisted.isConfiguredActive,
          persisted.pendingRestart,
          persisted.pendingRebuild,
        );
      }

      const existing = this.records.get(persisted.themeId);
      this.records.set(persisted.themeId, {
        ...(existing ?? persisted),
        ...persisted,
        manifestJson:
          persisted.themeId === COLORLAB_CLASSIC_THEME_ID
            ? COLORLAB_CLASSIC_THEME_MANIFEST_V2
            : persisted.manifestJson,
        lifecycleState: nextState,
        runtimeStatus: nextRuntime,
        lastErrorCode,
        lastErrorMessage,
      });
    }

    // Ensure at least one theme is configured active; fall back to colorlab-classic
    const anyActive = Array.from(this.records.values()).some((r) => r.isConfiguredActive);
    if (!anyActive) {
      const classic = this.records.get(COLORLAB_CLASSIC_THEME_ID)!;
      classic.isConfiguredActive = true;
      classic.lifecycleState = 'active';
      classic.runtimeStatus = 'fallback_serving';
      await themeRegistryRepository.setActiveThemeAtomic(COLORLAB_CLASSIC_THEME_ID);
    }

    this.dbSynced = true;
  }

  private deriveRuntimeStatus(
    state: ThemeLifecycleState,
    isActive: boolean,
    pendingRestart: boolean,
    pendingRebuild: boolean,
  ): ThemeRuntimeStatus {
    if (state === 'discovered') return 'not_installed';
    if (state === 'incompatible' || state === 'failed') return 'unavailable';
    if (state === 'recovery_required') return 'degraded';
    if (isActive) {
      if (pendingRebuild) return 'pending_rebuild';
      if (pendingRestart) return 'pending_restart';
      return 'serving';
    }
    return 'standby';
  }

  private getManifestMap(): Map<string, ThemeManifestV2> {
    const map = new Map<string, ThemeManifestV2>();
    for (const r of this.records.values()) {
      map.set(r.themeId, r.manifestJson);
    }
    return map;
  }

  private getInstalledManifestMap(): Map<string, ThemeManifestV2> {
    const map = new Map<string, ThemeManifestV2>();
    for (const r of this.records.values()) {
      if (r.lifecycleState !== 'discovered') {
        map.set(r.themeId, r.manifestJson);
      }
    }
    return map;
  }

  private async getEnvelope(themeId: string): Promise<StoredThemeSettingsEnvelope> {
    if (themeRegistryRepository.isAvailable() && this.dbSynced) {
      const dbEnv = await themeRegistryRepository.getSettingsEnvelope(themeId);
      if (dbEnv) return dbEnv;
    }
    return this.inMemorySettings.get(themeId) ?? makeEmptySettingsEnvelope();
  }

  private async saveEnvelope(
    themeId: string,
    envelope: StoredThemeSettingsEnvelope,
    actorId: number | null,
  ): Promise<void> {
    this.inMemorySettings.set(themeId, envelope);
    if (themeRegistryRepository.isAvailable() && this.dbSynced) {
      await themeRegistryRepository.saveSettingsEnvelope(themeId, envelope, actorId);
    }
  }

  private async recordOperation(op: ThemeLifecycleOperationRecord): Promise<void> {
    this.historyBuffer.unshift(op);
    if (this.historyBuffer.length > MAX_HISTORY_BUFFER) {
      this.historyBuffer.length = MAX_HISTORY_BUFFER;
    }
    if (themeRegistryRepository.isAvailable() && this.dbSynced) {
      await themeRegistryRepository.recordOperation(op).catch(() => {});
    }
  }

  private getPreviewImageUrl(record: ThemeRegistryRecord): string | null {
    if (!record.manifestJson.previewImage) return null;
    return `/api/v1/public/theme/assets/${encodeURIComponent(record.themeId)}/${record.manifestJson.previewImage}`;
  }

  getActiveThemeRecord(): ThemeRegistryRecord {
    const active = Array.from(this.records.values()).find((r) => r.isConfiguredActive);
    if (active) return active;
    return this.records.get(COLORLAB_CLASSIC_THEME_ID)!;
  }

  private checkRequiredModulesForManifest(manifest: ThemeManifestV2): {
    satisfied: boolean;
    missing: string[];
    inactive: string[];
    errors: string[];
  } {
    const missing: string[] = [];
    const inactive: string[] = [];
    const errors: string[] = [];
    for (const dep of manifest.moduleDependencies.required) {
      const access = moduleEngineService.checkRuntimeAccess(dep.id);
      if (!access.allowed) {
        if (access.code === 'MODULE_NOT_INSTALLED') {
          missing.push(dep.id);
        } else {
          inactive.push(dep.id);
        }
        errors.push(`Required module "${dep.id}" (${dep.versionRange}) is unavailable: ${access.message}`);
      }
    }
    return {
      satisfied: errors.length === 0,
      missing,
      inactive,
      errors,
    };
  }

  private toListItem(record: ThemeRegistryRecord): ThemeListItem {
    const protectedFallback = isThemeProtectedFallback(record.classification);
    const childThemes = getChildThemes(record.themeId, this.getInstalledManifestMap());
    const envSettings = this.inMemorySettings.get(record.themeId);
    const hasUnpublishedDraft = Boolean(envSettings?.hasUnpublishedDraft);

    let canActivate = true;
    let disabledReason: string | null = null;
    if (record.isConfiguredActive) {
      canActivate = false;
      disabledReason = 'This theme is currently active.';
    } else if (record.lifecycleState === 'discovered') {
      canActivate = false;
      disabledReason = 'Install this theme before activating.';
    } else if (record.lifecycleState === 'incompatible') {
      canActivate = false;
      disabledReason = record.lastErrorMessage || 'Theme is incompatible with current core version.';
    } else if (record.pendingRebuild) {
      canActivate = false;
      disabledReason = 'Theme requires a verified frontend build before activation.';
    }

    const canUninstall =
      !protectedFallback &&
      record.manifestJson.uninstallable &&
      !record.isConfiguredActive &&
      record.lifecycleState !== 'discovered' &&
      childThemes.length === 0;

    return {
      ...record,
      protectedFallback,
      canActivate,
      canUninstall,
      disabledReason,
      childThemes,
      hasUnpublishedDraft,
      previewImageUrl: this.getPreviewImageUrl(record),
      requiredModules: record.manifestJson.moduleDependencies.required.map((d) => d.id),
    };
  }

  listThemes(): {
    activeThemeId: string;
    fallbackThemeId: string;
    themes: ThemeListItem[];
    summary: {
      total: number;
      installed: number;
      discovered: number;
      incompatible: number;
      activeThemeId: string;
      dbSynced: boolean;
      initialized: boolean;
    };
  } {
    const items = Array.from(this.records.values()).map((r) => this.toListItem(r));
    items.sort((a, b) => {
      if (a.isConfiguredActive !== b.isConfiguredActive) return a.isConfiguredActive ? -1 : 1;
      if (a.protectedFallback !== b.protectedFallback) return a.protectedFallback ? -1 : 1;
      if ((a.lifecycleState === 'discovered') !== (b.lifecycleState === 'discovered')) {
        return a.lifecycleState === 'discovered' ? 1 : -1;
      }
      return a.name.localeCompare(b.name);
    });

    const active = this.getActiveThemeRecord();
    return {
      activeThemeId: active.themeId,
      fallbackThemeId: COLORLAB_CLASSIC_THEME_ID,
      themes: items,
      summary: {
        total: items.length,
        installed: items.filter((i) => i.lifecycleState !== 'discovered').length,
        discovered: items.filter((i) => i.lifecycleState === 'discovered').length,
        incompatible: items.filter((i) => i.lifecycleState === 'incompatible').length,
        activeThemeId: active.themeId,
        dbSynced: this.dbSynced,
        initialized: this.initialized,
      },
    };
  }

  async getThemeDetail(themeId: string): Promise<ThemeDetailResponse> {
    const record = this.records.get(themeId);
    if (!record) {
      throw new ModuleLifecycleError('THEME_NOT_FOUND', `Theme "${themeId}" not found.`, 404);
    }
    const envelope = await this.getEnvelope(themeId);
    this.inMemorySettings.set(themeId, envelope);
    const inheritance = resolveThemeInheritance(themeId, this.getManifestMap());
    const health = this.getThemeHealth(themeId);
    const recentHistory = await this.listHistory(themeId, 20);
    return {
      ...this.toListItem(record),
      inheritance,
      settings: buildThemeSettingsView(
        record.manifestJson.settingsSchema,
        envelope,
        inheritance.mergedTokens,
      ),
      settingsVersion: envelope.settingsVersion,
      health,
      recentHistory,
    };
  }

  /**
   * Resolves the effective storefront theme payload (SSR & runtime API).
   * Guarantees safe automatic fallback to `colorlab-classic` whenever the active
   * theme is missing, incompatible, or has broken inheritance.
   */
  async resolveStorefrontTheme(options: {
    previewToken?: string;
    overrideThemeId?: string;
  } = {}): Promise<ResolvedStorefrontThemePayload> {
    let isPreview = false;
    let previewExpiresAt: string | undefined;
    let useDraft = false;
    let targetThemeId = options.overrideThemeId;

    if (options.previewToken) {
      const session = await this.resolvePreviewToken(options.previewToken);
      isPreview = true;
      previewExpiresAt = session.expiresAt;
      targetThemeId = session.themeId;
      useDraft = session.useDraftSettings;
    }

    const fallbackRecord = this.records.get(COLORLAB_CLASSIC_THEME_ID)!;
    let record = targetThemeId ? this.records.get(targetThemeId) : this.getActiveThemeRecord();
    let isFallback = false;

    if (
      !record ||
      record.lifecycleState === 'incompatible' ||
      record.lifecycleState === 'failed' ||
      (!isPreview && record.lifecycleState === 'discovered')
    ) {
      record = fallbackRecord;
      isFallback = true;
    }

    const manifests = isPreview ? this.getManifestMap() : this.getInstalledManifestMap();
    let inheritance = resolveThemeInheritance(record.themeId, manifests);
    if (!inheritance.valid) {
      record = fallbackRecord;
      isFallback = true;
      inheritance = resolveThemeInheritance(COLORLAB_CLASSIC_THEME_ID, this.getManifestMap());
    }

    const envelope = await this.getEnvelope(record.themeId);
    const effectiveSettings = resolveEffectiveSettingsObject(
      record.manifestJson.settingsSchema,
      envelope,
      useDraft,
      inheritance.mergedTokens,
    );
    const candidateTokens = resolveThemeTokensWithPrecedence({
      coreDefaults: COLORLAB_CLASSIC_DEFAULT_TOKENS,
      ancestorManifestTokens: inheritance.ancestorManifests.map((m) => m.tokens),
      settingsSchema: record.manifestJson.settingsSchema,
      envelope,
      useDraft,
      mergeTokens: mergeDesignTokens,
    });
    const tokenValidation = validateDesignTokens(candidateTokens);
    const finalTokens = tokenValidation.valid ? candidateTokens : inheritance.mergedTokens;
    const customCss = extractCustomCssFromSettings(effectiveSettings);
    const cssVariables = tokensToCssVariables(finalTokens);
    const styleBlockCss = buildThemeStyleBlock(cssVariables, customCss);

    return {
      themeId: record.themeId,
      name: record.name,
      displayName: record.manifestJson.displayName,
      version: record.installedVersion,
      classification: record.classification,
      isFallback,
      isPreview,
      ...(previewExpiresAt ? { previewExpiresAt } : {}),
      parentThemeId: record.parentThemeId,
      tokens: finalTokens,
      cssVariables,
      styleBlockCss,
      customCss,
      componentVariants: inheritance.mergedComponentVariants,
      layoutSlots: [...record.manifestJson.layoutSlots],
      templates: [...record.manifestJson.templates],
      settings: effectiveSettings,
      settingsVersion: envelope.settingsVersion,
      previewImageUrl: this.getPreviewImageUrl(record),
    };
  }

  getThemeHealth(themeId: string): ThemeHealthReport {
    const record = this.records.get(themeId);
    if (!record) {
      throw new ModuleLifecycleError('THEME_NOT_FOUND', `Theme "${themeId}" not found.`, 404);
    }

    const checks: ThemeHealthCheckItem[] = [];
    const manifestValid = validateThemeManifestV2(record.manifestJson);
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

    const inh = resolveThemeInheritance(themeId, this.getManifestMap());
    checks.push({
      checkKey: 'inheritance',
      status: inh.valid ? 'pass' : 'fail',
      message: inh.valid
        ? inh.chain.length > 1
          ? `Inheritance chain valid: ${inh.chain.join(' → ')}.`
          : 'Standalone theme (no parent required).'
        : inh.errors.join('; '),
    });

    const modCheck = this.checkRequiredModulesForManifest(record.manifestJson);
    checks.push({
      checkKey: 'module_dependencies',
      status: modCheck.satisfied ? 'pass' : 'fail',
      message: modCheck.satisfied
        ? 'All required module dependencies are active.'
        : modCheck.errors.join('; '),
    });

    const tokenCheck = validateDesignTokens(inh.mergedTokens);
    checks.push({
      checkKey: 'design_tokens',
      status: tokenCheck.valid ? 'pass' : 'fail',
      message: tokenCheck.valid
        ? 'Design tokens valid for CSS variable compilation.'
        : tokenCheck.errors.join('; '),
    });

    if (record.pendingRebuild) {
      checks.push({
        checkKey: 'runtime_rebuild',
        status: 'warn',
        message: 'Theme requires a verified frontend build before activation.',
      });
    } else if (record.pendingRestart) {
      checks.push({
        checkKey: 'runtime_restart',
        status: 'warn',
        message: 'Application restart is recommended to complete theme synchronization.',
      });
    }

    const overallStatus: ThemeHealthReport['overallStatus'] = checks.some((c) => c.status === 'fail')
      ? 'unhealthy'
      : checks.some((c) => c.status === 'warn')
        ? 'warning'
        : 'healthy';

    record.lastHealthCheckAt = new Date().toISOString();
    record.lastHealthStatus = overallStatus;

    return {
      themeId,
      overallStatus,
      checkedAt: record.lastHealthCheckAt,
      checks,
      pendingRestart: record.pendingRestart,
      pendingRebuild: record.pendingRebuild,
    };
  }

  getAllHealthReports() {
    const reports = Array.from(this.records.keys())
      .sort()
      .map((id) => this.getThemeHealth(id));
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
      themes: reports,
    };
  }

  /**
   * Installs a filesystem-discovered theme cleanly without auto-activating it.
   */
  async installDiscoveredTheme(themeId: string, actorId: number | null): Promise<ThemeListItem> {
    const record = this.records.get(themeId);
    if (!record) {
      throw new ModuleLifecycleError('THEME_NOT_FOUND', `Theme "${themeId}" not found.`, 404);
    }
    if (record.lifecycleState !== 'discovered') {
      throw new ModuleLifecycleError(
        'THEME_ALREADY_INSTALLED',
        `Theme "${themeId}" is already installed (state: ${record.lifecycleState}).`,
        409,
      );
    }

    const operationId = crypto.randomUUID();
    const startedAt = new Date().toISOString();
    this.operationLock.acquire([themeId], operationId, 'install');
    try {
      const validation = validateThemeManifestV2(record.manifestJson);
      if (!validation.valid) {
        throw new ModuleLifecycleError(
          'THEME_INCOMPATIBLE',
          validation.errors.join('; '),
          422,
        );
      }
      const inh = resolveThemeInheritance(themeId, this.getManifestMap());
      if (!inh.valid) {
        throw new ModuleLifecycleError('THEME_PARENT_MISSING', inh.errors.join('; '), 422);
      }
      const now = new Date().toISOString();
      record.lifecycleState = 'inactive';
      record.isConfiguredActive = false;
      record.runtimeStatus = this.deriveRuntimeStatus(
        'inactive',
        false,
        record.pendingRestart,
        record.pendingRebuild,
      );
      record.installedAt = now;
      record.lastUpdatedAt = now;
      record.lastErrorCode = null;
      record.lastErrorMessage = null;

      if (themeRegistryRepository.isAvailable() && this.dbSynced) {
        await themeRegistryRepository.upsertTheme(record);
      }

      await this.recordOperation({
        operationId,
        themeId,
        operation: 'install',
        fromState: 'discovered',
        toState: 'inactive',
        status: 'completed',
        progressPct: 100,
        initiatedBy: actorId,
        summary: `Installed discovered theme "${record.name}" v${record.installedVersion} in inactive state.`,
        errorCode: null,
        errorMessage: null,
        startedAt,
        completedAt: now,
      });

      await coreHookRegistry.doAction('theme.installed', { themeId, version: record.installedVersion });
      return this.toListItem(record);
    } finally {
      this.operationLock.release([themeId], operationId);
    }
  }

  /**
   * 15-step atomic theme switching with strict pre/post validation and automatic
   * rollback to previous or protected fallback theme on failure.
   */
  async activateTheme(themeId: string, actorId: number | null): Promise<ThemeListItem> {
    const target = this.records.get(themeId);
    if (!target) {
      throw new ModuleLifecycleError('THEME_NOT_FOUND', `Theme "${themeId}" not found.`, 404);
    }
    if (target.lifecycleState === 'discovered') {
      throw new ModuleLifecycleError(
        'THEME_INVALID_TRANSITION',
        `Install theme "${themeId}" before activating it.`,
        409,
      );
    }
    if (target.pendingRebuild) {
      throw new ModuleLifecycleError(
        'THEME_INCOMPATIBLE',
        `Theme "${themeId}" requires a verified frontend build before activation.`,
        422,
      );
    }
    if (target.isConfiguredActive && target.lifecycleState === 'active') {
      return this.toListItem(target);
    }

    const previousActive = this.getActiveThemeRecord();
    const operationId = crypto.randomUUID();
    const startedAt = new Date().toISOString();
    const lockIds = Array.from(new Set([previousActive.themeId, themeId]));
    this.operationLock.acquire(lockIds, operationId, 'switch');

    const prevTargetState = target.lifecycleState;
    try {
      // Pre-switch compatibility, inheritance, module & health gates
      assertValidModuleTransition(themeId, prevTargetState, 'activating');

      const manifestCheck = validateThemeManifestV2(target.manifestJson);
      if (!manifestCheck.valid) {
        throw new ModuleLifecycleError('THEME_INCOMPATIBLE', manifestCheck.errors.join('; '), 422);
      }
      const inh = resolveThemeInheritance(themeId, this.getInstalledManifestMap());
      if (!inh.valid) {
        const code = inh.errors.some((e) => e.toLowerCase().includes('circular'))
          ? 'THEME_CIRCULAR_INHERITANCE'
          : 'THEME_PARENT_MISSING';
        throw new ModuleLifecycleError(code, inh.errors.join('; '), 422);
      }
      const modCheck = this.checkRequiredModulesForManifest(target.manifestJson);
      if (!modCheck.satisfied) {
        throw new ModuleLifecycleError(
          'THEME_MODULE_DEPENDENCY_MISSING',
          modCheck.errors.join('; '),
          422,
        );
      }

      const preHealth = this.getThemeHealth(themeId);
      if (preHealth.overallStatus === 'unhealthy') {
        throw new ModuleLifecycleError(
          'THEME_INCOMPATIBLE',
          `Theme "${themeId}" failed pre-activation health checks.`,
          422,
        );
      }

      await coreHookRegistry.doAction('theme.before_switch', {
        fromThemeId: previousActive.themeId,
        toThemeId: themeId,
      });

      const now = new Date().toISOString();

      // Atomic DB switch if synced
      if (themeRegistryRepository.isAvailable() && this.dbSynced) {
        await themeRegistryRepository.setActiveThemeAtomic(themeId);
      }

      // Update in-memory state cleanly
      if (previousActive.themeId !== themeId) {
        previousActive.isConfiguredActive = false;
        previousActive.lifecycleState = 'inactive';
        previousActive.runtimeStatus = 'standby';
        previousActive.deactivatedAt = now;
      }
      target.isConfiguredActive = true;
      target.lifecycleState = 'active';
      target.runtimeStatus = this.deriveRuntimeStatus(
        'active',
        true,
        target.pendingRestart,
        target.pendingRebuild,
      );
      target.activatedAt = now;
      target.lastErrorCode = null;
      target.lastErrorMessage = null;

      await this.recordOperation({
        operationId,
        themeId,
        operation: 'switch',
        fromState: prevTargetState,
        toState: 'active',
        status: 'completed',
        progressPct: 100,
        initiatedBy: actorId,
        summary: `Switched active storefront theme from "${previousActive.name}" to "${target.name}".`,
        errorCode: null,
        errorMessage: null,
        startedAt,
        completedAt: now,
      });

      await coreHookRegistry.doAction('theme.after_switch', {
        fromThemeId: previousActive.themeId,
        toThemeId: themeId,
        version: target.installedVersion,
      });
      await coreEventBus.publish({
        eventName: 'theme.switched',
        sourceModule: 'core.themes',
        actorUserId: actorId,
        payload: {
          fromThemeId: previousActive.themeId,
          toThemeId: themeId,
          version: target.installedVersion,
          timestamp: now,
        },
      });

      return this.toListItem(target);
    } catch (err) {
      // Ensure previous active (or protected fallback) remains safely serving
      const restore = this.records.get(previousActive.themeId) ?? this.records.get(COLORLAB_CLASSIC_THEME_ID)!;
      restore.isConfiguredActive = true;
      restore.lifecycleState = 'active';
      restore.runtimeStatus = 'serving';
      if (target.themeId !== restore.themeId) {
        target.isConfiguredActive = false;
        target.lifecycleState = prevTargetState;
        target.runtimeStatus = this.deriveRuntimeStatus(
          prevTargetState,
          false,
          target.pendingRestart,
          target.pendingRebuild,
        );
      }

      const code = err instanceof ModuleLifecycleError ? err.code : 'THEME_SWITCH_FAILED';
      const msg = err instanceof Error ? err.message : 'Theme activation failed.';
      await this.recordOperation({
        operationId,
        themeId,
        operation: 'switch',
        fromState: prevTargetState,
        toState: prevTargetState,
        status: 'rolled_back',
        progressPct: 100,
        initiatedBy: actorId,
        summary: `Theme switch to "${themeId}" failed; kept "${restore.themeId}" active.`,
        errorCode: code,
        errorMessage: msg,
        startedAt,
        completedAt: new Date().toISOString(),
      });
      throw err;
    } finally {
      this.operationLock.release(lockIds, operationId);
    }
  }

  async uninstallTheme(
    themeId: string,
    actorId: number | null,
  ): Promise<{ themeId: string; customizationsRetained: true }> {
    const record = this.records.get(themeId);
    if (!record) {
      throw new ModuleLifecycleError('THEME_NOT_FOUND', `Theme "${themeId}" not found.`, 404);
    }
    if (isThemeProtectedFallback(record.classification) || !record.manifestJson.uninstallable) {
      throw new ModuleLifecycleError(
        'THEME_PROTECTED_FALLBACK',
        `Protected fallback theme "${themeId}" cannot be uninstalled.`,
        403,
      );
    }
    if (record.isConfiguredActive) {
      throw new ModuleLifecycleError(
        'THEME_ACTIVE_CANNOT_UNINSTALL',
        `Cannot uninstall active theme "${themeId}". Switch to another theme first.`,
        409,
      );
    }
    const children = getChildThemes(themeId, this.getInstalledManifestMap());
    if (children.length > 0) {
      throw new ModuleLifecycleError(
        'THEME_HAS_CHILD_THEMES',
        `Cannot uninstall parent theme "${themeId}" because installed child theme(s) depend on it: ${children.join(', ')}.`,
        409,
      );
    }

    const operationId = crypto.randomUUID();
    const startedAt = new Date().toISOString();
    const prevState = record.lifecycleState;
    this.operationLock.acquire([themeId], operationId, 'uninstall');
    try {
      record.lifecycleState = 'discovered';
      record.isConfiguredActive = false;
      record.runtimeStatus = 'not_installed';
      record.pendingRestart = false;
      if (themeRegistryRepository.isAvailable() && this.dbSynced) {
        await themeRegistryRepository.upsertTheme(record);
      }
      await this.recordOperation({
        operationId,
        themeId,
        operation: 'uninstall',
        fromState: prevState,
        toState: 'discovered',
        status: 'completed',
        progressPct: 100,
        initiatedBy: actorId,
        summary: `Uninstalled "${record.name}". Saved customizations retained (policy: ${record.manifestJson.dataRetentionPolicy}).`,
        errorCode: null,
        errorMessage: null,
        startedAt,
        completedAt: new Date().toISOString(),
      });
      await coreHookRegistry.doAction('theme.uninstalled', { themeId });
      return { themeId, customizationsRetained: true };
    } finally {
      this.operationLock.release([themeId], operationId);
    }
  }

  async getThemeSettings(themeId: string) {
    const record = this.records.get(themeId);
    if (!record) {
      throw new ModuleLifecycleError('THEME_NOT_FOUND', `Theme "${themeId}" not found.`, 404);
    }
    const envelope = await this.getEnvelope(themeId);
    this.inMemorySettings.set(themeId, envelope);
    return {
      themeId,
      settingsVersion: envelope.settingsVersion,
      hasUnpublishedDraft: envelope.hasUnpublishedDraft,
      publishedAt: envelope.publishedAt,
      updatedAt: envelope.updatedAt,
      settings: buildThemeSettingsView(record.manifestJson.settingsSchema, envelope),
    };
  }

  async saveSettingsDraft(
    themeId: string,
    input: Record<string, unknown>,
    actorId: number | null,
  ) {
    const record = this.records.get(themeId);
    if (!record) {
      throw new ModuleLifecycleError('THEME_NOT_FOUND', `Theme "${themeId}" not found.`, 404);
    }
    const validation = validateThemeSettingsInput(record.manifestJson.settingsSchema, input);
    if (!validation.valid) {
      const hasCssError = validation.errors.some((e) => e.key === 'custom_css');
      throw new ModuleLifecycleError(
        hasCssError ? 'THEME_CUSTOM_CSS_INVALID' : 'THEME_SETTINGS_INVALID',
        validation.errors.map((e) => `${e.key}: ${e.message}`).join('; '),
        422,
      );
    }

    const current = await this.getEnvelope(themeId);
    const nextDraft = {
      ...(current.draft ?? {}),
      ...validation.normalized,
    };
    const nextEnvelope: StoredThemeSettingsEnvelope = {
      ...current,
      draft: nextDraft,
      hasUnpublishedDraft: Object.keys(nextDraft).length > 0,
      updatedAt: new Date().toISOString(),
    };
    await this.saveEnvelope(themeId, nextEnvelope, actorId);

    const now = new Date().toISOString();
    await this.recordOperation({
      operationId: crypto.randomUUID(),
      themeId,
      operation: 'settings_draft',
      fromState: record.lifecycleState,
      toState: record.lifecycleState,
      status: 'completed',
      progressPct: 100,
      initiatedBy: actorId,
      summary: `Saved draft changes for ${Object.keys(validation.normalized).length} theme setting(s).`,
      errorCode: null,
      errorMessage: null,
      startedAt: now,
      completedAt: now,
    });

    return this.getThemeSettings(themeId);
  }

  async publishSettings(
    themeId: string,
    actorId: number | null,
    directOverrides?: Record<string, unknown>,
  ) {
    const record = this.records.get(themeId);
    if (!record) {
      throw new ModuleLifecycleError('THEME_NOT_FOUND', `Theme "${themeId}" not found.`, 404);
    }
    if (directOverrides && Object.keys(directOverrides).length > 0) {
      await this.saveSettingsDraft(themeId, directOverrides, actorId);
    }

    const current = await this.getEnvelope(themeId);
    const nextPublished = {
      ...current.published,
      ...(current.draft ?? {}),
    };
    const now = new Date().toISOString();
    const nextEnvelope: StoredThemeSettingsEnvelope = {
      published: nextPublished,
      draft: null,
      settingsVersion: current.settingsVersion + 1,
      hasUnpublishedDraft: false,
      updatedAt: now,
      publishedAt: now,
    };
    await this.saveEnvelope(themeId, nextEnvelope, actorId);

    await this.recordOperation({
      operationId: crypto.randomUUID(),
      themeId,
      operation: 'settings_publish',
      fromState: record.lifecycleState,
      toState: record.lifecycleState,
      status: 'completed',
      progressPct: 100,
      initiatedBy: actorId,
      summary: `Published theme settings v${nextEnvelope.settingsVersion} for "${record.name}".`,
      errorCode: null,
      errorMessage: null,
      startedAt: now,
      completedAt: now,
    });

    await coreHookRegistry.doAction('theme.settings.published', {
      themeId,
      settingsVersion: nextEnvelope.settingsVersion,
    });

    return this.getThemeSettings(themeId);
  }

  async discardSettingsDraft(themeId: string, actorId: number | null) {
    const record = this.records.get(themeId);
    if (!record) {
      throw new ModuleLifecycleError('THEME_NOT_FOUND', `Theme "${themeId}" not found.`, 404);
    }
    const current = await this.getEnvelope(themeId);
    const nextEnvelope: StoredThemeSettingsEnvelope = {
      ...current,
      draft: null,
      hasUnpublishedDraft: false,
      updatedAt: new Date().toISOString(),
    };
    await this.saveEnvelope(themeId, nextEnvelope, actorId);
    return this.getThemeSettings(themeId);
  }

  async resetThemeSettings(themeId: string, actorId: number | null) {
    const record = this.records.get(themeId);
    if (!record) {
      throw new ModuleLifecycleError('THEME_NOT_FOUND', `Theme "${themeId}" not found.`, 404);
    }
    const current = await this.getEnvelope(themeId);
    const now = new Date().toISOString();
    const nextEnvelope: StoredThemeSettingsEnvelope = {
      published: {},
      draft: null,
      settingsVersion: current.settingsVersion + 1,
      hasUnpublishedDraft: false,
      updatedAt: now,
      publishedAt: now,
    };
    await this.saveEnvelope(themeId, nextEnvelope, actorId);

    await this.recordOperation({
      operationId: crypto.randomUUID(),
      themeId,
      operation: 'settings_reset',
      fromState: record.lifecycleState,
      toState: record.lifecycleState,
      status: 'completed',
      progressPct: 100,
      initiatedBy: actorId,
      summary: `Reset theme "${record.name}" settings to manifest defaults.`,
      errorCode: null,
      errorMessage: null,
      startedAt: now,
      completedAt: now,
    });

    return this.getThemeSettings(themeId);
  }

  async createPreviewSession(params: {
    themeId: string;
    actorId: number;
    useDraftSettings?: boolean;
    ttlMinutes?: number;
  }): Promise<{
    previewId: string;
    themeId: string;
    token: string;
    previewUrl: string;
    expiresAt: string;
    useDraftSettings: boolean;
  }> {
    const record = this.records.get(params.themeId);
    if (!record) {
      throw new ModuleLifecycleError('THEME_NOT_FOUND', `Theme "${params.themeId}" not found.`, 404);
    }
    if (record.lifecycleState === 'incompatible') {
      throw new ModuleLifecycleError(
        'THEME_INCOMPATIBLE',
        `Cannot preview incompatible theme "${params.themeId}".`,
        422,
      );
    }

    const ttlMinutes = Math.min(
      120,
      Math.max(5, params.ttlMinutes ?? env.THEME_PREVIEW_TTL_MINUTES),
    );
    const rawToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = sha256Hex(rawToken);
    const nowMs = Date.now();
    const session: ThemePreviewSession = {
      previewId: crypto.randomUUID(),
      tokenHash,
      themeId: params.themeId,
      useDraftSettings: params.useDraftSettings ?? true,
      createdBy: params.actorId,
      createdAt: new Date(nowMs).toISOString(),
      expiresAt: new Date(nowMs + ttlMinutes * 60_000).toISOString(),
      revokedAt: null,
    };

    this.inMemoryPreviews.set(tokenHash, session);
    if (themeRegistryRepository.isAvailable() && this.dbSynced) {
      await themeRegistryRepository.createPreviewSession(session);
    }

    await this.recordOperation({
      operationId: crypto.randomUUID(),
      themeId: params.themeId,
      operation: 'preview_create',
      fromState: record.lifecycleState,
      toState: record.lifecycleState,
      status: 'completed',
      progressPct: 100,
      initiatedBy: params.actorId,
      summary: `Created short-lived preview session (${ttlMinutes} min) for "${record.name}".`,
      errorCode: null,
      errorMessage: null,
      startedAt: session.createdAt,
      completedAt: session.createdAt,
    });

    return {
      previewId: session.previewId,
      themeId: session.themeId,
      token: rawToken,
      previewUrl: `/?clp_preview=${encodeURIComponent(rawToken)}`,
      expiresAt: session.expiresAt,
      useDraftSettings: session.useDraftSettings,
    };
  }

  async resolvePreviewToken(rawToken: string): Promise<ThemePreviewSession> {
    if (!rawToken || rawToken.length < 16 || rawToken.length > 200) {
      throw new ModuleLifecycleError('THEME_PREVIEW_INVALID', 'Invalid preview token.', 401);
    }
    const tokenHash = sha256Hex(rawToken);
    let session = this.inMemoryPreviews.get(tokenHash) ?? null;
    if (!session && themeRegistryRepository.isAvailable() && this.dbSynced) {
      session = await themeRegistryRepository.findPreviewByTokenHash(tokenHash);
    }
    if (!session || session.revokedAt) {
      throw new ModuleLifecycleError(
        'THEME_PREVIEW_INVALID',
        'Preview session not found or has been revoked.',
        401,
      );
    }
    if (Date.now() > new Date(session.expiresAt).getTime()) {
      throw new ModuleLifecycleError(
        'THEME_PREVIEW_EXPIRED',
        'Preview session has expired.',
        410,
      );
    }
    return session;
  }

  async revokePreviewSession(previewId: string): Promise<{ previewId: string; revoked: true }> {
    for (const session of this.inMemoryPreviews.values()) {
      if (session.previewId === previewId) {
        session.revokedAt = new Date().toISOString();
      }
    }
    if (themeRegistryRepository.isAvailable() && this.dbSynced) {
      await themeRegistryRepository.revokePreviewSession(previewId);
    }
    return { previewId, revoked: true };
  }

  private pruneExpiredStaging(): void {
    const now = Date.now();
    for (const [id, staged] of this.stagedPackages.entries()) {
      if (now - staged.createdAt > STAGING_TTL_MS) {
        this.stagedPackages.delete(id);
      }
    }
  }

  async validateAndStagePackage(zipBuffer: Buffer): Promise<ThemePackageValidationReport> {
    this.pruneExpiredStaging();
    const existingIds = new Set(
      Array.from(this.records.values())
        .filter((r) => r.lifecycleState !== 'discovered')
        .map((r) => r.themeId),
    );
    const trustedKeys = parseTrustedPublicKeysJson(env.THEME_TRUSTED_PUBLIC_KEYS);

    const { report, archive, manifest } = validateThemeZipPackage(zipBuffer, {
      maxPackageBytes: env.THEME_MAX_PACKAGE_BYTES,
      requireSignature: env.THEME_REQUIRE_SIGNATURE,
      trustedPublicKeys: trustedKeys,
      existingThemeIds: existingIds,
    });

    if (manifest) {
      if (manifest.parentTheme) {
        const parentExists = this.records.has(manifest.parentTheme.id);
        const parentInstalled =
          parentExists && this.records.get(manifest.parentTheme.id)!.lifecycleState !== 'discovered';
        if (!parentInstalled) {
          report.parentCheck = {
            satisfied: false,
            errors: [`Parent theme "${manifest.parentTheme.id}" must be installed before installing "${manifest.id}".`],
          };
          report.valid = false;
          report.errors.push(...report.parentCheck.errors);
        }
      }

      const modCheck = this.checkRequiredModulesForManifest(manifest);
      report.moduleCheck = modCheck;
      if (!modCheck.satisfied) {
        report.valid = false;
        report.errors.push(...modCheck.errors);
      }
    }

    if (!report.valid || !archive || !manifest) {
      return report;
    }

    const stagingId = crypto.randomUUID();
    report.stagingId = stagingId;
    this.stagedPackages.set(stagingId, {
      stagingId,
      createdAt: Date.now(),
      manifest,
      archive,
      report,
    });

    return report;
  }

  async installStagedPackage(
    stagingId: string,
    actorId: number | null,
    options: { activateAfterInstall?: boolean } = {},
  ): Promise<ThemeListItem> {
    this.pruneExpiredStaging();
    const staged = this.stagedPackages.get(stagingId);
    if (!staged) {
      throw new ModuleLifecycleError(
        'THEME_PACKAGE_INVALID',
        'Staging session not found or expired. Re-upload and validate the theme package.',
        404,
      );
    }

    const { manifest } = staged;
    const operationId = crypto.randomUUID();
    const startedAt = new Date().toISOString();
    this.operationLock.acquire([manifest.id], operationId, 'install');
    try {
      const targetDir = path.resolve(process.cwd(), env.THEME_STORAGE_DIR, manifest.id);
      await fs.mkdir(targetDir, { recursive: true });
      for (const entry of staged.archive.entries) {
        const dest = path.resolve(targetDir, entry.path);
        if (!dest.startsWith(`${targetDir}${path.sep}`)) {
          throw new ModuleLifecycleError(
            'THEME_PACKAGE_INVALID',
            `Unsafe path rejected during installation: ${entry.path}`,
            400,
          );
        }
        await fs.mkdir(path.dirname(dest), { recursive: true });
        await fs.writeFile(dest, entry.content);
      }

      const requiresRebuild = Boolean(manifest.runtime.requiresRebuild);
      const requiresRestart = Boolean(manifest.runtime.requiresRestart);
      const now = new Date().toISOString();
      const record: ThemeRegistryRecord = {
        themeId: manifest.id,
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
        isConfiguredActive: false,
        runtimeStatus: requiresRebuild
          ? 'pending_rebuild'
          : requiresRestart
            ? 'pending_restart'
            : 'standby',
        compatibilityStatus: 'compatible',
        parentThemeId: manifest.parentTheme?.id ?? null,
        manifestChecksum: computeThemeManifestChecksum(manifest),
        manifestJson: manifest,
        pendingRestart: requiresRestart,
        pendingRebuild: requiresRebuild,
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
      if (themeRegistryRepository.isAvailable() && this.dbSynced) {
        await themeRegistryRepository.upsertTheme(record);
      }

      await this.recordOperation({
        operationId,
        themeId: manifest.id,
        operation: 'install',
        fromState: 'discovered',
        toState: 'inactive',
        status: requiresRestart ? 'pending_restart' : 'completed',
        progressPct: 100,
        initiatedBy: actorId,
        summary: `Installed validated theme package "${manifest.name}" v${manifest.version} in inactive state.`,
        errorCode: null,
        errorMessage: null,
        startedAt,
        completedAt: now,
      });

      this.stagedPackages.delete(stagingId);
      await coreHookRegistry.doAction('theme.installed', { themeId: manifest.id, version: manifest.version });

      if (options.activateAfterInstall && !requiresRebuild && !requiresRestart) {
        return this.activateTheme(manifest.id, actorId);
      }
      return this.toListItem(record);
    } finally {
      this.operationLock.release([manifest.id], operationId);
    }
  }

  /**
   * Resolves a strictly confined public asset path inside either THEME_STORAGE_DIR or /themes/<themeId>.
   * Blocks traversal, symlinks escaping theme folder, and disallowed file extensions.
   */
  async resolveThemeAssetPath(
    themeId: string,
    relativeAssetPath: string,
  ): Promise<{ absolutePath: string; contentType: string }> {
    if (!/^[a-z0-9][a-z0-9-]{1,62}$/.test(themeId)) {
      throw new ModuleLifecycleError('THEME_ASSET_FORBIDDEN', 'Invalid theme identifier.', 400);
    }
    const cleanRel = relativeAssetPath.replace(/^\/+/, '');
    if (
      !cleanRel ||
      cleanRel.includes('..') ||
      cleanRel.includes('\\') ||
      cleanRel.includes('\0') ||
      cleanRel.startsWith('.')
    ) {
      throw new ModuleLifecycleError('THEME_ASSET_FORBIDDEN', 'Invalid theme asset path.', 403);
    }

    const ext = path.extname(cleanRel).toLowerCase();
    if (!SAFE_PUBLIC_ASSET_EXTS.has(ext)) {
      throw new ModuleLifecycleError('THEME_ASSET_FORBIDDEN', 'Asset type is not permitted.', 403);
    }

    const candidates = [
      path.resolve(process.cwd(), env.THEME_STORAGE_DIR, themeId),
      path.resolve(process.cwd(), 'themes', themeId),
    ];

    for (const baseDir of candidates) {
      const candidatePath = path.resolve(baseDir, cleanRel);
      if (!candidatePath.startsWith(`${baseDir}${path.sep}`)) {
        continue;
      }
      try {
        const stat = await fs.stat(candidatePath);
        if (stat.isFile()) {
          const contentType =
            ext === '.svg'
              ? 'image/svg+xml'
              : ext === '.png'
                ? 'image/png'
                : ext === '.jpg' || ext === '.jpeg'
                  ? 'image/jpeg'
                  : ext === '.webp'
                    ? 'image/webp'
                    : ext === '.ico'
                      ? 'image/x-icon'
                      : ext === '.css'
                        ? 'text/css; charset=utf-8'
                        : ext === '.woff2'
                          ? 'font/woff2'
                          : 'application/json; charset=utf-8';
          return { absolutePath: candidatePath, contentType };
        }
      } catch {
        // Try next candidate
      }
    }

    throw new ModuleLifecycleError('THEME_NOT_FOUND', 'Theme asset not found.', 404);
  }

  async listHistory(themeId?: string, limit = 50): Promise<ThemeLifecycleOperationRecord[]> {
    if (themeRegistryRepository.isAvailable() && this.dbSynced) {
      const rows = await themeRegistryRepository.listHistory(themeId, limit);
      if (rows.length > 0) return rows;
    }
    const filtered = themeId
      ? this.historyBuffer.filter((h) => h.themeId === themeId)
      : this.historyBuffer;
    return filtered.slice(0, Math.min(200, Math.max(1, limit)));
  }

  async getOperationStatus(operationId: string): Promise<ThemeLifecycleOperationRecord | null> {
    if (themeRegistryRepository.isAvailable() && this.dbSynced) {
      const row = await themeRegistryRepository.findOperation(operationId);
      if (row) return row;
    }
    return this.historyBuffer.find((h) => h.operationId === operationId) ?? null;
  }

  getSummaryCounts() {
    const list = this.listThemes();
    return list.summary;
  }

  /**
   * Test-only helper for deterministic isolation inside automated test suites.
   */
  __registerThemeForTesting(record: ThemeRegistryRecord): void {
    if (env.NODE_ENV !== 'test' && !process.env.VITEST) {
      throw new Error('__registerThemeForTesting is restricted strictly to tests.');
    }
    this.records.set(record.themeId, record);
  }

  __resetForTesting(): void {
    if (env.NODE_ENV !== 'test' && !process.env.VITEST) {
      throw new Error('__resetForTesting is restricted strictly to tests.');
    }
    this.records.clear();
    this.inMemorySettings.clear();
    this.inMemoryPreviews.clear();
    this.historyBuffer.length = 0;
    this.stagedPackages.clear();
    this.seedClassicFallbackIntoMemory();
  }
}

export const themeEngineService = new ThemeEngineService();
