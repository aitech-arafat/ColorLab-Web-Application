import type { LocalizationEntry, ReleaseChannel } from '../contracts/index.js';
import type { ModuleLifecycleState } from '../modules/types.js';

export type ThemeClassification =
  | 'protected_fallback'
  | 'standard'
  | 'parent'
  | 'child'
  | 'external_package';

export type ThemeLifecycleState = ModuleLifecycleState;

export type ThemeRuntimeStatus =
  | 'serving'
  | 'fallback_serving'
  | 'standby'
  | 'disabled'
  | 'degraded'
  | 'unavailable'
  | 'pending_restart'
  | 'pending_rebuild'
  | 'not_installed';

export type ThemeInstallSource = 'bundled' | 'filesystem' | 'package_upload';

export type ThemeCompatibilityStatus = 'compatible' | 'incompatible' | 'warning';

export type ThemeDataRetentionPolicy = 'retain_all' | 'retain_customizations' | 'config_only';

export type ThemeErrorCode =
  | 'THEME_NOT_FOUND'
  | 'THEME_PROTECTED_FALLBACK'
  | 'THEME_ACTIVE_CANNOT_UNINSTALL'
  | 'THEME_HAS_CHILD_THEMES'
  | 'THEME_INCOMPATIBLE'
  | 'THEME_PARENT_MISSING'
  | 'THEME_CIRCULAR_INHERITANCE'
  | 'THEME_MODULE_DEPENDENCY_MISSING'
  | 'THEME_OPERATION_IN_PROGRESS'
  | 'THEME_INVALID_TRANSITION'
  | 'THEME_PACKAGE_INVALID'
  | 'THEME_SIGNATURE_INVALID'
  | 'THEME_SETTINGS_INVALID'
  | 'THEME_CUSTOM_CSS_INVALID'
  | 'THEME_PREVIEW_INVALID'
  | 'THEME_PREVIEW_EXPIRED'
  | 'THEME_ALREADY_INSTALLED'
  | 'THEME_ASSET_FORBIDDEN';

export type ThemeSettingFieldType =
  | 'boolean'
  | 'number'
  | 'string'
  | 'text'
  | 'color'
  | 'select'
  | 'image'
  | 'json'
  | 'css';

export interface ThemeSettingOption {
  value: string;
  label: LocalizationEntry;
}

export interface ThemeSettingFieldSchema {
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
  type: ThemeSettingFieldType;
  label: LocalizationEntry;
  description?: LocalizationEntry;
  required?: boolean;
  defaultValue?: unknown;
  min?: number;
  max?: number;
  maxLength?: number;
  options?: readonly ThemeSettingOption[];
  tokenVar?: string;
}

export interface ThemeModuleDependencySpec {
  id: string;
  versionRange: string;
  optional?: boolean;
}

export interface ThemeDesignTokens {
  colors: {
    primary: string;
    secondary: string;
    accent: string;
    background: string;
    surface: string;
    text: string;
    textMuted: string;
    border: string;
    success: string;
    warning: string;
    error: string;
  };
  typography: {
    fontEn: string;
    fontBn: string;
    headingFont: string;
    bodyFont: string;
    baseFontSize: string;
    headingWeight: string;
    bodyWeight: string;
    lineHeight: string;
    letterSpacing: string;
  };
  layout: {
    containerWidth: string;
    contentWidth: string;
    gridGap: string;
    sectionSpacing: string;
    sidebarWidth: string;
  };
  components: {
    borderRadius: string;
    borderWidth: string;
    shadowLevel: 'none' | 'subtle' | 'elevated';
    buttonStyle: 'solid' | 'soft' | 'outline';
    cardStyle: 'bordered' | 'elevated' | 'flat';
    inputStyle: 'bordered' | 'filled';
    transitionDuration: string;
  };
}

export interface ThemePartialTokens {
  colors?: Partial<ThemeDesignTokens['colors']>;
  typography?: Partial<ThemeDesignTokens['typography']>;
  layout?: Partial<ThemeDesignTokens['layout']>;
  components?: Partial<ThemeDesignTokens['components']>;
}

export interface ThemeManifestV2 {
  manifestVersion: '2.0';
  id: string;
  slug: string;
  name: string;
  displayName: LocalizationEntry;
  description: string;
  descriptionBn?: string;
  author: string;
  version: string;
  classification: ThemeClassification;
  surface: 'storefront';
  bundled: boolean;
  uninstallable: boolean;
  supportsLanguages: readonly ('en' | 'bn')[];
  supportsRtl: boolean;
  compatibility: {
    extensionApiVersion: string;
    minCoreVersion: string;
    maxCoreVersion?: string;
    minNodeVersion?: string;
    schemaVersion?: string;
  };
  parentTheme?: {
    id: string;
    versionRange: string;
  };
  moduleDependencies: {
    required: readonly ThemeModuleDependencySpec[];
    optional: readonly ThemeModuleDependencySpec[];
  };
  templates: readonly string[];
  layoutSlots: readonly string[];
  componentVariants: Readonly<Record<string, string>>;
  tokens: ThemePartialTokens;
  settingsSchema: readonly ThemeSettingFieldSchema[];
  settingsNamespace: string;
  assetsNamespace: string;
  assets: readonly string[];
  locales: {
    en?: string;
    bn?: string;
  };
  previewImage?: string;
  runtime: {
    strategy: 'declarative_tokens' | 'prebuilt_bundle';
    requiresRebuild?: boolean;
    requiresRestart?: boolean;
  };
  integrity?: {
    checksumSha256?: string;
    signatureAlgorithm?: 'ed25519' | 'none';
    publisherId?: string;
    keyId?: string;
  };
  update: {
    providerId: string;
    channel: ReleaseChannel;
    rollbackSupported: boolean;
    requiresBackup: boolean;
  };
  dataRetentionPolicy: ThemeDataRetentionPolicy;
  changelogSummary?: string;
}

export interface ThemeRegistryRecord {
  themeId: string;
  slug: string;
  name: string;
  displayNameEn: string;
  displayNameBn: string;
  description: string;
  author: string;
  installedVersion: string;
  classification: ThemeClassification;
  installSource: ThemeInstallSource;
  lifecycleState: ThemeLifecycleState;
  isConfiguredActive: boolean;
  runtimeStatus: ThemeRuntimeStatus;
  compatibilityStatus: ThemeCompatibilityStatus;
  parentThemeId: string | null;
  manifestChecksum: string;
  manifestJson: ThemeManifestV2;
  pendingRestart: boolean;
  pendingRebuild: boolean;
  installedAt: string | null;
  activatedAt: string | null;
  deactivatedAt: string | null;
  lastUpdatedAt: string | null;
  lastHealthCheckAt: string | null;
  lastHealthStatus: 'healthy' | 'warning' | 'unhealthy' | 'unknown';
  lastErrorCode: string | null;
  lastErrorMessage: string | null;
}

export interface ThemeHealthCheckItem {
  checkKey: string;
  status: 'pass' | 'warn' | 'fail';
  message: string;
}

export interface ThemeHealthReport {
  themeId: string;
  overallStatus: 'healthy' | 'warning' | 'unhealthy';
  checkedAt: string;
  checks: ThemeHealthCheckItem[];
  pendingRestart: boolean;
  pendingRebuild: boolean;
}

export interface ThemeLifecycleOperationRecord {
  operationId: string;
  themeId: string;
  operation:
    | 'discover'
    | 'install'
    | 'activate'
    | 'deactivate'
    | 'switch'
    | 'fallback'
    | 'update'
    | 'uninstall'
    | 'recover'
    | 'health_check'
    | 'settings_draft'
    | 'settings_publish'
    | 'settings_reset'
    | 'preview_create'
    | 'preview_end';
  fromState: ThemeLifecycleState | null;
  toState: ThemeLifecycleState;
  status: 'started' | 'completed' | 'failed' | 'rolled_back' | 'pending_restart';
  progressPct: number;
  initiatedBy: number | null;
  summary: string;
  errorCode: string | null;
  errorMessage: string | null;
  startedAt: string;
  completedAt: string | null;
}

export interface ThemePackageValidationReport {
  valid: boolean;
  stagingId?: string;
  manifest?: ThemeManifestV2;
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
  parentCheck: {
    satisfied: boolean;
    errors: string[];
  };
  moduleCheck: {
    satisfied: boolean;
    missing: string[];
    inactive: string[];
    errors: string[];
  };
  previewDataUrl?: string | null;
  errors: string[];
  warnings: string[];
}

export interface ThemePreviewSession {
  previewId: string;
  tokenHash: string;
  themeId: string;
  useDraftSettings: boolean;
  createdBy: number;
  expiresAt: string;
  createdAt: string;
  revokedAt: string | null;
}

export interface ResolvedStorefrontThemePayload {
  themeId: string;
  name: string;
  displayName: LocalizationEntry;
  version: string;
  classification: ThemeClassification;
  isFallback: boolean;
  isPreview: boolean;
  previewExpiresAt?: string;
  parentThemeId: string | null;
  tokens: ThemeDesignTokens;
  cssVariables: Record<string, string>;
  styleBlockCss: string;
  customCss: string;
  componentVariants: Record<string, string>;
  layoutSlots: string[];
  templates: string[];
  settings: Record<string, unknown>;
  settingsVersion: number;
  previewImageUrl: string | null;
}
