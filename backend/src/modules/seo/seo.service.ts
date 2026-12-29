import crypto from 'node:crypto';
import type { RowDataPacket } from 'mysql2/promise';
import { executeStatement, queryRows } from '../../config/database.js';
import { env, isDatabaseConfigured } from '../../config/env.js';
import {
  isAdminRoutePath,
  isCustomerPortalRoutePath,
} from '../../core/configuration/adminPath.js';
import { inspectInstallState } from '../../config/installState.js';
import { AppError } from '../../errors/AppError.js';
import { buildCsvDocument, buildXlsxBuffer } from '../reports/reports.pure.js';
import {
  DEFAULT_CANONICAL_ORIGIN,
  DEFAULT_SITE_NAME_BN,
  DEFAULT_SITE_NAME_EN,
  STATIC_PUBLIC_PAGES,
  analyzeSeoDocument,
  buildBreadcrumbJsonLd,
  buildHreflangLinks,
  buildLocalePath,
  buildOrganizationJsonLd,
  buildProductJsonLd,
  buildRobotsTxt,
  buildSitemapIndexXml,
  buildUrlSetSitemapXml,
  buildWebSiteJsonLd,
  detectRedirectCycleOrChain,
  isPrivatePath,
  normalizePathname,
  parseLocalePath,
  renderSeoTemplate,
  resolveCanonicalUrl,
  sanitizeOrigin,
  sanitizeReferrerFor404,
  shouldLog404Path,
  validateGa4MeasurementId,
  validateRedirectEntry,
  validateRobotsCustomDirectives,
  validateSafeImageUrl,
  validateSeoImportPayload,
  validateVerificationToken,
  type HreflangLink,
  type SeoEntityType,
  type SeoLocale,
  type SeoRobotsFollow,
  type SeoRobotsIndex,
  type SeoTwitterCard,
} from './seo.pure.js';

export interface ResolvedSeoPayload {
  path: string;
  basePath: string;
  locale: SeoLocale;
  isPrivate: boolean;
  notFound: boolean;
  httpStatus: number;
  title: string;
  description: string;
  keywords: string | null;
  canonicalUrl: string;
  robots: string;
  robotsIndex: SeoRobotsIndex;
  robotsFollow: SeoRobotsFollow;
  ogType: 'website' | 'product';
  ogTitle: string;
  ogDescription: string;
  ogImage: string | null;
  ogImageAlt: string | null;
  ogSiteName: string;
  ogLocale: string;
  ogLocaleAlternate: string;
  twitterCard: SeoTwitterCard;
  twitterTitle: string;
  twitterDescription: string;
  twitterImage: string | null;
  hreflang: HreflangLink[];
  jsonLd: Record<string, unknown>[];
  verification: {
    google: string | null;
    bing: string | null;
  };
  crawlable: {
    heading: string;
    summary: string;
    breadcrumbs?: Array<{ href: string; label: string }>;
    image?: { url: string; alt: string } | null;
    links: Array<{ href: string; label: string }>;
  };
}

export class SitemapUnavailableError extends Error {
  public readonly statusCode = 503;
  constructor(message = 'Sitemap is temporarily unavailable while the database is unreachable.') {
    super(message);
    this.name = 'SitemapUnavailableError';
  }
}

interface CacheEntry<T> {
  expiresAt: number;
  value: T;
}

const CACHE_TTL_MS = 60_000;
const SITEMAP_CACHE_TTL_MS = 5 * 60_000;

let settingsCache: CacheEntry<Record<string, string>> | null = null;
let integrationsCache: CacheEntry<
  Array<{
    providerKey: string;
    isEnabled: boolean;
    connectionStatus: string;
    publicIdentifier: string | null;
    verificationMethod: string | null;
    lastCheckedAt: string | null;
  }>
> | null = null;
let redirectsCache: CacheEntry<
  Array<{ id: number; sourcePath: string; destinationPath: string; statusCode: 301 | 302 }>
> | null = null;
const sitemapCache = new Map<string, CacheEntry<string>>();
const lastGoodSitemapCache = new Map<string, string>();
let dbUnavailableUntil = 0;

function canQuerySeoDb(): boolean {
  return isDatabaseConfigured() && Date.now() >= dbUnavailableUntil;
}

function markSeoDbFailure(): void {
  dbUnavailableUntil = Date.now() + 15_000;
}

export function invalidateSeoCaches(): void {
  settingsCache = null;
  integrationsCache = null;
  redirectsCache = null;
  sitemapCache.clear();
  dbUnavailableUntil = 0;
}

const DEFAULT_SETTINGS: Record<string, string> = {
  seo_site_name_en: DEFAULT_SITE_NAME_EN,
  seo_site_name_bn: DEFAULT_SITE_NAME_BN,
  seo_alt_site_name: 'ColorLab',
  seo_title_separator: '|',
  seo_canonical_origin: DEFAULT_CANONICAL_ORIGIN,
  seo_default_robots_index: 'index',
  seo_default_robots_follow: 'follow',
  seo_default_og_image: '',
  seo_default_twitter_card: 'summary_large_image',
  seo_tpl_home_en: '{site_name} {separator} Commercial Printing, Packaging & Publications',
  seo_tpl_home_bn: '{site_name} {separator} বাণিজ্যিক প্রিন্টিং, প্যাকেজিং ও পাবলিকেশন',
  seo_tpl_page_en: '{page_title} {separator} {site_name}',
  seo_tpl_page_bn: '{page_title} {separator} {site_name}',
  seo_tpl_product_en: '{product_name} {separator} {category_name} {separator} {site_name}',
  seo_tpl_product_bn: '{product_name} {separator} {category_name} {separator} {site_name}',
  seo_tpl_category_en: '{category_name} {separator} {site_name}',
  seo_tpl_category_bn: '{category_name} {separator} {site_name}',
  seo_tpl_service_en: '{page_title} in {location} {separator} {site_name}',
  seo_tpl_service_bn: '{page_title} — {location} {separator} {site_name}',
  seo_local_category: 'LocalBusiness',
  seo_local_area_served: 'Cumilla, Bangladesh',
  seo_local_lat: '',
  seo_local_lng: '',
  seo_local_opening_hours: '',
  seo_gbp_url: '',
  seo_sitemap_enabled: '1',
  seo_sitemap_include_pages: '1',
  seo_sitemap_include_products: '1',
  seo_sitemap_include_categories: '1',
  seo_sitemap_include_services: '1',
  seo_robots_custom: '',
  seo_schema_org_enabled: '1',
  seo_schema_website_enabled: '1',
  seo_schema_product_enabled: '1',
  seo_schema_breadcrumb_enabled: '1',
  business_phone: '01575820538',
  business_address: 'Laksam Bypass, Cumilla, Bangladesh',
};

function makeEmptyMetaFallback(): Record<string, string> {
  return { ...DEFAULT_SETTINGS };
}

async function getSettingsMap(): Promise<Record<string, string>> {
  const now = Date.now();
  if (settingsCache && settingsCache.expiresAt > now) {
    return settingsCache.value;
  }
  const merged = makeEmptyMetaFallback();
  if (canQuerySeoDb()) {
    try {
      const rows = await queryRows<RowDataPacket[]>(
        `SELECT setting_key, setting_value FROM settings
         WHERE setting_group IN ('seo', 'business', 'general', 'social', 'maintenance')`,
      );
      for (const row of rows) {
        if (row.setting_key && row.setting_value !== null && row.setting_value !== undefined) {
          merged[String(row.setting_key)] = String(row.setting_value);
        }
      }
      dbUnavailableUntil = 0;
    } catch {
      markSeoDbFailure();
    }
  }
  settingsCache = { expiresAt: now + CACHE_TTL_MS, value: merged };
  return merged;
}

async function getIntegrationProfilesInternal() {
  const now = Date.now();
  if (integrationsCache && integrationsCache.expiresAt > now) {
    return integrationsCache.value;
  }
  const defaults = [
    {
      providerKey: 'google_search_console',
      isEnabled: false,
      connectionStatus: 'not_connected',
      publicIdentifier: null as string | null,
      verificationMethod: 'meta_tag' as string | null,
      lastCheckedAt: null as string | null,
    },
    {
      providerKey: 'bing_webmaster',
      isEnabled: false,
      connectionStatus: 'not_connected',
      publicIdentifier: null as string | null,
      verificationMethod: 'meta_tag' as string | null,
      lastCheckedAt: null as string | null,
    },
    {
      providerKey: 'google_analytics_4',
      isEnabled: false,
      connectionStatus: 'not_connected',
      publicIdentifier: null as string | null,
      verificationMethod: 'gtag_id' as string | null,
      lastCheckedAt: null as string | null,
    },
  ];
  if (!canQuerySeoDb()) {
    return defaults;
  }
  try {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT provider_key, is_enabled, connection_status, public_identifier, verification_method, last_checked_at
       FROM seo_integration_configs ORDER BY id ASC`,
    );
    const items =
      rows.length > 0
        ? rows.map((r) => ({
            providerKey: String(r.provider_key),
            isEnabled: Boolean(r.is_enabled),
            connectionStatus: String(r.connection_status),
            publicIdentifier: r.public_identifier ? String(r.public_identifier) : null,
            verificationMethod: r.verification_method ? String(r.verification_method) : null,
            lastCheckedAt: r.last_checked_at ? new Date(r.last_checked_at).toISOString() : null,
          }))
        : defaults;
    integrationsCache = { expiresAt: now + CACHE_TTL_MS, value: items };
    dbUnavailableUntil = 0;
    return items;
  } catch {
    markSeoDbFailure();
    return defaults;
  }
}

async function getActiveRedirectsCached() {
  const now = Date.now();
  if (redirectsCache && redirectsCache.expiresAt > now) {
    return redirectsCache.value;
  }
  if (!canQuerySeoDb()) return [];
  try {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT id, source_path, destination_path, status_code
       FROM seo_redirects WHERE is_active = 1`,
    );
    const list = rows.map((r) => ({
      id: Number(r.id),
      sourcePath: String(r.source_path),
      destinationPath: String(r.destination_path),
      statusCode: (Number(r.status_code) === 302 ? 302 : 301) as 301 | 302,
    }));
    redirectsCache = { expiresAt: now + CACHE_TTL_MS, value: list };
    dbUnavailableUntil = 0;
    return list;
  } catch {
    markSeoDbFailure();
    return [];
  }
}

async function recordHistory(params: {
  entityType: string;
  entityKey: string;
  fieldName: string;
  previousValue: unknown;
  newValue: unknown;
  source: 'admin_ui' | 'bulk_editor' | 'import' | 'auto_redirect' | 'restore' | 'api';
  actorUserId?: number | null;
}) {
  try {
    await executeStatement(
      `INSERT INTO seo_change_history
        (entity_type, entity_key, field_name, previous_value, new_value, change_source, actor_user_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        params.entityType,
        params.entityKey,
        params.fieldName,
        params.previousValue === null || params.previousValue === undefined
          ? null
          : String(params.previousValue).slice(0, 4000),
        params.newValue === null || params.newValue === undefined
          ? null
          : String(params.newValue).slice(0, 4000),
        params.source,
        params.actorUserId ?? null,
      ],
    );
  } catch {
    // Non-fatal history write error
  }
}

async function getOverrideRow(
  entityType: SeoEntityType,
  entityKey: string,
  locale: SeoLocale,
): Promise<RowDataPacket | null> {
  if (!canQuerySeoDb()) return null;
  try {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT * FROM seo_metadata
       WHERE entity_type = ? AND entity_key = ? AND locale = ? LIMIT 1`,
      [entityType, entityKey, locale],
    );
    return rows[0] ?? null;
  } catch {
    markSeoDbFailure();
    return null;
  }
}

function buildVerificationMeta(
  integrations: Awaited<ReturnType<typeof getIntegrationProfilesInternal>>,
) {
  const gsc = integrations.find((i) => i.providerKey === 'google_search_console');
  const bing = integrations.find((i) => i.providerKey === 'bing_webmaster');
  const gVal = gsc?.isEnabled && gsc.publicIdentifier ? validateVerificationToken(gsc.publicIdentifier) : null;
  const bVal = bing?.isEnabled && bing.publicIdentifier ? validateVerificationToken(bing.publicIdentifier) : null;
  return {
    google: gVal?.valid && gVal.token ? gVal.token : null,
    bing: bVal?.valid && bVal.token ? bVal.token : null,
  };
}

function buildCommonJsonLd(
  settings: Record<string, string>,
  origin: string,
  breadcrumbs: Array<{ name: string; path: string }>,
): Record<string, unknown>[] {
  const list: Record<string, unknown>[] = [];
  const sameAs: string[] = [];
  for (const key of ['facebook_url', 'instagram_url', 'linkedin_url', 'youtube_url', 'seo_gbp_url']) {
    if (settings[key]?.trim().startsWith('http')) {
      sameAs.push(settings[key].trim());
    }
  }

  if (settings.seo_schema_org_enabled !== '0') {
    list.push(
      buildOrganizationJsonLd({
        origin,
        siteNameEn: settings.seo_site_name_en || DEFAULT_SITE_NAME_EN,
        phone: settings.business_phone || settings.company_phone || '01575820538',
        email: settings.business_email || settings.company_email || null,
        address: settings.business_address || settings.company_address || 'Laksam Bypass, Cumilla, Bangladesh',
        logoUrl: settings.company_logo_url || settings.seo_default_og_image || null,
        sameAs,
        category: settings.seo_local_category || 'LocalBusiness',
        areaServed: settings.seo_local_area_served || 'Cumilla, Bangladesh',
        lat: settings.seo_local_lat || null,
        lng: settings.seo_local_lng || null,
        openingHours: settings.seo_local_opening_hours || null,
      }),
    );
  }
  if (settings.seo_schema_website_enabled !== '0') {
    list.push(
      buildWebSiteJsonLd({
        origin,
        siteNameEn: settings.seo_site_name_en || DEFAULT_SITE_NAME_EN,
        altSiteName: settings.seo_alt_site_name || null,
      }),
    );
  }
  if (settings.seo_schema_breadcrumb_enabled !== '0' && breadcrumbs.length > 0) {
    list.push(buildBreadcrumbJsonLd(origin, breadcrumbs));
  }
  return list;
}

const DEFAULT_CRAWLABLE_LINKS_EN = [
  { href: '/products', label: 'Printing Products' },
  { href: '/categories', label: 'Categories' },
  { href: '/services', label: 'Printing Services' },
  { href: '/request-quote', label: 'Request Quote' },
  { href: '/about', label: 'About Us' },
  { href: '/contact', label: 'Contact' },
];

const DEFAULT_CRAWLABLE_LINKS_BN = [
  { href: '/bn/products', label: 'প্রিন্টিং পণ্য' },
  { href: '/bn/categories', label: 'ক্যাটাগরি' },
  { href: '/bn/services', label: 'প্রিন্টিং সেবা' },
  { href: '/bn/request-quote', label: 'কোটেশন অনুরোধ' },
  { href: '/bn/about', label: 'আমাদের সম্পর্কে' },
  { href: '/bn/contact', label: 'যোগাযোগ' },
];

export class SeoService {
  async resolveActiveRedirect(rawPath: string) {
    const norm = normalizePathname(rawPath);
    const redirects = await getActiveRedirectsCached();
    const match = redirects.find((r) => normalizePathname(r.sourcePath) === norm);
    if (!match) return null;
    // Best-effort async hit counter
    executeStatement(
      `UPDATE seo_redirects SET hit_count = hit_count + 1, last_hit_at = UTC_TIMESTAMP() WHERE id = ?`,
      [match.id],
    ).catch(() => undefined);
    return match;
  }

  async recordPublic404(rawPath: string, referrer?: string | null): Promise<void> {
    if (!canQuerySeoDb() || !shouldLog404Path(rawPath)) return;
    const path = normalizePathname(rawPath).slice(0, 500);
    const safeRef = sanitizeReferrerFor404(referrer);
    try {
      await executeStatement(
        `INSERT INTO seo_404_logs (request_path, hit_count, safe_referrer, status, first_seen_at, last_seen_at)
         VALUES (?, 1, ?, 'open', UTC_TIMESTAMP(), UTC_TIMESTAMP())
         ON DUPLICATE KEY UPDATE
           hit_count = hit_count + 1,
           safe_referrer = COALESCE(VALUES(safe_referrer), safe_referrer),
           last_seen_at = UTC_TIMESTAMP()`,
        [path, safeRef],
      );
    } catch {
      // Non-blocking 404 tracking
    }
  }

  async resolvePublicPageSeo(
    rawPath: string,
    queryString = '',
    localeOverride?: SeoLocale,
  ): Promise<ResolvedSeoPayload> {
    const parsed = parseLocalePath(rawPath);
    const locale: SeoLocale = localeOverride ?? parsed.locale;
    const isBn = locale === 'bn';
    const settings = await getSettingsMap();
    const integrations = await getIntegrationProfilesInternal();
    const origin = sanitizeOrigin(settings.seo_canonical_origin);
    const siteName = isBn
      ? settings.seo_site_name_bn || DEFAULT_SITE_NAME_BN
      : settings.seo_site_name_en || DEFAULT_SITE_NAME_EN;
    const separator = settings.seo_title_separator || '|';
    const defaultOgImage = validateSafeImageUrl(settings.seo_default_og_image);
    const defaultTwitterCard = (
      settings.seo_default_twitter_card === 'summary' ? 'summary' : 'summary_large_image'
    ) as SeoTwitterCard;
    const verification = buildVerificationMeta(integrations);
    const baseLinks = isBn ? DEFAULT_CRAWLABLE_LINKS_BN : DEFAULT_CRAWLABLE_LINKS_EN;

    // 1. Private routes (including configurable ADMIN_BASE_PATH & /my-account): strictly noindex, nofollow
    if (
      isPrivatePath(parsed.basePath) ||
      isAdminRoutePath(parsed.basePath, env.ADMIN_BASE_PATH) ||
      isCustomerPortalRoutePath(parsed.basePath)
    ) {
      const canonical = resolveCanonicalUrl({ origin, path: parsed.basePath });
      return {
        path: parsed.basePath,
        basePath: parsed.basePath,
        locale,
        isPrivate: true,
        notFound: false,
        httpStatus: 200,
        title: `${siteName} | Workspace`,
        description: isBn
          ? 'কালারল্যাব প্রিন্টার্সের সুরক্ষিত অ্যাকাউন্ট ও ব্যবস্থাপনা প্যানেল।'
          : 'Protected ColorLab Printers account and management workspace.',
        keywords: null,
        canonicalUrl: canonical,
        robots: 'noindex,nofollow',
        robotsIndex: 'noindex',
        robotsFollow: 'nofollow',
        ogType: 'website',
        ogTitle: siteName,
        ogDescription: 'Protected ColorLab Printers workspace.',
        ogImage: defaultOgImage,
        ogImageAlt: siteName,
        ogSiteName: siteName,
        ogLocale: isBn ? 'bn_BD' : 'en_US',
        ogLocaleAlternate: isBn ? 'en_US' : 'bn_BD',
        twitterCard: defaultTwitterCard,
        twitterTitle: siteName,
        twitterDescription: 'Protected ColorLab Printers workspace.',
        twitterImage: defaultOgImage,
        hreflang: [],
        jsonLd: [],
        verification,
        crawlable: {
          heading: siteName,
          summary: 'Protected workspace route.',
          links: baseLinks,
        },
      };
    }

    const isMaintenance =
      env.MAINTENANCE_MODE_OVERRIDE === 'true' ||
      (env.MAINTENANCE_MODE_OVERRIDE !== 'false' &&
        settings.maintenance_mode_enabled === 'true');
    const isUninstalledProd =
      env.NODE_ENV === 'production' && !inspectInstallState().lockFileExists;
    const forceNoindex = isMaintenance || isUninstalledProd;

    // 2. Static public pages & service pages
    const staticDef = STATIC_PUBLIC_PAGES.find((p) => p.path === parsed.basePath);
    if (staticDef) {
      const ov = await getOverrideRow(staticDef.entityType, staticDef.entityKey, locale);
      const defaultTitle = isBn ? staticDef.titleBn : staticDef.titleEn;
      const defaultDesc = isBn ? staticDef.descriptionBn : staticDef.descriptionEn;
      const title =
        (ov?.seo_title ? String(ov.seo_title) : null) ||
        (staticDef.entityKey === 'home'
          ? renderSeoTemplate(
              isBn ? settings.seo_tpl_home_bn : settings.seo_tpl_home_en,
              { site_name: siteName, separator },
            )
          : defaultTitle);
      const description = (ov?.meta_description ? String(ov.meta_description) : null) || defaultDesc;
      const robotsIndex: SeoRobotsIndex = forceNoindex
        ? 'noindex'
        : ov?.robots_index === 'noindex'
          ? 'noindex'
          : settings.seo_default_robots_index === 'noindex'
            ? 'noindex'
            : 'index';
      const robotsFollow: SeoRobotsFollow = forceNoindex
        ? 'nofollow'
        : ov?.robots_follow === 'nofollow'
          ? 'nofollow'
          : settings.seo_default_robots_follow === 'nofollow'
            ? 'nofollow'
            : 'follow';
      // Single canonical URL strategy: English is ALWAYS unprefixed; Bengali uses /bn prefix
      const effectivePath = buildLocalePath(staticDef.path, locale, false);
      const canonicalUrl = resolveCanonicalUrl({
        origin,
        path: effectivePath,
        explicitCanonical: ov?.canonical_url ? String(ov.canonical_url) : null,
        queryString,
      });
      const ogImage = validateSafeImageUrl(ov?.og_image_url ? String(ov.og_image_url) : defaultOgImage);
      const ogImageAlt = (ov?.og_image_alt ? String(ov.og_image_alt) : null) || siteName;
      const crumbs =
        staticDef.path === '/'
          ? [{ name: isBn ? 'হোম' : 'Home', path: isBn ? '/bn' : '/' }]
          : [
              { name: isBn ? 'হোম' : 'Home', path: isBn ? '/bn' : '/' },
              {
                name: isBn ? staticDef.breadcrumbLabelBn : staticDef.breadcrumbLabelEn,
                path: isBn ? `/bn${staticDef.path}` : staticDef.path,
              },
            ];
      const jsonLd = buildCommonJsonLd(settings, origin, crumbs);
      if (staticDef.schemaType === 'Service') {
        jsonLd.push({
          '@context': 'https://schema.org',
          '@type': 'Service',
          name: isBn ? staticDef.headingBn : staticDef.headingEn,
          description,
          provider: { '@id': `${origin}#organization` },
          areaServed: settings.seo_local_area_served || 'Cumilla, Bangladesh',
          url: canonicalUrl,
        });
      } else if (staticDef.schemaType !== 'WebPage') {
        jsonLd.push({
          '@context': 'https://schema.org',
          '@type': staticDef.schemaType,
          name: title,
          description,
          url: canonicalUrl,
          inLanguage: locale,
        });
      }

      return {
        path: effectivePath,
        basePath: staticDef.path,
        locale,
        isPrivate: false,
        notFound: false,
        httpStatus: 200,
        title,
        description,
        keywords: ov?.focus_keyword ? String(ov.focus_keyword) : isBn ? staticDef.focusKeywordBn : staticDef.focusKeywordEn,
        canonicalUrl,
        robots: `${robotsIndex},${robotsFollow}`,
        robotsIndex,
        robotsFollow,
        ogType: 'website',
        ogTitle: (ov?.og_title ? String(ov.og_title) : null) || title,
        ogDescription: (ov?.og_description ? String(ov.og_description) : null) || description,
        ogImage,
        ogImageAlt,
        ogSiteName: siteName,
        ogLocale: isBn ? 'bn_BD' : 'en_US',
        ogLocaleAlternate: isBn ? 'en_US' : 'bn_BD',
        twitterCard: (ov?.twitter_card === 'summary' ? 'summary' : defaultTwitterCard) as SeoTwitterCard,
        twitterTitle: (ov?.twitter_title ? String(ov.twitter_title) : null) || title,
        twitterDescription: (ov?.twitter_description ? String(ov.twitter_description) : null) || description,
        twitterImage: validateSafeImageUrl(ov?.twitter_image_url ? String(ov.twitter_image_url) : ogImage),
        hreflang: buildHreflangLinks(origin, staticDef.path),
        jsonLd,
        verification,
        crawlable: {
          heading: isBn ? staticDef.headingBn : staticDef.headingEn,
          summary: isBn ? staticDef.summaryBn : staticDef.summaryEn,
          links: baseLinks,
        },
      };
    }

    // 3. Dynamic Product Detail Route (/products/:slug)
    const productMatch = parsed.basePath.match(/^\/products\/([^/]+)$/);
    if (productMatch) {
      const slug = decodeURIComponent(productMatch[1]);
      if (canQuerySeoDb()) {
        try {
          const rows = await queryRows<RowDataPacket[]>(
            `SELECT p.id, p.slug, p.sku, p.base_price, p.pricing_mode, p.status,
                    p.seo_title, p.seo_description, p.seo_keywords, p.canonical_url, p.social_image_path,
                    c.slug AS category_slug, c.name_en AS category_name_en, c.name_bn AS category_name_bn,
                    pt.name AS product_name, pt.short_description, pt.description AS full_description,
                    pi.image_path AS primary_image, pi.alt_text_en, pi.alt_text_bn
             FROM products p
             JOIN categories c ON c.id = p.category_id
             LEFT JOIN product_translations pt ON pt.product_id = p.id AND pt.language_code = ?
             LEFT JOIN product_images pi ON pi.product_id = p.id AND pi.is_primary = 1
             WHERE p.slug = ? AND p.deleted_at IS NULL AND p.status = 'active'
             LIMIT 1`,
            [locale, slug],
          );
          const prod = rows[0];
          if (!prod) {
            return this.buildNotFoundSeo(rawPath, locale, settings, origin, verification, baseLinks);
          }
          const ov = await getOverrideRow('product', slug, locale);
          const productName = String(prod.product_name || slug);
          const categoryName = String(isBn ? prod.category_name_bn : prod.category_name_en);
          const title =
            (ov?.seo_title ? String(ov.seo_title) : null) ||
            (prod.seo_title ? String(prod.seo_title) : null) ||
            renderSeoTemplate(isBn ? settings.seo_tpl_product_bn : settings.seo_tpl_product_en, {
              product_name: productName,
              category_name: categoryName,
              site_name: siteName,
              separator,
            });
          const description =
            (ov?.meta_description ? String(ov.meta_description) : null) ||
            (prod.seo_description ? String(prod.seo_description) : null) ||
            String(prod.short_description || prod.full_description || `${productName} at ${siteName}`).slice(0, 160);
          const robotsIndex: SeoRobotsIndex = forceNoindex
            ? 'noindex'
            : ov?.robots_index === 'noindex'
              ? 'noindex'
              : 'index';
          const robotsFollow: SeoRobotsFollow = forceNoindex
            ? 'nofollow'
            : ov?.robots_follow === 'nofollow'
              ? 'nofollow'
              : 'follow';
          const basePath = `/products/${prod.slug}`;
          const canonicalUrl = resolveCanonicalUrl({
            origin,
            path: isBn ? `/bn${basePath}` : basePath,
            explicitCanonical:
              (ov?.canonical_url ? String(ov.canonical_url) : null) ||
              (prod.canonical_url ? String(prod.canonical_url) : null),
          });
          const rawImg =
            (ov?.og_image_url ? String(ov.og_image_url) : null) ||
            (prod.social_image_path ? String(prod.social_image_path) : null) ||
            (prod.primary_image ? String(prod.primary_image) : null) ||
            defaultOgImage;
          const ogImage = validateSafeImageUrl(rawImg);
          const ogImageAlt =
            (ov?.og_image_alt ? String(ov.og_image_alt) : null) ||
            (isBn ? prod.alt_text_bn : prod.alt_text_en) ||
            productName;
          const crumbs = [
            { name: isBn ? 'হোম' : 'Home', path: isBn ? '/bn' : '/' },
            { name: isBn ? 'পণ্যসমূহ' : 'Products', path: isBn ? '/bn/products' : '/products' },
            { name: categoryName, path: isBn ? `/bn/categories/${prod.category_slug}` : `/categories/${prod.category_slug}` },
            { name: productName, path: isBn ? `/bn${basePath}` : basePath },
          ];
          const jsonLd = buildCommonJsonLd(settings, origin, crumbs);
          if (settings.seo_schema_product_enabled !== '0') {
            jsonLd.push(
              buildProductJsonLd({
                origin,
                url: canonicalUrl,
                name: productName,
                description,
                sku: prod.sku ? String(prod.sku) : null,
                categoryName,
                imageUrl: ogImage,
                // Omit Offer for manual_quote products; only emit real positive price
                priceBdt: prod.pricing_mode === 'manual_quote' ? null : prod.base_price,
                brandName: siteName,
              }),
            );
          }

          return {
            path: isBn ? `/bn${basePath}` : basePath,
            basePath,
            locale,
            isPrivate: false,
            notFound: false,
            httpStatus: 200,
            title,
            description,
            keywords: (ov?.focus_keyword ? String(ov.focus_keyword) : null) || (prod.seo_keywords ? String(prod.seo_keywords) : null),
            canonicalUrl,
            robots: `${robotsIndex},${robotsFollow}`,
            robotsIndex,
            robotsFollow,
            ogType: 'product',
            ogTitle: (ov?.og_title ? String(ov.og_title) : null) || title,
            ogDescription: (ov?.og_description ? String(ov.og_description) : null) || description,
            ogImage,
            ogImageAlt: String(ogImageAlt),
            ogSiteName: siteName,
            ogLocale: isBn ? 'bn_BD' : 'en_US',
            ogLocaleAlternate: isBn ? 'en_US' : 'bn_BD',
            twitterCard: defaultTwitterCard,
            twitterTitle: (ov?.twitter_title ? String(ov.twitter_title) : null) || title,
            twitterDescription: (ov?.twitter_description ? String(ov.twitter_description) : null) || description,
            twitterImage: validateSafeImageUrl(ov?.twitter_image_url ? String(ov.twitter_image_url) : ogImage),
            hreflang: buildHreflangLinks(origin, basePath),
            jsonLd,
            verification,
            crawlable: {
              heading: productName,
              summary: description,
              breadcrumbs: crumbs.map((c) => ({ href: c.path, label: c.name })),
              image: ogImage ? { url: ogImage, alt: String(ogImageAlt) } : null,
              links: baseLinks,
            },
          };
        } catch {
          markSeoDbFailure();
        }
      }
      const effectiveUnavailablePath = buildLocalePath(parsed.basePath, locale, false);
      return {
        path: effectiveUnavailablePath,
        basePath: parsed.basePath,
        locale,
        isPrivate: false,
        notFound: false,
        httpStatus: 503,
        title: isBn ? `পণ্য সাময়িকভাবে অনুপলব্ধ | ${siteName}` : `Product Temporarily Unavailable | ${siteName}`,
        description: isBn
          ? `${siteName}-এর এই পণ্যটি এখন লোড করা যায়নি। অনুগ্রহ করে পরে আবার চেষ্টা করুন।`
          : `This product page from ${siteName} is temporarily unavailable while the catalogue database reconnects.`,
        keywords: null,
        canonicalUrl: resolveCanonicalUrl({ origin, path: effectiveUnavailablePath }),
        robots: 'noindex,nofollow',
        robotsIndex: 'noindex',
        robotsFollow: 'nofollow',
        ogType: 'website',
        ogTitle: `${siteName}`,
        ogDescription: `Temporarily unavailable.`,
        ogImage: defaultOgImage,
        ogImageAlt: siteName,
        ogSiteName: siteName,
        ogLocale: isBn ? 'bn_BD' : 'en_US',
        ogLocaleAlternate: isBn ? 'en_US' : 'bn_BD',
        twitterCard: 'summary',
        twitterTitle: siteName,
        twitterDescription: `Temporarily unavailable.`,
        twitterImage: null,
        hreflang: [],
        jsonLd: [],
        verification,
        crawlable: {
          heading: isBn ? 'পণ্য সাময়িকভাবে অনুপলব্ধ' : 'Product Temporarily Unavailable',
          summary: isBn
            ? 'ক্যাটালগ ডাটাবেজে সংযোগ স্থাপন করা যায়নি। নিচের লিংক থেকে মূল পাতায় ফিরে যান।'
            : 'The catalogue database is temporarily unavailable. Please try again shortly or browse our main pages below.',
          links: baseLinks,
        },
      };
    }

    // 4. Dynamic Category Route (/categories/:slug)
    const categoryMatch = parsed.basePath.match(/^\/categories\/([^/]+)$/);
    if (categoryMatch) {
      const slug = decodeURIComponent(categoryMatch[1]);
      if (canQuerySeoDb()) {
        try {
          const rows = await queryRows<RowDataPacket[]>(
            `SELECT id, slug, name_en, name_bn, description_en, description_bn,
                    image_path, seo_title, seo_description
             FROM categories
             WHERE slug = ? AND deleted_at IS NULL AND is_active = 1
             LIMIT 1`,
            [slug],
          );
          const cat = rows[0];
          if (!cat) {
            return this.buildNotFoundSeo(rawPath, locale, settings, origin, verification, baseLinks);
          }
          const ov = await getOverrideRow('category', slug, locale);
          const catName = String(isBn ? cat.name_bn : cat.name_en);
          const title =
            (ov?.seo_title ? String(ov.seo_title) : null) ||
            (cat.seo_title ? String(cat.seo_title) : null) ||
            renderSeoTemplate(isBn ? settings.seo_tpl_category_bn : settings.seo_tpl_category_en, {
              category_name: catName,
              site_name: siteName,
              separator,
            });
          const description =
            (ov?.meta_description ? String(ov.meta_description) : null) ||
            (cat.seo_description ? String(cat.seo_description) : null) ||
            String(isBn ? cat.description_bn || '' : cat.description_en || `${catName} printing at ${siteName}`).slice(0, 160);
          const basePath = `/categories/${cat.slug}`;
          const canonicalUrl = resolveCanonicalUrl({
            origin,
            path: isBn ? `/bn${basePath}` : basePath,
            explicitCanonical: ov?.canonical_url ? String(ov.canonical_url) : null,
          });
          const robotsIndex: SeoRobotsIndex = forceNoindex
            ? 'noindex'
            : ov?.robots_index === 'noindex'
              ? 'noindex'
              : 'index';
          const robotsFollow: SeoRobotsFollow = forceNoindex
            ? 'nofollow'
            : ov?.robots_follow === 'nofollow'
              ? 'nofollow'
              : 'follow';
          const ogImage = validateSafeImageUrl(
            (ov?.og_image_url ? String(ov.og_image_url) : null) ||
              (cat.image_path ? String(cat.image_path) : null) ||
              defaultOgImage,
          );
          const jsonLd = buildCommonJsonLd(settings, origin, [
            { name: isBn ? 'হোম' : 'Home', path: isBn ? '/bn' : '/' },
            { name: isBn ? 'ক্যাটাগরি' : 'Categories', path: isBn ? '/bn/categories' : '/categories' },
            { name: catName, path: isBn ? `/bn${basePath}` : basePath },
          ]);
          jsonLd.push({
            '@context': 'https://schema.org',
            '@type': 'CollectionPage',
            name: title,
            description,
            url: canonicalUrl,
            inLanguage: locale,
          });

          return {
            path: isBn ? `/bn${basePath}` : basePath,
            basePath,
            locale,
            isPrivate: false,
            notFound: false,
            httpStatus: 200,
            title,
            description,
            keywords: ov?.focus_keyword ? String(ov.focus_keyword) : null,
            canonicalUrl,
            robots: `${robotsIndex},${robotsFollow}`,
            robotsIndex,
            robotsFollow,
            ogType: 'website',
            ogTitle: (ov?.og_title ? String(ov.og_title) : null) || title,
            ogDescription: (ov?.og_description ? String(ov.og_description) : null) || description,
            ogImage,
            ogImageAlt: (ov?.og_image_alt ? String(ov.og_image_alt) : null) || catName,
            ogSiteName: siteName,
            ogLocale: isBn ? 'bn_BD' : 'en_US',
            ogLocaleAlternate: isBn ? 'en_US' : 'bn_BD',
            twitterCard: defaultTwitterCard,
            twitterTitle: title,
            twitterDescription: description,
            twitterImage: ogImage,
            hreflang: buildHreflangLinks(origin, basePath),
            jsonLd,
            verification,
            crawlable: {
              heading: catName,
              summary: description,
              breadcrumbs: [
                { href: isBn ? '/bn' : '/', label: isBn ? 'হোম' : 'Home' },
                { href: isBn ? '/bn/categories' : '/categories', label: isBn ? 'ক্যাটাগরি' : 'Categories' },
                { href: isBn ? `/bn${basePath}` : basePath, label: catName },
              ],
              image: ogImage ? { url: ogImage, alt: (ov?.og_image_alt ? String(ov.og_image_alt) : null) || catName } : null,
              links: baseLinks,
            },
          };
        } catch {
          markSeoDbFailure();
        }
      }
      const effectiveUnavailablePath = buildLocalePath(parsed.basePath, locale, false);
      return {
        path: effectiveUnavailablePath,
        basePath: parsed.basePath,
        locale,
        isPrivate: false,
        notFound: false,
        httpStatus: 503,
        title: isBn ? `ক্যাটাগরি সাময়িকভাবে অনুপলব্ধ | ${siteName}` : `Category Temporarily Unavailable | ${siteName}`,
        description: isBn
          ? `${siteName}-এর এই ক্যাটাগরিটি এখন লোড করা যায়নি। অনুগ্রহ করে পরে আবার চেষ্টা করুন।`
          : `This category page from ${siteName} is temporarily unavailable while the catalogue database reconnects.`,
        keywords: null,
        canonicalUrl: resolveCanonicalUrl({ origin, path: effectiveUnavailablePath }),
        robots: 'noindex,nofollow',
        robotsIndex: 'noindex',
        robotsFollow: 'nofollow',
        ogType: 'website',
        ogTitle: siteName,
        ogDescription: `Temporarily unavailable.`,
        ogImage: defaultOgImage,
        ogImageAlt: siteName,
        ogSiteName: siteName,
        ogLocale: isBn ? 'bn_BD' : 'en_US',
        ogLocaleAlternate: isBn ? 'en_US' : 'bn_BD',
        twitterCard: 'summary',
        twitterTitle: siteName,
        twitterDescription: `Temporarily unavailable.`,
        twitterImage: null,
        hreflang: [],
        jsonLd: [],
        verification,
        crawlable: {
          heading: isBn ? 'ক্যাটাগরি সাময়িকভাবে অনুপলব্ধ' : 'Category Temporarily Unavailable',
          summary: isBn
            ? 'ক্যাটালগ ডাটাবেজে সংযোগ স্থাপন করা যায়নি। নিচের লিংক থেকে মূল পাতায় ফিরে যান।'
            : 'The catalogue database is temporarily unavailable. Please try again shortly or browse our main pages below.',
          links: baseLinks,
        },
      };
    }

    // 5. Unknown public path -> real HTTP 404 SEO response
    return this.buildNotFoundSeo(rawPath, locale, settings, origin, verification, baseLinks);
  }

  private buildNotFoundSeo(
    rawPath: string,
    locale: SeoLocale,
    settings: Record<string, string>,
    origin: string,
    verification: { google: string | null; bing: string | null },
    links: Array<{ href: string; label: string }>,
  ): ResolvedSeoPayload {
    const isBn = locale === 'bn';
    const siteName = isBn
      ? settings.seo_site_name_bn || DEFAULT_SITE_NAME_BN
      : settings.seo_site_name_en || DEFAULT_SITE_NAME_EN;
    const norm = normalizePathname(rawPath);
    return {
      path: norm,
      basePath: norm,
      locale,
      isPrivate: false,
      notFound: true,
      httpStatus: 404,
      title: isBn ? `পেজ পাওয়া যায়নি (404) | ${siteName}` : `Page Not Found (404) | ${siteName}`,
      description: isBn
        ? 'অনুরোধকৃত পেজটি পাওয়া যায়নি। আমাদের মূল পাতায় ফিরে যান।'
        : 'The requested page could not be found on ColorLab Printers.',
      keywords: null,
      canonicalUrl: resolveCanonicalUrl({ origin, path: norm }),
      robots: 'noindex,follow',
      robotsIndex: 'noindex',
      robotsFollow: 'follow',
      ogType: 'website',
      ogTitle: `404 | ${siteName}`,
      ogDescription: 'Page not found.',
      ogImage: validateSafeImageUrl(settings.seo_default_og_image),
      ogImageAlt: siteName,
      ogSiteName: siteName,
      ogLocale: isBn ? 'bn_BD' : 'en_US',
      ogLocaleAlternate: isBn ? 'en_US' : 'bn_BD',
      twitterCard: 'summary',
      twitterTitle: `404 | ${siteName}`,
      twitterDescription: 'Page not found.',
      twitterImage: null,
      hreflang: [],
      jsonLd: [],
      verification,
      crawlable: {
        heading: isBn ? 'পেজ পাওয়া যায়নি (404)' : 'Page Not Found (404)',
        summary: isBn
          ? 'আপনি যে পেজটি খুঁজছেন সেটি পাওয়া যায়নি। নিচের লিংক থেকে প্রিন্টিং পণ্য ও সেবা দেখুন।'
          : 'We could not find the page you requested. Explore our main printing pages below.',
        links,
      },
    };
  }

  async getRobotsTxt(): Promise<string> {
    const settings = await getSettingsMap();
    return buildRobotsTxt({
      origin: settings.seo_canonical_origin,
      sitemapEnabled: settings.seo_sitemap_enabled !== '0',
      customDirectives: settings.seo_robots_custom || '',
    });
  }

  async getSitemapIndexXml(): Promise<string> {
    const cached = sitemapCache.get('index');
    if (cached && cached.expiresAt > Date.now()) return cached.value;

    const settings = await getSettingsMap();
    const origin = sanitizeOrigin(settings.seo_canonical_origin);
    if (settings.seo_sitemap_enabled === '0') {
      return buildSitemapIndexXml([]);
    }
    const children: Array<{ loc: string }> = [];
    if (settings.seo_sitemap_include_pages !== '0' || settings.seo_sitemap_include_services !== '0') {
      children.push({ loc: `${origin}/sitemap-pages.xml` });
    }
    if (settings.seo_sitemap_include_categories !== '0') {
      children.push({ loc: `${origin}/sitemap-categories.xml` });
    }
    if (settings.seo_sitemap_include_products !== '0') {
      children.push({ loc: `${origin}/sitemap-products.xml` });
    }
    const xml = buildSitemapIndexXml(children);
    sitemapCache.set('index', { expiresAt: Date.now() + SITEMAP_CACHE_TTL_MS, value: xml });
    return xml;
  }

  async getSitemapChildXml(
    kind: 'pages' | 'products' | 'categories',
  ): Promise<{ xml: string; stale: boolean }> {
    const cached = sitemapCache.get(kind);
    if (cached && cached.expiresAt > Date.now()) {
      return { xml: cached.value, stale: false };
    }

    const settings = await getSettingsMap();
    const origin = sanitizeOrigin(settings.seo_canonical_origin);
    const activeRedirects = await getActiveRedirectsCached();
    const redirectedSources = new Set(activeRedirects.map((r) => normalizePathname(r.sourcePath)));

    const entries: Array<{
      loc: string;
      lastmod?: string | null;
      changefreq?: 'daily' | 'weekly' | 'monthly';
      priority?: string;
    }> = [];

    if (kind === 'pages') {
      const noindexKeys = new Set<string>();
      const excludedKeys = new Set<string>();
      if (canQuerySeoDb()) {
        try {
          const rows = await queryRows<RowDataPacket[]>(
            `SELECT entity_type, entity_key, locale, robots_index, include_in_sitemap
             FROM seo_metadata WHERE entity_type IN ('page', 'service')`,
          );
          for (const r of rows) {
            const k = `${r.entity_type}:${r.entity_key}:${r.locale}`;
            if (r.robots_index === 'noindex') noindexKeys.add(k);
            if (!r.include_in_sitemap) excludedKeys.add(k);
          }
        } catch {
          markSeoDbFailure();
        }
      }

      for (const page of STATIC_PUBLIC_PAGES) {
        if (!page.includeInSitemap) continue;
        if (page.entityType === 'page' && settings.seo_sitemap_include_pages === '0') continue;
        if (page.entityType === 'service' && settings.seo_sitemap_include_services === '0') continue;

        for (const loc of ['en', 'bn'] as const) {
          const key = `${page.entityType}:${page.entityKey}:${loc}`;
          if (noindexKeys.has(key) || excludedKeys.has(key)) continue;
          const p = buildLocalePath(page.path, loc, false);
          if (redirectedSources.has(normalizePathname(p))) continue;
          entries.push({
            loc: `${origin}${p}`,
            changefreq: page.changefreq,
            priority: page.priority,
          });
        }
      }
      const xml = buildUrlSetSitemapXml(entries);
      sitemapCache.set(kind, { expiresAt: Date.now() + SITEMAP_CACHE_TTL_MS, value: xml });
      lastGoodSitemapCache.set(kind, xml);
      return { xml, stale: false };
    }

    const enabledFlag =
      kind === 'products'
        ? settings.seo_sitemap_include_products !== '0'
        : settings.seo_sitemap_include_categories !== '0';

    if (!enabledFlag) {
      return { xml: buildUrlSetSitemapXml([]), stale: false };
    }

    // Never return a misleading 200 empty product/category sitemap when MySQL is unavailable
    if (!canQuerySeoDb()) {
      const stale = lastGoodSitemapCache.get(kind);
      if (stale) return { xml: stale, stale: true };
      throw new SitemapUnavailableError(
        `Cannot generate ${kind} sitemap while MySQL is unavailable or unconfigured.`,
      );
    }

    try {
      const rows =
        kind === 'products'
          ? await queryRows<RowDataPacket[]>(
              `SELECT p.slug, p.updated_at,
                      MAX(CASE WHEN sm.locale = 'en' THEN sm.robots_index END) AS en_robots,
                      MAX(CASE WHEN sm.locale = 'en' THEN sm.include_in_sitemap END) AS en_inc,
                      MAX(CASE WHEN sm.locale = 'bn' THEN sm.robots_index END) AS bn_robots,
                      MAX(CASE WHEN sm.locale = 'bn' THEN sm.include_in_sitemap END) AS bn_inc
               FROM products p
               LEFT JOIN seo_metadata sm ON sm.entity_type = 'product' AND sm.entity_key = p.slug
               WHERE p.status = 'active' AND p.deleted_at IS NULL AND p.is_search_visible = 1
               GROUP BY p.id, p.slug, p.updated_at`,
            )
          : await queryRows<RowDataPacket[]>(
              `SELECT c.slug, c.updated_at,
                      MAX(CASE WHEN sm.locale = 'en' THEN sm.robots_index END) AS en_robots,
                      MAX(CASE WHEN sm.locale = 'en' THEN sm.include_in_sitemap END) AS en_inc,
                      MAX(CASE WHEN sm.locale = 'bn' THEN sm.robots_index END) AS bn_robots,
                      MAX(CASE WHEN sm.locale = 'bn' THEN sm.include_in_sitemap END) AS bn_inc
               FROM categories c
               LEFT JOIN seo_metadata sm ON sm.entity_type = 'category' AND sm.entity_key = c.slug
               WHERE c.is_active = 1 AND c.deleted_at IS NULL
               GROUP BY c.id, c.slug, c.updated_at`,
            );

      const prefix = kind === 'products' ? '/products/' : '/categories/';
      const prio = kind === 'products' ? '0.8' : '0.7';
      for (const r of rows) {
        const lastmod = r.updated_at ? new Date(r.updated_at).toISOString().slice(0, 10) : null;
        if (r.en_robots !== 'noindex' && r.en_inc !== 0) {
          const p = `${prefix}${r.slug}`;
          if (!redirectedSources.has(p)) {
            entries.push({ loc: `${origin}${p}`, lastmod, changefreq: 'weekly', priority: prio });
          }
        }
        if (r.bn_robots !== 'noindex' && r.bn_inc !== 0) {
          const p = `/bn${prefix}${r.slug}`;
          if (!redirectedSources.has(p)) {
            entries.push({ loc: `${origin}${p}`, lastmod, changefreq: 'weekly', priority: prio });
          }
        }
      }

      const xml = buildUrlSetSitemapXml(entries);
      sitemapCache.set(kind, { expiresAt: Date.now() + SITEMAP_CACHE_TTL_MS, value: xml });
      lastGoodSitemapCache.set(kind, xml);
      return { xml, stale: false };
    } catch {
      markSeoDbFailure();
      const stale = lastGoodSitemapCache.get(kind);
      if (stale) return { xml: stale, stale: true };
      throw new SitemapUnavailableError(
        `Cannot generate ${kind} sitemap while MySQL is unreachable.`,
      );
    }
  }

  async createAutoSlugRedirect(params: {
    entityType: 'product' | 'category';
    oldSlug: string;
    newSlug: string;
    actorUserId?: number | null;
  }): Promise<void> {
    if (!params.oldSlug || !params.newSlug || params.oldSlug === params.newSlug) return;
    if (!isDatabaseConfigured()) return;
    const prefix = params.entityType === 'product' ? '/products/' : '/categories/';
    const pairs = [
      { src: `${prefix}${params.oldSlug}`, dst: `${prefix}${params.newSlug}` },
      { src: `/bn${prefix}${params.oldSlug}`, dst: `/bn${prefix}${params.newSlug}` },
    ];
    for (const pair of pairs) {
      const valid = validateRedirectEntry({
        sourcePath: pair.src,
        destinationPath: pair.dst,
        statusCode: 301,
      });
      if (!valid.valid) continue;
      try {
        await executeStatement(
          `INSERT INTO seo_redirects (source_path, destination_path, status_code, is_active, reason, source_origin, created_by)
           VALUES (?, ?, 301, 1, ?, 'auto_slug_change', ?)
           ON DUPLICATE KEY UPDATE destination_path = VALUES(destination_path), is_active = 1, updated_by = VALUES(created_by)`,
          [
            valid.sourcePath,
            valid.destinationPath,
            `Automatic redirect after ${params.entityType} slug change`,
            params.actorUserId ?? null,
          ],
        );
        await recordHistory({
          entityType: 'redirect',
          entityKey: valid.sourcePath,
          fieldName: 'destination_path',
          previousValue: null,
          newValue: valid.destinationPath,
          source: 'auto_redirect',
          actorUserId: params.actorUserId,
        });
      } catch {
        // Never break catalog edit if redirect insert fails
      }
    }
    invalidateSeoCaches();
  }

  // ==================== ADMIN ERP METHODS ====================

  async getOverview() {
    const settings = await getSettingsMap();
    const integrations = await getIntegrationProfilesInternal();
    const [
      countsRows,
      latestAuditRows,
      missingImgRows,
    ] = await Promise.all([
      queryRows<RowDataPacket[]>(
        `SELECT
           (SELECT COUNT(*) FROM products WHERE status = 'active' AND deleted_at IS NULL) AS active_products,
           (SELECT COUNT(*) FROM products WHERE status = 'active' AND deleted_at IS NULL AND (seo_title IS NULL OR seo_title = '' OR seo_description IS NULL OR seo_description = '')) AS products_missing_seo,
           (SELECT COUNT(*) FROM categories WHERE is_active = 1 AND deleted_at IS NULL) AS active_categories,
           (SELECT COUNT(*) FROM categories WHERE is_active = 1 AND deleted_at IS NULL AND (seo_title IS NULL OR seo_title = '' OR seo_description IS NULL OR seo_description = '')) AS categories_missing_seo,
           (SELECT COUNT(*) FROM seo_redirects WHERE is_active = 1) AS active_redirects,
           (SELECT COUNT(*) FROM seo_404_logs WHERE status = 'open') AS open_404_count,
           (SELECT COUNT(*) FROM seo_metadata WHERE robots_index = 'noindex') AS noindex_overrides`,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT id, run_uuid, overall_score, content_score, metadata_score, technical_score, image_score, schema_score,
                pages_checked, critical_count, warning_count, passed_count, created_at
         FROM seo_audit_runs ORDER BY created_at DESC LIMIT 1`,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT COUNT(*) AS missing_alt_count
         FROM product_images pi
         JOIN products p ON p.id = pi.product_id
         WHERE p.deleted_at IS NULL AND ((pi.alt_text_en IS NULL OR pi.alt_text_en = '') OR (pi.alt_text_bn IS NULL OR pi.alt_text_bn = ''))`,
      ),
    ]);

    const c = countsRows[0] ?? {};
    const audit = latestAuditRows[0] ?? null;

    return {
      canonicalOrigin: sanitizeOrigin(settings.seo_canonical_origin),
      sitemapEnabled: settings.seo_sitemap_enabled !== '0',
      stats: {
        staticPublicPages: STATIC_PUBLIC_PAGES.length,
        activeProducts: Number(c.active_products ?? 0),
        productsMissingSeo: Number(c.products_missing_seo ?? 0),
        activeCategories: Number(c.active_categories ?? 0),
        categoriesMissingSeo: Number(c.categories_missing_seo ?? 0),
        activeRedirects: Number(c.active_redirects ?? 0),
        open404Count: Number(c.open_404_count ?? 0),
        noindexOverrides: Number(c.noindex_overrides ?? 0),
        missingImageAltCount: Number(missingImgRows[0]?.missing_alt_count ?? 0),
      },
      latestAudit: audit
        ? {
            id: Number(audit.id),
            runUuid: String(audit.run_uuid),
            overallScore: Number(audit.overall_score),
            contentScore: Number(audit.content_score),
            metadataScore: Number(audit.metadata_score),
            technicalScore: Number(audit.technical_score),
            imageScore: Number(audit.image_score),
            schemaScore: Number(audit.schema_score),
            pagesChecked: Number(audit.pages_checked),
            criticalCount: Number(audit.critical_count),
            warningCount: Number(audit.warning_count),
            passedCount: Number(audit.passed_count),
            createdAt: new Date(audit.created_at).toISOString(),
          }
        : null,
      integrations,
    };
  }

  async getAdminSettings() {
    const map = await getSettingsMap();
    const seoOnly: Record<string, string> = {};
    for (const [k, v] of Object.entries(map)) {
      if (k.startsWith('seo_')) seoOnly[k] = v;
    }
    return seoOnly;
  }

  async updateAdminSettings(
    updates: Record<string, string>,
    options: { confirmCrawlBlock?: boolean },
    actorUserId: number,
  ) {
    const allowedKeys = new Set(Object.keys(DEFAULT_SETTINGS).filter((k) => k.startsWith('seo_')));
    const current = await this.getAdminSettings();
    const applied: Record<string, string> = {};

    for (const [key, rawVal] of Object.entries(updates)) {
      if (!allowedKeys.has(key)) continue;
      let val = String(rawVal ?? '').trim().slice(0, 2000);

      if (key === 'seo_canonical_origin') {
        val = sanitizeOrigin(val);
      }
      if (key === 'seo_robots_custom' && val) {
        const check = validateRobotsCustomDirectives(val);
        if (check.blocksAllCrawling && !options.confirmCrawlBlock) {
          throw new AppError(
            'Blocking all crawling (Disallow: /) requires explicit confirmation.',
            400,
            'ROBOTS_GLOBAL_BLOCK_CONFIRMATION_REQUIRED',
          );
        }
        val = check.sanitized;
      }
      if ((key === 'seo_local_lat' || key === 'seo_local_lng') && val) {
        const num = Number(val);
        const max = key === 'seo_local_lat' ? 90 : 180;
        if (!Number.isFinite(num) || num < -max || num > max) {
          throw new AppError(`Invalid ${key} coordinate.`, 400, 'INVALID_COORDINATE');
        }
      }

      if (current[key] === val) continue;

      await executeStatement(
        `INSERT INTO settings (setting_group, setting_key, setting_value, value_type, description, is_public, is_secret, updated_by)
         VALUES ('seo', ?, ?, 'string', 'SEO Manager configuration', 0, 0, ?)
         ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_by = VALUES(updated_by), version_number = version_number + 1`,
        [key, val, actorUserId],
      );
      await recordHistory({
        entityType: 'setting',
        entityKey: key,
        fieldName: 'setting_value',
        previousValue: current[key] ?? null,
        newValue: val,
        source: 'admin_ui',
        actorUserId,
      });
      applied[key] = val;
    }

    invalidateSeoCaches();
    return this.getAdminSettings();
  }

  async listPagesSeo() {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT * FROM seo_metadata WHERE entity_type IN ('page', 'service')`,
    );
    const map = new Map<string, RowDataPacket>();
    for (const r of rows) {
      map.set(`${r.entity_type}:${r.entity_key}:${r.locale}`, r);
    }

    return STATIC_PUBLIC_PAGES.map((p) => {
      const en = map.get(`${p.entityType}:${p.entityKey}:en`);
      const bn = map.get(`${p.entityType}:${p.entityKey}:bn`);
      return {
        entityType: p.entityType,
        entityKey: p.entityKey,
        path: p.path,
        schemaType: p.schemaType,
        defaultIncludeInSitemap: p.includeInSitemap,
        en: {
          seoTitle: en?.seo_title ? String(en.seo_title) : p.titleEn,
          metaDescription: en?.meta_description ? String(en.meta_description) : p.descriptionEn,
          focusKeyword: en?.focus_keyword ? String(en.focus_keyword) : p.focusKeywordEn,
          canonicalUrl: en?.canonical_url ? String(en.canonical_url) : '',
          robotsIndex: (en?.robots_index === 'noindex' ? 'noindex' : 'index') as SeoRobotsIndex,
          robotsFollow: (en?.robots_follow === 'nofollow' ? 'nofollow' : 'follow') as SeoRobotsFollow,
          ogImageUrl: en?.og_image_url ? String(en.og_image_url) : '',
          ogImageAlt: en?.og_image_alt ? String(en.og_image_alt) : '',
          includeInSitemap: en ? Boolean(en.include_in_sitemap) : p.includeInSitemap,
          isOverridden: Boolean(en),
        },
        bn: {
          seoTitle: bn?.seo_title ? String(bn.seo_title) : p.titleBn,
          metaDescription: bn?.meta_description ? String(bn.meta_description) : p.descriptionBn,
          focusKeyword: bn?.focus_keyword ? String(bn.focus_keyword) : p.focusKeywordBn,
          canonicalUrl: bn?.canonical_url ? String(bn.canonical_url) : '',
          robotsIndex: (bn?.robots_index === 'noindex' ? 'noindex' : 'index') as SeoRobotsIndex,
          robotsFollow: (bn?.robots_follow === 'nofollow' ? 'nofollow' : 'follow') as SeoRobotsFollow,
          ogImageUrl: bn?.og_image_url ? String(bn.og_image_url) : '',
          ogImageAlt: bn?.og_image_alt ? String(bn.og_image_alt) : '',
          includeInSitemap: bn ? Boolean(bn.include_in_sitemap) : p.includeInSitemap,
          isOverridden: Boolean(bn),
        },
      };
    });
  }

  async listProductsSeo(q = '') {
    const search = `%${q.trim()}%`;
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT p.id, p.slug, p.sku, p.status, p.seo_title, p.seo_description, p.seo_keywords,
              p.canonical_url, p.social_image_path, p.is_search_visible,
              c.name_en AS category_name_en,
              pt_en.name AS name_en, pt_bn.name AS name_bn,
              sm_en.seo_title AS ov_en_title, sm_en.meta_description AS ov_en_desc,
              sm_en.focus_keyword AS ov_en_kw, sm_en.robots_index AS ov_en_robots,
              sm_en.include_in_sitemap AS ov_en_sitemap,
              sm_bn.seo_title AS ov_bn_title, sm_bn.meta_description AS ov_bn_desc,
              sm_bn.focus_keyword AS ov_bn_kw, sm_bn.robots_index AS ov_bn_robots,
              sm_bn.include_in_sitemap AS ov_bn_sitemap
       FROM products p
       JOIN categories c ON c.id = p.category_id
       LEFT JOIN product_translations pt_en ON pt_en.product_id = p.id AND pt_en.language_code = 'en'
       LEFT JOIN product_translations pt_bn ON pt_bn.product_id = p.id AND pt_bn.language_code = 'bn'
       LEFT JOIN seo_metadata sm_en ON sm_en.entity_type = 'product' AND sm_en.entity_key = p.slug AND sm_en.locale = 'en'
       LEFT JOIN seo_metadata sm_bn ON sm_bn.entity_type = 'product' AND sm_bn.entity_key = p.slug AND sm_bn.locale = 'bn'
       WHERE p.deleted_at IS NULL AND (? = '%%' OR p.slug LIKE ? OR pt_en.name LIKE ? OR p.sku LIKE ?)
       ORDER BY p.updated_at DESC
       LIMIT 100`,
      [search, search, search, search],
    );
    return rows.map((r) => ({
      id: Number(r.id),
      slug: String(r.slug),
      sku: String(r.sku),
      status: String(r.status),
      categoryNameEn: String(r.category_name_en),
      nameEn: String(r.name_en || r.slug),
      nameBn: String(r.name_bn || r.name_en || r.slug),
      imagePath: r.social_image_path ? String(r.social_image_path) : null,
      en: {
        seoTitle: String(r.ov_en_title ?? r.seo_title ?? ''),
        metaDescription: String(r.ov_en_desc ?? r.seo_description ?? ''),
        focusKeyword: String(r.ov_en_kw ?? r.seo_keywords ?? ''),
        robotsIndex: (r.ov_en_robots === 'noindex' ? 'noindex' : 'index') as SeoRobotsIndex,
        includeInSitemap: r.ov_en_sitemap === null ? Boolean(r.is_search_visible) : Boolean(r.ov_en_sitemap),
      },
      bn: {
        seoTitle: String(r.ov_bn_title ?? ''),
        metaDescription: String(r.ov_bn_desc ?? ''),
        focusKeyword: String(r.ov_bn_kw ?? ''),
        robotsIndex: (r.ov_bn_robots === 'noindex' ? 'noindex' : 'index') as SeoRobotsIndex,
        includeInSitemap: r.ov_bn_sitemap === null ? Boolean(r.is_search_visible) : Boolean(r.ov_bn_sitemap),
      },
    }));
  }

  async listCategoriesSeo() {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT c.id, c.slug, c.name_en, c.name_bn, c.is_active, c.image_path,
              c.seo_title, c.seo_description,
              sm_en.seo_title AS ov_en_title, sm_en.meta_description AS ov_en_desc,
              sm_en.focus_keyword AS ov_en_kw, sm_en.robots_index AS ov_en_robots,
              sm_en.include_in_sitemap AS ov_en_sitemap,
              sm_bn.seo_title AS ov_bn_title, sm_bn.meta_description AS ov_bn_desc,
              sm_bn.focus_keyword AS ov_bn_kw, sm_bn.robots_index AS ov_bn_robots,
              sm_bn.include_in_sitemap AS ov_bn_sitemap
       FROM categories c
       LEFT JOIN seo_metadata sm_en ON sm_en.entity_type = 'category' AND sm_en.entity_key = c.slug AND sm_en.locale = 'en'
       LEFT JOIN seo_metadata sm_bn ON sm_bn.entity_type = 'category' AND sm_bn.entity_key = c.slug AND sm_bn.locale = 'bn'
       WHERE c.deleted_at IS NULL
       ORDER BY c.sort_order ASC, c.id ASC`,
    );
    return rows.map((r) => ({
      id: Number(r.id),
      slug: String(r.slug),
      nameEn: String(r.name_en),
      nameBn: String(r.name_bn),
      isActive: Boolean(r.is_active),
      imagePath: r.image_path ? String(r.image_path) : null,
      en: {
        seoTitle: String(r.ov_en_title ?? r.seo_title ?? ''),
        metaDescription: String(r.ov_en_desc ?? r.seo_description ?? ''),
        focusKeyword: String(r.ov_en_kw ?? ''),
        robotsIndex: (r.ov_en_robots === 'noindex' ? 'noindex' : 'index') as SeoRobotsIndex,
        includeInSitemap: r.ov_en_sitemap === null ? Boolean(r.is_active) : Boolean(r.ov_en_sitemap),
      },
      bn: {
        seoTitle: String(r.ov_bn_title ?? ''),
        metaDescription: String(r.ov_bn_desc ?? ''),
        focusKeyword: String(r.ov_bn_kw ?? ''),
        robotsIndex: (r.ov_bn_robots === 'noindex' ? 'noindex' : 'index') as SeoRobotsIndex,
        includeInSitemap: r.ov_bn_sitemap === null ? Boolean(r.is_active) : Boolean(r.ov_bn_sitemap),
      },
    }));
  }

  async upsertEntityMetadata(
    input: {
      entityType: SeoEntityType;
      entityKey: string;
      entityId?: number | null;
      locale: SeoLocale;
      seoTitle?: string | null;
      metaDescription?: string | null;
      focusKeyword?: string | null;
      secondaryKeywords?: string | null;
      canonicalUrl?: string | null;
      robotsIndex?: SeoRobotsIndex;
      robotsFollow?: SeoRobotsFollow;
      ogTitle?: string | null;
      ogDescription?: string | null;
      ogImageUrl?: string | null;
      ogImageAlt?: string | null;
      twitterCard?: SeoTwitterCard;
      twitterTitle?: string | null;
      twitterDescription?: string | null;
      twitterImageUrl?: string | null;
      schemaType?: string | null;
      breadcrumbLabel?: string | null;
      includeInSitemap?: boolean;
    },
    actorUserId: number,
    source: 'admin_ui' | 'bulk_editor' | 'import' | 'restore' = 'admin_ui',
  ) {
    const prev = await getOverrideRow(input.entityType, input.entityKey, input.locale);
    await executeStatement(
      `INSERT INTO seo_metadata (
        entity_type, entity_key, entity_id, locale,
        seo_title, meta_description, focus_keyword, secondary_keywords, canonical_url,
        robots_index, robots_follow, og_title, og_description, og_image_url, og_image_alt,
        twitter_card, twitter_title, twitter_description, twitter_image_url,
        schema_type, breadcrumb_label, include_in_sitemap, updated_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        seo_title = VALUES(seo_title),
        meta_description = VALUES(meta_description),
        focus_keyword = VALUES(focus_keyword),
        secondary_keywords = VALUES(secondary_keywords),
        canonical_url = VALUES(canonical_url),
        robots_index = VALUES(robots_index),
        robots_follow = VALUES(robots_follow),
        og_title = VALUES(og_title),
        og_description = VALUES(og_description),
        og_image_url = VALUES(og_image_url),
        og_image_alt = VALUES(og_image_alt),
        twitter_card = VALUES(twitter_card),
        twitter_title = VALUES(twitter_title),
        twitter_description = VALUES(twitter_description),
        twitter_image_url = VALUES(twitter_image_url),
        schema_type = VALUES(schema_type),
        breadcrumb_label = VALUES(breadcrumb_label),
        include_in_sitemap = VALUES(include_in_sitemap),
        version_number = version_number + 1,
        updated_by = VALUES(updated_by)`,
      [
        input.entityType,
        input.entityKey,
        input.entityId ?? null,
        input.locale,
        input.seoTitle?.trim() || null,
        input.metaDescription?.trim() || null,
        input.focusKeyword?.trim() || null,
        input.secondaryKeywords?.trim() || null,
        input.canonicalUrl?.trim() || null,
        input.robotsIndex ?? 'index',
        input.robotsFollow ?? 'follow',
        input.ogTitle?.trim() || null,
        input.ogDescription?.trim() || null,
        validateSafeImageUrl(input.ogImageUrl),
        input.ogImageAlt?.trim() || null,
        input.twitterCard ?? 'summary_large_image',
        input.twitterTitle?.trim() || null,
        input.twitterDescription?.trim() || null,
        validateSafeImageUrl(input.twitterImageUrl),
        input.schemaType?.trim() || null,
        input.breadcrumbLabel?.trim() || null,
        input.includeInSitemap === false ? 0 : 1,
        actorUserId,
      ],
    );

    // Keep base products/categories EN SEO columns aligned when updated
    if (input.locale === 'en' && input.entityType === 'product') {
      await executeStatement(
        `UPDATE products SET seo_title = ?, seo_description = ?, seo_keywords = ?, canonical_url = ?
         WHERE slug = ? AND deleted_at IS NULL`,
        [
          input.seoTitle?.trim().slice(0, 180) || null,
          input.metaDescription?.trim().slice(0, 320) || null,
          input.focusKeyword?.trim().slice(0, 255) || null,
          input.canonicalUrl?.trim().slice(0, 300) || null,
          input.entityKey,
        ],
      ).catch(() => undefined);
    }
    if (input.locale === 'en' && input.entityType === 'category') {
      await executeStatement(
        `UPDATE categories SET seo_title = ?, seo_description = ?
         WHERE slug = ? AND deleted_at IS NULL`,
        [
          input.seoTitle?.trim().slice(0, 180) || null,
          input.metaDescription?.trim().slice(0, 320) || null,
          input.entityKey,
        ],
      ).catch(() => undefined);
    }

    await recordHistory({
      entityType: input.entityType,
      entityKey: `${input.entityKey}:${input.locale}`,
      fieldName: 'seo_title',
      previousValue: prev?.seo_title ?? null,
      newValue: input.seoTitle ?? null,
      source,
      actorUserId,
    });
    invalidateSeoCaches();
    return { saved: true };
  }

  async bulkUpdateMetadata(
    items: Array<{
      entityType: SeoEntityType;
      entityKey: string;
      locale: SeoLocale;
      robotsIndex?: SeoRobotsIndex;
      robotsFollow?: SeoRobotsFollow;
      includeInSitemap?: boolean;
    }>,
    confirmMassNoindex: boolean,
    actorUserId: number,
  ) {
    const noindexCount = items.filter((i) => i.robotsIndex === 'noindex').length;
    if (noindexCount >= 3 && !confirmMassNoindex) {
      throw new AppError(
        `Marking ${noindexCount} items as noindex requires explicit confirmation.`,
        400,
        'MASS_NOINDEX_CONFIRMATION_REQUIRED',
      );
    }
    let updated = 0;
    for (const item of items) {
      const existing = await getOverrideRow(item.entityType, item.entityKey, item.locale);
      await this.upsertEntityMetadata(
        {
          entityType: item.entityType,
          entityKey: item.entityKey,
          locale: item.locale,
          seoTitle: existing?.seo_title ? String(existing.seo_title) : null,
          metaDescription: existing?.meta_description ? String(existing.meta_description) : null,
          focusKeyword: existing?.focus_keyword ? String(existing.focus_keyword) : null,
          robotsIndex: item.robotsIndex ?? (existing?.robots_index === 'noindex' ? 'noindex' : 'index'),
          robotsFollow: item.robotsFollow ?? (existing?.robots_follow === 'nofollow' ? 'nofollow' : 'follow'),
          includeInSitemap:
            item.includeInSitemap !== undefined
              ? item.includeInSitemap
              : existing
                ? Boolean(existing.include_in_sitemap)
                : true,
        },
        actorUserId,
        'bulk_editor',
      );
      updated += 1;
    }
    return { updated };
  }

  async listRedirects() {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT id, source_path, destination_path, status_code, is_active, reason, source_origin,
              hit_count, last_hit_at, created_at, updated_at
       FROM seo_redirects ORDER BY updated_at DESC LIMIT 300`,
    );
    return rows.map((r) => ({
      id: Number(r.id),
      sourcePath: String(r.source_path),
      destinationPath: String(r.destination_path),
      statusCode: Number(r.status_code) as 301 | 302,
      isActive: Boolean(r.is_active),
      reason: r.reason ? String(r.reason) : null,
      sourceOrigin: String(r.source_origin),
      hitCount: Number(r.hit_count ?? 0),
      lastHitAt: r.last_hit_at ? new Date(r.last_hit_at).toISOString() : null,
      updatedAt: new Date(r.updated_at).toISOString(),
    }));
  }

  async createRedirect(
    input: {
      sourcePath: string;
      destinationPath: string;
      statusCode: number;
      reason?: string;
      isActive?: boolean;
      sourceOrigin?: 'manual' | '404_resolution' | 'import';
      resolve404Id?: number;
    },
    actorUserId: number,
  ) {
    const validated = validateRedirectEntry(input);
    if (!validated.valid) {
      throw new AppError(validated.error || 'Invalid redirect rule.', 400, 'INVALID_REDIRECT');
    }
    const existing = await this.listRedirects();
    const cycle = detectRedirectCycleOrChain(existing, {
      sourcePath: validated.sourcePath,
      destinationPath: validated.destinationPath,
    });
    if (cycle.hasCycle) {
      throw new AppError(cycle.chainWarning || 'Redirect loop detected.', 409, 'REDIRECT_LOOP');
    }

    const res = await executeStatement(
      `INSERT INTO seo_redirects (source_path, destination_path, status_code, is_active, reason, source_origin, created_by, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        validated.sourcePath,
        validated.destinationPath,
        input.statusCode,
        input.isActive === false ? 0 : 1,
        input.reason?.trim() || null,
        input.sourceOrigin ?? 'manual',
        actorUserId,
        actorUserId,
      ],
    );

    if (input.resolve404Id) {
      await executeStatement(
        `UPDATE seo_404_logs SET status = 'redirected', linked_redirect_id = ? WHERE id = ?`,
        [Number(res.insertId), input.resolve404Id],
      ).catch(() => undefined);
    }

    await recordHistory({
      entityType: 'redirect',
      entityKey: validated.sourcePath,
      fieldName: 'destination_path',
      previousValue: null,
      newValue: `${input.statusCode} -> ${validated.destinationPath}`,
      source: input.sourceOrigin === 'import' ? 'import' : 'admin_ui',
      actorUserId,
    });
    invalidateSeoCaches();
    return { id: Number(res.insertId), chainWarning: cycle.chainWarning };
  }

  async updateRedirect(
    id: number,
    input: {
      sourcePath?: string;
      destinationPath?: string;
      statusCode?: number;
      isActive?: boolean;
      reason?: string;
    },
    actorUserId: number,
  ) {
    const rows = await queryRows<RowDataPacket[]>(`SELECT * FROM seo_redirects WHERE id = ? LIMIT 1`, [id]);
    const current = rows[0];
    if (!current) throw new AppError('Redirect rule not found.', 404, 'REDIRECT_NOT_FOUND');

    const src = input.sourcePath ?? String(current.source_path);
    const dst = input.destinationPath ?? String(current.destination_path);
    const statusCode = input.statusCode ?? Number(current.status_code);
    const validated = validateRedirectEntry({ sourcePath: src, destinationPath: dst, statusCode });
    if (!validated.valid) throw new AppError(validated.error || 'Invalid redirect.', 400, 'INVALID_REDIRECT');

    const others = (await this.listRedirects()).filter((r) => r.id !== id);
    const cycle = detectRedirectCycleOrChain(others, {
      sourcePath: validated.sourcePath,
      destinationPath: validated.destinationPath,
    });
    if (cycle.hasCycle) {
      throw new AppError(cycle.chainWarning || 'Redirect loop detected.', 409, 'REDIRECT_LOOP');
    }

    await executeStatement(
      `UPDATE seo_redirects
       SET source_path = ?, destination_path = ?, status_code = ?, is_active = ?, reason = ?, updated_by = ?
       WHERE id = ?`,
      [
        validated.sourcePath,
        validated.destinationPath,
        statusCode,
        input.isActive === undefined ? (current.is_active ? 1 : 0) : input.isActive ? 1 : 0,
        input.reason !== undefined ? input.reason.trim() || null : current.reason,
        actorUserId,
        id,
      ],
    );
    await recordHistory({
      entityType: 'redirect',
      entityKey: validated.sourcePath,
      fieldName: 'destination_path',
      previousValue: String(current.destination_path),
      newValue: validated.destinationPath,
      source: 'admin_ui',
      actorUserId,
    });
    invalidateSeoCaches();
    return { updated: true, chainWarning: cycle.chainWarning };
  }

  async deleteRedirect(id: number, actorUserId: number) {
    const rows = await queryRows<RowDataPacket[]>(`SELECT source_path FROM seo_redirects WHERE id = ?`, [id]);
    if (!rows[0]) throw new AppError('Redirect not found.', 404, 'REDIRECT_NOT_FOUND');
    await executeStatement(`DELETE FROM seo_redirects WHERE id = ?`, [id]);
    await recordHistory({
      entityType: 'redirect',
      entityKey: String(rows[0].source_path),
      fieldName: 'deleted',
      previousValue: String(rows[0].source_path),
      newValue: null,
      source: 'admin_ui',
      actorUserId,
    });
    invalidateSeoCaches();
    return { deleted: true };
  }

  async list404Logs(status?: string) {
    const params: Array<string> = [];
    let where = '';
    if (status && ['open', 'redirected', 'ignored', 'resolved'].includes(status)) {
      where = 'WHERE status = ?';
      params.push(status);
    }
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT id, request_path, hit_count, safe_referrer, status, linked_redirect_id, first_seen_at, last_seen_at
       FROM seo_404_logs ${where}
       ORDER BY hit_count DESC, last_seen_at DESC
       LIMIT 200`,
      params,
    );
    return rows.map((r) => ({
      id: Number(r.id),
      requestPath: String(r.request_path),
      hitCount: Number(r.hit_count),
      safeReferrer: r.safe_referrer ? String(r.safe_referrer) : null,
      status: String(r.status),
      linkedRedirectId: r.linked_redirect_id ? Number(r.linked_redirect_id) : null,
      firstSeenAt: new Date(r.first_seen_at).toISOString(),
      lastSeenAt: new Date(r.last_seen_at).toISOString(),
    }));
  }

  async update404Status(id: number, status: 'open' | 'ignored' | 'resolved') {
    await executeStatement(`UPDATE seo_404_logs SET status = ? WHERE id = ?`, [status, id]);
    return { updated: true };
  }

  async listImageSeo() {
    const [productImgs, categoryImgs] = await Promise.all([
      queryRows<RowDataPacket[]>(
        `SELECT pi.id, pi.product_id, p.slug AS product_slug, pt.name AS product_name,
                pi.image_path, pi.alt_text_en, pi.alt_text_bn, pi.is_primary
         FROM product_images pi
         JOIN products p ON p.id = pi.product_id
         LEFT JOIN product_translations pt ON pt.product_id = p.id AND pt.language_code = 'en'
         WHERE p.deleted_at IS NULL
         ORDER BY (pi.alt_text_en IS NULL OR pi.alt_text_en = '' OR pi.alt_text_bn IS NULL OR pi.alt_text_bn = '') DESC, pi.id DESC
         LIMIT 150`,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT id, slug, name_en, image_path FROM categories WHERE deleted_at IS NULL AND image_path IS NOT NULL AND image_path != '' LIMIT 100`,
      ),
    ]);

    return {
      productImages: productImgs.map((r) => ({
        id: Number(r.id),
        productId: Number(r.product_id),
        productSlug: String(r.product_slug),
        productName: String(r.product_name || r.product_slug),
        imagePath: String(r.image_path),
        altTextEn: r.alt_text_en ? String(r.alt_text_en) : '',
        altTextBn: r.alt_text_bn ? String(r.alt_text_bn) : '',
        isPrimary: Boolean(r.is_primary),
      })),
      categoryImages: categoryImgs.map((r) => ({
        id: Number(r.id),
        slug: String(r.slug),
        nameEn: String(r.name_en),
        imagePath: String(r.image_path),
      })),
    };
  }

  async updateProductImageAlt(imageId: number, altTextEn: string, altTextBn: string, actorUserId: number) {
    await executeStatement(
      `UPDATE product_images SET alt_text_en = ?, alt_text_bn = ? WHERE id = ?`,
      [altTextEn.trim().slice(0, 200) || null, altTextBn.trim().slice(0, 200) || null, imageId],
    );
    await recordHistory({
      entityType: 'product_image',
      entityKey: String(imageId),
      fieldName: 'alt_text',
      previousValue: null,
      newValue: `${altTextEn.trim()} | ${altTextBn.trim()}`,
      source: 'admin_ui',
      actorUserId,
    });
    return { updated: true };
  }

  async runTechnicalAudit(actorUserId: number) {
    const settings = await getSettingsMap();
    const origin = sanitizeOrigin(settings.seo_canonical_origin);
    const allFindings: Array<{
      severity: 'critical' | 'warning' | 'recommendation' | 'passed';
      category: string;
      checkKey: string;
      urlPath?: string;
      messageEn: string;
      messageBn: string;
      recommendationEn?: string;
      recommendationBn?: string;
    }> = [];

    let totalOverall = 0;
    let totalContent = 0;
    let totalMetadata = 0;
    let totalTechnical = 0;
    let totalImage = 0;
    let totalSchema = 0;
    let checked = 0;

    // 1. Check all static public pages (EN)
    for (const p of STATIC_PUBLIC_PAGES) {
      const resolved = await this.resolvePublicPageSeo(p.path, '', 'en');
      const analysis = analyzeSeoDocument({
        locale: 'en',
        path: p.path,
        title: resolved.title,
        metaDescription: resolved.description,
        focusKeyword: resolved.keywords,
        canonicalUrl: resolved.canonicalUrl,
        robotsIndex: resolved.robotsIndex,
        heading: resolved.crawlable.heading,
        bodyText: resolved.crawlable.summary,
        imageUrl: resolved.ogImage,
        imageAlt: resolved.ogImageAlt,
        hasSchema: resolved.jsonLd.length > 0,
        hasHreflang: resolved.hreflang.length >= 2,
      });
      totalOverall += analysis.overallScore;
      totalContent += analysis.contentScore;
      totalMetadata += analysis.metadataScore;
      totalTechnical += analysis.technicalScore;
      totalImage += analysis.imageScore;
      totalSchema += analysis.schemaScore;
      checked += 1;
      for (const f of analysis.findings) {
        if (f.severity !== 'passed' || checked <= 3) {
          allFindings.push(f);
        }
      }
    }

    // 2. Check active products (bounded to 40)
    const products = await queryRows<RowDataPacket[]>(
      `SELECT p.slug, p.seo_title, p.seo_description, p.social_image_path,
              pt.name, pt.short_description, pi.alt_text_en
       FROM products p
       LEFT JOIN product_translations pt ON pt.product_id = p.id AND pt.language_code = 'en'
       LEFT JOIN product_images pi ON pi.product_id = p.id AND pi.is_primary = 1
       WHERE p.status = 'active' AND p.deleted_at IS NULL
       LIMIT 40`,
    );
    for (const prod of products) {
      const pPath = `/products/${prod.slug}`;
      const analysis = analyzeSeoDocument({
        locale: 'en',
        path: pPath,
        title: prod.seo_title || prod.name,
        metaDescription: prod.seo_description || prod.short_description,
        canonicalUrl: `${origin}${pPath}`,
        robotsIndex: 'index',
        heading: prod.name,
        bodyText: prod.short_description,
        imageUrl: prod.social_image_path,
        imageAlt: prod.alt_text_en,
        hasSchema: settings.seo_schema_product_enabled !== '0',
        hasHreflang: true,
      });
      totalOverall += analysis.overallScore;
      totalContent += analysis.contentScore;
      totalMetadata += analysis.metadataScore;
      totalTechnical += analysis.technicalScore;
      totalImage += analysis.imageScore;
      totalSchema += analysis.schemaScore;
      checked += 1;
      for (const f of analysis.findings) {
        if (f.severity !== 'passed') allFindings.push(f);
      }
    }

    // 3. Check redirect loop health
    const redirects = await this.listRedirects();
    const active = redirects.filter((r) => r.isActive);
    for (const r of active) {
      const check = detectRedirectCycleOrChain(
        active.filter((o) => o.id !== r.id),
        r,
      );
      if (check.hasCycle) {
        allFindings.push({
          severity: 'critical',
          category: 'redirect',
          checkKey: 'redirect_loop',
          urlPath: r.sourcePath,
          messageEn: check.chainWarning || 'Redirect loop detected.',
          messageBn: 'রিডাইরেক্ট লুপ শনাক্ত হয়েছে।',
        });
      } else if (check.chainWarning) {
        allFindings.push({
          severity: 'warning',
          category: 'redirect',
          checkKey: 'redirect_chain',
          urlPath: r.sourcePath,
          messageEn: check.chainWarning,
          messageBn: 'একাধিক ধাপের রিডাইরেক্ট চেইন শনাক্ত হয়েছে।',
        });
      }
    }

    const avg = (n: number) => (checked > 0 ? Math.round(n / checked) : 0);
    const criticalCount = allFindings.filter((f) => f.severity === 'critical').length;
    const warningCount = allFindings.filter((f) => f.severity === 'warning').length;
    const passedCount = allFindings.filter((f) => f.severity === 'passed').length;

    const runUuid = crypto.randomUUID();
    const runRes = await executeStatement(
      `INSERT INTO seo_audit_runs (
        run_uuid, overall_score, content_score, metadata_score, technical_score, image_score, schema_score,
        pages_checked, critical_count, warning_count, passed_count, summary_json, triggered_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        runUuid,
        avg(totalOverall),
        avg(totalContent),
        avg(totalMetadata),
        avg(totalTechnical),
        avg(totalImage),
        avg(totalSchema),
        checked,
        criticalCount,
        warningCount,
        passedCount,
        JSON.stringify({ staticPages: STATIC_PUBLIC_PAGES.length, productsChecked: products.length }),
        actorUserId,
      ],
    );
    const runId = Number(runRes.insertId);
    for (const f of allFindings.slice(0, 200)) {
      await executeStatement(
        `INSERT INTO seo_audit_findings
          (audit_run_id, severity, category, check_key, url_path, message_en, message_bn, recommendation_en, recommendation_bn)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          runId,
          f.severity,
          f.category,
          f.checkKey,
          f.urlPath ?? null,
          f.messageEn.slice(0, 400),
          f.messageBn.slice(0, 400),
          f.recommendationEn?.slice(0, 500) ?? null,
          f.recommendationBn?.slice(0, 500) ?? null,
        ],
      );
    }

    return this.getAuditRunById(runId);
  }

  async getAuditRunById(runId: number) {
    const runs = await queryRows<RowDataPacket[]>(`SELECT * FROM seo_audit_runs WHERE id = ? LIMIT 1`, [runId]);
    if (!runs[0]) return null;
    const findings = await queryRows<RowDataPacket[]>(
      `SELECT * FROM seo_audit_findings WHERE audit_run_id = ?
       ORDER BY FIELD(severity, 'critical', 'warning', 'recommendation', 'passed'), id ASC`,
      [runId],
    );
    const r = runs[0];
    return {
      id: Number(r.id),
      runUuid: String(r.run_uuid),
      overallScore: Number(r.overall_score),
      contentScore: Number(r.content_score),
      metadataScore: Number(r.metadata_score),
      technicalScore: Number(r.technical_score),
      imageScore: Number(r.image_score),
      schemaScore: Number(r.schema_score),
      pagesChecked: Number(r.pages_checked),
      criticalCount: Number(r.critical_count),
      warningCount: Number(r.warning_count),
      passedCount: Number(r.passed_count),
      createdAt: new Date(r.created_at).toISOString(),
      findings: findings.map((f) => ({
        id: Number(f.id),
        severity: String(f.severity),
        category: String(f.category),
        checkKey: String(f.check_key),
        urlPath: f.url_path ? String(f.url_path) : null,
        messageEn: String(f.message_en),
        messageBn: String(f.message_bn),
        recommendationEn: f.recommendation_en ? String(f.recommendation_en) : null,
        recommendationBn: f.recommendation_bn ? String(f.recommendation_bn) : null,
      })),
    };
  }

  async getLatestAudit() {
    const runs = await queryRows<RowDataPacket[]>(
      `SELECT id FROM seo_audit_runs ORDER BY created_at DESC LIMIT 1`,
    );
    if (!runs[0]) return null;
    return this.getAuditRunById(Number(runs[0].id));
  }

  async listIntegrations() {
    return getIntegrationProfilesInternal();
  }

  async updateIntegration(
    providerKey: 'google_search_console' | 'bing_webmaster' | 'google_analytics_4',
    input: { isEnabled: boolean; publicIdentifier: string },
    actorUserId: number,
  ) {
    let cleanId = '';
    if (providerKey === 'google_analytics_4') {
      const check = validateGa4MeasurementId(input.publicIdentifier);
      if (!check.valid) {
        throw new AppError(
          'Invalid GA4 Measurement ID. Expected format like G-XXXXXXXXXX.',
          400,
          'INVALID_GA4_ID',
        );
      }
      cleanId = check.id;
    } else {
      const check = validateVerificationToken(input.publicIdentifier);
      if (!check.valid) {
        throw new AppError(
          'Invalid verification meta token. Paste only the content token value (no HTML tags).',
          400,
          'INVALID_VERIFICATION_TOKEN',
        );
      }
      cleanId = check.token;
    }

    // Honest status: never report 'connected' without live API/external verification
    const status = cleanId && input.isEnabled ? 'configured_unverified' : 'not_connected';

    await executeStatement(
      `INSERT INTO seo_integration_configs (provider_key, is_enabled, connection_status, public_identifier, verification_method, updated_by)
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         is_enabled = VALUES(is_enabled),
         connection_status = VALUES(connection_status),
         public_identifier = VALUES(public_identifier),
         updated_by = VALUES(updated_by)`,
      [
        providerKey,
        input.isEnabled && cleanId ? 1 : 0,
        status,
        cleanId || null,
        providerKey === 'google_analytics_4' ? 'gtag_id' : 'meta_tag',
        actorUserId,
      ],
    );
    await recordHistory({
      entityType: 'integration',
      entityKey: providerKey,
      fieldName: 'public_identifier',
      previousValue: null,
      newValue: cleanId || '(cleared)',
      source: 'admin_ui',
      actorUserId,
    });
    invalidateSeoCaches();
    return this.listIntegrations();
  }

  async exportSeoData(format: 'json' | 'csv' | 'xlsx') {
    const [settings, metadataRows, redirects] = await Promise.all([
      this.getAdminSettings(),
      queryRows<RowDataPacket[]>(
        `SELECT entity_type, entity_key, locale, seo_title, meta_description, focus_keyword,
                canonical_url, robots_index, robots_follow, include_in_sitemap
         FROM seo_metadata ORDER BY entity_type, entity_key, locale`,
      ),
      this.listRedirects(),
    ]);

    if (format === 'json') {
      return {
        contentType: 'application/json; charset=utf-8',
        filename: 'colorlab-seo-export.json',
        body: Buffer.from(
          JSON.stringify(
            {
              exportedAt: new Date().toISOString(),
              settings,
              metadata: metadataRows.map((r) => ({
                entityType: r.entity_type,
                entityKey: r.entity_key,
                locale: r.locale,
                seoTitle: r.seo_title,
                metaDescription: r.meta_description,
                focusKeyword: r.focus_keyword,
                canonicalUrl: r.canonical_url,
                robotsIndex: r.robots_index,
                robotsFollow: r.robots_follow,
                includeInSitemap: Boolean(r.include_in_sitemap),
              })),
              redirects: redirects.map((r) => ({
                sourcePath: r.sourcePath,
                destinationPath: r.destinationPath,
                statusCode: r.statusCode,
                reason: r.reason,
                isActive: r.isActive,
              })),
            },
            null,
            2,
          ),
          'utf8',
        ),
      };
    }

    const columns = [
      'entity_type',
      'entity_key',
      'locale',
      'seo_title',
      'meta_description',
      'focus_keyword',
      'robots_index',
      'robots_follow',
      'include_in_sitemap',
    ];
    const rows = metadataRows.map((r) => ({
      entity_type: r.entity_type,
      entity_key: r.entity_key,
      locale: r.locale,
      seo_title: r.seo_title ?? '',
      meta_description: r.meta_description ?? '',
      focus_keyword: r.focus_keyword ?? '',
      robots_index: r.robots_index,
      robots_follow: r.robots_follow,
      include_in_sitemap: r.include_in_sitemap ? 'yes' : 'no',
    }));

    if (format === 'xlsx') {
      return {
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        filename: 'colorlab-seo-metadata.xlsx',
        body: buildXlsxBuffer({ sheetName: 'SEO Metadata', columns, rows }),
      };
    }

    return {
      contentType: 'text/csv; charset=utf-8',
      filename: 'colorlab-seo-metadata.csv',
      body: Buffer.from(buildCsvDocument(columns, rows), 'utf8'),
    };
  }

  async importSeoData(payload: unknown, dryRun: boolean, actorUserId: number) {
    const validated = validateSeoImportPayload(payload);
    if (dryRun || validated.errors.length > 0) {
      return {
        dryRun: true,
        validCount: validated.validRows.length,
        errorCount: validated.errors.length,
        errors: validated.errors,
        preview: validated.validRows.slice(0, 20),
      };
    }

    let applied = 0;
    for (const row of validated.validRows) {
      if (row.kind === 'metadata') {
        await this.upsertEntityMetadata(
          {
            entityType: row.data.entityType as SeoEntityType,
            entityKey: String(row.data.entityKey),
            locale: row.data.locale as SeoLocale,
            seoTitle: row.data.seoTitle as string | null,
            metaDescription: row.data.metaDescription as string | null,
            focusKeyword: row.data.focusKeyword as string | null,
            robotsIndex: row.data.robotsIndex as SeoRobotsIndex,
            robotsFollow: row.data.robotsFollow as SeoRobotsFollow,
          },
          actorUserId,
          'import',
        );
        applied += 1;
      } else if (row.kind === 'redirect') {
        try {
          await this.createRedirect(
            {
              sourcePath: String(row.data.sourcePath),
              destinationPath: String(row.data.destinationPath),
              statusCode: Number(row.data.statusCode),
              reason: (row.data.reason as string | null) ?? 'Imported redirect',
              sourceOrigin: 'import',
            },
            actorUserId,
          );
          applied += 1;
        } catch {
          // Skip duplicates or loop-causing redirects safely
        }
      }
    }

    invalidateSeoCaches();
    return { dryRun: false, applied, errorCount: 0, errors: [] };
  }

  async listChangeHistory() {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT h.id, h.entity_type, h.entity_key, h.field_name, h.previous_value, h.new_value,
              h.change_source, h.created_at, u.full_name AS actor_name
       FROM seo_change_history h
       LEFT JOIN users u ON u.id = h.actor_user_id
       ORDER BY h.created_at DESC LIMIT 120`,
    );
    return rows.map((r) => ({
      id: Number(r.id),
      entityType: String(r.entity_type),
      entityKey: String(r.entity_key),
      fieldName: String(r.field_name),
      previousValue: r.previous_value !== null ? String(r.previous_value) : null,
      newValue: r.new_value !== null ? String(r.new_value) : null,
      changeSource: String(r.change_source),
      actorName: r.actor_name ? String(r.actor_name) : null,
      createdAt: new Date(r.created_at).toISOString(),
    }));
  }

  async restoreHistoryEntry(historyId: number, actorUserId: number) {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT * FROM seo_change_history WHERE id = ? LIMIT 1`,
      [historyId],
    );
    const entry = rows[0];
    if (!entry) throw new AppError('History entry not found.', 404, 'HISTORY_NOT_FOUND');

    if (entry.entity_type === 'setting' && entry.field_name === 'setting_value') {
      await this.updateAdminSettings(
        { [String(entry.entity_key)]: String(entry.previous_value ?? '') },
        {},
        actorUserId,
      );
      return { restored: true };
    }
    throw new AppError(
      'Automatic restore is supported for SEO settings records; metadata edits can be updated directly.',
      400,
      'RESTORE_NOT_SUPPORTED',
    );
  }
}

export const seoService = new SeoService();
