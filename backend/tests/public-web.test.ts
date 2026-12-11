import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { AuthProvider } from '../../frontend/src/app/AuthContext.js';
import { CartProvider } from '../../frontend/src/app/CartContext.js';
import { LanguageProvider } from '../../frontend/src/app/LanguageContext.js';
import { BRAND_LOGO_STATUS } from '../../frontend/src/components/BrandLogo.js';
import { ErrorBoundary } from '../../frontend/src/components/ErrorBoundary.js';
import { CATEGORY_DIVISIONS, STUDIO_MEDIA } from '../../frontend/src/config/categories.js';
import { translations } from '../../frontend/src/i18n/translations.js';
import { PublicLayout } from '../../frontend/src/layouts/PublicLayout.js';
import { HomePage } from '../../frontend/src/pages/HomePage.js';
import { AboutPage, ContactPage, FaqPage, HelpSupportPage } from '../../frontend/src/pages/public/AboutContactFaqPages.js';
import { CategoriesPage } from '../../frontend/src/pages/public/CategoriesPage.js';
import { CategoryDetailsPage } from '../../frontend/src/pages/public/CategoryDetailsPage.js';
import { NotFoundPage, PolicyPage } from '../../frontend/src/pages/public/PolicyPages.js';
import { ProductDetailsPage } from '../../frontend/src/pages/public/ProductDetailsPage.js';
import { ProductsCataloguePage } from '../../frontend/src/pages/public/ProductsCataloguePage.js';
import { RequestQuotePage } from '../../frontend/src/pages/public/RequestQuotePage.js';
import { ServicesPage } from '../../frontend/src/pages/public/ServicesPage.js';
import type { Language } from '../../frontend/src/types/system.js';

function renderWithShell(element: React.ReactElement, initialEntry = '/', language: Language = 'en') {
  return renderToStaticMarkup(
    React.createElement(
      ErrorBoundary,
      null,
      React.createElement(
        LanguageProvider,
        { initialLanguage: language },
        React.createElement(
          AuthProvider,
          null,
          React.createElement(
            CartProvider,
            null,
            React.createElement(
              MemoryRouter,
              { initialEntries: [initialEntry] },
              React.createElement(PublicLayout, null, element),
            ),
          ),
        ),
      ),
    ),
  );
}

function collectShapeKeys(obj: unknown, prefix = ''): string[] {
  if (Array.isArray(obj)) {
    const keys: string[] = [`${prefix}[]=${obj.length}`];
    obj.forEach((item, idx) => {
      keys.push(...collectShapeKeys(item, `${prefix}[${idx}]`));
    });
    return keys;
  }
  if (obj && typeof obj === 'object') {
    const keys: string[] = [];
    for (const key of Object.keys(obj as Record<string, unknown>).sort()) {
      keys.push(...collectShapeKeys((obj as Record<string, unknown>)[key], prefix ? `${prefix}.${key}` : key));
    }
    return keys;
  }
  if (typeof obj === 'string' && obj.trim().length === 0) {
    throw new Error(`Empty translation string found at key: ${prefix}`);
  }
  return [prefix];
}

describe('ColorLab Printers — Phase 04 & 04.1 Public Storefront & Responsive Refinement', () => {
  it('preserves all 8 official printing category slugs aligned with MySQL seeders', () => {
    expect(CATEGORY_DIVISIONS).toHaveLength(8);
    expect(CATEGORY_DIVISIONS.map((c) => c.slug)).toEqual([
      'business-corporate-printing',
      'marketing-promotional-printing',
      'election-printing',
      'publication-printing',
      'packaging-printing',
      'customized-gifts',
      'outdoor-printing',
      'general-printing',
    ]);
  });

  it('maintains 100% English and Bengali translation key parity without empty strings', () => {
    const enKeys = collectShapeKeys(translations.en);
    const bnKeys = collectShapeKeys(translations.bn);
    expect(enKeys).toEqual(bnKeys);
  });

  it('enforces Phase 04.1 approved Hero copy and CTAs in both English and Bengali', () => {
    expect(translations.en.hero.title).toBe('Professional Printing. Exceptional Quality.');
    expect(translations.en.hero.description).toBe(
      'From business cards to custom packaging, discover professional printing solutions for your business, brand, and everyday needs.',
    );
    expect(translations.en.hero.primaryCta).toBe('Explore Products');
    expect(translations.en.hero.secondaryCta).toBe('Request a Quote');

    expect(translations.bn.hero.title).toBe('পেশাদার প্রিন্টিং। অনন্য মানের নিশ্চয়তা।');
    expect(translations.bn.hero.primaryCta).toBe('পণ্য দেখুন');
    expect(translations.bn.hero.secondaryCta).toBe('কোটেশন চান');
  });

  it('bundles unbranded optimized WebP photography assets for hero, pressroom, and all 8 divisions', () => {
    const imagesDir = path.resolve(process.cwd(), 'frontend/src/assets/images');
    const files = fs.readdirSync(imagesDir);
    const expectedWebpFiles = [
      'hero-commercial-printing.webp',
      'cat-business-corporate.webp',
      'cat-marketing-promotional.webp',
      'cat-election-printing.webp',
      'cat-publication-books.webp',
      'cat-packaging-boxes.webp',
      'cat-customized-gifts.webp',
      'cat-outdoor-printing.webp',
      'cat-general-printing.webp',
      'service-offset-press.webp',
    ];

    for (const file of expectedWebpFiles) {
      expect(files).toContain(file);
    }
    expect(files.some((file) => file.endsWith('.jpg'))).toBe(false);
    expect(STUDIO_MEDIA.heroCommercialPrinting).toContain('.webp');
    expect(STUDIO_MEDIA.serviceOffsetPress).toContain('.webp');
    for (const division of CATEGORY_DIVISIONS) {
      expect(division.photo).toContain('.webp');
    }
  });

  it('renders responsive mobile header controls, 44px touch targets, and documented temporary brand mark', () => {
    expect(BRAND_LOGO_STATUS.isTemporaryMark).toBe(true);
    expect(BRAND_LOGO_STATUS.configurableViaSettings).toBe(true);

    const enHtml = renderWithShell(React.createElement(HomePage), '/', 'en');
    expect(enHtml).toContain('data-brand-mark="temporary"');
    expect(enHtml).toContain('aria-controls="mobile-header-search"');
    expect(enHtml).toContain('Open product search');
    expect(enHtml).toContain('min-w-[44px] min-h-[44px]');
    expect(enHtml).toContain('hidden lg:block');
    expect(enHtml).toContain('Professional Printing. Exceptional Quality.');
    expect(enHtml).toContain('Explore Products');
    expect(enHtml).not.toContain('STUDIO PRINT CO.');

    const bnHtml = renderWithShell(React.createElement(HomePage), '/', 'bn');
    expect(bnHtml).toContain('পণ্য অনুসন্ধান খুলুন');
    expect(bnHtml).toContain('পেশাদার প্রিন্টিং। অনন্য মানের নিশ্চয়তা।');
  });

  it('provides valid static SEO files (robots.txt, sitemap.xml, favicon.svg)', () => {
    const robots = fs.readFileSync(path.resolve(process.cwd(), 'frontend/public/robots.txt'), 'utf8');
    const sitemap = fs.readFileSync(path.resolve(process.cwd(), 'frontend/public/sitemap.xml'), 'utf8');
    const faviconExists = fs.existsSync(path.resolve(process.cwd(), 'frontend/public/favicon.svg'));

    expect(robots).toContain('Disallow: /admin');
    expect(robots).toContain('Disallow: /customer');
    expect(robots).toContain('Sitemap: https://colorlabprinters.com/sitemap.xml');
    expect(sitemap).toContain('<loc>https://colorlabprinters.com/</loc>');
    expect(sitemap).toContain('<loc>https://colorlabprinters.com/products</loc>');
    expect(sitemap).toContain('<loc>https://colorlabprinters.com/request-quote</loc>');
    expect(faviconExists).toBe(true);
  });

  it('serves read-only public catalog APIs safely when database is unconfigured', async () => {
    const prevHost = env.DB_HOST;
    env.DB_HOST = '';
    try {
      const app = await createApp();

      const catsRes = await request(app).get('/api/v1/public/categories');
      expect(catsRes.status).toBe(200);
      expect(catsRes.body.success).toBe(true);
      expect(catsRes.body.data.catalogReady).toBe(false);
      expect(catsRes.body.data.items).toEqual([]);

      const prodsRes = await request(app).get('/api/v1/public/products?page=1&limit=12&lang=bn');
      expect(prodsRes.status).toBe(200);
      expect(prodsRes.body.success).toBe(true);
      expect(prodsRes.body.data.catalogReady).toBe(false);
      expect(prodsRes.body.data.items).toEqual([]);

      const detailRes = await request(app).get('/api/v1/public/products/business-card');
      expect(detailRes.status).toBe(200);
      expect(detailRes.body.success).toBe(true);
      expect(detailRes.body.data.catalogReady).toBe(false);
      expect(detailRes.body.data.product).toBeNull();
    } finally {
      env.DB_HOST = prevHost;
    }
  });

  it('rejects malformed public catalog query params and slugs with 400 VALIDATION_ERROR', async () => {
    const app = await createApp();

    const badSort = await request(app).get('/api/v1/public/products?sort=drop_table');
    expect(badSort.status).toBe(400);
    expect(badSort.body.error.code).toBe('VALIDATION_ERROR');

    const badLimit = await request(app).get('/api/v1/public/products?limit=500');
    expect(badLimit.status).toBe(400);
    expect(badLimit.body.error.code).toBe('VALIDATION_ERROR');

    const badSlug = await request(app).get('/api/v1/public/products/bad$slug!');
    expect(badSlug.status).toBe(400);
    expect(badSlug.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('renders HomePage and header/footer cleanly in both English and Bengali with verified business contact info', () => {
    const enHtml = renderWithShell(React.createElement(HomePage), '/', 'en');
    expect(enHtml).toContain('ColorLab Printers');
    expect(enHtml).toContain('Laksam Bypass, Cumilla, Bangladesh');
    expect(enHtml).toContain('01575820538');
    expect(enHtml).toContain('Business &amp; Corporate Printing');
    expect(enHtml).toContain('Packaging Printing');
    expect(enHtml).toContain('Sign In');
    expect(enHtml).toContain('Cart');

    const bnHtml = renderWithShell(React.createElement(HomePage), '/', 'bn');
    expect(bnHtml).toContain('কালারল্যাব প্রিন্টার্স');
    expect(bnHtml).toContain('লাকসাম বাইপাস, কুমিল্লা, বাংলাদেশ');
    expect(bnHtml).toContain('ব্যবসা ও কর্পোরেট প্রিন্টিং');
    expect(bnHtml).toContain('প্যাকেজিং প্রিন্টিং');
    expect(bnHtml).toContain('সাইন ইন');
  });

  it('renders all Phase 04 & 04.1 public routes without crashes or missing sections', () => {
    const pages: Array<[string, React.ReactElement, string]> = [
      ['/products', React.createElement(ProductsCataloguePage), 'Printing Products Catalog'],
      ['/categories', React.createElement(CategoriesPage), 'Shop by Printing Category'],
      [
        '/categories/packaging-printing',
        React.createElement(
          Routes,
          null,
          React.createElement(Route, {
            path: '/categories/:slug',
            element: React.createElement(CategoryDetailsPage),
          }),
        ),
        'Packaging Printing',
      ],
      [
        '/products/preview-specification',
        React.createElement(
          Routes,
          null,
          React.createElement(Route, {
            path: '/products/:slug',
            element: React.createElement(ProductDetailsPage),
          }),
        ),
        'aria-busy="true"',
      ],
      ['/services', React.createElement(ServicesPage, { mode: 'services' }), 'Commercial Printing Capabilities'],
      ['/custom-printing', React.createElement(ServicesPage, { mode: 'custom-printing' }), 'Custom Printing'],
      ['/how-it-works', React.createElement(ServicesPage, { mode: 'how-it-works' }), 'How Ordering Works'],
      ['/request-quote', React.createElement(RequestQuotePage), 'Request a Custom Print Quote'],
      ['/about', React.createElement(AboutPage), 'About ColorLab Printers'],
      ['/contact', React.createElement(ContactPage), '01575820538'],
      ['/faq', React.createElement(FaqPage), 'Frequently Asked Questions'],
      ['/help', React.createElement(HelpSupportPage), 'Help &amp; Customer Support'],
      ['/delivery-information', React.createElement(PolicyPage, { kind: 'delivery' }), 'Delivery Information'],
      [
        '/cancellation-refund-policy',
        React.createElement(PolicyPage, { kind: 'refund' }),
        'Cancellation &amp; Refund Policy',
      ],
      ['/artwork-guidelines', React.createElement(PolicyPage, { kind: 'artwork' }), 'Artwork &amp; Pre-Press Guidelines'],
      ['/privacy', React.createElement(PolicyPage, { kind: 'privacy' }), 'Privacy Policy'],
      ['/terms', React.createElement(PolicyPage, { kind: 'terms' }), 'Terms &amp; Conditions'],
      ['/does-not-exist', React.createElement(NotFoundPage), 'Page Not Found'],
    ];

    for (const [routePath, el, expectedText] of pages) {
      const html = renderWithShell(el, routePath, 'en');
      expect(html).toContain(expectedText);
    }
  });

  it('renders ErrorBoundary fallback state safely when derived state indicates an error', () => {
    const derived = ErrorBoundary.getDerivedStateFromError();
    expect(derived.hasError).toBe(true);
  });
});
