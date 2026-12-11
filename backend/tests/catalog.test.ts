import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import {
  computeVariantCombinationHash,
  evaluateProductOptionStates,
  evaluatePublishReadiness,
  validateProductConfiguration,
} from '../src/modules/catalog/catalog.rules.js';
import type {
  AdminProductDetail,
  ProductOptionDetail,
  ProductOptionRuleDetail,
} from '../src/modules/catalog/catalog.types.js';
import { createProductSchema, normalizeProductSlug } from '../src/modules/catalog/catalog.validator.js';
import {
  assertNoCategoryCycle,
  buildCategoryTree,
  categoriesRepository,
} from '../src/modules/categories/categories.repository.js';
import { normalizeSlug } from '../src/modules/categories/categories.validator.js';
import {
  resolveSafeMediaFilePath,
  sanitizeMediaFilename,
  sanitizeMediaScope,
  validateImageBuffer,
} from '../src/modules/media/media.validator.js';
import { evaluateClientOptionStates } from '../../frontend/src/utils/productRules.js';
import { env } from '../src/config/env.js';
import { authRepository } from '../src/modules/auth/auth.repository.js';

function createMinimalPngBuffer(width = 64, height = 64): Buffer {
  const buf = Buffer.alloc(24);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf, 0);
  buf.writeUInt32BE(13, 8);
  buf.write('IHDR', 12, 'ascii');
  buf.writeUInt32BE(width, 16);
  buf.writeUInt32BE(height, 20);
  return buf;
}

function createMinimalJpegBuffer(width = 120, height = 80): Buffer {
  // SOI + SOF0 segment (length 11: 2 len + 1 precision + 2 height + 2 width + 4 tail) + EOI
  const buf = Buffer.alloc(17);
  buf[0] = 0xff;
  buf[1] = 0xd8;
  buf[2] = 0xff;
  buf[3] = 0xc0;
  buf.writeUInt16BE(11, 4);
  buf[6] = 8; // 8-bit precision
  buf.writeUInt16BE(height, 7);
  buf.writeUInt16BE(width, 9);
  buf[11] = 3; // RGB/YCbCr components
  buf[15] = 0xff;
  buf[16] = 0xd9;
  return buf;
}

function createMinimalWebpVp8xBuffer(width = 240, height = 160): Buffer {
  const buf = Buffer.alloc(30);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(22, 4);
  buf.write('WEBP', 8, 'ascii');
  buf.write('VP8X', 12, 'ascii');
  buf.writeUInt32LE(10, 16);
  const wMinus1 = width - 1;
  const hMinus1 = height - 1;
  buf[24] = wMinus1 & 0xff;
  buf[25] = (wMinus1 >> 8) & 0xff;
  buf[26] = (wMinus1 >> 16) & 0xff;
  buf[27] = hMinus1 & 0xff;
  buf[28] = (hMinus1 >> 8) & 0xff;
  buf[29] = (hMinus1 >> 16) & 0xff;
  return buf;
}

function makeSampleOptions(): ProductOptionDetail[] {
  return [
    {
      id: 1,
      optionCode: 'paper_stock',
      nameEn: 'Paper Stock',
      nameBn: 'কাগজের ধরন',
      inputType: 'select',
      isRequired: true,
      isActive: true,
      isCustomerVisible: true,
      isInternalOnly: false,
      defaultValue: 'art_card_350',
      minValue: null,
      maxValue: null,
      helpTextEn: null,
      helpTextBn: null,
      validationRules: null,
      sortOrder: 1,
      values: [
        {
          id: 11,
          valueCode: 'art_card_350',
          labelEn: '350 GSM Art Card',
          labelBn: '৩৫০ জিএসএম আর্ট কার্ড',
          isDefault: true,
          isActive: true,
          sortOrder: 1,
          pricingFactorCode: null,
          paperTypeId: null,
          finishingOptionId: null,
          metadata: null,
        },
        {
          id: 12,
          valueCode: 'ivory_300',
          labelEn: '300 GSM Ivory',
          labelBn: '৩০০ জিএসএম আইভরি',
          isDefault: false,
          isActive: true,
          sortOrder: 2,
          pricingFactorCode: null,
          paperTypeId: null,
          finishingOptionId: null,
          metadata: null,
        },
      ],
    },
    {
      id: 2,
      optionCode: 'lamination',
      nameEn: 'Lamination',
      nameBn: 'ল্যামিনেশন',
      inputType: 'radio',
      isRequired: false,
      isActive: true,
      isCustomerVisible: true,
      isInternalOnly: false,
      defaultValue: 'matte',
      minValue: null,
      maxValue: null,
      helpTextEn: null,
      helpTextBn: null,
      validationRules: null,
      sortOrder: 2,
      values: [
        {
          id: 21,
          valueCode: 'none',
          labelEn: 'No Lamination',
          labelBn: 'ল্যামিনেশন ছাড়া',
          isDefault: false,
          isActive: true,
          sortOrder: 1,
          pricingFactorCode: null,
          paperTypeId: null,
          finishingOptionId: null,
          metadata: null,
        },
        {
          id: 22,
          valueCode: 'matte',
          labelEn: 'Matte Lamination',
          labelBn: 'ম্যাট ল্যামিনেশন',
          isDefault: true,
          isActive: true,
          sortOrder: 2,
          pricingFactorCode: null,
          paperTypeId: null,
          finishingOptionId: null,
          metadata: null,
        },
        {
          id: 23,
          valueCode: 'gloss',
          labelEn: 'Gloss Lamination',
          labelBn: 'গ্লসি ল্যামিনেশন',
          isDefault: false,
          isActive: true,
          sortOrder: 3,
          pricingFactorCode: null,
          paperTypeId: null,
          finishingOptionId: null,
          metadata: null,
        },
      ],
    },
    {
      id: 3,
      optionCode: 'spot_uv_notes',
      nameEn: 'Spot UV Notes',
      nameBn: 'স্পট ইউভি নির্দেশনা',
      inputType: 'text',
      isRequired: false,
      isActive: true,
      isCustomerVisible: true,
      isInternalOnly: false,
      defaultValue: null,
      minValue: null,
      maxValue: null,
      helpTextEn: null,
      helpTextBn: null,
      validationRules: null,
      sortOrder: 3,
      values: [],
    },
    {
      id: 4,
      optionCode: 'foil_plate_code',
      nameEn: 'Internal Foil Plate Code',
      nameBn: 'অভ্যন্তরীণ ফয়েল কোড',
      inputType: 'text',
      isRequired: true,
      isActive: true,
      isCustomerVisible: false,
      isInternalOnly: true,
      defaultValue: null,
      minValue: null,
      maxValue: null,
      helpTextEn: null,
      helpTextBn: null,
      validationRules: null,
      sortOrder: 4,
      values: [],
    },
  ];
}

function makeSampleRules(): ProductOptionRuleDetail[] {
  return [
    {
      id: 1,
      sourceOptionCode: 'paper_stock',
      operator: 'equals',
      triggerValues: ['ivory_300'],
      targetOptionCode: 'lamination',
      ruleAction: 'restrict_values',
      allowedValues: ['none'],
      errorMessageEn: null,
      errorMessageBn: null,
      isActive: true,
      sortOrder: 1,
    },
    {
      id: 2,
      sourceOptionCode: 'lamination',
      operator: 'equals',
      triggerValues: ['matte'],
      targetOptionCode: 'spot_uv_notes',
      ruleAction: 'show',
      allowedValues: null,
      errorMessageEn: null,
      errorMessageBn: null,
      isActive: true,
      sortOrder: 2,
    },
    {
      id: 3,
      sourceOptionCode: 'lamination',
      operator: 'equals',
      triggerValues: ['matte'],
      targetOptionCode: 'spot_uv_notes',
      ruleAction: 'require',
      allowedValues: null,
      errorMessageEn: null,
      errorMessageBn: null,
      isActive: true,
      sortOrder: 3,
    },
  ];
}

describe('ColorLab Printers — Phase 05 Product & Category Management', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('normalizes slugs deterministically, validates SKU format, and builds category trees without orphans', () => {
    expect(normalizeSlug(' Business & Corporate Cards 2026! ')).toBe('business-corporate-cards-2026');
    expect(normalizeProductSlug('Spot UV / Business Card')).toBe('spot-uv-business-card');
    expect(
      createProductSchema.safeParse({
        categoryId: 1,
        sku: 'BAD SKU WITH SPACES!',
        nameEn: 'Test Card',
        nameBn: 'টেস্ট কার্ড',
      }).success,
    ).toBe(false);
    expect(
      createProductSchema.safeParse({
        categoryId: 1,
        sku: 'CLP-BC-350_UV',
        nameEn: 'Test Card',
        nameBn: 'টেস্ট কার্ড',
      }).success,
    ).toBe(true);

    const now = '2026-01-01T00:00:00.000Z';
    const flat = [
      {
        id: 1,
        parentId: null,
        parentSlug: null,
        parentNameEn: null,
        parentNameBn: null,
        slug: 'business-corporate-printing',
        nameEn: 'Business & Corporate',
        nameBn: 'ব্যবসা',
        descriptionEn: null,
        descriptionBn: null,
        imagePath: null,
        iconName: null,
        sortOrder: 1,
        isFeatured: true,
        showInNav: true,
        showInHome: true,
        isActive: true,
        seoTitle: null,
        seoDescription: null,
        productCount: 0,
        activeProductCount: 0,
        childCount: 1,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      },
      {
        id: 2,
        parentId: 1,
        parentSlug: 'business-corporate-printing',
        parentNameEn: 'Business & Corporate',
        parentNameBn: 'ব্যবসা',
        slug: 'visiting-cards',
        nameEn: 'Visiting Cards',
        nameBn: 'ভিজিটিং কার্ড',
        descriptionEn: null,
        descriptionBn: null,
        imagePath: null,
        iconName: null,
        sortOrder: 1,
        isFeatured: false,
        showInNav: true,
        showInHome: false,
        isActive: true,
        seoTitle: null,
        seoDescription: null,
        productCount: 0,
        activeProductCount: 0,
        childCount: 0,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      },
    ];

    const tree = buildCategoryTree(flat);
    expect(tree).toHaveLength(1);
    expect(tree[0].children).toHaveLength(1);
    expect(tree[0].children[0].slug).toBe('visiting-cards');
  });

  it('prevents self-parent and descendant circular category assignments', () => {
    const lookup = new Map<number, { parentId: number | null; deletedAt: string | null }>([
      [1, { parentId: null, deletedAt: null }],
      [2, { parentId: 1, deletedAt: null }],
      [3, { parentId: 2, deletedAt: null }],
      [4, { parentId: null, deletedAt: '2026-01-01T00:00:00.000Z' }],
    ]);

    expect(() => assertNoCategoryCycle(2, 2, lookup)).toThrow(/own parent/i);
    expect(() => assertNoCategoryCycle(1, 3, lookup)).toThrow(/Circular category hierarchy/i);
    expect(() => assertNoCategoryCycle(2, 4, lookup)).toThrow(/archived/i);
    expect(() => assertNoCategoryCycle(3, 1, lookup)).not.toThrow();
  });

  it('evaluates publish readiness cleanly before a product goes live', () => {
    const baseProduct: AdminProductDetail = {
      id: 10,
      categoryId: 1,
      categorySlug: 'business-corporate-printing',
      categoryNameEn: 'Business Printing',
      categoryNameBn: 'ব্যবসা প্রিন্টিং',
      categoryIsActive: true,
      subcategoryId: null,
      subcategorySlug: null,
      subcategoryNameEn: null,
      subcategoryNameBn: null,
      sku: 'CLP-BC-01',
      slug: 'standard-business-card',
      productType: 'standard_print',
      tags: ['cards'],
      pricingMode: 'calculated',
      basePrice: null,
      taxRateId: null,
      isDiscountEligible: true,
      minimumQuantity: 100,
      maximumQuantity: 5000,
      quantityIncrement: 50,
      unitId: null,
      allowCustomQuantity: true,
      supportsSingleSide: true,
      supportsDoubleSide: true,
      requiresArtwork: true,
      designServiceAvailable: true,
      isUrgentEligible: false,
      estimatedProductionHours: 24,
      estimatedDeliveryTextEn: '2-3 business days',
      estimatedDeliveryTextBn: '২-৩ কর্মদিবস',
      defaultMachineId: null,
      productionWorkflowCode: null,
      materialSpecNotes: null,
      artworkSpecNotes: null,
      productionNotes: 'Internal press speed note',
      internalAdminNotes: 'Internal margin note',
      isFeatured: false,
      displayOrder: 1,
      status: 'draft',
      seoTitle: null,
      seoDescription: null,
      seoKeywords: null,
      canonicalUrl: null,
      socialImagePath: null,
      isSearchVisible: true,
      version: 1,
      publishedAt: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      deletedAt: null,
      nameEn: 'Standard Business Card',
      shortDescriptionEn: 'Crisp CMYK offset business cards',
      descriptionEn: '',
      printingGuidelinesEn: '',
      nameBn: 'স্ট্যান্ডার্ড ভিজিটিং কার্ড',
      shortDescriptionBn: 'উন্নত মানের অফসেট কার্ড',
      descriptionBn: '',
      printingGuidelinesBn: '',
      images: [],
      specifications: [],
      options: makeSampleOptions(),
      optionRules: [],
      variants: [],
      materialLinks: [],
      quantityPresets: [],
    };

    expect(evaluatePublishReadiness(baseProduct)).toEqual({ ready: true, issues: [] });

    const broken: AdminProductDetail = {
      ...baseProduct,
      categoryIsActive: false,
      supportsSingleSide: false,
      supportsDoubleSide: false,
      maximumQuantity: 50,
      options: [
        {
          ...baseProduct.options[0],
          values: [],
        },
      ],
    };
    const badCheck = evaluatePublishReadiness(broken);
    expect(badCheck.ready).toBe(false);
    expect(badCheck.issues.length).toBeGreaterThanOrEqual(4);
  });

  it('evaluates non-JS conditional option rules and validates storefront configurations consistently on server & client', () => {
    const options = makeSampleOptions();
    const rules = makeSampleRules();

    // Case 1: Art card + matte lamination -> spot_uv_notes becomes visible and required
    const validation1 = validateProductConfiguration(
      {
        minimumQuantity: 100,
        maximumQuantity: 5000,
        quantityIncrement: 100,
        allowCustomQuantity: true,
        quantityPresets: [],
        options,
        optionRules: rules,
      },
      {
        quantity: 200,
        selections: {
          paper_stock: 'art_card_350',
          lamination: 'matte',
          spot_uv_notes: '',
        },
      },
    );
    expect(validation1.valid).toBe(false);
    expect(validation1.errors.some((e) => e.field === 'spot_uv_notes' && e.code === 'REQUIRED_OPTION_MISSING')).toBe(true);
    expect(validation1.optionStates.foil_plate_code.visible).toBe(false);

    // Case 2: Ivory card restricts lamination to ['none'] so choosing 'gloss' is rejected
    const validation2 = validateProductConfiguration(
      {
        minimumQuantity: 100,
        maximumQuantity: 5000,
        quantityIncrement: 100,
        allowCustomQuantity: true,
        quantityPresets: [],
        options,
        optionRules: rules,
      },
      {
        quantity: 250, // Invalid increment (100, 200, 300...)
        selections: {
          paper_stock: 'ivory_300',
          lamination: 'gloss',
        },
      },
    );
    expect(validation2.valid).toBe(false);
    expect(validation2.errors.some((e) => e.field === 'quantity' && e.code === 'INVALID_QUANTITY_INCREMENT')).toBe(true);
    expect(validation2.errors.some((e) => e.field === 'lamination' && e.code === 'OPTION_VALUE_RESTRICTED_BY_RULE')).toBe(true);

    // Case 3: Valid selection with required Spot UV note succeeds & produces normalized bilingual spec summary
    const validation3 = validateProductConfiguration(
      {
        minimumQuantity: 100,
        maximumQuantity: 5000,
        quantityIncrement: 100,
        allowCustomQuantity: true,
        quantityPresets: [],
        options,
        optionRules: rules,
      },
      {
        quantity: 500,
        selections: {
          paper_stock: 'art_card_350',
          lamination: 'matte',
          spot_uv_notes: 'Logo + Company Name',
        },
      },
    );
    expect(validation3.valid).toBe(true);
    expect(validation3.pricingStatus).toBe('pending_phase_06');
    expect(validation3.normalizedSpecSummary).toHaveLength(3);

    // Client utility mirrors the exact visibility & restriction evaluation
    const clientStates = evaluateClientOptionStates(
      options
        .filter((o) => o.isCustomerVisible && !o.isInternalOnly)
        .map((o) => ({
          id: String(o.id),
          code: o.optionCode,
          nameEn: o.nameEn,
          nameBn: o.nameBn,
          inputType: o.inputType,
          isRequired: o.isRequired,
          defaultValue: o.defaultValue,
          minValue: o.minValue,
          maxValue: o.maxValue,
          helpTextEn: o.helpTextEn,
          helpTextBn: o.helpTextBn,
          values: o.values.map((v) => ({
            id: String(v.id),
            code: v.valueCode,
            labelEn: v.labelEn,
            labelBn: v.labelBn,
            isDefault: v.isDefault,
          })),
        })),
      rules,
      { paper_stock: 'ivory_300', lamination: 'none' },
    );
    expect(clientStates.lamination.allowedValueCodes).toEqual(['none']);
    expect(clientStates.spot_uv_notes.visible).toBe(false);
  });

  it('computes order-independent SHA-256 variant combination hashes', () => {
    const h1 = computeVariantCombinationHash({ Size: 'A4', Paper: 'Art Paper 120', Side: 'Double' });
    const h2 = computeVariantCombinationHash({ side: 'double', size: 'a4', paper: ' art paper 120 ' });
    const h3 = computeVariantCombinationHash({ size: 'a5', paper: 'art paper 120', side: 'double' });
    expect(h1).toMatch(/^[a-f0-9]{64}$/);
    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
  });

  it('validates genuine PNG/JPEG/WebP image headers and rejects disguised scripts, polyglots, and path traversal', () => {
    const png = validateImageBuffer(createMinimalPngBuffer(120, 90));
    expect(png.mimeType).toBe('image/png');
    expect(png.width).toBe(120);
    expect(png.height).toBe(90);

    const jpg = validateImageBuffer(createMinimalJpegBuffer(320, 240));
    expect(jpg.mimeType).toBe('image/jpeg');
    expect(jpg.width).toBe(320);
    expect(jpg.height).toBe(240);

    const webp = validateImageBuffer(createMinimalWebpVp8xBuffer(400, 300));
    expect(webp.mimeType).toBe('image/webp');
    expect(webp.width).toBe(400);
    expect(webp.height).toBe(300);

    // Reject disguised PHP, SVG, HTML, oversized dimensions, empty buffers
    expect(() => validateImageBuffer(Buffer.from('<?php system($_GET["c"]); ?>'))).toThrow(
      /not a permitted raster image format/i,
    );
    expect(() =>
      validateImageBuffer(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')),
    ).toThrow(/not a permitted raster image format/i);
    expect(() => validateImageBuffer(Buffer.from('not-an-image-at-all'))).toThrow(/Invalid or corrupted image/i);
    expect(() => validateImageBuffer(createMinimalPngBuffer(4, 4))).toThrow(/dimensions/i);
    expect(() => validateImageBuffer(Buffer.alloc(0))).toThrow(/empty/i);

    // Path safety checks
    expect(sanitizeMediaScope('products')).toBe('products');
    expect(() => sanitizeMediaScope('../private')).toThrow(/Invalid media storage scope/i);
    expect(() => sanitizeMediaFilename('../../.env')).toThrow(/Invalid media filename/i);
    expect(() => sanitizeMediaFilename('shell.php')).toThrow(/Invalid media filename/i);

    const uuidName = '550e8400-e29b-41d4-a716-446655440000.webp';
    const resolved = resolveSafeMediaFilePath('products', uuidName);
    expect(resolved.publicUrl).toBe(`/api/v1/media/public/products/${uuidName}`);
    expect(resolved.mimeType).toBe('image/webp');
    expect(() => resolveSafeMediaFilePath('products', `../${uuidName}`)).toThrow(/Invalid media filename/i);
  });

  it('enforces RBAC & CSRF on admin catalog/category/media routes and rejects malformed public media/config requests', async () => {
    const app = await createApp();

    // Unauthenticated admin endpoints fail with 401
    expect((await request(app).get('/api/v1/admin/products')).status).toBe(401);
    expect((await request(app).get('/api/v1/admin/categories')).status).toBe(401);
    expect((await request(app).get('/api/v1/admin/catalog/references')).status).toBe(401);
    expect((await request(app).get('/api/v1/admin/media/orphans')).status).toBe(401);

    // Unauthenticated state-changing admin request fails with 401 UNAUTHENTICATED
    const unauthPost = await request(app).post('/api/v1/admin/categories').send({ nameEn: 'Test' });
    expect(unauthPost.status).toBe(401);

    const sid = 'test-cust-session-token-0123456789abcdef';
    const prevHost = env.DB_HOST;
    const prevName = env.DB_NAME;
    const prevUser = env.DB_USER;
    env.DB_HOST = '127.0.0.1';
    env.DB_NAME = 'colorlab_test';
    env.DB_USER = 'tester';

    try {
      vi.spyOn(authRepository, 'findSessionWithUser').mockResolvedValue({
        reason: null,
        row: {
          session_id: sid,
          user_id: 99,
          last_activity_at: new Date().toISOString(),
          last_reauth_at: null,
          uuid: 'u-99',
          full_name: 'Customer Account',
          email: 'customer@example.com',
          phone: null,
          status: 'active',
          preferred_language: 'en',
          avatar_path: null,
          email_verified_at: '2026-01-01T00:00:00Z',
          last_login_at: null,
          deleted_at: null,
        } as never,
      });
      vi.spyOn(authRepository, 'getUserRolesAndPermissions').mockResolvedValue({
        roles: ['customer'],
        permissions: ['products.view', 'categories.view', 'orders.view_own'],
      });
      vi.spyOn(authRepository, 'touchSessionActivity').mockResolvedValue(undefined);

      // Authenticated customer without CSRF token gets 403 CSRF_TOKEN_INVALID
      const missingCsrf = await request(app)
        .post('/api/v1/admin/categories')
        .set('Cookie', `cl_sid=${sid}`)
        .send({ nameEn: 'Test' });
      expect(missingCsrf.status).toBe(403);
      expect(missingCsrf.body.error.code).toBe('CSRF_TOKEN_INVALID');

      const csrfRes = await request(app).get('/api/v1/auth/csrf-token');
      const csrf = csrfRes.body.data.csrfToken as string;
      const setCookies = (csrfRes.headers['set-cookie'] as string[] | undefined) ?? [];
      const csrfCookiePair = setCookies
        .map((c) => c.split(';')[0])
        .find((pair) => pair.startsWith('colorlab_csrf=') || pair.includes('csrf'));
      const combinedCookie = csrfCookiePair ? `${csrfCookiePair}; cl_sid=${sid}` : `cl_sid=${sid}`;

      const createDeny = await request(app)
        .post('/api/v1/admin/products')
        .set('Cookie', combinedCookie)
        .set('X-CSRF-Token', csrf)
        .send({ nameEn: 'Blocked Product' });
      expect(createDeny.status).toBe(403);
      expect(createDeny.body.error.code).toBe('FORBIDDEN');

      const mediaOrphanDeny = await request(app)
        .get('/api/v1/admin/media/orphans')
        .set('Cookie', `cl_sid=${sid}`);
      expect(mediaOrphanDeny.status).toBe(403);

      // Category view allowed for customer with categories.view permission
      const listMock = vi.spyOn(categoriesRepository, 'listCategories').mockResolvedValue({
        items: [],
        tree: [],
      });
      const allowedCatView = await request(app)
        .get('/api/v1/admin/categories')
        .set('Cookie', `cl_sid=${sid}`);
      expect(allowedCatView.status).toBe(200);
      expect(listMock).toHaveBeenCalledTimes(1);
    } finally {
      env.DB_HOST = prevHost;
      env.DB_NAME = prevName;
      env.DB_USER = prevUser;
    }

    // Public media route rejects invalid scope/filename safely without touching filesystem
    const badMediaScope = await request(app).get('/api/v1/media/public/private/anything.webp');
    expect(badMediaScope.status).toBe(400);
    const badMediaName = await request(app).get('/api/v1/media/public/products/invalid.txt');
    expect(badMediaName.status).toBe(400);

    // Public configuration endpoint rejects malformed body or non-existent slug gracefully
    const badConfigSlug = await request(app)
      .post('/api/v1/public/products/bad$slug/validate-configuration')
      .send({ quantity: 100, selections: {} });
    expect(badConfigSlug.status).toBe(400);

    const badConfigQty = await request(app)
      .post('/api/v1/public/products/business-cards/validate-configuration')
      .send({ quantity: 0, selections: {} });
    expect(badConfigQty.status).toBe(400);
  });
});
