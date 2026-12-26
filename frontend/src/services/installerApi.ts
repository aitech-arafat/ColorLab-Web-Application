import { apiRequest } from './authApi';
import type {
  InstallerCheckpointView,
  InstallerDbTestResult,
  InstallerFinalizeResult,
  InstallerFinalizeSummary,
  InstallerMigrationsOverview,
  InstallerMigrationsRunResult,
  InstallerPublicStatus,
  InstallerRequirementsResult,
} from '../types/installer';

export const installerApi = {
  getStatus: () => apiRequest<InstallerPublicStatus>('/install/status'),
  authorize: (setupKey: string) =>
    apiRequest<{ authorized: boolean; checkpoint: InstallerCheckpointView }>('/install/authorize', {
      method: 'POST',
      body: { setupKey },
    }),
  getState: () => apiRequest<InstallerCheckpointView>('/install/state'),
  checkRequirements: () => apiRequest<InstallerRequirementsResult>('/install/requirements'),
  confirmRequirements: () =>
    apiRequest<{ checks: InstallerRequirementsResult['checks']; allCriticalPassed: boolean; checkpoint: InstallerCheckpointView }>(
      '/install/requirements/confirm',
      { method: 'POST' },
    ),
  testDatabase: (body: {
    host: string;
    port: number;
    name: string;
    user: string;
    password: string;
    appUrl?: string;
  }) =>
    apiRequest<InstallerDbTestResult>('/install/database/test', {
      method: 'POST',
      body,
    }),
  configureDatabase: (body: {
    host: string;
    port: number;
    name: string;
    user: string;
    password: string;
    appUrl?: string;
  }) =>
    apiRequest<{
      configured: boolean;
      envPersisted: boolean;
      manualEnvSnippet: string | null;
      testResult: InstallerDbTestResult;
      checkpoint: InstallerCheckpointView;
    }>('/install/database/configure', {
      method: 'POST',
      body,
    }),
  getMigrationsOverview: () =>
    apiRequest<InstallerMigrationsOverview>('/install/migrations/status'),
  runMigrationsAndSeeds: (forceReapplySeeds = false) =>
    apiRequest<InstallerMigrationsRunResult>('/install/migrations/run', {
      method: 'POST',
      body: { forceReapplySeeds },
    }),
  saveBusiness: (body: {
    businessName: string;
    businessNameBn: string;
    businessAddress: string;
    businessPhone: string;
    businessEmail?: string;
    businessWebsite?: string;
    defaultLanguage: 'en' | 'bn';
    defaultTimezone: string;
    defaultCurrency: string;
  }) =>
    apiRequest<{ appliedKeys: string[]; checkpoint: InstallerCheckpointView }>('/install/business', {
      method: 'POST',
      body,
    }),
  getExistingSuperAdmin: () =>
    apiRequest<{ exists: boolean; emailMasked: string | null }>('/install/admin/existing'),
  createSuperAdmin: (body: {
    fullName: string;
    email: string;
    phone: string;
    password: string;
    confirmPassword: string;
    preferredLanguage: 'en' | 'bn';
    useExisting?: boolean;
  }) =>
    apiRequest<{ reusedExisting: boolean; emailMasked: string | null; checkpoint: InstallerCheckpointView }>(
      '/install/admin',
      {
        method: 'POST',
        body,
      },
    ),
  getFinalizeSummary: () =>
    apiRequest<InstallerFinalizeSummary>('/install/finalize/summary'),
  finalize: () =>
    apiRequest<InstallerFinalizeResult>('/install/finalize', {
      method: 'POST',
    }),
};
