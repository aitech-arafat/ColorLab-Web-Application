export type SeoEntityType = 'page' | 'product' | 'category' | 'service';
export type SeoLocale = 'en' | 'bn';

export interface SeoOverviewPayload {
  canonicalOrigin: string;
  sitemapEnabled: boolean;
  stats: {
    staticPublicPages: number;
    activeProducts: number;
    productsMissingSeo: number;
    activeCategories: number;
    categoriesMissingSeo: number;
    activeRedirects: number;
    open404Count: number;
    noindexOverrides: number;
    missingImageAltCount: number;
  };
  latestAudit: SeoAuditRunSummary | null;
  integrations: SeoIntegrationProfile[];
}

export interface SeoAuditFinding {
  id?: number;
  severity: 'critical' | 'warning' | 'recommendation' | 'passed';
  category: string;
  checkKey: string;
  urlPath?: string | null;
  messageEn: string;
  messageBn: string;
  recommendationEn?: string | null;
  recommendationBn?: string | null;
}

export interface SeoAuditRunSummary {
  id: number;
  runUuid: string;
  overallScore: number;
  contentScore: number;
  metadataScore: number;
  technicalScore: number;
  imageScore: number;
  schemaScore: number;
  pagesChecked: number;
  criticalCount: number;
  warningCount: number;
  passedCount: number;
  createdAt: string;
  findings?: SeoAuditFinding[];
}

export interface SeoIntegrationProfile {
  providerKey: 'google_search_console' | 'bing_webmaster' | 'google_analytics_4';
  isEnabled: boolean;
  connectionStatus: 'not_connected' | 'configured_unverified' | 'connected' | 'error';
  publicIdentifier: string | null;
  verificationMethod: string | null;
  lastCheckedAt: string | null;
}

export interface SeoLocaleMeta {
  seoTitle: string;
  metaDescription: string;
  focusKeyword: string;
  canonicalUrl?: string;
  robotsIndex: 'index' | 'noindex';
  robotsFollow?: 'follow' | 'nofollow';
  ogImageUrl?: string;
  ogImageAlt?: string;
  includeInSitemap: boolean;
  isOverridden?: boolean;
}

export interface SeoPageItem {
  entityType: 'page' | 'service';
  entityKey: string;
  path: string;
  schemaType: string;
  defaultIncludeInSitemap: boolean;
  en: SeoLocaleMeta;
  bn: SeoLocaleMeta;
}

export interface SeoProductItem {
  id: number;
  slug: string;
  sku: string;
  status: string;
  categoryNameEn: string;
  nameEn: string;
  nameBn: string;
  imagePath: string | null;
  en: SeoLocaleMeta;
  bn: SeoLocaleMeta;
}

export interface SeoCategoryItem {
  id: number;
  slug: string;
  nameEn: string;
  nameBn: string;
  isActive: boolean;
  imagePath: string | null;
  en: SeoLocaleMeta;
  bn: SeoLocaleMeta;
}

export interface SeoRedirectItem {
  id: number;
  sourcePath: string;
  destinationPath: string;
  statusCode: 301 | 302;
  isActive: boolean;
  reason: string | null;
  sourceOrigin: string;
  hitCount: number;
  lastHitAt: string | null;
  updatedAt: string;
}

export interface Seo404LogItem {
  id: number;
  requestPath: string;
  hitCount: number;
  safeReferrer: string | null;
  status: 'open' | 'redirected' | 'ignored' | 'resolved';
  linkedRedirectId: number | null;
  firstSeenAt: string;
  lastSeenAt: string;
}

export interface SeoImageItem {
  id: number;
  productId: number;
  productSlug: string;
  productName: string;
  imagePath: string;
  altTextEn: string;
  altTextBn: string;
  isPrimary: boolean;
}

export interface SeoHistoryItem {
  id: number;
  entityType: string;
  entityKey: string;
  fieldName: string;
  previousValue: string | null;
  newValue: string | null;
  changeSource: string;
  actorName: string | null;
  createdAt: string;
}

export interface SeoAnalysisResult {
  overallScore: number;
  contentScore: number;
  metadataScore: number;
  technicalScore: number;
  imageScore: number;
  schemaScore: number;
  wordCount: number;
  titleLength: number;
  descriptionLength: number;
  findings: SeoAuditFinding[];
}
