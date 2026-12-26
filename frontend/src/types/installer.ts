export type InstallerStepKey =
  | 'authorization'
  | 'requirements'
  | 'database'
  | 'migrations'
  | 'business'
  | 'admin'
  | 'finalize';

export interface InstallerPublicStatus {
  installed: boolean;
  lockReason: 'none' | 'lock_file' | 'database_metadata' | 'both';
  setupSecretConfigured: boolean;
  authorized?: boolean;
  currentStep: InstallerStepKey;
  completedSteps: InstallerStepKey[];
  hasRecoveryState: boolean;
  databaseReadiness: string;
  migrationFilesCount: number;
  seedFilesCount: number;
  appVersion: string;
}

export interface InstallerCheckItem {
  key: string;
  labelEn: string;
  labelBn: string;
  status: 'pass' | 'warn' | 'fail';
  critical: boolean;
  detail: string;
}

export interface InstallerCheckpointView {
  installationUuid: string;
  status: 'not_started' | 'in_progress' | 'completed' | 'locked';
  currentStep: InstallerStepKey;
  completedSteps: InstallerStepKey[];
  database: {
    configured: boolean;
    host: string;
    port: number;
    name: string;
    user: string;
    verifiedAt: string | null;
    serverVersion: string | null;
  } | null;
  migrations: {
    appliedCount: number;
    pendingCount: number;
    failedCount: number;
    lastRunAt: string | null;
    lastError: string | null;
    seedAppliedCount: number;
    seedUpdatedCount: number;
    seedSkippedCount: number;
  } | null;
  business: {
    businessName: string;
    businessNameBn: string;
    businessAddress: string;
    businessPhone: string;
    businessEmail: string;
    businessWebsite: string;
    defaultLanguage: 'en' | 'bn';
    defaultTimezone: string;
    defaultCurrency: string;
    savedAt: string | null;
  } | null;
  superAdmin: {
    created: boolean;
    emailMasked: string | null;
    createdAt: string | null;
  } | null;
  updatedAt: string;
  lockedAt: string | null;
}

export interface InstallerDbTestResult {
  connected: boolean;
  latencyMs: number;
  serverVersion: string;
  databaseName: string;
  charset: string;
  innoDbAvailable: boolean;
  existingTableCount: number;
  hasSchemaMigrations: boolean;
  hasUsersTable: boolean;
  alreadyInstalledInDb: boolean;
}

export interface InstallerRequirementsResult {
  checks: InstallerCheckItem[];
  allCriticalPassed: boolean;
  failedCriticalKeys: string[];
  warningKeys: string[];
  platform: {
    nodeVersion: string;
    platform: string;
    arch: string;
  };
}

export interface InstallerMigrationsOverview {
  migrations: {
    totalFiles: number;
    appliedCount: number;
    pendingCount: number;
    failedCount: number;
    pendingFiles: string[];
    failedFiles: string[];
  };
  seedFilesCount: number;
}

export interface InstallerMigrationsRunResult {
  migrations: { applied: string[]; skipped: string[]; logs: string[] };
  seeds: { applied: string[]; updated: string[]; skipped: string[]; logs: string[] };
  status: InstallerMigrationsOverview['migrations'];
  checkpoint: InstallerCheckpointView;
}

export interface InstallerFinalizeSummary {
  checks: InstallerCheckItem[];
  allCriticalPassed: boolean;
  failedCriticalKeys: string[];
  warningKeys: string[];
  checkpoint: InstallerCheckpointView;
}

export interface InstallerFinalizeResult {
  installed: boolean;
  locked: boolean;
  installedAt: string;
  installationUuid: string;
  migrationCount: number;
  seedCount: number;
  superAdminEmailMasked: string;
}
