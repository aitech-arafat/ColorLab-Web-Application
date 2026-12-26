import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import {
  authenticateOptional,
  requireActiveAccount,
  requireAuth,
  requirePermission,
} from '../../middleware/auth.js';
import { csrfProtection } from '../../middleware/csrf.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { analyzeSeoDocument, type SeoLocale } from './seo.pure.js';
import { SitemapUnavailableError, seoService } from './seo.service.js';

function sendSuccess<T>(
  res: Response,
  data: T,
  opts?: { statusCode?: number; message?: string },
): void {
  res.status(opts?.statusCode ?? 200).json({
    success: true,
    data,
    ...(opts?.message ? { message: opts.message } : {}),
  });
}

// ==================== ROOT TECHNICAL SEO FILES (/robots.txt, /sitemap*.xml) ====================
export const seoRootRouter = Router();

seoRootRouter.get(
  '/robots.txt',
  asyncHandler(async (_req: Request, res: Response) => {
    const content = await seoService.getRobotsTxt();
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(200).send(content);
  }),
);

seoRootRouter.get(
  '/sitemap.xml',
  asyncHandler(async (_req: Request, res: Response) => {
    const xml = await seoService.getSitemapIndexXml();
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(200).send(xml);
  }),
);

seoRootRouter.get(
  '/sitemap-pages.xml',
  asyncHandler(async (_req: Request, res: Response) => {
    const result = await seoService.getSitemapChildXml('pages');
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(200).send(result.xml);
  }),
);

async function sendDynamicSitemap(
  res: Response,
  kind: 'products' | 'categories',
): Promise<void> {
  try {
    const result = await seoService.getSitemapChildXml(kind);
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (result.stale) {
      res.setHeader('X-Sitemap-Cache', 'stale-while-error');
      res.setHeader('Cache-Control', 'public, max-age=60');
    } else {
      res.setHeader('Cache-Control', 'public, max-age=3600');
    }
    res.status(200).send(result.xml);
  } catch (error) {
    if (error instanceof SitemapUnavailableError) {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Retry-After', '300');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.status(503).send('Sitemap temporarily unavailable.');
      return;
    }
    throw error;
  }
}

seoRootRouter.get(
  '/sitemap-products.xml',
  asyncHandler(async (_req: Request, res: Response) => {
    await sendDynamicSitemap(res, 'products');
  }),
);

seoRootRouter.get(
  '/sitemap-categories.xml',
  asyncHandler(async (_req: Request, res: Response) => {
    await sendDynamicSitemap(res, 'categories');
  }),
);

// ==================== PUBLIC SEO METADATA API ====================
export const publicSeoRouter = Router();

publicSeoRouter.get(
  '/meta',
  asyncHandler(async (req: Request, res: Response) => {
    const path = typeof req.query.path === 'string' ? req.query.path.slice(0, 300) : '/';
    const locale = req.query.locale === 'bn' ? 'bn' : req.query.locale === 'en' ? 'en' : undefined;
    const data = await seoService.resolvePublicPageSeo(path, '', locale);
    res.setHeader('Cache-Control', data.isPrivate ? 'no-store' : 'public, max-age=300');
    sendSuccess(res, data);
  }),
);

// ==================== ADMIN ERP SEO MANAGER API ====================
export const adminSeoRouter = Router();
adminSeoRouter.use(authenticateOptional, requireAuth, requireActiveAccount);

adminSeoRouter.get(
  '/overview',
  requirePermission('seo.view'),
  asyncHandler(async (_req: Request, res: Response) => {
    const data = await seoService.getOverview();
    sendSuccess(res, data);
  }),
);

adminSeoRouter.get(
  '/settings',
  requirePermission('seo.view'),
  asyncHandler(async (_req: Request, res: Response) => {
    const data = await seoService.getAdminSettings();
    sendSuccess(res, data);
  }),
);

const updateSettingsSchema = z.object({
  settings: z.record(z.string(), z.string()),
  confirmCrawlBlock: z.boolean().optional(),
});

adminSeoRouter.put(
  '/settings',
  csrfProtection,
  requirePermission('seo.manage_settings'),
  asyncHandler(async (req: Request, res: Response) => {
    const parsed = updateSettingsSchema.parse(req.body);
    const data = await seoService.updateAdminSettings(
      parsed.settings,
      { confirmCrawlBlock: parsed.confirmCrawlBlock },
      req.auth!.user.id,
    );
    sendSuccess(res, data, { message: 'SEO settings updated.' });
  }),
);

adminSeoRouter.get(
  '/pages',
  requirePermission('seo.view'),
  asyncHandler(async (_req: Request, res: Response) => {
    const items = await seoService.listPagesSeo();
    sendSuccess(res, { items });
  }),
);

adminSeoRouter.get(
  '/products',
  requirePermission('seo.view'),
  asyncHandler(async (req: Request, res: Response) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const items = await seoService.listProductsSeo(q);
    sendSuccess(res, { items });
  }),
);

adminSeoRouter.get(
  '/categories',
  requirePermission('seo.view'),
  asyncHandler(async (_req: Request, res: Response) => {
    const items = await seoService.listCategoriesSeo();
    sendSuccess(res, { items });
  }),
);

const metadataSchema = z.object({
  entityType: z.enum(['page', 'product', 'category', 'service']),
  entityKey: z.string().min(1).max(180),
  entityId: z.number().int().positive().nullable().optional(),
  locale: z.enum(['en', 'bn']),
  seoTitle: z.string().max(200).nullable().optional(),
  metaDescription: z.string().max(360).nullable().optional(),
  focusKeyword: z.string().max(140).nullable().optional(),
  secondaryKeywords: z.string().max(500).nullable().optional(),
  canonicalUrl: z.string().max(500).nullable().optional(),
  robotsIndex: z.enum(['index', 'noindex']).optional(),
  robotsFollow: z.enum(['follow', 'nofollow']).optional(),
  ogTitle: z.string().max(200).nullable().optional(),
  ogDescription: z.string().max(360).nullable().optional(),
  ogImageUrl: z.string().max(500).nullable().optional(),
  ogImageAlt: z.string().max(240).nullable().optional(),
  twitterCard: z.enum(['summary', 'summary_large_image']).optional(),
  twitterTitle: z.string().max(200).nullable().optional(),
  twitterDescription: z.string().max(360).nullable().optional(),
  twitterImageUrl: z.string().max(500).nullable().optional(),
  schemaType: z.string().max(64).nullable().optional(),
  breadcrumbLabel: z.string().max(160).nullable().optional(),
  includeInSitemap: z.boolean().optional(),
});

adminSeoRouter.put(
  '/metadata',
  csrfProtection,
  requirePermission('seo.manage_metadata'),
  asyncHandler(async (req: Request, res: Response) => {
    const parsed = metadataSchema.parse(req.body);
    const data = await seoService.upsertEntityMetadata(parsed, req.auth!.user.id);
    sendSuccess(res, data, { message: 'SEO metadata saved.' });
  }),
);

const analyzeSchema = z.object({
  locale: z.enum(['en', 'bn']).default('en'),
  path: z.string().default('/'),
  title: z.string().optional(),
  metaDescription: z.string().optional(),
  focusKeyword: z.string().optional(),
  canonicalUrl: z.string().optional(),
  robotsIndex: z.enum(['index', 'noindex']).optional(),
  heading: z.string().optional(),
  bodyText: z.string().optional(),
  imageUrl: z.string().optional(),
  imageAlt: z.string().optional(),
  hasSchema: z.boolean().optional(),
  hasHreflang: z.boolean().optional(),
});

adminSeoRouter.post(
  '/analyze',
  csrfProtection,
  requirePermission('seo.view'),
  asyncHandler(async (req: Request, res: Response) => {
    const parsed = analyzeSchema.parse(req.body);
    const data = analyzeSeoDocument({
      ...parsed,
      locale: parsed.locale as SeoLocale,
    });
    sendSuccess(res, data);
  }),
);

const bulkSchema = z.object({
  items: z
    .array(
      z.object({
        entityType: z.enum(['page', 'product', 'category', 'service']),
        entityKey: z.string().min(1).max(180),
        locale: z.enum(['en', 'bn']),
        robotsIndex: z.enum(['index', 'noindex']).optional(),
        robotsFollow: z.enum(['follow', 'nofollow']).optional(),
        includeInSitemap: z.boolean().optional(),
      }),
    )
    .min(1)
    .max(100),
  confirmMassNoindex: z.boolean().default(false),
});

adminSeoRouter.post(
  '/bulk-edit',
  csrfProtection,
  requirePermission('seo.bulk_edit'),
  asyncHandler(async (req: Request, res: Response) => {
    const parsed = bulkSchema.parse(req.body);
    const data = await seoService.bulkUpdateMetadata(
      parsed.items,
      parsed.confirmMassNoindex,
      req.auth!.user.id,
    );
    sendSuccess(res, data, { message: 'Bulk SEO update completed.' });
  }),
);

adminSeoRouter.get(
  '/redirects',
  requirePermission('seo.view'),
  asyncHandler(async (_req: Request, res: Response) => {
    const items = await seoService.listRedirects();
    sendSuccess(res, { items });
  }),
);

const createRedirectSchema = z.object({
  sourcePath: z.string().min(1).max(500),
  destinationPath: z.string().min(1).max(500),
  statusCode: z.union([z.literal(301), z.literal(302)]).default(301),
  reason: z.string().max(240).optional(),
  isActive: z.boolean().optional(),
  sourceOrigin: z.enum(['manual', '404_resolution', 'import']).optional(),
  resolve404Id: z.number().int().positive().optional(),
});

adminSeoRouter.post(
  '/redirects',
  csrfProtection,
  requirePermission('seo.manage_redirects'),
  asyncHandler(async (req: Request, res: Response) => {
    const parsed = createRedirectSchema.parse(req.body);
    const data = await seoService.createRedirect(parsed, req.auth!.user.id);
    sendSuccess(res, data, { statusCode: 201, message: 'Redirect created.' });
  }),
);

adminSeoRouter.patch(
  '/redirects/:id',
  csrfProtection,
  requirePermission('seo.manage_redirects'),
  asyncHandler(async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    const parsed = createRedirectSchema.partial().parse(req.body);
    const data = await seoService.updateRedirect(id, parsed, req.auth!.user.id);
    sendSuccess(res, data, { message: 'Redirect updated.' });
  }),
);

adminSeoRouter.delete(
  '/redirects/:id',
  csrfProtection,
  requirePermission('seo.manage_redirects'),
  asyncHandler(async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    const data = await seoService.deleteRedirect(id, req.auth!.user.id);
    sendSuccess(res, data, { message: 'Redirect deleted.' });
  }),
);

adminSeoRouter.get(
  '/404-logs',
  requirePermission('seo.view'),
  asyncHandler(async (req: Request, res: Response) => {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const items = await seoService.list404Logs(status);
    sendSuccess(res, { items });
  }),
);

adminSeoRouter.patch(
  '/404-logs/:id',
  csrfProtection,
  requirePermission('seo.manage_redirects'),
  asyncHandler(async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    const parsed = z.object({ status: z.enum(['open', 'ignored', 'resolved']) }).parse(req.body);
    const data = await seoService.update404Status(id, parsed.status);
    sendSuccess(res, data);
  }),
);

adminSeoRouter.get(
  '/images',
  requirePermission('seo.view'),
  asyncHandler(async (_req: Request, res: Response) => {
    const data = await seoService.listImageSeo();
    sendSuccess(res, data);
  }),
);

adminSeoRouter.patch(
  '/images/product/:id',
  csrfProtection,
  requirePermission('seo.manage_metadata'),
  asyncHandler(async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    const parsed = z
      .object({
        altTextEn: z.string().max(200).default(''),
        altTextBn: z.string().max(200).default(''),
      })
      .parse(req.body);
    const data = await seoService.updateProductImageAlt(
      id,
      parsed.altTextEn,
      parsed.altTextBn,
      req.auth!.user.id,
    );
    sendSuccess(res, data, { message: 'Image alt text updated.' });
  }),
);

adminSeoRouter.get(
  '/audit/latest',
  requirePermission('seo.view'),
  asyncHandler(async (_req: Request, res: Response) => {
    const data = await seoService.getLatestAudit();
    sendSuccess(res, { audit: data });
  }),
);

adminSeoRouter.post(
  '/audit/run',
  csrfProtection,
  requirePermission('seo.run_audit'),
  asyncHandler(async (req: Request, res: Response) => {
    const data = await seoService.runTechnicalAudit(req.auth!.user.id);
    sendSuccess(res, { audit: data }, { message: 'SEO technical audit completed.' });
  }),
);

adminSeoRouter.get(
  '/robots/preview',
  requirePermission('seo.view'),
  asyncHandler(async (_req: Request, res: Response) => {
    const content = await seoService.getRobotsTxt();
    sendSuccess(res, { content });
  }),
);

adminSeoRouter.get(
  '/sitemaps/preview',
  requirePermission('seo.view'),
  asyncHandler(async (req: Request, res: Response) => {
    const kind = typeof req.query.kind === 'string' ? req.query.kind : 'index';
    try {
      const result =
        kind === 'pages' || kind === 'products' || kind === 'categories'
          ? await seoService.getSitemapChildXml(kind)
          : { xml: await seoService.getSitemapIndexXml(), stale: false };
      sendSuccess(res, { kind, xml: result.xml, stale: result.stale });
    } catch (error) {
      if (error instanceof SitemapUnavailableError) {
        res.status(503).json({
          success: false,
          error: { code: 'SITEMAP_UNAVAILABLE', message: error.message },
        });
        return;
      }
      throw error;
    }
  }),
);

adminSeoRouter.get(
  '/integrations',
  requirePermission('seo.view'),
  asyncHandler(async (_req: Request, res: Response) => {
    const items = await seoService.listIntegrations();
    sendSuccess(res, { items });
  }),
);

adminSeoRouter.put(
  '/integrations/:providerKey',
  csrfProtection,
  requirePermission('seo.manage_integrations'),
  asyncHandler(async (req: Request, res: Response) => {
    const providerKey = z
      .enum(['google_search_console', 'bing_webmaster', 'google_analytics_4'])
      .parse(req.params.providerKey);
    const parsed = z
      .object({
        isEnabled: z.boolean(),
        publicIdentifier: z.string().max(200).default(''),
      })
      .parse(req.body);
    const items = await seoService.updateIntegration(providerKey, parsed, req.auth!.user.id);
    sendSuccess(res, { items }, { message: 'Integration configuration saved.' });
  }),
);

adminSeoRouter.get(
  '/export',
  requirePermission('seo.export'),
  asyncHandler(async (req: Request, res: Response) => {
    const raw = typeof req.query.format === 'string' ? req.query.format.toLowerCase() : 'json';
    const format: 'json' | 'csv' | 'xlsx' = raw === 'csv' ? 'csv' : raw === 'xlsx' ? 'xlsx' : 'json';
    const file = await seoService.exportSeoData(format);
    res.setHeader('Content-Type', file.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename.replace(/[\r\n"]/g, '')}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.status(200).send(file.body);
  }),
);

adminSeoRouter.post(
  '/import',
  csrfProtection,
  requirePermission('seo.import'),
  asyncHandler(async (req: Request, res: Response) => {
    const parsed = z
      .object({
        payload: z.unknown(),
        dryRun: z.boolean().default(true),
      })
      .parse(req.body);
    const result = await seoService.importSeoData(parsed.payload, parsed.dryRun, req.auth!.user.id);
    sendSuccess(res, result);
  }),
);

adminSeoRouter.get(
  '/history',
  requirePermission('seo.view_history'),
  asyncHandler(async (_req: Request, res: Response) => {
    const items = await seoService.listChangeHistory();
    sendSuccess(res, { items });
  }),
);

adminSeoRouter.post(
  '/history/:id/restore',
  csrfProtection,
  requirePermission('seo.view_history'),
  asyncHandler(async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    const result = await seoService.restoreHistoryEntry(id, req.auth!.user.id);
    sendSuccess(res, result, { message: 'Setting restored.' });
  }),
);
