import { apiRequest } from './authApi';

export type UpdateTargetType = 'core' | 'module' | 'theme';
export type UpdateChannel = 'stable' | 'beta' | 'alpha' | 'prerelease' | 'development';

export interface RuntimeVersionSnapshot {
  installedAppVersion: string | null;
  runningAppVersion: string;
  coreVersion: string;
  extensionApiVersion: string;
  releaseChannel: string;
  expectedSchemaVersion: string;
  latestAvailableMigrationVersion: string | null;
  actualAppliedSchemaVersion: string | null;
  lastSuccessfulUpgradeVersion: string | null;
  databaseConnected: boolean;
  schemaStatus: string;
  pendingMigrations: string[];
  failedMigrations: string[];
  checksumMismatches: string[];
  missingOnDisk: string[];
  sequenceGaps: string[];
  mismatchDetected: boolean;
  warnings: string[];
  resolvedAt: string;
}

export interface InstalledTargetInfo {
  targetType: UpdateTargetType;
  targetId: string;
  name: string;
  displayName: { en: string; bn: string };
  installedVersion: string;
  runningVersion: string | null;
  lifecycleState: string;
  isActive: boolean;
  isProtected: boolean;
  updateStrategy: string;
  executionMode: 'automatic' | 'staged_restart' | 'assisted_manual';
  updateSupportNote: string;
  availabilityStatus: string;
  availableUpdate: {
    releaseId: string;
    version: string;
    channel: UpdateChannel;
    severity: string;
    compatible: boolean;
    compatibilityIssues: string[];
    requiresBackup: boolean;
    requiresMaintenanceMode: boolean;
    requiresRestart: boolean;
    requiresRebuild: boolean;
    hasMigrations: boolean;
    rollbackSupported: boolean;
    signatureVerified: boolean;
    artifactStatus: string;
    changelog: {
      version: string;
      releasedAt: string;
      summary: string;
      summaryBn?: string;
      changes: string[];
      breakingChanges?: string[];
      securityFixes?: string[];
      upgradeNotes?: string[];
    };
  } | null;
}

export interface UpdateProviderRecord {
  providerId: string;
  name: string;
  providerType: 'manual_zip' | 'remote_repository';
  baseUrl: string | null;
  allowedTargetTypes: UpdateTargetType[];
  enabled: boolean;
  trustedPublisherIds: string[];
  allowPrereleases: boolean;
  lastCheckedAt: string | null;
  lastCheckStatus: 'never' | 'ok' | 'error' | 'unconfigured';
  lastCheckMessage: string | null;
}

export interface TrustedPublisherRecord {
  publisherId: string;
  displayName: string;
  keyId: string;
  publicKeyPem: string;
  allowedTargetTypes: UpdateTargetType[];
  allowedTargetIds: string[];
  status: 'active' | 'rotated' | 'revoked';
  validFrom: string;
  validUntil: string | null;
  revokedAt: string | null;
  notes: string | null;
}

export interface UpdatePlanRecord {
  planId: string;
  planHash: string;
  steps: Array<{
    order: number;
    targetType: UpdateTargetType;
    targetId: string;
    fromVersion: string;
    toVersion: string;
    releaseId: string;
    strategy: string;
    executionMode: string;
    dependsOn: string[];
    requiresBackup: boolean;
    requiresMaintenanceMode: boolean;
    requiresMigrations: boolean;
    requiresSeeders: boolean;
    requiresRestart: boolean;
    requiresRebuild: boolean;
    rollbackSupported: boolean;
  }>;
  blockers: Array<{ code: string; targetType: UpdateTargetType; targetId: string; message: string }>;
  warnings: string[];
  valid: boolean;
  requiresMaintenanceMode: boolean;
  requiresBackup: boolean;
  requiresRestart: boolean;
  hasMigrations: boolean;
  hasDestructiveDdl: boolean;
  executionMode: string;
  status: string;
  expiresAt: string;
}

export interface UpdateOperationRecord {
  operationId: string;
  planId: string | null;
  targetType: UpdateTargetType | 'bulk';
  targetId: string;
  fromVersion: string | null;
  toVersion: string | null;
  state: string;
  progressPct: number | null;
  progressMessage: string;
  executionMode: string;
  backupId: string | null;
  maintenanceEnabled: boolean;
  restartRequired: boolean;
  restartDetected: boolean;
  recoveryOutcome: string;
  errorCode: string | null;
  errorMessage: string | null;
  rollbackGuidance: string[];
  steps: Array<{
    stepId: string;
    stepOrder: number;
    targetType: UpdateTargetType;
    targetId: string;
    fromVersion: string | null;
    toVersion: string | null;
    phase: string;
    status: string;
    message: string;
    errorMessage: string | null;
  }>;
  startedAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export interface UpdateBackupReferenceRecord {
  backupId: string;
  targetType: string;
  targetId: string;
  backupType: string;
  sizeBytes: number;
  checksumSha256: string;
  verified: boolean;
  fullDatabaseBackupVerified: boolean;
  notes: string | null;
  createdAt: string;
}

export interface UpdateRecoveryRecord {
  recoveryId: string;
  operationId: string;
  targetType: string;
  targetId: string;
  outcome: string;
  fileRollbackSucceeded: boolean;
  databaseRollbackAvailable: boolean;
  affectedMigrations: string[];
  manualSteps: string[];
  resolved: boolean;
  resolutionNotes: string | null;
  createdAt: string;
}

export interface UpdateSettingsView {
  releaseChannel: UpdateChannel;
  autoInstallEnabled: boolean;
  checkFrequency: 'manual' | 'daily' | 'weekly';
  requireSignedPackages: boolean;
  allowDevUnsigned: boolean;
  maxPackageMb: number;
  backupRetentionCount: number;
  packageRetentionDays: number;
  maintenanceEnabledOnCore: boolean;
  allowedRemoteHosts: string[];
  restartMode: string;
  runtimeSupportsAutomaticCoreSwitch: boolean;
  automatedDatabaseBackupAvailable: boolean;
}

export interface UpdateOverviewPayload {
  versions: RuntimeVersionSnapshot;
  summary: {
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
  };
  maintenance: {
    active: boolean;
    reason: string | null;
    operationId: string | null;
    startedAt: string | null;
    retryAfterSeconds: number;
    messageEn: string;
    messageBn: string;
  };
  settings: UpdateSettingsView;
  targets: InstalledTargetInfo[];
  providers: UpdateProviderRecord[];
  remoteRepositoryConfigured: boolean;
  recentOperations: UpdateOperationRecord[];
  pendingRecoveries: UpdateRecoveryRecord[];
  lastBootAt: string;
}

export interface UpdateZipValidationResponse {
  report: {
    valid: boolean;
    packageChecksumSha256: string;
    fileCount: number;
    compressedBytes: number;
    uncompressedBytes: number;
    checksumsValid: boolean;
    trust: {
      trusted: boolean;
      status: string;
      publisherId: string | null;
      keyId: string | null;
      reason: string;
    };
    errors: string[];
    warnings: string[];
    manifest?: {
      targetType: UpdateTargetType;
      targetId: string;
      version: string;
      releaseChannel: UpdateChannel;
      severity: string;
      changelog: { summary: string; changes: string[] };
    };
  };
  release?: {
    releaseId: string;
    targetType: UpdateTargetType;
    targetId: string;
    version: string;
    artifactStatus: string;
  };
}

export const updatesApi = {
  async getOverview(): Promise<UpdateOverviewPayload> {
    const res = await apiRequest<{ success: true; data: UpdateOverviewPayload }>(
      '/admin/updates/overview',
    );
    return res.data;
  },

  async checkForUpdates(providerId?: string): Promise<{
    checkedAt: string;
    remoteConfigured: boolean;
    newReleasesCount: number;
    providersChecked: Array<{
      providerId: string;
      status: string;
      message: string;
      releasesDiscovered: number;
    }>;
  }> {
    const res = await apiRequest<{ success: true; data: any }>('/admin/updates/check', {
      method: 'POST',
      body: JSON.stringify(providerId ? { providerId } : {}),
    });
    return res.data;
  },

  async uploadAndValidateZip(
    file: File,
    opts?: { targetType?: UpdateTargetType; targetId?: string },
  ): Promise<UpdateZipValidationResponse> {
    const formData = new FormData();
    formData.append('package', file);
    if (opts?.targetType) formData.append('targetType', opts.targetType);
    if (opts?.targetId) formData.append('targetId', opts.targetId);

    const res = await fetch('/api/v1/admin/updates/upload/validate', {
      method: 'POST',
      credentials: 'include',
      body: formData,
      headers: {
        'X-Requested-With': 'XMLHttpRequest',
      },
    });
    const json = await res.json();
    if (!json.data) {
      throw new Error(json?.error?.message || 'Package validation failed.');
    }
    return json.data as UpdateZipValidationResponse;
  },

  async createPlan(
    targets: Array<{ targetType: UpdateTargetType; targetId: string; releaseId: string }>,
  ): Promise<UpdatePlanRecord> {
    const res = await apiRequest<{ success: boolean; data: UpdatePlanRecord }>(
      '/admin/updates/plans',
      {
        method: 'POST',
        body: JSON.stringify({ targets }),
      },
    );
    return res.data;
  },

  async executePlan(
    planId: string,
    opts: { manualBackupConfirmed?: boolean; backupId?: string },
  ): Promise<UpdateOperationRecord> {
    const res = await apiRequest<{ success: boolean; data: UpdateOperationRecord }>(
      `/admin/updates/plans/${encodeURIComponent(planId)}/execute`,
      {
        method: 'POST',
        body: JSON.stringify(opts),
      },
    );
    return res.data;
  },

  async getOperation(operationId: string): Promise<UpdateOperationRecord> {
    const res = await apiRequest<{ success: true; data: UpdateOperationRecord }>(
      `/admin/updates/operations/${encodeURIComponent(operationId)}`,
    );
    return res.data;
  },

  async getHistory(): Promise<{
    operations: UpdateOperationRecord[];
    backups: UpdateBackupReferenceRecord[];
  }> {
    const res = await apiRequest<{
      success: true;
      data: { operations: UpdateOperationRecord[]; backups: UpdateBackupReferenceRecord[] };
    }>('/admin/updates/history');
    return res.data;
  },

  async listPublishers(): Promise<TrustedPublisherRecord[]> {
    const res = await apiRequest<{ success: true; data: TrustedPublisherRecord[] }>(
      '/admin/updates/publishers',
    );
    return res.data;
  },

  async revokePublisherKey(publisherId: string, keyId: string): Promise<TrustedPublisherRecord> {
    const res = await apiRequest<{ success: true; data: TrustedPublisherRecord }>(
      `/admin/updates/publishers/${encodeURIComponent(publisherId)}/${encodeURIComponent(keyId)}/revoke`,
      { method: 'POST', body: JSON.stringify({}) },
    );
    return res.data;
  },

  async updateSettings(
    patch: Partial<{
      releaseChannel: UpdateChannel;
      checkFrequency: 'manual' | 'daily' | 'weekly';
      backupRetentionCount: number;
      packageRetentionDays: number;
      maintenanceEnabledOnCore: boolean;
    }>,
  ): Promise<UpdateSettingsView> {
    const res = await apiRequest<{ success: true; data: UpdateSettingsView }>(
      '/admin/updates/settings',
      { method: 'PATCH', body: JSON.stringify(patch) },
    );
    return res.data;
  },

  async getRecovery(): Promise<{ records: UpdateRecoveryRecord[] }> {
    const res = await apiRequest<{ success: true; data: { records: UpdateRecoveryRecord[] } }>(
      '/admin/updates/recovery',
    );
    return res.data;
  },

  async resolveRecovery(recoveryId: string, notes: string): Promise<UpdateRecoveryRecord> {
    const res = await apiRequest<{ success: true; data: UpdateRecoveryRecord }>(
      `/admin/updates/recovery/${encodeURIComponent(recoveryId)}/resolve`,
      { method: 'POST', body: JSON.stringify({ notes }) },
    );
    return res.data;
  },

  async clearMaintenanceMode(): Promise<void> {
    await apiRequest('/admin/updates/recovery/clear-maintenance', {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  async clearStaleLock(): Promise<void> {
    await apiRequest('/admin/updates/recovery/clear-lock', {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  async runHealthCheck(): Promise<{
    passed: boolean;
    checkedAt: string;
    checks: Array<{ key: string; status: string; message: string }>;
  }> {
    const res = await apiRequest<{ success: true; data: any }>('/admin/updates/health-check', {
      method: 'POST',
      body: JSON.stringify({}),
    });
    return res.data;
  },
};
