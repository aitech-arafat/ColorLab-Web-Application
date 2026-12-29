import { apiRequest, ensureCsrfToken } from './authApi';

export type ModuleClassification =
  | 'protected_core'
  | 'required_business'
  | 'optional_business'
  | 'external_extension';

export type ModuleLifecycleState =
  | 'discovered'
  | 'installing'
  | 'installed'
  | 'inactive'
  | 'activating'
  | 'active'
  | 'deactivating'
  | 'updating'
  | 'uninstalling'
  | 'incompatible'
  | 'failed'
  | 'recovery_required';

export interface ModuleListItem {
  moduleId: string;
  slug: string;
  name: string;
  displayNameEn: string;
  displayNameBn: string;
  description: string;
  author: string;
  installedVersion: string;
  classification: ModuleClassification;
  installSource: 'builtin' | 'filesystem' | 'package_upload';
  lifecycleState: ModuleLifecycleState;
  desiredActive: boolean;
  runtimeStatus: 'operational' | 'disabled' | 'degraded' | 'unavailable' | 'pending_restart' | 'not_installed';
  compatibilityStatus: 'compatible' | 'incompatible' | 'warning';
  dependencyStatus: 'satisfied' | 'missing' | 'conflict' | 'circular';
  manifestChecksum: string;
  manifestJson: {
    manifestVersion: '2.0';
    capabilities: string[];
    routePrefixes: string[];
    permissions: Array<{ key: string; name: { en: string; bn: string } }>;
    settingsSchema: Array<{
      key: string;
      type: string;
      label: { en: string; bn: string };
      description?: { en: string; bn: string };
      required?: boolean;
      options?: Array<{ value: string; label: { en: string; bn: string } }>;
    }>;
    compatibility: {
      extensionApiVersion: string;
      minCoreVersion: string;
      maxCoreVersion?: string;
    };
    dependencies: {
      required: Array<{ id: string; versionRange: string }>;
      optional: Array<{ id: string; versionRange: string }>;
      conflicts: string[];
    };
    update: {
      providerId: string;
      channel: string;
      rollbackSupported: boolean;
      requiresBackup: boolean;
    };
    dataRetentionPolicy: string;
    changelogSummary?: string;
  };
  pendingRestart: boolean;
  installedAt: string | null;
  activatedAt: string | null;
  deactivatedAt: string | null;
  lastUpdatedAt: string | null;
  lastHealthCheckAt: string | null;
  lastHealthStatus: 'healthy' | 'warning' | 'unhealthy' | 'unknown';
  lastErrorCode: string | null;
  lastErrorMessage: string | null;
  protected: boolean;
  uninstallable: boolean;
  canToggle: boolean;
  disabledReason: string | null;
  dependents: string[];
  activeDependents: string[];
  requiredDependencies: string[];
}

export interface ModuleSummaryCounts {
  total: number;
  active: number;
  inactive: number;
  discovered: number;
  incompatible: number;
  failedOrRecovery: number;
  protectedCore: number;
  requiredBusiness: number;
  optionalBusiness: number;
  externalExtensions: number;
  pendingRestart: number;
  dbSynced: boolean;
  initialized: boolean;
}

export interface ModuleSettingView {
  key: string;
  type: 'boolean' | 'number' | 'string' | 'text' | 'select' | 'json' | 'secret';
  label: { en: string; bn: string };
  description?: { en: string; bn: string };
  required: boolean;
  options?: Array<{ value: string; label: { en: string; bn: string } }>;
  min?: number;
  max?: number;
  maxLength?: number;
  isSecret: boolean;
  hasValue: boolean;
  value: unknown;
  source: 'database' | 'default' | 'unset';
}

export interface ModuleHealthReport {
  moduleId: string;
  overallStatus: 'healthy' | 'warning' | 'unhealthy';
  checkedAt: string;
  checks: Array<{ checkKey: string; status: 'pass' | 'warn' | 'fail'; message: string }>;
  pendingRestart: boolean;
}

export interface ModuleLifecycleOperationRecord {
  operationId: string;
  moduleId: string;
  operation: string;
  fromState: string | null;
  toState: string;
  status: string;
  progressPct: number;
  initiatedBy: number | null;
  summary: string;
  errorCode: string | null;
  errorMessage: string | null;
  startedAt: string;
  completedAt: string | null;
}

export interface ModuleDetailResponse extends ModuleListItem {
  dependencyResolution: {
    satisfied: boolean;
    activationOrder: string[];
    issues: Array<{ code: string; messageEn: string; messageBn: string; moduleId: string; targetId: string }>;
  };
  settings: ModuleSettingView[];
  health: ModuleHealthReport;
  recentHistory: ModuleLifecycleOperationRecord[];
}

export interface ModulePackageValidationReport {
  valid: boolean;
  stagingId?: string;
  manifest?: {
    id: string;
    name: string;
    version: string;
    author: string;
    classification: ModuleClassification;
    description: string;
  };
  fileCount: number;
  compressedBytes: number;
  uncompressedBytes: number;
  files: string[];
  checksumsValid: boolean;
  trust: {
    trusted: boolean;
    status: string;
    publisherId: string | null;
    keyId: string | null;
    reason: string;
  };
  compatibility: {
    compatible: boolean;
    errors: string[];
    warnings: string[];
  };
  dependencies: {
    satisfied: boolean;
    missing: string[];
    conflicts: string[];
    errors: string[];
  };
  errors: string[];
  warnings: string[];
}

export const modulesApi = {
  listModules(params?: { search?: string; classification?: string; state?: string; sortBy?: string; sortDir?: string }) {
    const sp = new URLSearchParams();
    if (params?.search) sp.set('search', params.search);
    if (params?.classification && params.classification !== 'all') sp.set('classification', params.classification);
    if (params?.state && params.state !== 'all') sp.set('state', params.state);
    if (params?.sortBy) sp.set('sortBy', params.sortBy);
    if (params?.sortDir) sp.set('sortDir', params.sortDir);
    const qs = sp.toString();
    return apiRequest<{
      summary: ModuleSummaryCounts;
      modules: ModuleListItem[];
      packagePolicy: { maxPackageBytes: number; requireSignature: boolean; trustedKeysConfigured: boolean };
    }>(`/admin/modules${qs ? `?${qs}` : ''}`);
  },

  getDetail(moduleId: string) {
    return apiRequest<ModuleDetailResponse>(`/admin/modules/${encodeURIComponent(moduleId)}`);
  },

  activate(moduleId: string) {
    return apiRequest<ModuleListItem>(`/admin/modules/${encodeURIComponent(moduleId)}/activate`, {
      method: 'POST',
    });
  },

  deactivate(moduleId: string) {
    return apiRequest<ModuleListItem>(`/admin/modules/${encodeURIComponent(moduleId)}/deactivate`, {
      method: 'POST',
    });
  },

  uninstall(moduleId: string) {
    return apiRequest<{ moduleId: string; dataRetained: true }>(
      `/admin/modules/${encodeURIComponent(moduleId)}/uninstall`,
      { method: 'POST' },
    );
  },

  bulkStatus(moduleIds: string[], action: 'activate' | 'deactivate') {
    return apiRequest<{
      succeeded: string[];
      failed: Array<{ moduleId: string; code: string; message: string }>;
    }>('/admin/modules/bulk-status', {
      method: 'POST',
      body: JSON.stringify({ moduleIds, action }),
    });
  },

  getSettings(moduleId: string) {
    return apiRequest<{ settings: ModuleSettingView[] }>(
      `/admin/modules/${encodeURIComponent(moduleId)}/settings`,
    );
  },

  saveSettings(moduleId: string, settings: Record<string, unknown>) {
    return apiRequest<{ settings: ModuleSettingView[] }>(
      `/admin/modules/${encodeURIComponent(moduleId)}/settings`,
      {
        method: 'PUT',
        body: JSON.stringify({ settings }),
      },
    );
  },

  getAllHealth() {
    return apiRequest<{
      checkedAt: string;
      overallStatus: 'healthy' | 'warning' | 'unhealthy';
      summary: { healthy: number; warning: number; unhealthy: number };
      modules: ModuleHealthReport[];
    }>('/admin/modules/health');
  },

  getHistory(moduleId?: string, limit = 50) {
    const sp = new URLSearchParams({ limit: String(limit) });
    if (moduleId) sp.set('moduleId', moduleId);
    return apiRequest<{ history: ModuleLifecycleOperationRecord[] }>(
      `/admin/modules/history?${sp.toString()}`,
    );
  },

  async validatePackage(file: File): Promise<ModulePackageValidationReport> {
    const csrf = await ensureCsrfToken();
    const form = new FormData();
    form.append('package', file);
    const res = await fetch('/api/v1/admin/modules/packages/validate', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'X-CSRF-Token': csrf,
      },
      body: form,
    });
    const json = (await res.json()) as { data?: ModulePackageValidationReport };
    if (!json.data) {
      throw new Error('Unexpected response from package validator.');
    }
    return json.data;
  },

  installStaged(stagingId: string, activateAfterInstall = false) {
    return apiRequest<ModuleListItem>(
      `/admin/modules/packages/${encodeURIComponent(stagingId)}/install`,
      {
        method: 'POST',
        body: JSON.stringify({ activateAfterInstall }),
      },
    );
  },
};
