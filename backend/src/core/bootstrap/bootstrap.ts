import { checkDatabaseReadiness } from '../../config/database.js';
import { env, isDatabaseConfigured } from '../../config/env.js';
import { inspectInstallState } from '../../config/installState.js';
import { loadMigrationFiles } from '../../utils/migrationRunner.js';
import { configurationManager } from '../configuration/configManager.js';
import type { BootstrapState } from '../contracts/index.js';
import { coreEventBus } from '../events/eventBus.js';
import { BUNDLED_STOREFRONT_THEME } from '../extensions/bundledTheme.js';
import { BUILTIN_MODULES } from '../extensions/builtinModules.js';
import { evaluateApplicationReadiness } from '../health/readiness.js';
import { CORE_EXTENSION_POINTS, coreHookRegistry } from '../hooks/hookRegistry.js';
import { coreAdminNavigationRegistry } from '../navigation/adminNavigation.js';
import { moduleEngineService } from '../modules/moduleEngine.service.js';
import { themeEngineService } from '../themes/themeEngine.service.js';
import { updateEngineService } from '../updates/updateEngine.service.js';
import { coreServiceRegistry } from '../services/serviceRegistry.js';
import { CORE_VERSION_INFO } from '../versioning/version.js';

export interface BootstrapStepRecord {
  step: number;
  name: string;
  status: 'completed' | 'skipped' | 'warning';
  note?: string;
}

export interface CoreBootstrapStatus {
  state: BootstrapState;
  startedAt: string | null;
  completedAt: string | null;
  durationMs: number;
  steps: BootstrapStepRecord[];
  warnings: string[];
  errorMessage?: string;
}

let bootstrapStatus: CoreBootstrapStatus = {
  state: 'uninitialized',
  startedAt: null,
  completedAt: null,
  durationMs: 0,
  steps: [],
  warnings: [],
};

function registerDefaultCoreServices(): void {
  if (!coreServiceRegistry.has('core.version')) {
    coreServiceRegistry.register({
      id: 'core.version',
      name: 'Core Version Metadata',
      required: true,
      description: 'Authoritative semantic version metadata for Core, schema, and extension API.',
      factory: () => CORE_VERSION_INFO,
    });
  }
  if (!coreServiceRegistry.has('core.config')) {
    coreServiceRegistry.register({
      id: 'core.config',
      name: 'Configuration Manager',
      required: true,
      description: 'Categorized configuration descriptor and secret redaction manager.',
      factory: () => configurationManager,
    });
  }
  if (!coreServiceRegistry.has('core.hooks')) {
    coreServiceRegistry.register({
      id: 'core.hooks',
      name: 'Hooks Registry',
      required: true,
      dependencies: ['core.version'],
      description: 'WordPress-inspired typed Actions & Filters registry.',
      factory: () => coreHookRegistry,
    });
  }
  if (!coreServiceRegistry.has('core.events')) {
    coreServiceRegistry.register({
      id: 'core.events',
      name: 'Domain Event Bus',
      required: true,
      dependencies: ['core.version'],
      description: 'Typed cross-module domain event bus with transaction-aware buffers.',
      factory: () => coreEventBus,
    });
  }
  if (!coreServiceRegistry.has('core.navigation.admin')) {
    coreServiceRegistry.register({
      id: 'core.navigation.admin',
      name: 'Admin Navigation Registry',
      required: true,
      dependencies: ['core.config', 'core.hooks'],
      description: 'Centralized permission-gated EN/BN admin navigation registry.',
      factory: () => coreAdminNavigationRegistry,
    });
  }
  if (!coreServiceRegistry.has('core.extensions.modules_catalog')) {
    coreServiceRegistry.register({
      id: 'core.extensions.modules_catalog',
      name: 'Built-in Modules Catalog',
      required: true,
      dependencies: ['core.version'],
      description: 'Metadata catalog of existing built-in ColorLab ERP domains (Phase 18 foundation).',
      factory: () => BUILTIN_MODULES,
    });
  }
  if (!coreServiceRegistry.has('core.modules')) {
    coreServiceRegistry.register({
      id: 'core.modules',
      name: 'Module Engine Service',
      required: true,
      dependencies: ['core.version', 'core.hooks', 'core.events'],
      description: 'Phase 18 WordPress-inspired modular lifecycle, dependency, and package engine.',
      factory: () => moduleEngineService,
    });
  }
  if (!coreServiceRegistry.has('core.extensions.theme_contract')) {
    coreServiceRegistry.register({
      id: 'core.extensions.theme_contract',
      name: 'Bundled Theme Contract',
      required: true,
      dependencies: ['core.version'],
      description: 'Metadata contract for ColorLab Classic storefront theme.',
      factory: () => BUNDLED_STOREFRONT_THEME,
    });
  }
  if (!coreServiceRegistry.has('core.themes')) {
    coreServiceRegistry.register({
      id: 'core.themes',
      name: 'Theme Engine Service',
      required: true,
      dependencies: ['core.version', 'core.hooks', 'core.events', 'core.modules'],
      description: 'Phase 19 WordPress-inspired storefront Theme Engine, inheritance, tokens, and live preview.',
      factory: () => themeEngineService,
    });
  }
  if (!coreServiceRegistry.has('core.updates')) {
    coreServiceRegistry.register({
      id: 'core.updates',
      name: 'Central Update Engine',
      required: true,
      dependencies: ['core.version', 'core.hooks', 'core.events', 'core.modules', 'core.themes'],
      description: 'Phase 20 Central Update & Release Management engine for core, modules, and themes.',
      factory: () => updateEngineService,
    });
  }
}

/**
 * Predictable 14-step WordPress-inspired core bootstrap lifecycle.
 * Safe to call multiple times (idempotent once initialized).
 */
export async function bootstrapApplicationCore(): Promise<CoreBootstrapStatus> {
  if (bootstrapStatus.state === 'ready' || bootstrapStatus.state === 'uninstalled') {
    return bootstrapStatus;
  }

  const startedMs = Date.now();
  const startedAt = new Date(startedMs).toISOString();
  const steps: BootstrapStepRecord[] = [];
  const warnings: string[] = [...env.ADMIN_BASE_PATH_WARNINGS];

  bootstrapStatus = {
    state: 'initializing',
    startedAt,
    completedAt: null,
    durationMs: 0,
    steps,
    warnings,
  };

  try {
    steps.push({ step: 1, name: 'load_configuration', status: 'completed' });
    steps.push({ step: 2, name: 'validate_environment', status: 'completed' });
    steps.push({
      step: 3,
      name: 'resolve_admin_base_path',
      status: warnings.length > 0 ? 'warning' : 'completed',
      ...(warnings.length > 0 ? { note: warnings[0] } : {}),
    });

    const installState = inspectInstallState();
    steps.push({
      step: 4,
      name: 'inspect_install_state',
      status: 'completed',
      note: installState.installed ? 'installed' : 'not_installed',
    });

    const dbConfigured = isDatabaseConfigured();
    steps.push({
      step: 5,
      name: 'verify_database_configuration',
      status: dbConfigured ? 'completed' : 'skipped',
      note: dbConfigured ? 'configured' : 'not_configured',
    });

    registerDefaultCoreServices();
    const initializedIds = await coreServiceRegistry.initializeAll();
    steps.push({
      step: 6,
      name: 'initialize_service_registry',
      status: 'completed',
      note: `${initializedIds.length} core services`,
    });

    steps.push({
      step: 7,
      name: 'register_core_hooks',
      status: 'completed',
      note: `${CORE_EXTENSION_POINTS.length} extension points`,
    });

    steps.push({
      step: 8,
      name: 'register_domain_event_bus',
      status: 'completed',
    });

    const moduleInit = await moduleEngineService.initialize();
    if (moduleInit.warnings.length > 0) {
      warnings.push(...moduleInit.warnings);
    }
    steps.push({
      step: 9,
      name: 'load_builtin_module_catalog',
      status: moduleInit.warnings.length > 0 ? 'warning' : 'completed',
      note: `${moduleInit.totalDiscovered} modules (${BUILTIN_MODULES.length} built-in, dbSynced=${moduleInit.dbSynced})`,
    });

    const themeInit = await themeEngineService.initialize();
    if (themeInit.warnings.length > 0) {
      warnings.push(...themeInit.warnings);
    }
    steps.push({
      step: 10,
      name: 'load_bundled_theme_contract',
      status: themeInit.warnings.length > 0 ? 'warning' : 'completed',
      note: `${themeInit.activeThemeId} (${themeInit.totalDiscovered} themes, dbSynced=${themeInit.dbSynced})`,
    });

    await updateEngineService.initialize();
    const updateSummary = updateEngineService.getSummary();
    if (updateSummary.maintenanceActive) {
      warnings.push('Update-aware maintenance mode is active from an in-progress or interrupted update.');
    }
    if (updateSummary.pendingRecoveryCount > 0) {
      warnings.push(`${updateSummary.pendingRecoveryCount} update recovery record(s) require administrator inspection.`);
    }

    steps.push({
      step: 11,
      name: 'register_admin_navigation',
      status: 'completed',
    });

    let databaseStatus = 'not_configured';
    if (dbConfigured && env.NODE_ENV !== 'test' && !process.env.VITEST) {
      const migrationFiles = await loadMigrationFiles().catch(() => []);
      const readiness = await checkDatabaseReadiness(migrationFiles.length).catch(() => ({
        status: 'unreachable' as const,
      }));
      databaseStatus = readiness.status;
    }

    const maintenanceMode = env.MAINTENANCE_MODE_OVERRIDE === 'true';
    const evaluated = evaluateApplicationReadiness({
      bootstrapState: 'ready',
      installed: installState.installed,
      maintenanceMode,
      databaseStatus: env.NODE_ENV === 'test' || process.env.VITEST ? 'ready' : databaseStatus,
    });

    steps.push({
      step: 12,
      name: 'evaluate_runtime_readiness',
      status: evaluated.status === 'ready' ? 'completed' : 'warning',
      note: evaluated.status,
    });

    await coreHookRegistry.doAction('core.bootstrap.completed', {
      version: CORE_VERSION_INFO.coreVersion,
      readiness: evaluated.status,
      timestamp: new Date().toISOString(),
    });
    steps.push({ step: 13, name: 'dispatch_bootstrap_hook', status: 'completed' });

    const finalState: BootstrapState =
      evaluated.status === 'uninstalled' ? 'uninstalled' : 'ready';
    steps.push({ step: 14, name: 'finalize_bootstrap', status: 'completed', note: finalState });

    const completedAt = new Date().toISOString();
    bootstrapStatus = {
      state: finalState,
      startedAt,
      completedAt,
      durationMs: Date.now() - startedMs,
      steps,
      warnings,
    };
    return bootstrapStatus;
  } catch (err) {
    bootstrapStatus = {
      state: 'failed',
      startedAt,
      completedAt: new Date().toISOString(),
      durationMs: Date.now() - startedMs,
      steps,
      warnings,
      errorMessage: err instanceof Error ? err.message : 'Core bootstrap failed.',
    };
    return bootstrapStatus;
  }
}

export function getCoreBootstrapStatus(): CoreBootstrapStatus {
  return {
    ...bootstrapStatus,
    steps: [...bootstrapStatus.steps],
    warnings: [...bootstrapStatus.warnings],
  };
}

export function getCoreArchitectureSummary() {
  return {
    version: CORE_VERSION_INFO,
    bootstrap: getCoreBootstrapStatus(),
    services: coreServiceRegistry.listRegistered(),
    builtinModulesCount: BUILTIN_MODULES.length,
    moduleEngine: moduleEngineService.getSummaryCounts(),
    builtinModules: BUILTIN_MODULES.map((m) => ({
      id: m.id,
      name: m.name,
      version: m.version,
      essential: m.essential,
      uninstallable: m.uninstallable,
      dependencies: m.dependencies,
    })),
    bundledTheme: {
      id: BUNDLED_STOREFRONT_THEME.id,
      name: BUNDLED_STOREFRONT_THEME.name,
      version: BUNDLED_STOREFRONT_THEME.version,
      supportsLanguages: BUNDLED_STOREFRONT_THEME.supportsLanguages,
    },
    themeEngine: themeEngineService.getSummaryCounts(),
    updateEngine: updateEngineService.getSummary(),
    hooks: coreHookRegistry.listDefinedHooks(),
    configCategories: ['env_secret', 'core', 'business', 'module', 'theme', 'deployment'] as const,
    configDescriptors: configurationManager.listSafeSummary(),
  };
}
