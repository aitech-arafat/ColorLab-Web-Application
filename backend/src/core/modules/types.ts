import type { LocalizationEntry, ReleaseChannel } from '../contracts/index.js';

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

export type ModuleRuntimeStatus =
  | 'operational'
  | 'disabled'
  | 'degraded'
  | 'unavailable'
  | 'pending_restart'
  | 'not_installed';

export type ModuleCompatibilityStatus = 'compatible' | 'incompatible' | 'warning';

export type ModuleDependencyStatus = 'satisfied' | 'missing' | 'conflict' | 'circular';

export type ModuleInstallSource = 'builtin' | 'filesystem' | 'package_upload';

export type ModuleDataRetentionPolicy = 'retain_all' | 'retain_business_records' | 'config_only';

export type ModuleErrorCode =
  | 'MODULE_DISABLED'
  | 'MODULE_NOT_INSTALLED'
  | 'MODULE_INCOMPATIBLE'
  | 'MODULE_DEPENDENCY_MISSING'
  | 'MODULE_OPERATION_IN_PROGRESS'
  | 'MODULE_ACCESS_DENIED'
  | 'MODULE_PROTECTED'
  | 'MODULE_DEPENDENTS_ACTIVE'
  | 'MODULE_INVALID_TRANSITION'
  | 'MODULE_PACKAGE_INVALID'
  | 'MODULE_SIGNATURE_INVALID'
  | 'MODULE_SETTINGS_INVALID'
  | 'MODULE_ALREADY_INSTALLED'
  | 'MODULE_MIGRATION_FAILED'
  | 'MODULE_SEEDER_FAILED';

export interface ModuleDependencySpec {
  id: string;
  versionRange: string;
  optional?: boolean;
  reason?: LocalizationEntry;
}

export type ModuleSettingFieldType =
  | 'boolean'
  | 'number'
  | 'string'
  | 'text'
  | 'select'
  | 'json'
  | 'secret';

export interface ModuleSettingOption {
  value: string;
  label: LocalizationEntry;
}

export interface ModuleSettingFieldSchema {
  key: string;
  type: ModuleSettingFieldType;
  label: LocalizationEntry;
  description?: LocalizationEntry;
  required?: boolean;
  defaultValue?: unknown;
  min?: number;
  max?: number;
  maxLength?: number;
  pattern?: string;
  options?: readonly ModuleSettingOption[];
  sensitive?: boolean;
}

export interface ModuleNavigationDecl {
  id: string;
  groupId: string;
  sectionKey: string;
  relativePath: string;
  iconKey: string;
  label: LocalizationEntry;
  order: number;
  requiredAnyPermissions: readonly string[];
}

export interface ModuleMigrationDecl {
  version: string;
  file: string;
  description?: string;
}

export interface ModuleSeederDecl {
  version: string;
  file: string;
  category: 'required_system' | 'optional_business' | 'demo_dev';
  dependsOn?: readonly string[];
  description?: string;
}

export interface ModulePermissionDecl {
  key: string;
  name: LocalizationEntry;
  description?: string;
}

export interface ModuleUpdateMetadata {
  providerId: string;
  channel: ReleaseChannel;
  endpointKey?: string;
  rollbackSupported: boolean;
  requiresBackup: boolean;
}

export interface ModuleIntegrityMetadata {
  checksumSha256?: string;
  signatureAlgorithm?: 'ed25519' | 'none';
  publisherId?: string;
  keyId?: string;
}

export interface ModuleManifestV2 {
  manifestVersion: '2.0';
  id: string;
  slug: string;
  name: string;
  displayName: LocalizationEntry;
  description: string;
  descriptionBn?: string;
  author: string;
  version: string;
  classification: ModuleClassification;
  iconKey?: string;
  essential: boolean;
  uninstallable: boolean;
  compatibility: {
    extensionApiVersion: string;
    minCoreVersion: string;
    maxCoreVersion?: string;
    minNodeVersion?: string;
    schemaVersion?: string;
  };
  dependencies: {
    required: readonly ModuleDependencySpec[];
    optional: readonly ModuleDependencySpec[];
    conflicts: readonly string[];
  };
  capabilities: readonly string[];
  permissions: readonly ModulePermissionDecl[];
  routePrefixes: readonly string[];
  entryPoints: {
    backend?: string;
    frontend?: string;
  };
  navigation: readonly ModuleNavigationDecl[];
  settingsSchema: readonly ModuleSettingFieldSchema[];
  settingsNamespace?: string;
  migrations: readonly ModuleMigrationDecl[];
  seeders: readonly ModuleSeederDecl[];
  locales: {
    en?: string;
    bn?: string;
  };
  assets: readonly string[];
  hooksProvided: readonly string[];
  lifecycle: {
    requiresRestartOnInstall?: boolean;
    requiresRestartOnUpdate?: boolean;
    supportsHotToggle?: boolean;
  };
  integrity?: ModuleIntegrityMetadata;
  update: ModuleUpdateMetadata;
  dataRetentionPolicy: ModuleDataRetentionPolicy;
  changelogSummary?: string;
}

export interface ModuleRegistryRecord {
  moduleId: string;
  slug: string;
  name: string;
  displayNameEn: string;
  displayNameBn: string;
  description: string;
  author: string;
  installedVersion: string;
  classification: ModuleClassification;
  installSource: ModuleInstallSource;
  lifecycleState: ModuleLifecycleState;
  desiredActive: boolean;
  runtimeStatus: ModuleRuntimeStatus;
  compatibilityStatus: ModuleCompatibilityStatus;
  dependencyStatus: ModuleDependencyStatus;
  manifestChecksum: string;
  manifestJson: ModuleManifestV2;
  pendingRestart: boolean;
  installedAt: string | null;
  activatedAt: string | null;
  deactivatedAt: string | null;
  lastUpdatedAt: string | null;
  lastHealthCheckAt: string | null;
  lastHealthStatus: 'healthy' | 'warning' | 'unhealthy' | 'unknown';
  lastErrorCode: string | null;
  lastErrorMessage: string | null;
}

export interface ModuleHealthCheckItem {
  checkKey: string;
  status: 'pass' | 'warn' | 'fail';
  message: string;
}

export interface ModuleHealthReport {
  moduleId: string;
  overallStatus: 'healthy' | 'warning' | 'unhealthy';
  checkedAt: string;
  checks: ModuleHealthCheckItem[];
  pendingRestart: boolean;
}

export interface ModuleLifecycleOperationRecord {
  operationId: string;
  moduleId: string;
  operation: 'discover' | 'install' | 'activate' | 'deactivate' | 'update' | 'uninstall' | 'recover' | 'health_check' | 'settings_update';
  fromState: ModuleLifecycleState | null;
  toState: ModuleLifecycleState;
  status: 'started' | 'completed' | 'failed' | 'rolled_back' | 'pending_restart';
  progressPct: number;
  initiatedBy: number | null;
  summary: string;
  errorCode: string | null;
  errorMessage: string | null;
  startedAt: string;
  completedAt: string | null;
}

export interface ModulePackageTrustResult {
  trusted: boolean;
  status: 'trusted_signed' | 'unsigned_rejected' | 'invalid_signature' | 'untrusted_signer' | 'checksum_mismatch';
  publisherId: string | null;
  keyId: string | null;
  reason: string;
}

export interface ModulePackageValidationReport {
  valid: boolean;
  stagingId?: string;
  manifest?: ModuleManifestV2;
  fileCount: number;
  compressedBytes: number;
  uncompressedBytes: number;
  files: string[];
  checksumsValid: boolean;
  trust: ModulePackageTrustResult;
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
