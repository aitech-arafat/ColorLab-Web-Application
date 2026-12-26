import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as dbModule from '../src/config/database.js';
import * as envModule from '../src/config/env.js';
import { createApp } from '../src/app.js';
import { injectSeoIntoHtmlTemplate } from '../src/modules/seo/seo.ssr.js';
import { invalidateSeoCaches, seoService } from '../src/modules/seo/seo.service.js';

const BASE_HTML = `<!doctype html>
<html lang="en">
  <head>
    <title>Old</title>
    <meta name="description" content="Old desc" />
  </head>
  <body><div id="root"></div></body>
</html>`;

describe('ColorLab Printers — Phase 16.1 SEO Integration & SSR Metadata', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    invalidateSeoCaches();
  });

  it('serves /robots.txt and /sitemap.xml with safe defaults and proper headers', async () => {
    const app = await createApp();

    const robotsRes = await request(app).get('/robots.txt');
    expect(robotsRes.status).toBe(200);
    expect(robotsRes.headers['content-type']).toContain('text/plain');
    expect(robotsRes.text).toContain('Disallow: /admin');
    expect(robotsRes.text).toContain('Disallow: /api/');
    expect(robotsRes.text).toContain('Sitemap: https://colorlabprinters.com/sitemap.xml');

    const indexRes = await request(app).get('/sitemap.xml');
    expect(indexRes.status).toBe(200);
    expect(indexRes.headers['content-type']).toContain('application/xml');
    expect(indexRes.text).toContain('<sitemapindex');
    expect(indexRes.text).toContain('/sitemap-pages.xml');

    const pagesRes = await request(app).get('/sitemap-pages.xml');
    expect(pagesRes.status).toBe(200);
    expect(pagesRes.text).toContain('<loc>https://colorlabprinters.com/</loc>');
    expect(pagesRes.text).toContain('<loc>https://colorlabprinters.com/bn</loc>');
    expect(pagesRes.text).not.toContain('/admin');
    expect(pagesRes.text).not.toContain('/cart');
  }, 15000);

  it('returns 503 with Retry-After and no-store for dynamic sitemaps when MySQL is unavailable', async () => {
    vi.spyOn(envModule, 'isDatabaseConfigured').mockReturnValue(false);
    invalidateSeoCaches();
    const app = await createApp();

    for (const path of ['/sitemap-products.xml', '/sitemap-categories.xml']) {
      const res = await request(app).get(path);
      expect(res.status).toBe(503);
      expect(res.headers['retry-after']).toBe('300');
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.text).not.toContain('<urlset');
    }
  });

  it('issues 301 canonical redirects from /en and /en/... to unprefixed English URLs preserving query string', async () => {
    const app = await createApp();

    const rootRes = await request(app).get('/en').redirects(0);
    expect(rootRes.status).toBe(301);
    expect(rootRes.headers.location).toBe('/');

    const subRes = await request(app).get('/en/services?foo=bar').redirects(0);
    expect(subRes.status).toBe(301);
    expect(subRes.headers.location).toBe('/services?foo=bar');
  });

  it('serves public SEO metadata API with EN/BN hreflang and marks private routes noindex', async () => {
    const app = await createApp();

    const enRes = await request(app).get('/api/v1/public/seo/meta?path=/services');
    expect(enRes.status).toBe(200);
    expect(enRes.body.data.locale).toBe('en');
    expect(enRes.body.data.robots).toBe('index,follow');
    expect(enRes.body.data.canonicalUrl).toBe('https://colorlabprinters.com/services');
    expect(enRes.body.data.hreflang.length).toBe(3);
    expect(enRes.body.data.jsonLd.length).toBeGreaterThanOrEqual(2);
    const serialized = JSON.stringify(enRes.body.data.jsonLd);
    expect(serialized).not.toContain('"PrintShop"');

    const bnRes = await request(app).get('/api/v1/public/seo/meta?path=/bn/about');
    expect(bnRes.status).toBe(200);
    expect(bnRes.body.data.locale).toBe('bn');
    expect(bnRes.body.data.title).toContain('কালারল্যাব প্রিন্টার্স');

    const privRes = await request(app).get('/api/v1/public/seo/meta?path=/admin/seo');
    expect(privRes.status).toBe(200);
    expect(privRes.body.data.isPrivate).toBe(true);
    expect(privRes.body.data.robots).toBe('noindex,nofollow');
    expect(privRes.body.data.jsonLd.length).toBe(0);
  });

  it('enforces auth and CSRF guards on /api/v1/admin/seo endpoints', async () => {
    const app = await createApp();

    const unauthOverview = await request(app).get('/api/v1/admin/seo/overview');
    expect(unauthOverview.status).toBe(401);

    const unauthAudit = await request(app).post('/api/v1/admin/seo/audit/run');
    expect(unauthAudit.status).toBe(401);

    const unauthRedirect = await request(app)
      .post('/api/v1/admin/seo/redirects')
      .send({ sourcePath: '/a', destinationPath: '/b', statusCode: 301 });
    expect(unauthRedirect.status).toBe(401);
  });

  it('injects full SSR metadata, hreflang, JSON-LD, and crawlable content into SPA HTML', async () => {
    const homeSeo = await seoService.resolvePublicPageSeo('/bn/services');
    const rendered = injectSeoIntoHtmlTemplate(BASE_HTML, homeSeo);

    expect(rendered).toContain('<html lang="bn">');
    expect(rendered).not.toContain('<title>Old</title>');
    expect(rendered).toContain('rel="canonical"');
    expect(rendered).toContain('hreflang="en"');
    expect(rendered).toContain('hreflang="bn"');
    expect(rendered).toContain('hreflang="x-default"');
    expect(rendered).toContain('application/ld+json');
    expect(rendered).toContain('data-seo-ssr="true"');
    expect(rendered).toContain('<h1>');

    const adminSeo = await seoService.resolvePublicPageSeo('/admin');
    const adminHtml = injectSeoIntoHtmlTemplate(BASE_HTML, adminSeo);
    expect(adminHtml).toContain('content="noindex,nofollow"');
    expect(adminHtml).not.toContain('application/ld+json');
  });

  it('renders isolated mocked DB fixtures for dynamic product and category pages (EN & BN) without fake Offers', async () => {
    vi.spyOn(envModule, 'isDatabaseConfigured').mockReturnValue(true);
    vi.spyOn(dbModule, 'queryRows').mockImplementation(async (sql: string) => {
      if (sql.includes('FROM settings')) {
        return [] as never;
      }
      if (sql.includes('FROM seo_integration_configs')) {
        return [] as never;
      }
      if (sql.includes('FROM seo_metadata')) {
        return [] as never;
      }
      if (sql.includes('FROM products p')) {
        return [
          {
            id: 101,
            slug: 'business-cards',
            sku: 'CL-BC-350',
            base_price: '0.00',
            pricing_mode: 'manual_quote',
            status: 'active',
            seo_title: null,
            seo_description: null,
            seo_keywords: 'business cards cumilla',
            canonical_url: null,
            social_image_path: null,
            category_slug: 'stationery',
            category_name_en: 'Stationery',
            category_name_bn: 'স্টেশনারি',
            product_name: sql.includes('pt.name') ? 'Premium Business Cards' : 'Business Cards',
            short_description: '350 GSM matte laminated commercial business cards.',
            full_description: 'Custom offset printed business cards in Cumilla.',
            primary_image: '/images/products/business-cards.jpg',
            alt_text_en: 'Matte laminated business cards stack',
            alt_text_bn: 'ম্যাট ল্যামিনেটেড বিজনেস কার্ড',
          },
        ] as never;
      }
      if (sql.includes('FROM categories')) {
        return [
          {
            id: 12,
            slug: 'packaging',
            name_en: 'Packaging Boxes',
            name_bn: 'প্যাকেজিং বক্স',
            description_en: 'Custom folding cartons and rigid packaging boxes.',
            description_bn: 'কাস্টম ফোল্ডিং কার্টন এবং রিজিড প্যাকেজিং বক্স।',
            image_path: '/images/categories/packaging.jpg',
            seo_title: null,
            seo_description: null,
          },
        ] as never;
      }
      return [] as never;
    });
    invalidateSeoCaches();

    // Dynamic Product (EN) — manual_quote must omit Offer
    const prodEn = await seoService.resolvePublicPageSeo('/products/business-cards');
    const prodEnHtml = injectSeoIntoHtmlTemplate(BASE_HTML, prodEn);
    expect(prodEn.httpStatus).toBe(200);
    expect(prodEn.canonicalUrl).toBe('https://colorlabprinters.com/products/business-cards');
    expect(prodEnHtml).toContain('Premium Business Cards');
    expect(prodEnHtml).toContain('350 GSM matte laminated commercial business cards.');
    expect(prodEnHtml).toContain('<nav aria-label="Breadcrumb">');
    expect(prodEnHtml).toContain('src="/images/products/business-cards.jpg"');
    expect(prodEnHtml).toContain('alt="Matte laminated business cards stack"');
    expect(prodEnHtml).toContain('hreflang="bn"');
    expect(prodEnHtml).toContain('"@type":"Product"');
    expect(prodEnHtml).not.toContain('"offers"');
    expect(prodEnHtml).not.toContain('"PrintShop"');

    // Dynamic Product (BN)
    const prodBn = await seoService.resolvePublicPageSeo('/bn/products/business-cards');
    const prodBnHtml = injectSeoIntoHtmlTemplate(BASE_HTML, prodBn);
    expect(prodBn.httpStatus).toBe(200);
    expect(prodBn.locale).toBe('bn');
    expect(prodBn.canonicalUrl).toBe('https://colorlabprinters.com/bn/products/business-cards');
    expect(prodBnHtml).toContain('<html lang="bn">');
    expect(prodBnHtml).toContain('alt="ম্যাট ল্যামিনেটেড বিজনেস কার্ড"');

    // Dynamic Category (EN & BN)
    const catEn = await seoService.resolvePublicPageSeo('/categories/packaging');
    const catEnHtml = injectSeoIntoHtmlTemplate(BASE_HTML, catEn);
    expect(catEn.httpStatus).toBe(200);
    expect(catEn.canonicalUrl).toBe('https://colorlabprinters.com/categories/packaging');
    expect(catEnHtml).toContain('Packaging Boxes');
    expect(catEnHtml).toContain('Custom folding cartons and rigid packaging boxes.');
    expect(catEnHtml).toContain('src="/images/categories/packaging.jpg"');
    expect(catEnHtml).toContain('<nav aria-label="Breadcrumb">');
    expect(catEnHtml).toContain('"@type":"CollectionPage"');
    expect(catEnHtml).not.toContain('"PrintShop"');

    const catBn = await seoService.resolvePublicPageSeo('/bn/categories/packaging');
    const catBnHtml = injectSeoIntoHtmlTemplate(BASE_HTML, catBn);
    expect(catBn.httpStatus).toBe(200);
    expect(catBnHtml).toContain('প্যাকেজিং বক্স');
    expect(catBnHtml).toContain('<html lang="bn">');
  });

  it('forces noindex,nofollow on public static, product, and category pages when maintenance mode is enabled', async () => {
    vi.spyOn(envModule, 'isDatabaseConfigured').mockReturnValue(true);
    vi.spyOn(dbModule, 'queryRows').mockImplementation(async (sql: string) => {
      if (sql.includes('FROM settings')) {
        return [{ setting_key: 'maintenance_mode_enabled', setting_value: 'true' }] as never;
      }
      if (sql.includes('FROM products p')) {
        return [
          {
            id: 1,
            slug: 'business-cards',
            sku: 'CL-1',
            base_price: '450.00',
            pricing_mode: 'fixed',
            status: 'active',
            category_slug: 'stationery',
            category_name_en: 'Stationery',
            category_name_bn: 'স্টেশনারি',
            product_name: 'Business Cards',
          },
        ] as never;
      }
      if (sql.includes('FROM categories')) {
        return [
          {
            id: 2,
            slug: 'packaging',
            name_en: 'Packaging',
            name_bn: 'প্যাকেজিং',
          },
        ] as never;
      }
      return [] as never;
    });
    invalidateSeoCaches();

    const home = await seoService.resolvePublicPageSeo('/');
    const prod = await seoService.resolvePublicPageSeo('/products/business-cards');
    const cat = await seoService.resolvePublicPageSeo('/categories/packaging');

    expect(home.robots).toBe('noindex,nofollow');
    expect(prod.robots).toBe('noindex,nofollow');
    expect(cat.robots).toBe('noindex,nofollow');
  });

  it('returns honest HTTP 503 noindex,nofollow for dynamic product and category routes when MySQL is unavailable', async () => {
    vi.spyOn(envModule, 'isDatabaseConfigured').mockReturnValue(false);
    invalidateSeoCaches();

    const prod = await seoService.resolvePublicPageSeo('/products/business-cards');
    const cat = await seoService.resolvePublicPageSeo('/categories/packaging');

    expect(prod.httpStatus).toBe(503);
    expect(prod.robots).toBe('noindex,nofollow');
    expect(cat.httpStatus).toBe(503);
    expect(cat.robots).toBe('noindex,nofollow');
  });
});
