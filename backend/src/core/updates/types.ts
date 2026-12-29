import type { LocalizationEntry } from '../contracts/index.js';

export type UpdateTargetType = 'core' | 'module' | 'theme';

export type UpdateChannel = 'stable' | 'beta' | 'alpha' | 'prerelease' | 'development';

export type UpdateStrategy =
  | 'independent_package'
  | 'declarative_theme'
  | 'staged_core_release'
  | 'assisted_manual_cpanel';

export type UpdateAvailabilityStatus =
  | 'up_to_date'
  | 'update_available'
  | 'available'
  | 'downloaded'
  | 'verified'
  | 'staged'
  | 'installed'
  | 'running'
  | 'incompatible'
  | 'unsupported_strategy'
  | 'unknown';

export type UpdateLifecycleState =
  | 'discovered'
  | 'checked'
  | 'downloading'
  | 'downloaded'
  | 'validating'
  | 'validated'
  | 'awaiting_confirmation'
  | 'backing_up'
  | 'backup_verified'
  | 'maintenance_enabled'
  | 'staging'
  | 'installing'
  | 'migrating'
  | 'seeding'
  | 'restarting'
  | 'verifying'
  | 'completed'
  | 'failed'
  | 'rolling_back'
  | 'rolled_back'
  | 'recovery_required';

export type UpdateProviderType = 'manual_zip' | 'remote_repository';

export type UpdateExecutionMode =
  | 'automatic'
  | 'staged_restart'
  | 'assisted_manual';

export type UpdateSeverity = 'patch' | 'minor' | 'major' | 'security' | 'hotfix';

export type UpdateStepStatus =
  | 'pending'
  | 'in_progress'
  | 'completed'
  | 'skipped'
  | 'failed'
  | 'rolled_back';

export type UpdateBackupType =
  | 'full_database'
  | 'target_files'
  | 'settings_snapshot'
  | 'manifest_snapshot'
  | 'schema_ledger_snapshot'
  | 'manual_verified';

export type UpdateRecoveryOutcome =
  | 'not_needed'
  | 'auto_rolled_back'
  | 'partial_rollback_db_manual'
  | 'manual_recovery_required'
  | 'recovered_manually';

export type UpdateErrorCode =
  | 'UPDATE_NOT_FOUND'
  | 'UPDATE_PROVIDER_NOT_FOUND'
  | 'UPDATE_PROVIDER_DISABLED'
  | 'UPDATE_REMOTE_BLOCKED'
  | 'UPDATE_PACKAGE_INVALID'
  | 'UPDATE_MANIFEST_INVALID'
  | 'UPDATE_SIGNATURE_INVALID'
  | 'UPDATE_PUBLISHER_UNTRUSTED'
  | 'UPDATE_DOWNGRADE_BLOCKED'
  | 'UPDATE_VERSION_CONFLICT'
  | 'UPDATE_CHANNEL_BLOCKED'
  | 'UPDATE_INCOMPATIBLE'
  | 'UPDATE_DEPENDENCY_FAILED'
  | 'UPDATE_PLAN_NOT_FOUND'
  | 'UPDATE_PLAN_STALE'
  | 'UPDATE_PLAN_EXPIRED'
  | 'UPDATE_LOCK_BUSY'
  | 'UPDATE_INVALID_TRANSITION'
  | 'UPDATE_BACKUP_REQUIRED'
  | 'UPDATE_BACKUP_INVALID'
  | 'UPDATE_STRATEGY_UNSUPPORTED'
  | 'UPDATE_MIGRATION_FAILED'
  | 'UPDATE_HEALTH_CHECK_FAILED'
  | 'UPDATE_MAINTENANCE_ACTIVE'
  | 'UPDATE_RECOVERY_REQUIRED'
  | 'UPDATE_DATABASE_REQUIRED'
  | 'UPDATE_CORE_WRITE_FORBIDDEN';

export class UpdateEngineError extends Error {
  readonly code: UpdateErrorCode;
  readonly statusCode: number;
  readonly details?: Record<string, unknown>;

  constructor(
    code: UpdateErrorCode,
    message: string,
    statusCode = 400,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'UpdateEngineError';
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }
}

export interface ReleaseDependencySpec {
  id: string;
  versionRange: string;
  targetType?: UpdateTargetType;
  optional?: boolean;
}

export interface ReleaseChangelogEntry {
  version: string;
  releasedAt: string;
  severity?: UpdateSeverity;
  summary: string;
  summaryBn?: string;
  changes: string[];
  breakingChanges?: string[];
  securityFixes?: string[];
  upgradeNotes?: string[];
}

export interface ReleaseManifestV2 {
  releaseManifestVersion: '2.0';
  packageId: string;
  targetType: UpdateTargetType;
  targetId: string;
  displayName: LocalizationEntry;
  version: string;
  minUpgradeFromVersion?: string;
  releaseChannel: UpdateChannel;
  severity: UpdateSeverity;
  releasedAt: string;
  expiresAt?: string;
  publisher: {
    id: string;
    name: string;
    keyId: string;
    signatureAlgorithm: 'ed25519' | 'none';
  };
  compatibility: {
    minCoreVersion: string;
    maxCoreVersion?: string;
    extensionApiVersion: string;
    minNodeVersion?: string;
    requiredSchemaVersion?: string;
    targetSchemaVersion?: string;
  };
  dependencies: {
    required: ReleaseDependencySpec[];
    optional: ReleaseDependencySpec[];
    conflicts: string[];
  };
  migrations: {
    hasMigrations: boolean;
    hasSeeders: boolean;
    migrationFiles: string[];
    seederFiles: string[];
    containsDestructiveDdl: boolean;
  };
  execution: {
    strategy: UpdateStrategy;
    requiresBackup: boolean;
    requiresMaintenanceMode: boolean;
    requiresRebuild: boolean;
    requiresRestart: boolean;
    rollbackSupported: boolean;
    preservesSettings: boolean;
    preservesUserData: boolean;
  };
  artifact: {
    filename: string;
    downloadUrl?: string;
    sizeBytes: number;
    checksumSha256: string;
  };
  changelog: ReleaseChangelogEntry;
  parentTheme?: {
    id: string;
    versionRange: string;
  };
  cpanelManualSteps?: string[];
}

export interface RepositoryIndexV2 {
  indexVersion: '2.0';
  providerId: string;
  generatedAt: string;
  expiresAt?: string;
  publisherId: string;
  keyId: string;
  releases: ReleaseManifestV2[];
}

export interface TrustedPublisherRecord {
  publisherId: string;
  displayName: string;
  keyId: string;
  publicKeyPem: string;
  allowedTargetTypes: UpdateTargetType[];
  allowedTargetIds: string[]; // empty or ['*'] means any within allowedTargetTypes
  status: 'active' | 'rotated' | 'revoked';
  validFrom: string;
  validUntil: string | null;
  revokedAt: string | null;
  notes: string | null;
}

export interface UpdateProviderRecord {
  providerId: string;
  name: string;
  providerType: UpdateProviderType;
  baseUrl: string | null;
  allowedTargetTypes: UpdateTargetType[];
  enabled: boolean;
  trustedPublisherIds: string[];
  allowPrereleases: boolean;
  lastCheckedAt: string | null;
  lastCheckStatus: 'never' | 'ok' | 'error' | 'unconfigured';
  lastCheckMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateReleaseRecord {
  releaseId: string;
  providerId: string;
  targetType: UpdateTargetType;
  targetId: string;
  version: string;
  releaseChannel: UpdateChannel;
  severity: UpdateSeverity;
  artifactStatus: 'available' | 'downloaded' | 'verified' | 'staged' | 'installed' | 'failed';
  checksumSha256: string;
  sizeBytes: number;
  publisherId: string;
  keyId: string;
  signatureVerified: boolean;
  manifestJson: ReleaseManifestV2;
  stagedPath: string | null;
  discoveredAt: string;
  verifiedAt: string | null;
  installedAt: string | null;
}

export interface InstalledTargetInfo {
  targetType: UpdateTargetType;
  targetId: string;
  name: string;
  displayName: LocalizationEntry;
  installedVersion: string;
  runningVersion: string | null;
  lifecycleState: string;
  isActive: boolean;
  isProtected: boolean;
  updateStrategy: UpdateStrategy;
  executionMode: UpdateExecutionMode;
  updateSupportNote: string;
  availableUpdate: {
    releaseId: string;
    version: string;
    channel: UpdateChannel;
    severity: UpdateSeverity;
    compatible: boolean;
    compatibilityIssues: string[];
    requiresBackup: boolean;
    requiresMaintenanceMode: boolean;
    requiresRestart: boolean;
    requiresRebuild: boolean;
    hasMigrations: boolean;
    rollbackSupported: boolean;
    signatureVerified: boolean;
    artifactStatus: UpdateReleaseRecord['artifactStatus'];
    changelog: ReleaseChangelogEntry;
  } | null;
  availabilityStatus: UpdateAvailabilityStatus;
}

export interface UpdatePlanStep {
  order: number;
  targetType: UpdateTargetType;
  targetId: string;
  fromVersion: string;
  toVersion: string;
  releaseId: string;
  strategy: UpdateStrategy;
  executionMode: UpdateExecutionMode;
  dependsOn: string[];
  requiresBackup: boolean;
  requiresMaintenanceMode: boolean;
  requiresMigrations: boolean;
  requiresSeeders: boolean;
  requiresRestart: boolean;
  requiresRebuild: boolean;
  rollbackSupported: boolean;
}

export interface UpdatePlanBlocker {
  code: string;
  targetType: UpdateTargetType;
  targetId: string;
  message: string;
  messageBn?: string;
}

export interface UpdatePlanRecord {
  planId: string;
  planHash: string;
  requestedTargets: Array<{ targetType: UpdateTargetType; targetId: string; releaseId: string }>;
  steps: UpdatePlanStep[];
  blockers: UpdatePlanBlocker[];
  warnings: string[];
  valid: boolean;
  requiresMaintenanceMode: boolean;
  requiresBackup: boolean;
  requiresRestart: boolean;
  requiresRebuild: boolean;
  hasMigrations: boolean;
  hasSeeders: boolean;
  hasDestructiveDdl: boolean;
  executionMode: UpdateExecutionMode;
  status: 'draft' | 'confirmed' | 'stale' | 'expired' | 'executing' | 'completed' | 'cancelled';
  createdBy: number | null;
  createdAt: string;
  expiresAt: string;
}

export interface UpdateOperationStepRecord {
  stepId: string;
  operationId: string;
  stepOrder: number;
  targetType: UpdateTargetType;
  targetId: string;
  fromVersion: string | null;
  toVersion: string | null;
  phase: string;
  status: UpdateStepStatus;
  message: string;
  startedAt: string | null;
  completedAt: string | null;
  errorCode: string | null;
  errorMessage: string | null;
}

export interface UpdateOperationRecord {
  operationId: string;
  planId: string | null;
  targetType: UpdateTargetType | 'bulk';
  targetId: string;
  fromVersion: string | null;
  toVersion: string | null;
  state: UpdateLifecycleState;
  progressPct: number | null; // null when progress is genuinely indeterminate
  progressMessage: string;
  executionMode: UpdateExecutionMode;
  backupId: string | null;
  maintenanceEnabled: boolean;
  restartRequired: boolean;
  restartDetected: boolean;
  recoveryOutcome: UpdateRecoveryOutcome;
  initiatedBy: number | null;
  errorCode: string | null;
  errorMessage: string | null;
  rollbackGuidance: string[];
  steps: UpdateOperationStepRecord[];
  startedAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export interface UpdateBackupReferenceRecord {
  backupId: string;
  targetType: UpdateTargetType | 'bulk';
  targetId: string;
  backupType: UpdateBackupType;
  storagePath: string;
  sizeBytes: number;
  checksumSha256: string;
  verified: boolean;
  fullDatabaseBackupVerified: boolean;
  notes: string | null;
  createdBy: number | null;
  createdAt: string;
}

export interface UpdateRecoveryRecord {
  recoveryId: string;
  operationId: string;
  targetType: UpdateTargetType | 'bulk';
  targetId: string;
  outcome: UpdateRecoveryOutcome;
  fileRollbackSucceeded: boolean;
  databaseRollbackAvailable: boolean;
  affectedMigrations: string[];
  manualSteps: string[];
  resolved: boolean;
  resolvedBy: number | null;
  resolvedAt: string | null;
  resolutionNotes: string | null;
  createdAt: string;
}

export interface UpdateSettingsView {
  releaseChannel: UpdateChannel;
  autoInstallEnabled: boolean; // Locked false by default for production safety
  checkFrequency: 'manual' | 'daily' | 'weekly';
  requireSignedPackages: boolean;
  allowDevUnsigned: boolean;
  maxPackageMb: number;
  backupRetentionCount: number;
  packageRetentionDays: number;
  maintenanceEnabledOnCore: boolean;
  allowedRemoteHosts: string[];
  restartMode: 'manual_cpanel' | 'passenger_tmp_restart' | 'process_exit_managed';
  runtimeSupportsAutomaticCoreSwitch: boolean;
  automatedDatabaseBackupAvailable: boolean;
}

export interface UpdateMaintenanceStatus {
  active: boolean;
  reason: string | null;
  operationId: string | null;
  startedAt: string | null;
  retryAfterSeconds: number;
  messageEn: string;
  messageBn: string;
}

export interface UpdateHealthVerificationResult {
  passed: boolean;
  checkedAt: string;
  checks: Array<{
    key: string;
    status: 'pass' | 'warn' | 'fail';
    message: string;
  }>;
}
