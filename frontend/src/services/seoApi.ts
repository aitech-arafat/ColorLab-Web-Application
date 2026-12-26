import { apiRequest } from './authApi';
import type {
  Seo404LogItem,
  SeoAnalysisResult,
  SeoAuditRunSummary,
  SeoCategoryItem,
  SeoEntityType,
  SeoHistoryItem,
  SeoImageItem,
  SeoIntegrationProfile,
  SeoLocale,
  SeoOverviewPayload,
  SeoPageItem,
  SeoProductItem,
  SeoRedirectItem,
} from '../types/seo';

export const seoApi = {
  getOverview: () => apiRequest<SeoOverviewPayload>('/admin/seo/overview'),

  getSettings: () => apiRequest<Record<string, string>>('/admin/seo/settings'),

  updateSettings: (settings: Record<string, string>, confirmCrawlBlock = false) =>
    apiRequest<Record<string, string>>('/admin/seo/settings', {
      method: 'PUT',
      body: { settings, confirmCrawlBlock },
    }),

  listPages: () => apiRequest<{ items: SeoPageItem[] }>('/admin/seo/pages'),

  listProducts: (q = '') =>
    apiRequest<{ items: SeoProductItem[] }>(`/admin/seo/products?q=${encodeURIComponent(q)}`),

  listCategories: () => apiRequest<{ items: SeoCategoryItem[] }>('/admin/seo/categories'),

  saveMetadata: (payload: {
    entityType: SeoEntityType;
    entityKey: string;
    locale: SeoLocale;
    seoTitle?: string | null;
    metaDescription?: string | null;
    focusKeyword?: string | null;
    canonicalUrl?: string | null;
    robotsIndex?: 'index' | 'noindex';
    robotsFollow?: 'follow' | 'nofollow';
    ogImageUrl?: string | null;
    ogImageAlt?: string | null;
    includeInSitemap?: boolean;
  }) =>
    apiRequest<{ saved: boolean }>('/admin/seo/metadata', {
      method: 'PUT',
      body: payload,
    }),

  analyzeDraft: (payload: {
    locale: SeoLocale;
    path: string;
    title?: string;
    metaDescription?: string;
    focusKeyword?: string;
    canonicalUrl?: string;
    robotsIndex?: 'index' | 'noindex';
    heading?: string;
    bodyText?: string;
    imageUrl?: string;
    imageAlt?: string;
    hasSchema?: boolean;
    hasHreflang?: boolean;
  }) =>
    apiRequest<SeoAnalysisResult>('/admin/seo/analyze', {
      method: 'POST',
      body: payload,
    }),

  bulkEdit: (
    items: Array<{
      entityType: SeoEntityType;
      entityKey: string;
      locale: SeoLocale;
      robotsIndex?: 'index' | 'noindex';
      includeInSitemap?: boolean;
    }>,
    confirmMassNoindex: boolean,
  ) =>
    apiRequest<{ updated: number }>('/admin/seo/bulk-edit', {
      method: 'POST',
      body: { items, confirmMassNoindex },
    }),

  listRedirects: () => apiRequest<{ items: SeoRedirectItem[] }>('/admin/seo/redirects'),

  createRedirect: (payload: {
    sourcePath: string;
    destinationPath: string;
    statusCode: 301 | 302;
    reason?: string;
    sourceOrigin?: 'manual' | '404_resolution';
    resolve404Id?: number;
  }) =>
    apiRequest<{ id: number; chainWarning: string | null }>('/admin/seo/redirects', {
      method: 'POST',
      body: payload,
    }),

  updateRedirect: (
    id: number,
    payload: {
      sourcePath?: string;
      destinationPath?: string;
      statusCode?: 301 | 302;
      isActive?: boolean;
      reason?: string;
    },
  ) =>
    apiRequest<{ updated: boolean; chainWarning: string | null }>(`/admin/seo/redirects/${id}`, {
      method: 'PATCH',
      body: payload,
    }),

  deleteRedirect: (id: number) =>
    apiRequest<{ deleted: boolean }>(`/admin/seo/redirects/${id}`, {
      method: 'DELETE',
    }),

  list404Logs: (status?: string) =>
    apiRequest<{ items: Seo404LogItem[] }>(
      `/admin/seo/404-logs${status ? `?status=${encodeURIComponent(status)}` : ''}`,
    ),

  update404Status: (id: number, status: 'open' | 'ignored' | 'resolved') =>
    apiRequest<{ updated: boolean }>(`/admin/seo/404-logs/${id}`, {
      method: 'PATCH',
      body: { status },
    }),

  listImages: () =>
    apiRequest<{
      productImages: SeoImageItem[];
      categoryImages: Array<{ id: number; slug: string; nameEn: string; imagePath: string }>;
    }>('/admin/seo/images'),

  updateProductImageAlt: (imageId: number, altTextEn: string, altTextBn: string) =>
    apiRequest<{ updated: boolean }>(`/admin/seo/images/product/${imageId}`, {
      method: 'PATCH',
      body: { altTextEn, altTextBn },
    }),

  getLatestAudit: () => apiRequest<{ audit: SeoAuditRunSummary | null }>('/admin/seo/audit/latest'),

  runAudit: () =>
    apiRequest<{ audit: SeoAuditRunSummary | null }>('/admin/seo/audit/run', {
      method: 'POST',
    }),

  getRobotsPreview: () => apiRequest<{ content: string }>('/admin/seo/robots/preview'),

  getSitemapPreview: (kind: 'index' | 'pages' | 'products' | 'categories') =>
    apiRequest<{ kind: string; xml: string }>(`/admin/seo/sitemaps/preview?kind=${kind}`),

  listIntegrations: () => apiRequest<{ items: SeoIntegrationProfile[] }>('/admin/seo/integrations'),

  updateIntegration: (
    providerKey: 'google_search_console' | 'bing_webmaster' | 'google_analytics_4',
    isEnabled: boolean,
    publicIdentifier: string,
  ) =>
    apiRequest<{ items: SeoIntegrationProfile[] }>(`/admin/seo/integrations/${providerKey}`, {
      method: 'PUT',
      body: { isEnabled, publicIdentifier },
    }),

  importSeo: (payload: unknown, dryRun: boolean) =>
    apiRequest<{
      dryRun: boolean;
      validCount?: number;
      applied?: number;
      errorCount: number;
      errors: string[];
      preview?: Array<{ kind: string; data: Record<string, unknown> }>;
    }>('/admin/seo/import', {
      method: 'POST',
      body: { payload, dryRun },
    }),

  listHistory: () => apiRequest<{ items: SeoHistoryItem[] }>('/admin/seo/history'),

  restoreHistory: (id: number) =>
    apiRequest<{ restored: boolean }>(`/admin/seo/history/${id}/restore`, {
      method: 'POST',
    }),
};
