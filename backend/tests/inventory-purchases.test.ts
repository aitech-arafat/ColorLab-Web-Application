import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import * as database from '../src/config/database.js';
import { env } from '../src/config/env.js';
import { authRepository } from '../src/modules/auth/auth.repository.js';
import type { RoleSlug } from '../src/modules/auth/auth.types.js';
import {
  renderCode128BSvg,
  renderPrintableBarcodeLabelSvg,
  renderQrSvg,
} from '../src/modules/inventory/inventory.barcode.js';
import { buildUtf8BomCsv, sanitizeSpreadsheetCell } from '../src/modules/inventory/inventory.importExport.js';
import { inventoryService } from '../src/modules/inventory/inventory.service.js';
import { purchasesService } from '../src/modules/purchases/purchases.service.js';
import { validatePoApprovalAuthority } from '../src/modules/purchases/purchases.workflow.js';
import { suppliersService } from '../src/modules/suppliers/suppliers.service.js';
import { warehousesService } from '../src/modules/warehouses/warehouses.service.js';

function mockAuthenticatedSession(
  roles: RoleSlug[],
  permissions: string[],
  userId = 1,
  sid = 'phase11-test-sid-0123456789abcdef',
) {
  vi.spyOn(authRepository, 'findSessionWithUser').mockResolvedValue({
    reason: null,
    row: {
      session_id: sid,
      user_id: userId,
      last_activity_at: new Date().toISOString(),
      last_reauth_at: null,
      uuid: '00000000-0000-0000-0000-000000000011',
      full_name: roles.includes('customer')
        ? 'Portal Buyer'
        : roles.includes('inventory_manager')
          ? 'Store Keeper'
          : 'Procurement Lead',
      email: roles.includes('customer') ? 'buyer@colorlab.local' : 'store@colorlab.local',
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

describe('ColorLab Printers — Phase 11 Inventory, Warehouses, Suppliers & Purchases Integration Tests', () => {
  const prevHost = env.DB_HOST;
  const prevName = env.DB_NAME;
  const prevUser = env.DB_USER;

  beforeEach(() => {
    vi.restoreAllMocks();
    env.DB_HOST = '127.0.0.1';
    env.DB_NAME = 'colorlab_test';
    env.DB_USER = 'tester';
    vi.spyOn(database, 'checkDatabaseReadiness').mockResolvedValue({
      status: 'ready',
      databaseConfigured: true,
      reachable: true,
      appliedMigrations: 25,
      totalMigrations: 25,
      isInstalled: true,
      message: 'ready',
    });
  });

  afterEach(() => {
    env.DB_HOST = prevHost;
    env.DB_NAME = prevName;
    env.DB_USER = prevUser;
    vi.restoreAllMocks();
  });

  it('rejects unauthenticated access across inventory, warehouses, suppliers, purchases & cost comparison routes', async () => {
    const app = await createApp();
    const responses = await Promise.all([
      request(app).get('/api/v1/admin/inventory/overview'),
      request(app).get('/api/v1/admin/inventory/items'),
      request(app).get('/api/v1/admin/warehouses'),
      request(app).get('/api/v1/admin/suppliers'),
      request(app).get('/api/v1/admin/purchases/overview'),
      request(app).get('/api/v1/admin/purchases/orders'),
      request(app).get('/api/v1/admin/pricing/inventory-cost-comparison'),
    ]);

    for (const res of responses) {
      expect(res.status).toBe(401);
    }
  });

  it('enforces RBAC: denies customers and unauthorized staff, and enforces CSRF on mutations', async () => {
    const app = await createApp();
    const custSid = mockAuthenticatedSession(['customer'], ['orders.view_own'], 44);

    const custCalls = await Promise.all([
      request(app).get('/api/v1/admin/inventory/overview').set('Cookie', [`cl_sid=${custSid}`]),
      request(app).get('/api/v1/admin/warehouses').set('Cookie', [`cl_sid=${custSid}`]),
      request(app).get('/api/v1/admin/suppliers').set('Cookie', [`cl_sid=${custSid}`]),
      request(app).get('/api/v1/admin/purchases/orders').set('Cookie', [`cl_sid=${custSid}`]),
    ]);
    for (const r of custCalls) expect(r.status).toBe(403);

    const staffSid = mockAuthenticatedSession(
      ['production_staff'],
      ['inventory.view', 'production.view'],
      22,
    );
    const csrfRes = await request(app).get('/api/v1/auth/csrf-token');
    const csrfCookie =
      (csrfRes.headers['set-cookie'] as string[] | undefined)
        ?.map((c) => c.split(';')[0])
        .find((c) => c.includes('csrf')) ?? '';
    const csrfToken = csrfRes.body.data.csrfToken as string;

    const [noCsrfRes, noSupplierPerm, noPurchaseApprovePerm, noWarehousePerm] = await Promise.all([
      request(app)
        .post('/api/v1/admin/inventory/items')
        .set('Cookie', [`cl_sid=${staffSid}`])
        .send({ sku: 'TEST' }),
      request(app)
        .get('/api/v1/admin/suppliers')
        .set('Cookie', [`cl_sid=${staffSid}`]),
      request(app)
        .post('/api/v1/admin/purchases/orders/1/approve')
        .set('Cookie', [`cl_sid=${staffSid}`, csrfCookie])
        .set('X-CSRF-Token', csrfToken)
        .send({}),
      request(app)
        .post('/api/v1/admin/warehouses')
        .set('Cookie', [`cl_sid=${staffSid}`, csrfCookie])
        .set('X-CSRF-Token', csrfToken)
        .send({ code: 'WH-X', name: 'Unauthorized WH' }),
    ]);

    expect(noCsrfRes.status).toBe(403);
    expect(noSupplierPerm.status).toBe(403);
    expect(noPurchaseApprovePerm.status).toBe(403);
    expect(noWarehousePerm.status).toBe(403);
  });

  it('redacts inventory & purchase monetary fields for callers lacking view_costs permissions', async () => {
    const app = await createApp();
    const viewerSid = mockAuthenticatedSession(
      ['production_manager'],
      ['inventory.view', 'purchases.view'],
      31,
    );

    vi.spyOn(inventoryService, 'listItems').mockImplementation(async (actor) => {
      const showCost = actor.permissions.includes('inventory.view_costs');
      return {
        canViewCosts: showCost,
        items: [
          {
            id: 1,
            itemCode: 'CLP-ITEM-2026-000001',
            sku: 'PAP-300G',
            barcode: '89012345',
            itemClassification: 'raw_material',
            materialSubtype: 'paper',
            categoryId: 1,
            categoryNameEn: 'Paper & Board',
            categoryNameBn: 'কাগজ',
            unitId: 2,
            unitCode: 'sheet',
            unitSymbol: 'sh',
            nameEn: 'Art Card 300 GSM',
            nameBn: 'আর্ট কার্ড ৩০০ জিএসএম',
            brand: null,
            gsm: 300,
            dimensionsText: '23x36 in',
            sheetSizeLabel: 'Demy',
            trackBatches: true,
            trackExpiry: false,
            requiresQc: true,
            reorderLevel: 500,
            minStockLevel: 200,
            safetyStock: 100,
            averageUnitCost: showCost ? 14.5 : null,
            lastPurchaseCost: showCost ? 15.0 : null,
            totalValuation: showCost ? 14500 : null,
            stock: { onHand: 1000, reserved: 0, available: 1000, quarantined: 0, damaged: 0, inTransit: 0 },
            reorderStatus: 'healthy',
            isActive: true,
            archivedAt: null,
          },
        ],
        total: 1,
        page: 1,
        limit: 25,
      };
    });

    vi.spyOn(purchasesService, 'listPurchaseOrders').mockImplementation(async (actor) => {
      const showCost = actor.permissions.includes('purchases.view_costs');
      return {
        canViewCosts: showCost,
        items: [
          {
            id: 10,
            poNumber: 'CLP-PO-2026-000010',
            supplierId: 2,
            supplierCode: 'CLP-SUP-2026-000002',
            supplierName: 'Cumilla Paper House',
            warehouseId: 1,
            warehouseCode: 'WH-MAIN',
            warehouseName: 'Main Store',
            jobNumber: null,
            isOutsourcedService: false,
            orderDate: '2026-06-15',
            expectedDate: '2026-06-18',
            status: 'ordered',
            approvalStatus: 'approved',
            receivingStatus: 'not_received',
            invoiceMatchingStatus: 'unbilled',
            totalAmount: showCost ? 48500 : null,
            createdByName: 'Officer',
            approvedByName: 'Manager',
            createdAt: new Date().toISOString(),
          },
        ],
      };
    });

    const [itemRes, poRes] = await Promise.all([
      request(app).get('/api/v1/admin/inventory/items').set('Cookie', [`cl_sid=${viewerSid}`]),
      request(app).get('/api/v1/admin/purchases/orders').set('Cookie', [`cl_sid=${viewerSid}`]),
    ]);

    expect(itemRes.status).toBe(200);
    expect(itemRes.body.data.canViewCosts).toBe(false);
    expect(itemRes.body.data.items[0].averageUnitCost).toBeNull();
    expect(itemRes.body.data.items[0].totalValuation).toBeNull();

    expect(poRes.status).toBe(200);
    expect(poRes.body.data.canViewCosts).toBe(false);
    expect(poRes.body.data.items[0].totalAmount).toBeNull();
  });

  it('serves Phase 11 warehouses, suppliers, and barcode SVG assets cleanly for authorized staff', async () => {
    const app = await createApp();
    const mgrSid = mockAuthenticatedSession(
      ['inventory_manager'],
      ['inventory.view', 'inventory.view_costs', 'warehouses.view', 'suppliers.view', 'purchases.view'],
      15,
    );

    vi.spyOn(warehousesService, 'listWarehouses').mockResolvedValue({
      canViewCosts: true,
      valuationConfigured: false,
      items: [],
    });
    vi.spyOn(suppliersService, 'listSuppliers').mockResolvedValue({
      canViewFinancials: true,
      classifications: [],
      items: [],
      total: 0,
      page: 1,
      limit: 25,
    });
    const payload = {
      sku: 'PAP-ART-300G',
      itemCode: 'CLP-ITEM-2026-000005',
      nameEn: 'Art Card 300 GSM',
      nameBn: null,
      barcodeValue: 'CLPAP300G005',
      qrValue: '{"t":"CLP-INV","sku":"PAP-ART-300G"}',
      gsm: 300,
      dimensionsText: '23x36 in',
      warehouseCode: null,
      batchNumber: null,
    };
    const labelSvg = renderPrintableBarcodeLabelSvg(payload);
    vi.spyOn(inventoryService, 'getBarcodeAssets').mockResolvedValue({
      payload,
      barcodeValue: payload.barcodeValue,
      qrPayload: payload.qrValue,
      code128Svg: renderCode128BSvg(payload.barcodeValue),
      qrSvg: renderQrSvg(payload.qrValue),
      labelSvg,
      printableLabelSvg: labelSvg,
      printableHtml: '<html></html>',
    });

    const [whRes, supRes, barRes] = await Promise.all([
      request(app).get('/api/v1/admin/warehouses').set('Cookie', [`cl_sid=${mgrSid}`]),
      request(app).get('/api/v1/admin/suppliers').set('Cookie', [`cl_sid=${mgrSid}`]),
      request(app).get('/api/v1/admin/inventory/items/5/barcode').set('Cookie', [`cl_sid=${mgrSid}`]),
    ]);

    expect(whRes.status).toBe(200);
    expect(whRes.body.data.valuationConfigured).toBe(false);
    expect(supRes.status).toBe(200);
    expect(barRes.status).toBe(200);
    expect(barRes.body.data.code128Svg).toContain('<svg');
    expect(barRes.body.data.qrSvg).toContain('<svg');
    expect(barRes.body.data.printableLabelSvg).toContain('PAP-ART-300G');
  });

  it('enforces dual-control PO approval authority & CSV formula-injection protection', () => {
    const creatorSelfCheck = validatePoApprovalAuthority({
      createdBy: 12,
      approverUserId: 12,
      allowSelfApproval: false,
    });
    expect(creatorSelfCheck.ok).toBe(false);

    const superAdminCheck = validatePoApprovalAuthority({
      createdBy: 12,
      approverUserId: 12,
      allowSelfApproval: true,
    });
    expect(superAdminCheck.ok).toBe(true);

    expect(sanitizeSpreadsheetCell('=HYPERLINK("http://evil.local","Click")')).toBe(
      '\'=HYPERLINK("http://evil.local","Click")',
    );
    expect(sanitizeSpreadsheetCell('+1234')).toBe('\'+1234');
    const csvBuf = buildUtf8BomCsv(['SKU', 'Name'], [['=CMD()', 'Safe Card']]);
    const csv = csvBuf.toString('utf8');
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain("'=CMD()");
  });
});
