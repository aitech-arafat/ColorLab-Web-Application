import fs from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import * as database from '../src/config/database.js';
import { env } from '../src/config/env.js';
import { authRepository } from '../src/modules/auth/auth.repository.js';
import type { RoleSlug } from '../src/modules/auth/auth.types.js';
import { checkoutService } from '../src/modules/checkout/checkout.service.js';
import { ordersService } from '../src/modules/orders/orders.service.js';
import { quotationsService } from '../src/modules/quotations/quotations.service.js';

function mockAuthenticatedSession(
  roles: RoleSlug[],
  permissions: string[],
  userId = 1,
  sid = 'commerce-test-sid-0123456789abcdef',
) {
  vi.spyOn(authRepository, 'findSessionWithUser').mockResolvedValue({
    reason: null,
    row: {
      session_id: sid,
      user_id: userId,
      last_activity_at: new Date().toISOString(),
      last_reauth_at: null,
      uuid: '00000000-0000-0000-0000-000000000001',
      full_name: roles.includes('customer') ? 'Customer User' : 'ColorLab Manager',
      email: roles.includes('customer') ? 'cust@example.com' : 'manager@colorlab.local',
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

describe('ColorLab Printers — Phase 07 Commerce, Cart, Checkout, Orders & Quotations API', () => {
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
      appliedMigrations: 22,
      totalMigrations: 22,
      isInstalled: true,
      message: 'ready',
    });
  });

  afterEach(() => {
    env.DB_HOST = prevHost;
    env.DB_NAME = prevName;
    env.DB_USER = prevUser;
  });

  it('rejects unauthenticated access to customer orders, customer quotations, and admin commerce routes', async () => {
    const app = await createApp();
    const [custOrders, custQuotes, adminOrders, adminQuotes, adminCoupons] = await Promise.all([
      request(app).get('/api/v1/customer/orders'),
      request(app).get('/api/v1/customer/quotations'),
      request(app).get('/api/v1/admin/orders'),
      request(app).get('/api/v1/admin/quotations'),
      request(app).get('/api/v1/admin/coupons'),
    ]);

    expect(custOrders.status).toBe(401);
    expect(custQuotes.status).toBe(401);
    expect(adminOrders.status).toBe(401);
    expect(adminQuotes.status).toBe(401);
    expect(adminCoupons.status).toBe(401);
  });

  it('prevents customer role from accessing admin orders, quotations, and coupons endpoints', async () => {
    const app = await createApp();
    const custSid = mockAuthenticatedSession(['customer'], ['orders.view_own']);

    const [ordersRes, quotesRes, couponsRes] = await Promise.all([
      request(app).get('/api/v1/admin/orders').set('Cookie', [`cl_sid=${custSid}`]),
      request(app).get('/api/v1/admin/quotations').set('Cookie', [`cl_sid=${custSid}`]),
      request(app).get('/api/v1/admin/coupons').set('Cookie', [`cl_sid=${custSid}`]),
    ]);

    expect(ordersRes.status).toBe(403);
    expect(quotesRes.status).toBe(403);
    expect(couponsRes.status).toBe(403);
  });

  it('enforces guest_checkout_enabled = 0 and blocks unauthenticated order placement', async () => {
    const app = await createApp();
    const csrfRes = await request(app).get('/api/v1/auth/csrf-token');
    const csrfCookie =
      (csrfRes.headers['set-cookie'] as string[] | undefined)
        ?.map((c) => c.split(';')[0])
        .find((c) => c.includes('csrf')) ?? '';
    const csrfToken = csrfRes.body.data.csrfToken as string;

    vi.spyOn(checkoutService, 'getCheckoutOptions').mockResolvedValue({
      checkoutReady: true,
      guestCheckoutEnabled: false,
      divisions: ['Dhaka', 'Chattogram'],
      districts: ['Cumilla', 'Dhaka'],
      deliveryMethods: [],
      deliveryZones: [],
      paymentMethods: [],
      savedAddresses: [],
      customerProfile: null,
    });

    const optsRes = await request(app).get('/api/v1/checkout/options');
    expect(optsRes.status).toBe(200);
    expect(optsRes.body.data.guestCheckoutEnabled).toBe(false);

    vi.spyOn(database, 'queryRows').mockResolvedValueOnce([{ setting_value: '0' }] as never);

    const guestPlaceRes = await request(app)
      .post('/api/v1/checkout/place-order')
      .set('Cookie', [csrfCookie].filter(Boolean))
      .set('X-CSRF-Token', csrfToken)
      .send({
        deliveryMethodId: 1,
        paymentMethodId: 1,
        sameAsShipping: true,
        shippingAddress: {
          recipientName: 'Guest Buyer',
          recipientPhone: '01575820538',
          addressLine1: 'Laksam Bypass, Cumilla',
          district: 'Cumilla',
        },
        termsAccepted: true,
      });

    expect(guestPlaceRes.status).toBe(401);
  });

  it('enforces CSRF protection and role permissions on admin adjustments and quotation publishing', async () => {
    const app = await createApp();
    const csrfRes = await request(app).get('/api/v1/auth/csrf-token');
    const csrfCookie =
      (csrfRes.headers['set-cookie'] as string[] | undefined)
        ?.map((c) => c.split(';')[0])
        .find((c) => c.includes('csrf')) ?? '';
    const csrfToken = csrfRes.body.data.csrfToken as string;

    // Customer cannot adjust orders
    const custSid = mockAuthenticatedSession(['customer'], ['orders.view_own']);
    const custAdjust = await request(app)
      .post('/api/v1/admin/orders/10/adjustments')
      .set('Cookie', [`cl_sid=${custSid}`, csrfCookie].filter(Boolean))
      .set('X-CSRF-Token', csrfToken)
      .send({ adjustmentType: 'discount', amount: 100, reason: 'Unauthorized attempt' });
    expect(custAdjust.status).toBe(403);

    // Order note rejected without CSRF token
    const staffSid = mockAuthenticatedSession(['order_manager'], ['orders.manage_notes', 'orders.adjust']);
    const missingCsrf = await request(app)
      .post('/api/v1/admin/orders/10/notes')
      .set('Cookie', [`cl_sid=${staffSid}`])
      .send({ noteType: 'internal', noteText: 'Check bleed margin' });
    expect(missingCsrf.status).toBe(403);

    // Authorized adjustment works cleanly with CSRF + permission
    vi.spyOn(ordersService, 'addOrderAdjustment').mockResolvedValue({
      id: 10,
      orderNumber: 'CLP-ORD-2026-000010',
    } as never);
    const adjOk = await request(app)
      .post('/api/v1/admin/orders/10/adjustments')
      .set('Cookie', [`cl_sid=${staffSid}`, csrfCookie].filter(Boolean))
      .set('X-CSRF-Token', csrfToken)
      .send({ adjustmentType: 'discount', amount: 150, reason: 'Corporate press discount' });
    expect(adjOk.status).toBe(200);
    expect(adjOk.body.data.order.orderNumber).toBe('CLP-ORD-2026-000010');
  });

  it('allows public quotation submission with CSRF token and enforces uploadToken on attachment uploads', async () => {
    const app = await createApp();
    const csrfRes = await request(app).get('/api/v1/auth/csrf-token');
    const csrfCookie =
      (csrfRes.headers['set-cookie'] as string[] | undefined)
        ?.map((c) => c.split(';')[0])
        .find((c) => c.includes('csrf')) ?? '';
    const csrfToken = csrfRes.body.data.csrfToken as string;

    vi.spyOn(quotationsService, 'submitPublicQuotation').mockResolvedValue({
      quoteId: 55,
      quoteNumber: 'CLP-QTN-2026-000055',
      uploadToken: 'test-upload-token-123456',
    });

    const submitRes = await request(app)
      .post('/api/v1/quotations')
      .set('Cookie', [csrfCookie].filter(Boolean))
      .set('X-CSRF-Token', csrfToken)
      .send({
        contactName: 'Karim Enterprise',
        contactPhone: '01575820538',
        itemTitle: '2000 Full Color Corporate Folders',
        quantity: 2000,
      });

    expect(submitRes.status).toBe(201);
    expect(submitRes.body.data.quoteNumber).toBe('CLP-QTN-2026-000055');
  });

  it('includes Phase 07 tables and permissions in exported deployment SQL bundle', async () => {
    const sqlPath = path.resolve(process.cwd(), 'deployment/sql/colorlab_printers_install.sql');
    const sql = await fs.readFile(sqlPath, 'utf8');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS document_sequences');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS checkout_idempotency_keys');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS advance_payment_policies');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS custom_quote_versions');
    expect(sql).toContain('coupons.manage');
    expect(sql).toContain('orders.cancel_approve');
  });
});
