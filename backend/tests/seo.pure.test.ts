import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  analyzeSeoDocument,
  buildHreflangLinks,
  buildOrganizationJsonLd,
  buildProductJsonLd,
  buildRobotsTxt,
  buildSitemapIndexXml,
  buildUrlSetSitemapXml,
  detectRedirectCycleOrChain,
  isPrivatePath,
  parseLocalePath,
  renderSeoTemplate,
  resolveCanonicalUrl,
  serializeJsonLdSafe,
  validateGa4MeasurementId,
  validateRedirectEntry,
  validateRobotsCustomDirectives,
  validateSeoImportPayload,
  validateVerificationToken,
} from '../src/modules/seo/seo.pure.js';

describe('ColorLab Printers — Phase 16.1 Pure SEO Engine', () => {
  it('renders allowlisted templates cleanly and ignores unknown variables', () => {
    const rendered = renderSeoTemplate('{product_name} {separator} {unknown} {separator} {site_name}', {
      product_name: 'Business Cards',
      site_name: 'ColorLab Printers',
      separator: '|',
    });
    assert.equal(rendered, 'Business Cards | ColorLab Printers');
  });

  it('resolves canonical URLs stripping tracking params and preserving locale', () => {
    const url = resolveCanonicalUrl({
      origin: 'https://colorlabprinters.com/',
      path: '/bn/products/',
      queryString: 'utm_source=fb&fbclid=123&page=2&sort=new',
    });
    assert.equal(url, 'https://colorlabprinters.com/bn/products?page=2');

    const firstPage = resolveCanonicalUrl({
      origin: 'https://colorlabprinters.com',
      path: '/products',
      queryString: 'page=1&gclid=xyz',
    });
    assert.equal(firstPage, 'https://colorlabprinters.com/products');
  });

  it('builds reciprocal EN/BN/x-default hreflang links', () => {
    const links = buildHreflangLinks('https://colorlabprinters.com', '/services');
    assert.equal(links.length, 3);
    assert.deepEqual(links[0], { hreflang: 'en', href: 'https://colorlabprinters.com/services' });
    assert.deepEqual(links[1], { hreflang: 'bn', href: 'https://colorlabprinters.com/bn/services' });
    assert.deepEqual(links[2], { hreflang: 'x-default', href: 'https://colorlabprinters.com/services' });

    assert.deepEqual(parseLocalePath('/bn/products/cards'), {
      locale: 'bn',
      hasLocalePrefix: true,
      basePath: '/products/cards',
    });
    assert.equal(isPrivatePath('/admin/seo'), true);
    assert.equal(isPrivatePath('/bn/products'), false);
  });

  it('escapes script breakout payloads inside JSON-LD', () => {
    const json = serializeJsonLdSafe({ name: 'Test</script><script>alert(1)</script>' });
    assert.equal(json.includes('</script>'), false);
    assert.equal(json.includes('\\u003c/script\\u003e'), true);
  });

  it('omits fake Offer/price on quote-only products and omits fake coords/hours in Organization schema', () => {
    const org = buildOrganizationJsonLd({
      origin: 'https://colorlabprinters.com',
      siteNameEn: 'ColorLab Printers',
      phone: '01575820538',
      address: 'Laksam Bypass, Cumilla, Bangladesh',
      lat: '',
      lng: '',
      openingHours: '',
    });
    assert.equal(org.geo, undefined);
    assert.equal(org.openingHours, undefined);
    assert.equal(org.aggregateRating, undefined);
    assert.deepEqual(org['@type'], ['Organization', 'LocalBusiness']);

    const normalizedOrg = buildOrganizationJsonLd({
      origin: 'https://colorlabprinters.com',
      siteNameEn: 'ColorLab Printers',
      phone: '01575820538',
      address: 'Laksam Bypass, Cumilla, Bangladesh',
      category: 'PrintShop',
    });
    assert.deepEqual(normalizedOrg['@type'], ['Organization', 'LocalBusiness']);
    assert.equal(JSON.stringify(normalizedOrg).includes('PrintShop'), false);

    const quoteProd = buildProductJsonLd({
      origin: 'https://colorlabprinters.com',
      url: 'https://colorlabprinters.com/products/custom-box',
      name: 'Custom Packaging Box',
      description: 'Bespoke printed folding carton.',
      priceBdt: 0,
    });
    assert.equal(quoteProd.offers, undefined);

    const pricedProd = buildProductJsonLd({
      origin: 'https://colorlabprinters.com',
      url: 'https://colorlabprinters.com/products/cards',
      name: 'Business Cards',
      description: '350 GSM matte laminated business cards.',
      priceBdt: '450.00',
    });
    assert.equal((pricedProd.offers as Record<string, unknown>).priceCurrency, 'BDT');
    assert.equal((pricedProd.offers as Record<string, unknown>).price, '450.00');
  });

  it('scores EN and Bengali documents using Unicode-aware checks', () => {
    const bnResult = analyzeSeoDocument({
      locale: 'bn',
      path: '/bn/services',
      title: 'কুমিল্লায় বাণিজ্যিক প্রিন্টিং সেবা | কালারল্যাব প্রিন্টার্স',
      metaDescription:
        'কুমিল্লার লাকসাম বাইপাসে অবস্থিত কালারল্যাব প্রিন্টার্স অফসেট, ডিজিটাল, ওয়াইড-ফরম্যাট, প্যাকেজিং ও কাস্টম প্রিন্টিং সেবা প্রদান করে।',
      focusKeyword: 'প্রিন্টিং সেবা',
      canonicalUrl: 'https://colorlabprinters.com/bn/services',
      robotsIndex: 'index',
      heading: 'বাণিজ্যিক প্রিন্টিং সেবা',
      bodyText:
        'অফসেট ও ডিজিটাল প্রিন্টিং, প্যাকেজিং বক্স, বই বাইন্ডিং, ব্রোশিওর, ফ্লায়ার, ব্যানার এবং দ্রুত ডেলিভারি সুবিধা কুমিল্লা এবং সমগ্র বাংলাদেশে পাওয়া যায়।',
      imageUrl: '/images/press.jpg',
      imageAlt: 'কালারল্যাব প্রিন্টিং প্রেস',
      hasSchema: true,
      hasHreflang: true,
    });
    assert.ok(bnResult.overallScore >= 85);
    assert.ok(bnResult.wordCount >= 18);
  });

  it('builds valid XML sitemaps and excludes private URLs', () => {
    const indexXml = buildSitemapIndexXml([{ loc: 'https://colorlabprinters.com/sitemap-pages.xml' }]);
    assert.ok(indexXml.includes('<sitemapindex'));
    const urlXml = buildUrlSetSitemapXml([
      { loc: 'https://colorlabprinters.com/' },
      { loc: 'https://colorlabprinters.com/admin/seo' },
      { loc: 'https://colorlabprinters.com/cart' },
    ]);
    assert.ok(urlXml.includes('<loc>https://colorlabprinters.com/</loc>'));
    assert.equal(urlXml.includes('/admin'), false);
    assert.equal(urlXml.includes('/cart'), false);
  });

  it('validates robots.txt directives and flags global Disallow: / blocks', () => {
    const robots = buildRobotsTxt({ origin: 'https://colorlabprinters.com', sitemapEnabled: true });
    assert.ok(robots.includes('Disallow: /admin'));
    assert.ok(robots.includes('Sitemap: https://colorlabprinters.com/sitemap.xml'));

    const danger = validateRobotsCustomDirectives('User-agent: *\nDisallow: /');
    assert.equal(danger.blocksAllCrawling, true);
  });

  it('blocks open redirects, protected paths, and redirect loops', () => {
    assert.equal(
      validateRedirectEntry({ sourcePath: '/old', destinationPath: 'https://evil.example', statusCode: 301 }).valid,
      false,
    );
    assert.equal(
      validateRedirectEntry({ sourcePath: '/api/v1/health', destinationPath: '/', statusCode: 301 }).valid,
      false,
    );
    assert.equal(
      validateRedirectEntry({ sourcePath: '/old', destinationPath: '/new', statusCode: 301 }).valid,
      true,
    );

    const loop = detectRedirectCycleOrChain(
      [{ sourcePath: '/b', destinationPath: '/a', isActive: true }],
      { sourcePath: '/a', destinationPath: '/b' },
    );
    assert.equal(loop.hasCycle, true);

    const chain = detectRedirectCycleOrChain(
      [{ sourcePath: '/b', destinationPath: '/c', isActive: true }],
      { sourcePath: '/a', destinationPath: '/b' },
    );
    assert.equal(chain.hasCycle, false);
    assert.ok(chain.chainWarning);
  });

  it('validates webmaster tokens, GA4 IDs, and import payloads safely', () => {
    assert.equal(validateVerificationToken('<script>alert(1)</script>').valid, false);
    assert.equal(validateVerificationToken('abcDEF123_456-xyz').valid, true);
    assert.equal(validateGa4MeasurementId('G-1234ABCD').valid, true);
    assert.equal(validateGa4MeasurementId('javascript:alert(1)').valid, false);

    const imp = validateSeoImportPayload({
      metadata: [{ entityType: 'page', entityKey: 'about', locale: 'en', seoTitle: 'About Us' }],
      redirects: [{ sourcePath: '/old', destinationPath: 'https://evil.com', statusCode: 301 }],
    });
    assert.equal(imp.validRows.length, 1);
    assert.equal(imp.errors.length, 1);
  });
});
