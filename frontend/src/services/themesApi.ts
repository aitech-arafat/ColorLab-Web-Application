import { apiRequest, ensureCsrfToken } from './authApi';

export type ThemeClassification =
  | 'protected_fallback'
  | 'standard'
  | 'parent'
  | 'child'
  | 'external_package';

export interface ThemeListItem {
  themeId: string;
  slug: string;
  name: string;
  displayNameEn: string;
  displayNameBn: string;
  description: string;
  author: string;
  installedVersion: string;
  classification: ThemeClassification;
  installSource: 'bundled' | 'filesystem' | 'package_upload';
  lifecycleState: string;
  isConfiguredActive: boolean;
  runtimeStatus: string;
  compatibilityStatus: 'compatible' | 'incompatible' | 'warning';
  parentThemeId: string | null;
  manifestChecksum: string;
  pendingRestart: boolean;
  pendingRebuild: boolean;
  installedAt: string | null;
  activatedAt: string | null;
  lastHealthStatus: 'healthy' | 'warning' | 'unhealthy' | 'unknown';
  lastErrorCode: string | null;
  lastErrorMessage: string | null;
  protectedFallback: boolean;
  canActivate: boolean;
  canUninstall: boolean;
  disabledReason: string | null;
  childThemes: string[];
  hasUnpublishedDraft: boolean;
  previewImageUrl: string | null;
  requiredModules: string[];
  manifestJson: {
    manifestVersion: '2.0';
    descriptionBn?: string;
    supportsLanguages: string[];
    templates: string[];
    layoutSlots: string[];
    componentVariants: Record<string, string>;
    compatibility: {
      extensionApiVersion: string;
      minCoreVersion: string;
      maxCoreVersion?: string;
    };
    runtime: {
      strategy: string;
      requiresRebuild?: boolean;
      requiresRestart?: boolean;
    };
    update: {
      providerId: string;
      channel: string;
      rollbackSupported: boolean;
    };
    dataRetentionPolicy: string;
    changelogSummary?: string;
  };
}

export interface ThemeSummaryCounts {
  total: number;
  installed: number;
  discovered: number;
  incompatible: number;
  activeThemeId: string;
  dbSynced: boolean;
  initialized: boolean;
}

export interface ThemeSettingsViewItem {
  key: string;
  section:
    | 'identity'
    | 'colors'
    | 'typography'
    | 'layout'
    | 'header'
    | 'footer'
    | 'cards'
    | 'buttons'
    | 'spacing'
    | 'custom_css';
  type: 'boolean' | 'number' | 'string' | 'text' | 'color' | 'select' | 'image' | 'json' | 'css';
  label: { en: string; bn: string };
  description?: { en: string; bn: string };
  options?: Array<{ value: string; label: { en: string; bn: string } }>;
  defaultValue: unknown;
  publishedValue: unknown;
  effectiveValue: unknown;
  isDraftModified: boolean;
  tokenVar?: string;
}

export interface ThemeSettingsResponse {
  themeId: string;
  settingsVersion: number;
  hasUnpublishedDraft: boolean;
  publishedAt: string | null;
  updatedAt: string | null;
  settings: ThemeSettingsViewItem[];
}

export interface ThemeHealthReport {
  themeId: string;
  overallStatus: 'healthy' | 'warning' | 'unhealthy';
  checkedAt: string;
  checks: Array<{ checkKey: string; status: 'pass' | 'warn' | 'fail'; message: string }>;
  pendingRestart: boolean;
  pendingRebuild: boolean;
}

export interface ThemeHistoryRecord {
  operationId: string;
  themeId: string;
  operation: string;
  fromState: string | null;
  toState: string;
  status: string;
  summary: string;
  errorCode: string | null;
  errorMessage: string | null;
  startedAt: string;
  completedAt: string | null;
}

export interface ThemeDetailResponse extends ThemeListItem {
  inheritance: {
    valid: boolean;
    chain: string[];
    mergedComponentVariants: Record<string, string>;
    errors: string[];
  };
  settings: ThemeSettingsViewItem[];
  settingsVersion: number;
  health: ThemeHealthReport;
  recentHistory: ThemeHistoryRecord[];
}

export interface ThemePackageValidationReport {
  valid: boolean;
  stagingId?: string;
  manifest?: {
    id: string;
    name: string;
    version: string;
    author: string;
    classification: ThemeClassification;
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
  compatibility: { compatible: boolean; errors: string[]; warnings: string[] };
  parentCheck: { satisfied: boolean; errors: string[] };
  moduleCheck: { satisfied: boolean; missing: string[]; inactive: string[]; errors: string[] };
  previewDataUrl?: string | null;
  errors: string[];
  warnings: string[];
}

export interface ThemePreviewSessionResponse {
  previewId: string;
  themeId: string;
  token: string;
  previewUrl: string;
  expiresAt: string;
  useDraftSettings: boolean;
}

export const themesApi = {
  listThemes() {
    return apiRequest<{
      activeThemeId: string;
      fallbackThemeId: string;
      themes: ThemeListItem[];
      summary: ThemeSummaryCounts;
      packagePolicy: {
        maxPackageBytes: number;
        requireSignature: boolean;
        trustedKeysConfigured: boolean;
        previewTtlMinutes: number;
      };
    }>('/admin/themes');
  },

  getDetail(themeId: string) {
    return apiRequest<ThemeDetailResponse>(`/admin/themes/${encodeURIComponent(themeId)}`);
  },

  installDiscovered(themeId: string) {
    return apiRequest<ThemeListItem>(`/admin/themes/${encodeURIComponent(themeId)}/install`, {
      method: 'POST',
    });
  },

  activate(themeId: string) {
    return apiRequest<ThemeListItem>(`/admin/themes/${encodeURIComponent(themeId)}/activate`, {
      method: 'POST',
    });
  },

  uninstall(themeId: string) {
    return apiRequest<{ themeId: string; customizationsRetained: true }>(
      `/admin/themes/${encodeURIComponent(themeId)}/uninstall`,
      { method: 'POST' },
    );
  },

  getSettings(themeId: string) {
    return apiRequest<ThemeSettingsResponse>(
      `/admin/themes/${encodeURIComponent(themeId)}/settings`,
    );
  },

  saveDraft(themeId: string, settings: Record<string, unknown>) {
    return apiRequest<ThemeSettingsResponse>(
      `/admin/themes/${encodeURIComponent(themeId)}/settings/draft`,
      {
        method: 'PUT',
        body: JSON.stringify({ settings }),
      },
    );
  },

  publishSettings(themeId: string, settings?: Record<string, unknown>) {
    return apiRequest<ThemeSettingsResponse>(
      `/admin/themes/${encodeURIComponent(themeId)}/settings/publish`,
      {
        method: 'POST',
        body: JSON.stringify(settings ? { settings } : {}),
      },
    );
  },

  discardDraft(themeId: string) {
    return apiRequest<ThemeSettingsResponse>(
      `/admin/themes/${encodeURIComponent(themeId)}/settings/discard`,
      { method: 'POST' },
    );
  },

  resetSettings(themeId: string) {
    return apiRequest<ThemeSettingsResponse>(
      `/admin/themes/${encodeURIComponent(themeId)}/settings/reset`,
      { method: 'POST' },
    );
  },

  createPreview(themeId: string, useDraftSettings = true) {
    return apiRequest<ThemePreviewSessionResponse>(
      `/admin/themes/${encodeURIComponent(themeId)}/preview`,
      {
        method: 'POST',
        body: JSON.stringify({ useDraftSettings }),
      },
    );
  },

  revokePreview(previewId: string) {
    return apiRequest<{ previewId: string; revoked: true }>(
      `/admin/themes/preview/${encodeURIComponent(previewId)}`,
      { method: 'DELETE' },
    );
  },

  getAllHealth() {
    return apiRequest<{
      checkedAt: string;
      overallStatus: 'healthy' | 'warning' | 'unhealthy';
      summary: { healthy: number; warning: number; unhealthy: number };
      themes: ThemeHealthReport[];
    }>('/admin/themes/health');
  },

  getHistory(themeId?: string, limit = 50) {
    const sp = new URLSearchParams({ limit: String(limit) });
    if (themeId) sp.set('themeId', themeId);
    return apiRequest<{ history: ThemeHistoryRecord[] }>(
      `/admin/themes/history?${sp.toString()}`,
    );
  },

  async validatePackage(file: File): Promise<ThemePackageValidationReport> {
    const csrf = await ensureCsrfToken();
    const form = new FormData();
    form.append('package', file);
    const res = await fetch('/api/v1/admin/themes/packages/validate', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'X-CSRF-Token': csrf,
      },
      body: form,
    });
    const json = (await res.json()) as { data?: ThemePackageValidationReport };
    if (!json.data) {
      throw new Error('Unexpected response from theme package validator.');
    }
    return json.data;
  },

  installStaged(stagingId: string, activateAfterInstall = false) {
    return apiRequest<ThemeListItem>(
      `/admin/themes/packages/${encodeURIComponent(stagingId)}/install`,
      {
        method: 'POST',
        body: JSON.stringify({ activateAfterInstall }),
      },
    );
  },
};
