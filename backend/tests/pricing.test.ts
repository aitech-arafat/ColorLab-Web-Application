import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import * as database from '../src/config/database.js';
import { env } from '../src/config/env.js';
import { authRepository } from '../src/modules/auth/auth.repository.js';
import type { RoleSlug } from '../src/modules/auth/auth.types.js';
import type { PricingEngineDataset } from '../src/modules/pricing/pricing.engine.js';
import { pricingRepository } from '../src/modules/pricing/pricing.repository.js';

function makeTestDataset(): PricingEngineDataset {
  return {
    rules: [
      {
        id: 10,
        productId: 101,
        categoryId: 1,
        ruleName: 'Offset Card Test Rule',
        description: null,
        formulaType: 'sheet_offset',
        pricingMethod: 'paper_consumption',
        defaultMachineId: 1,
        minimumOrderQuantity: 100,
        minimumOrderCharge: 400,
        baseSetupCost: 150,
        designCostDefault: 200,
        packagingCostDefault: 50,
        wastagePercent: 5,
        sellingStrategy: 'markup_percent',
        profitMarginPercent: 30,
        fixedProfitAmount: 0,
        minimumSellingPrice: null,
        belowCostProtection: true,
        urgentSurchargePercent: 20,
        roundingMode: 'nearest_1',
        taxRateId: 1,
        isTaxExempt: false,
        impositionConfig: {
          bleedMm: 3,
          gutterXMm: 2,
          gutterYMm: 2,
          gripperMm: 10,
          allowRotation: true,
          wasteSetupSheets: 5,
        },
        conditions: [],
        componentsConfig: {
          includePaperCost: true,
          includePrintingCost: true,
        },
        priority: 10,
        activeVersionNumber: 1,
        versionStatus: 'published',
        effectiveFrom: null,
        effectiveTo: null,
        isActive: true,
        tiers: [],
      },
    ],
    tiers: [],
    paperRates: [
      {
        id: 21,
        paperTypeId: 2,
        paperCode: 'art_card',
        paperNameEn: 'Art Card',
        paperNameBn: 'আর্ট কার্ড',
        gsm: 300,
        sheetWidthInch: 23,
        sheetHeightInch: 36,
        sheetUnit: 'inch',
        purchaseUnit: 'ream',
        sheetsPerReam: 500,
        conversionFactor: 1,
        purchaseRate: 6000,
        costPerSheet: 12,
        wastagePercent: 4,
        supplierId: null,
        isActive: true,
        effectiveFrom: '2026-01-01T00:00:00.000Z',
        effectiveTo: null,
        notes: 'Confidential Supplier Rate Note',
      },
    ],
    machines: [
      {
        id: 1,
        machineCode: 'OFFSET-4C',
        name: '4-Color Offset Press',
        machineType: 'offset',
        printingTechnology: 'offset',
        minWidthInch: 8,
        minHeightInch: 10,
        maxWidthInch: 28,
        maxHeightInch: 40,
        supportedMaterials: ['art_card'],
        minGsm: 60,
        maxGsm: 400,
        supportedColors: ['full_color_cmyk'],
        supportedSides: ['single_side', 'double_side'],
        plateSetupCost: 100,
        minimumRunCharge: 0,
        hourlyRate: 0,
        capacityPerHour: 8000,
        wastagePercent: 3,
        isActive: true,
        notes: null,
      },
    ],
    printingRates: [
      {
        id: 31,
        machineId: 1,
        printingTechnology: 'offset',
        colorMode: 'full_color_cmyk',
        sideMode: 'double_side',
        rateBasis: 'per_impression',
        materialType: null,
        paperTypeId: null,
        minGsm: null,
        maxGsm: null,
        minQuantity: 1,
        maxQuantity: null,
        categoryId: null,
        productId: null,
        ratePerImpression: 2,
        rateAmount: 2,
        minimumImpressionCharge: 200,
        laborCostPerBatch: 100,
        setupCharge: 0,
        isActive: true,
        effectiveFrom: '2026-01-01T00:00:00.000Z',
        effectiveTo: null,
        priority: 10,
        notes: null,
      },
    ],
    finishingOptions: [
      {
        id: 5,
        code: 'matte_lamination',
        category: 'lamination',
        nameEn: 'Matte Lamination',
        nameBn: 'ম্যাট ল্যামিনেশন',
        isActive: true,
      },
    ],
    finishingRates: [],
    additionalCosts: [],
    discounts: [],
    taxRates: [
      {
        id: 1,
        code: 'VAT-5',
        nameEn: 'VAT 5%',
        nameBn: 'ভ্যাট ৫%',
        ratePercent: 5,
        isInclusive: false,
        isActive: true,
        effectiveFrom: null,
        effectiveTo: null,
        calculationOrder: 10,
      },
    ],
  };
}

function mockAuthenticatedSession(roles: RoleSlug[], permissions: string[], sid = 'pricing-test-sid-0123456789abcdef') {
  vi.spyOn(authRepository, 'findSessionWithUser').mockResolvedValue({
    reason: null,
    row: {
      session_id: sid,
      user_id: 1,
      last_activity_at: new Date().toISOString(),
      last_reauth_at: null,
      uuid: '00000000-0000-0000-0000-000000000001',
      full_name: 'ColorLab Admin',
      email: 'staff@colorlab.local',
      phone: '01575820538',
      status: 'active',
      preferred_language: 'en',
      avatar_path: null,
      email_verified_at: '2026-01-01T00:00:00Z',
      last_login_at: null,
      deleted_at: null,
    } as never,
  });
  vi.spyOn(authRepository, 'getUserRolesAndPermissions').mockResolvedValue({
    roles,
    permissions,
  });
  vi.spyOn(authRepository, 'touchSessionActivity').mockResolvedValue(undefined);
  return sid;
}

describe('ColorLab Printers — Phase 06 Dynamic Pricing API, RBAC & Security', () => {
  const prevHost = env.DB_HOST;
  const prevName = env.DB_NAME;
  const prevUser = env.DB_USER;

  beforeEach(() => {
    vi.restoreAllMocks();
    env.DB_HOST = '127.0.0.1';
    env.DB_NAME = 'colorlab_test';
    env.DB_USER = 'tester';
  });

  afterEach(() => {
    env.DB_HOST = prevHost;
    env.DB_NAME = prevName;
    env.DB_USER = prevUser;
  });

  it('rejects unauthenticated requests to admin pricing routes with 401', async () => {
    const app = await createApp();
    const res = await request(app).get('/api/v1/admin/pricing/overview');
    expect(res.status).toBe(401);
  });

  it('enforces RBAC permissions across customer, sales_executive, and super_admin', async () => {
    const app = await createApp();

    // Customer cannot view admin pricing overview
    const custSid = mockAuthenticatedSession(['customer'], ['orders.view_own']);
    const custRes = await request(app)
      .get('/api/v1/admin/pricing/overview')
      .set('Cookie', [`cl_sid=${custSid}`]);
    expect(custRes.status).toBe(403);

    // Sales executive with pricing.view + pricing.calculate_internal sees sanitized paper rates (no purchaseRate/costPerSheet/notes)
    const salesSid = mockAuthenticatedSession(
      ['sales_executive'],
      ['pricing.view', 'pricing.calculate_internal'],
    );
    vi.spyOn(pricingRepository, 'getOverview').mockResolvedValue({
      counts: {
        paperTypes: 1,
        activePaperRates: 1,
        machines: 1,
        activePrintingRates: 1,
        finishingOptions: 1,
        activeFinishingRates: 0,
        additionalCosts: 0,
        publishedRules: 1,
        draftRules: 0,
        activeDiscounts: 0,
        activeTaxRates: 1,
        snapshotsCount: 0,
      },
      paperTypes: [],
      finishingOptions: [],
      dataset: makeTestDataset(),
    });

    const salesRes = await request(app)
      .get('/api/v1/admin/pricing/overview')
      .set('Cookie', [`cl_sid=${salesSid}`]);
    expect(salesRes.status).toBe(200);
    expect(salesRes.body.data.paperRates[0].purchaseRate).toBeNull();
    expect(salesRes.body.data.paperRates[0].costPerSheet).toBe(0);
    expect(salesRes.body.data.paperRates[0].notes).toBeNull();
  });

  it('calculates public pricing safely and completely omits internal production costs and margins', async () => {
    const app = await createApp();
    vi.spyOn(database, 'checkDatabaseReadiness').mockResolvedValue({
      status: 'ready',
      databaseConfigured: true,
      reachable: true,
      appliedMigrations: 20,
      totalMigrations: 20,
      isInstalled: true,
      message: 'ready',
    });
    vi.spyOn(pricingRepository, 'getProductForPricing').mockResolvedValue({
      id: 101,
      slug: 'business-card-300gsm',
      categoryId: 1,
      pricingMode: 'calculated',
      productType: 'standard_print',
      minimumQuantity: 100,
      maximumQuantity: 50000,
      quantityIncrement: 100,
      basePrice: null,
      taxRateId: 1,
      isDiscountEligible: true,
      isUrgentEligible: true,
      version: 1,
      nameEn: 'Premium Business Card',
      nameBn: 'প্রিমিয়াম বিজনেস কার্ড',
    });
    vi.spyOn(pricingRepository, 'loadEngineDataset').mockResolvedValue(makeTestDataset());

    const res = await request(app).post('/api/v1/public/pricing/calculate').send({
      productSlug: 'business-card-300gsm',
      quantity: 1000,
      width: 3.5,
      height: 2.0,
      dimensionUnit: 'in',
      sideMode: 'double_side',
      colorMode: 'full_color_cmyk',
      paperTypeId: 2,
      gsm: 300,
      // Malicious attempt to pass client price or discount override:
      estimatedTotal: 1,
      manualPriceOverrideTotal: 1,
    });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('calculated');
    expect(res.body.data.estimatedTotal).toBeGreaterThan(500);
    expect(res.body.data.internalCostBreakdown).toBeUndefined();
    expect(res.body.data.belowCostWarning).toBeUndefined();
    expect(JSON.stringify(res.body.data)).not.toContain('rawPaperCost');
    expect(JSON.stringify(res.body.data)).not.toContain('grossMarginPercentEffective');
  });

  it('rejects gross margin >= 100% and requires CSRF + permission on rule creation', async () => {
    const app = await createApp();
    const adminSid = mockAuthenticatedSession(['admin'], ['pricing.manage_rules']);

    const csrfRes = await request(app).get('/api/v1/auth/csrf-token');
    const csrfCookie =
      (csrfRes.headers['set-cookie'] as string[] | undefined)
        ?.map((c) => c.split(';')[0])
        .find((c) => c.includes('csrf')) ?? '';
    const csrfToken = csrfRes.body.data.csrfToken as string;

    const badMarginRes = await request(app)
      .post('/api/v1/admin/pricing/rules')
      .set('Cookie', [`cl_sid=${adminSid}`, csrfCookie].filter(Boolean))
      .set('X-CSRF-Token', csrfToken)
      .send({
        productId: 101,
        ruleName: 'Invalid Margin Rule',
        pricingMethod: 'per_unit',
        sellingStrategy: 'gross_margin_percent',
        profitMarginPercent: 100,
      });

    expect(badMarginRes.status).toBe(400);
  });

  it('blocks price override attempt unless caller holds pricing.override_price permission', async () => {
    const app = await createApp();
    const salesSid = mockAuthenticatedSession(['sales_executive'], ['pricing.calculate_internal']);

    const csrfRes = await request(app).get('/api/v1/auth/csrf-token');
    const csrfCookie =
      (csrfRes.headers['set-cookie'] as string[] | undefined)
        ?.map((c) => c.split(';')[0])
        .find((c) => c.includes('csrf')) ?? '';
    const csrfToken = csrfRes.body.data.csrfToken as string;

    const overrideAttempt = await request(app)
      .post('/api/v1/admin/pricing/calculate')
      .set('Cookie', [`cl_sid=${salesSid}`, csrfCookie].filter(Boolean))
      .set('X-CSRF-Token', csrfToken)
      .send({
        productId: 101,
        quantity: 500,
        manualPriceOverrideTotal: 250,
      });

    expect(overrideAttempt.status).toBe(403);
  });

  it('supports historical paper rate retirement, machine updates, and accountant tax management via PATCH', async () => {
    const app = await createApp();
    const csrfRes = await request(app).get('/api/v1/auth/csrf-token');
    const csrfCookie =
      (csrfRes.headers['set-cookie'] as string[] | undefined)
        ?.map((c) => c.split(';')[0])
        .find((c) => c.includes('csrf')) ?? '';
    const csrfToken = csrfRes.body.data.csrfToken as string;

    const adminSid = mockAuthenticatedSession(
      ['admin'],
      ['pricing.manage_paper_rates', 'pricing.manage_machines'],
    );
    const updatePaperSpy = vi
      .spyOn(pricingRepository, 'updatePaperRate')
      .mockResolvedValue({ id: 22, retiredPreviousId: 21 });
    const updateMachineSpy = vi
      .spyOn(pricingRepository, 'updateMachine')
      .mockResolvedValue(undefined);

    const paperRes = await request(app)
      .patch('/api/v1/admin/pricing/paper-rates/21')
      .set('Cookie', [`cl_sid=${adminSid}`, csrfCookie].filter(Boolean))
      .set('X-CSRF-Token', csrfToken)
      .send({ purchaseUnit: 'ream', sheetsPerReam: 500, purchaseRate: 6500 });

    expect(paperRes.status).toBe(200);
    expect(paperRes.body.data).toEqual({ id: 22, retiredPreviousId: 21 });
    expect(updatePaperSpy).toHaveBeenCalledTimes(1);

    const machineRes = await request(app)
      .patch('/api/v1/admin/pricing/machines/1')
      .set('Cookie', [`cl_sid=${adminSid}`, csrfCookie].filter(Boolean))
      .set('X-CSRF-Token', csrfToken)
      .send({ maxWidthInch: 28, maxHeightInch: 40, plateSetupCost: 150 });

    expect(machineRes.status).toBe(200);
    expect(machineRes.body.data).toEqual({ updated: true });
    expect(updateMachineSpy).toHaveBeenCalledTimes(1);

    // Sales executive cannot update tax rates
    const salesSid = mockAuthenticatedSession(['sales_executive'], ['pricing.calculate_internal']);
    const deniedTaxRes = await request(app)
      .patch('/api/v1/admin/pricing/tax-rates/1')
      .set('Cookie', [`cl_sid=${salesSid}`, csrfCookie].filter(Boolean))
      .set('X-CSRF-Token', csrfToken)
      .send({ ratePercent: 15 });
    expect(deniedTaxRes.status).toBe(403);

    // Accountant with pricing.manage_tax_rates can update tax rates
    const accountantSid = mockAuthenticatedSession(['accountant'], ['pricing.manage_tax_rates']);
    const updateTaxSpy = vi
      .spyOn(pricingRepository, 'updateTaxRate')
      .mockResolvedValue(undefined);
    const taxRes = await request(app)
      .patch('/api/v1/admin/pricing/tax-rates/1')
      .set('Cookie', [`cl_sid=${accountantSid}`, csrfCookie].filter(Boolean))
      .set('X-CSRF-Token', csrfToken)
      .send({ ratePercent: 15, isInclusive: true });

    expect(taxRes.status).toBe(200);
    expect(taxRes.body.data).toEqual({ updated: true });
    expect(updateTaxSpy).toHaveBeenCalledTimes(1);
  });
});
