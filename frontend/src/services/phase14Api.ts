import { apiRequest, ensureCsrfToken } from './authApi';
import type {
  DocumentSequenceItem,
  FeatureFlagItem,
  IntegrationItem,
  NotificationDeliveryLogItem,
  NotificationEventRecord,
  NotificationOverviewData,
  NotificationProviderRecord,
  NotificationQueueItem,
  NotificationTemplateRecord,
  ReportExportHistoryItem,
  ReportRegistryItem,
  ReportRunResult,
  SavedReportItem,
  SettingItem,
  SystemHealthData,
} from '../types/phase14';

export interface MaintenanceStateData {
  isEnabled: boolean;
  dbEnabled?: boolean;
  envOverride: string;
  messageEn: string;
  messageBn: string;
  history: Array<{
    id: number;
    isEnabled: boolean;
    messageEn?: string | null;
    actionByName: string | null;
    createdAt: string;
  }>;
}

export const phase14Api = {
  // Notifications Management
  getNotificationOverview: () =>
    apiRequest<NotificationOverviewData>('/admin/notifications/overview'),
  listNotificationEvents: () =>
    apiRequest<{ items: NotificationEventRecord[] }>('/admin/notifications/events'),
  updateNotificationEvent: (id: number, body: Partial<NotificationEventRecord>) =>
    apiRequest(`/admin/notifications/events/${id}`, {
      method: 'PUT',
      body,
    }),
  listNotificationTemplates: () =>
    apiRequest<{ items: NotificationTemplateRecord[] }>('/admin/notifications/templates'),
  updateNotificationTemplate: (id: number, body: Record<string, unknown>) =>
    apiRequest(`/admin/notifications/templates/${id}`, {
      method: 'PUT',
      body,
    }),
  previewNotificationTemplate: (body: Record<string, unknown>) =>
    apiRequest<{
      title: string;
      subject: string | null;
      bodyText: string;
      htmlPreview: string;
      plainText: string;
      unknownPlaceholders: string[];
    }>('/admin/notifications/templates/preview', {
      method: 'POST',
      body,
    }),
  listNotificationProviders: () =>
    apiRequest<{ items: NotificationProviderRecord[] }>('/admin/notifications/providers'),
  updateSmtpProvider: (body: Record<string, unknown>) =>
    apiRequest('/admin/notifications/providers/smtp', {
      method: 'PUT',
      body,
    }),
  testSmtpConnection: () =>
    apiRequest<{ ok: boolean; stage: string; message: string; latencyMs?: number }>(
      '/admin/notifications/providers/smtp/test-connection',
      { method: 'POST' },
    ),
  sendTestEmail: (toEmail: string, language: 'en' | 'bn') =>
    apiRequest<{ sent: boolean; messageId: string | null }>(
      '/admin/notifications/providers/smtp/send-test',
      {
        method: 'POST',
        body: { toEmail, language },
      },
    ),
  listNotificationQueue: (params?: { status?: string; channel?: string; page?: number }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.channel) qs.set('channel', params.channel);
    if (params?.page) qs.set('page', String(params.page));
    return apiRequest<{ items: NotificationQueueItem[]; pagination: { total: number } }>(
      `/admin/notifications/queue?${qs.toString()}`,
    );
  },
  processNotificationQueue: (batchSize = 25) =>
    apiRequest<{
      claimedCount: number;
      sentCount: number;
      failedCount: number;
      retriedCount: number;
      skippedCount: number;
      status: string;
    }>('/admin/notifications/queue/process', {
      method: 'POST',
      body: { batchSize },
    }),
  retryQueueItem: (id: number) =>
    apiRequest(`/admin/notifications/queue/${id}/retry`, {
      method: 'POST',
    }),
  cancelQueueItem: (id: number) =>
    apiRequest(`/admin/notifications/queue/${id}/cancel`, {
      method: 'POST',
    }),
  listDeliveryLogs: () =>
    apiRequest<{ items: NotificationDeliveryLogItem[] }>('/admin/notifications/logs'),
  getMyPreferences: () =>
    apiRequest<{
      channels: Array<{ channel: string; isEnabled: boolean }>;
      securityNotice: string;
    }>('/admin/notifications/preferences'),
  updateMyPreferences: (
    channels: Array<{ channel: 'in_app' | 'email' | 'sms' | 'whatsapp'; isEnabled: boolean }>,
  ) =>
    apiRequest('/admin/notifications/preferences', {
      method: 'PUT',
      body: { channels },
    }),

  // Centralized Reporting
  listReportRegistry: () =>
    apiRequest<{ items: ReportRegistryItem[] }>('/admin/reports/registry'),
  runReport: (key: string, params: { preset?: string; from?: string; to?: string }) => {
    const qs = new URLSearchParams();
    if (params.preset) qs.set('preset', params.preset);
    if (params.from) qs.set('from', params.from);
    if (params.to) qs.set('to', params.to);
    return apiRequest<ReportRunResult>(`/admin/reports/${encodeURIComponent(key)}?${qs.toString()}`);
  },
  fetchPrintableReportHtml: async (
    key: string,
    params: { preset?: string; from?: string; to?: string; lang: 'en' | 'bn' },
  ) => {
    const qs = new URLSearchParams({ format: 'print', lang: params.lang });
    if (params.preset) qs.set('preset', params.preset);
    if (params.from) qs.set('from', params.from);
    if (params.to) qs.set('to', params.to);
    const res = await fetch(`/api/v1/admin/reports/${encodeURIComponent(key)}/export?${qs.toString()}`, {
      credentials: 'include',
    });
    if (!res.ok) throw new Error('Failed to generate printable report.');
    return res.text();
  },
  listSavedReports: () =>
    apiRequest<{ items: SavedReportItem[] }>('/admin/reports/saved'),
  createSavedReport: (body: Record<string, unknown>) =>
    apiRequest('/admin/reports/saved', {
      method: 'POST',
      body,
    }),
  deleteSavedReport: (id: number) =>
    apiRequest(`/admin/reports/saved/${id}`, {
      method: 'DELETE',
    }),
  listExportHistory: () =>
    apiRequest<{ items: ReportExportHistoryItem[] }>('/admin/reports/export-history'),

  // Settings & System
  getPublicSettings: () =>
    apiRequest<{ settings: Record<string, string | number | boolean | null>; source: string }>(
      '/public/settings',
    ),
  listSettings: (group?: string) => {
    const qs = group && group !== 'all' ? `?group=${encodeURIComponent(group)}` : '';
    return apiRequest<{ items: SettingItem[] }>(`/admin/settings${qs}`);
  },
  updateSettings: (updates: Array<{ settingKey: string; value: string; reason?: string }>) =>
    apiRequest<{ updatedKeys: string[] }>('/admin/settings', {
      method: 'PUT',
      body: { updates },
    }),
  getInvoiceSettings: () =>
    apiRequest<Record<string, unknown> | null>('/admin/settings/invoice'),
  updateInvoiceSettings: (body: Record<string, unknown>) =>
    apiRequest('/admin/settings/invoice', {
      method: 'PUT',
      body,
    }),
  listDocumentSequences: () =>
    apiRequest<{ items: DocumentSequenceItem[] }>('/admin/settings/sequences'),
  updateDocumentSequence: (id: number, prefix: string, paddingLength?: number) =>
    apiRequest(`/admin/settings/sequences/${id}`, {
      method: 'PUT',
      body: { prefix, paddingLength },
    }),
  uploadBrandingAsset: async (kind: 'logo' | 'favicon', file: File) => {
    const csrf = await ensureCsrfToken();
    const fd = new FormData();
    fd.append('file', file);
    const res = await fetch(`/api/v1/admin/settings/branding/${kind}`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'X-CSRF-Token': csrf },
      body: fd,
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json?.error?.message || 'Upload failed.');
    return json.data as { url: string };
  },
  listFeatureFlags: () =>
    apiRequest<{ items: FeatureFlagItem[] }>('/admin/settings/feature-flags'),
  toggleFeatureFlag: (flagKey: string, isEnabled: boolean) =>
    apiRequest(`/admin/settings/feature-flags/${encodeURIComponent(flagKey)}`, {
      method: 'PUT',
      body: { isEnabled },
    }),
  listIntegrations: () =>
    apiRequest<{ items: IntegrationItem[] }>('/admin/settings/integrations'),
  getStorageMetrics: () =>
    apiRequest<{
      items: Array<{ key: string; label: string; relativeRoot: string; exists: boolean; fileCount: number; totalBytes: number }>;
      totalBytes: number;
      note: string;
    }>('/admin/settings/storage'),
  runRetentionDryRun: (days: number) =>
    apiRequest<{
      mode: string;
      retentionDays: number;
      eligibleReadNotifications: number;
      eligibleQueueRecords: number;
      eligibleDeliveryLogs: number;
    }>('/admin/settings/storage/retention-dry-run', {
      method: 'POST',
      body: { days },
    }),
  listBackups: () =>
    apiRequest<{
      items: Array<{
        id: number;
        backupType: string;
        label: string;
        fileReference: string | null;
        checksumSha256: string | null;
        sizeBytes: number | null;
        status: string;
        notes: string | null;
        createdAt: string;
      }>;
      guidance: { sharedHostingNote: string; supportsShellDump: boolean };
    }>('/admin/settings/backups'),
  recordBackupNote: (body: Record<string, unknown>) =>
    apiRequest('/admin/settings/backups', {
      method: 'POST',
      body,
    }),
  getSystemHealth: () =>
    apiRequest<SystemHealthData>('/admin/settings/health'),
  getMaintenance: () =>
    apiRequest<MaintenanceStateData>('/admin/settings/maintenance'),
  setMaintenance: (body: { isEnabled: boolean; messageEn?: string; messageBn?: string }) =>
    apiRequest<MaintenanceStateData>('/admin/settings/maintenance', {
      method: 'PUT',
      body,
    }),
  listSettingsHistory: () =>
    apiRequest<{
      items: Array<{
        id: number;
        settingKey: string;
        settingGroup: string;
        versionNumber: number;
        oldValueMasked: string | null;
        newValueMasked: string | null;
        changeSource: string;
        changeReason: string | null;
        changedByName: string | null;
        createdAt: string;
      }>;
    }>('/admin/settings/history'),
};
