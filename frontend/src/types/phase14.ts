export interface NotificationEventRecord {
  id: number;
  eventKey: string;
  moduleKey: string;
  category: string;
  nameEn: string;
  nameBn: string;
  descriptionEn: string | null;
  defaultPriority: 'low' | 'normal' | 'high' | 'critical';
  securityMandatory: boolean;
  inAppEnabled: boolean;
  emailEnabled: boolean;
  smsEnabled: boolean;
  whatsappEnabled: boolean;
  recipientRoles: string[];
  allowedVariables: string[];
  isActive: boolean;
}

export interface NotificationTemplateRecord {
  id: number;
  templateKey: string;
  channel: 'in_app' | 'email' | 'sms' | 'whatsapp';
  moduleKey: string | null;
  titleEn: string;
  titleBn: string;
  subjectEn: string | null;
  subjectBn: string | null;
  bodyEn: string;
  bodyBn: string;
  variables: string[];
  isActive: boolean;
  versionNumber: number;
  isSystemLocked: boolean;
}

export interface NotificationProviderRecord {
  id: number;
  channel: 'email' | 'sms' | 'whatsapp';
  providerCode: string;
  displayName: string;
  isEnabled: boolean;
  isActive: boolean;
  credentialsStatus: string;
  source: string;
  encryptionKeyConfigured: boolean;
  config: Record<string, unknown>;
  secretMasked: string;
  lastTestedAt: string | null;
  lastTestStatus: string;
  lastTestMessage: string | null;
}

export interface NotificationQueueItem {
  id: number;
  eventKey: string | null;
  channel: string;
  priority: string;
  destination: string;
  subject: string | null;
  status: string;
  attemptCount: number;
  maxAttempts: number;
  lastError: string | null;
  scheduledFor: string;
  nextRetryAt: string | null;
  sentAt: string | null;
  createdAt: string;
}

export interface NotificationDeliveryLogItem {
  id: number;
  queueId: number;
  channel: string;
  eventKey: string | null;
  destination: string;
  subject: string | null;
  attemptNumber: number;
  providerName: string;
  providerResponse: string | null;
  errorCode: string | null;
  errorCategory: string | null;
  wasSuccessful: boolean;
  latencyMs: number | null;
  attemptedAt: string;
}

export interface NotificationOverviewData {
  inApp: { total: number; unread: number };
  events: { total: number; active: number };
  queue: Record<string, number>;
  channels: {
    email: { configured: boolean; source: string };
    sms: { configured: boolean; source: string };
    whatsapp: { configured: boolean; source: string; manualContactUrl: string };
  };
  providers: Array<{
    channel: string;
    providerCode: string;
    displayName: string;
    isEnabled: boolean;
    credentialsStatus: string;
    lastTestStatus: string;
    lastTestMessage: string | null;
  }>;
  recentRuns: Array<{
    id: number;
    runUuid: string;
    triggeredByMode: string;
    claimedCount: number;
    sentCount: number;
    failedCount: number;
    retriedCount: number;
    skippedCount: number;
    status: string;
    startedAt: string;
  }>;
}

export interface ReportRegistryItem {
  key: string;
  category: string;
  titleEn: string;
  titleBn: string;
  descriptionEn: string;
  descriptionBn: string;
  supportsDateRange: boolean;
  supportsExport: boolean;
}

export interface ReportRunResult {
  report: ReportRegistryItem;
  range: { startDateDhaka: string; endDateDhaka: string; timezone: string };
  columns: string[];
  rows: Array<Record<string, unknown>>;
  summary: Record<string, number | string>;
  emptyMessage: string | null;
}

export interface SavedReportItem {
  id: number;
  reportKey: string;
  titleEn: string;
  titleBn: string;
  description: string | null;
  filters: Record<string, unknown>;
  defaultFormat: 'csv' | 'xlsx' | 'print';
  isShared: boolean;
  ownerName: string | null;
  isOwner: boolean;
  createdAt: string;
}

export interface ReportExportHistoryItem {
  id: number;
  reportKey: string;
  reportCategory: string | null;
  exportFormat: string;
  timezone: string;
  rowCount: number;
  status: string;
  fileSizeBytes: number | null;
  generatedByName: string | null;
  createdAt: string;
}

export interface SettingItem {
  settingKey: string;
  settingGroup: string;
  valueType: 'string' | 'number' | 'boolean' | 'json';
  value: string | null;
  defaultValue: string | null;
  source: string;
  envOverrideActive: boolean;
  envVarName: string | null;
  labelEn: string;
  labelBn: string;
  descriptionEn: string | null;
  descriptionBn: string | null;
  validation: Record<string, unknown> | null;
  isPublic: boolean;
  isSecret: boolean;
  requiresReauth: boolean;
  versionNumber: number;
  updatedAt: string | null;
}

export interface DocumentSequenceItem {
  id: number;
  sequenceKey: string;
  prefix: string;
  currentYear: number;
  lastNumber: number;
  paddingLength: number;
  updatedAt: string;
}

export interface FeatureFlagItem {
  id: number;
  flagKey: string;
  isEnabled: boolean;
  description: string | null;
  updatedAt: string;
}

export interface IntegrationItem {
  id: number;
  integrationKey: string;
  category: string;
  displayNameEn: string;
  displayNameBn: string;
  providerName: string;
  mode: string;
  status: string;
  isEnabled: boolean;
  envKeys: string[];
  config: Record<string, unknown>;
  lastCheckedAt: string | null;
  lastCheckSummary: string | null;
}

export interface SystemHealthData {
  status: string;
  checkedAtUtc: string;
  runtime: {
    nodeVersion: string;
    platform: string;
    uptimeSeconds: number;
    memoryRssBytes: number;
    memoryHeapUsedBytes: number;
    cpuCount: number;
    environment: string;
  };
  database: {
    configured: boolean;
    status: string;
    latencyMs: number | null;
    migrationsTotal: number;
  };
  integrations: {
    smtpConfigured: boolean;
    smsConfigured: boolean;
    whatsappApiConfigured: boolean;
    encryptionKeyConfigured: boolean;
  };
  platform: {
    appName: string;
    phase: string;
    rolesCount: number;
    modulesCount: number;
    installed: boolean;
    storageDirReady: boolean;
    timezoneDisplay: string;
    timezoneStorage: string;
  };
}
