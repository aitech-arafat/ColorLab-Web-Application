import crypto from 'node:crypto';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import * as database from '../src/config/database.js';
import { env } from '../src/config/env.js';
import { authRepository } from '../src/modules/auth/auth.repository.js';
import type { RoleSlug } from '../src/modules/auth/auth.types.js';
import { accountingService } from '../src/modules/accounting/accounting.service.js';
import { buildSafeCsv } from '../src/modules/accounting/accounting.reports.js';
import { paymentsService } from '../src/modules/payments/payments.service.js';

function mockAuthenticatedSession(
  roles: RoleSlug[],
  permissions: string[],
  userId = 1,
  sid = 'phase12-test-sid-0123456789abcdef',
) {
  vi.spyOn(authRepository, 'findSessionWithUser').mockResolvedValue({
    reason: null,
    row: {
      session_id: sid,
      user_id: userId,
      last_activity_at: new Date().toISOString(),
      last_reauth_at: null,
      uuid: '00000000-0000-0000-0000-000000000012',
      full_name: roles.includes('customer')
        ? 'Portal Customer'
        : roles.includes('accountant')
          ? 'Senior Accountant'
          : 'Staff User',
      email: roles.includes('customer') ? 'customer@colorlab.local' : 'accounts@colorlab.local',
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

describe('ColorLab Printers — Phase 12 Payments & Double-Entry Accounting Integration Tests', () => {
  const prevHost = env.DB_HOST;
  const prevName = env.DB_NAME;
  const prevUser = env.DB_USER;
  const prevBkashSecret = env.PAYMENT_WEBHOOK_BKASH_SECRET;

  beforeEach(() => {
    vi.restoreAllMocks();
    env.DB_HOST = '127.0.0.1';
    env.DB_NAME = 'colorlab_test';
    env.DB_USER = 'tester';
    env.PAYMENT_WEBHOOK_BKASH_SECRET = '';
    vi.spyOn(database, 'checkDatabaseReadiness').mockResolvedValue({
      status: 'ready',
      databaseConfigured: true,
      reachable: true,
      appliedMigrations: 26,
      totalMigrations: 26,
      isInstalled: true,
      message: 'ready',
    });
  });

  afterEach(() => {
    env.DB_HOST = prevHost;
    env.DB_NAME = prevName;
    env.DB_USER = prevUser;
    env.PAYMENT_WEBHOOK_BKASH_SECRET = prevBkashSecret;
    vi.restoreAllMocks();
  });

  it('blocks unauthenticated requests across Admin Accounting, Admin Payments, Customer Finance & Evidence endpoints', async () => {
    const app = await createApp();
    const responses = await Promise.all([
      request(app).get('/api/v1/admin/accounting/overview'),
      request(app).get('/api/v1/admin/accounting/coa'),
      request(app).get('/api/v1/admin/accounting/journals'),
      request(app).get('/api/v1/admin/accounting/invoices'),
      request(app).get('/api/v1/admin/accounting/reports/trial-balance'),
      request(app).get('/api/v1/admin/payments'),
      request(app).get('/api/v1/admin/payments/accounts'),
      request(app).get('/api/v1/admin/payments/refunds'),
      request(app).get('/api/v1/customer/payments'),
      request(app).get('/api/v1/customer/invoices'),
      request(app).get('/api/v1/payments/evidence/00000000-0000-4000-8000-000000000001'),
    ]);

    for (const res of responses) {
      expect(res.status).toBe(401);
    }
  });

  it('enforces RBAC & CSRF on financial mutations and blocks customers from Admin Finance', async () => {
    const app = await createApp();
    const custSid = mockAuthenticatedSession(['customer'], ['orders.view_own'], 55);

    const custCalls = await Promise.all([
      request(app).get('/api/v1/admin/accounting/overview').set('Cookie', [`cl_sid=${custSid}`]),
      request(app).get('/api/v1/admin/accounting/coa').set('Cookie', [`cl_sid=${custSid}`]),
      request(app).get('/api/v1/admin/payments').set('Cookie', [`cl_sid=${custSid}`]),
      request(app).get('/api/v1/admin/accounting/reports/profit-and-loss').set('Cookie', [`cl_sid=${custSid}`]),
    ]);
    for (const r of custCalls) {
      expect(r.status).toBe(403);
    }

    const salesSid = mockAuthenticatedSession(['sales_executive'], ['orders.view_all', 'accounting.view'], 21);
    const csrfRes = await request(app).get('/api/v1/auth/csrf-token');
    const csrfCookie =
      (csrfRes.headers['set-cookie'] as string[] | undefined)
        ?.map((c) => c.split(';')[0])
        .find((c) => c.includes('csrf')) ?? '';
    const csrfToken = csrfRes.body.data.csrfToken as string;

    const [noCsrfRes, noVerifyPerm, noPeriodPerm, noReversePerm] = await Promise.all([
      request(app)
        .post('/api/v1/admin/accounting/journals')
        .set('Cookie', [`cl_sid=${salesSid}`])
        .send({ description: 'Missing CSRF' }),
      request(app)
        .post('/api/v1/admin/payments/1/verify')
        .set('Cookie', [`cl_sid=${salesSid}`, csrfCookie])
        .set('X-CSRF-Token', csrfToken)
        .send({}),
      request(app)
        .post('/api/v1/admin/accounting/periods/1/lock')
        .set('Cookie', [`cl_sid=${salesSid}`, csrfCookie])
        .set('X-CSRF-Token', csrfToken)
        .send({}),
      request(app)
        .post('/api/v1/admin/accounting/journals/1/reverse')
        .set('Cookie', [`cl_sid=${salesSid}`, csrfCookie])
        .set('X-CSRF-Token', csrfToken)
        .send({ reason: 'Unauthorized reversal' }),
    ]);

    expect(noCsrfRes.status).toBe(403);
    expect(noVerifyPerm.status).toBe(403);
    expect(noPeriodPerm.status).toBe(403);
    expect(noReversePerm.status).toBe(403);
  });

  it('rejects gateway webhooks when provider secret is unconfigured (503) or HMAC signature is invalid (401)', async () => {
    const app = await createApp();

    // Unconfigured webhook secret -> 503
    const unconfiguredRes = await request(app)
      .post('/api/v1/payments/webhooks/bkash')
      .set('Content-Type', 'application/json')
      .send({ eventId: 'evt-1', amount: 500 });
    expect(unconfiguredRes.status).toBe(503);

    // Configured secret but invalid signature -> 401
    env.PAYMENT_WEBHOOK_BKASH_SECRET = 'test-webhook-secret-phase12';
    const badSigRes = await request(app)
      .post('/api/v1/payments/webhooks/bkash')
      .set('Content-Type', 'application/json')
      .set('X-Webhook-Signature', 'invalid-signature-hex')
      .send({ eventId: 'evt-2', amount: 500 });
    expect(badSigRes.status).toBe(401);

    // Valid signature reaches service handler cleanly
    const payload = JSON.stringify({ eventId: 'evt-3', amount: 500 });
    const validSig = crypto
      .createHmac('sha256', 'test-webhook-secret-phase12')
      .update(payload)
      .digest('hex');

    vi.spyOn(paymentsService, 'handleGatewayWebhook').mockResolvedValueOnce({
      accepted: true,
      eventId: 'evt-3',
      status: 'received',
    } as never);

    const okRes = await request(app)
      .post('/api/v1/payments/webhooks/bkash')
      .set('Content-Type', 'application/json')
      .set('X-Webhook-Signature', validSig)
      .send(payload);
    expect(okRes.status).toBe(200);
    expect(okRes.body.success).toBe(true);
  });

  it('allows authorized accountant to fetch overview and neutralizes formula injection in CSV exports', async () => {
    const app = await createApp();
    const accSid = mockAuthenticatedSession(
      ['accountant'],
      ['accounting.view', 'reports.view_financial'],
      9,
    );

    vi.spyOn(accountingService, 'getOverview').mockResolvedValueOnce({
      cashAndBankBalance: 0,
      accountsReceivableTotal: 0,
      accountsPayableTotal: 0,
      pendingVerificationsCount: 0,
      pendingJournalsCount: 0,
      pendingRefundsCount: 0,
      pendingExpensesCount: 0,
      failedAccountingEventsCount: 0,
      unmappedAccountingEventsCount: 0,
      monthlyRevenue: 0,
      monthlyExpenses: 0,
      inventoryValuationMethod: 'unconfigured',
      paymentAccounts: [],
      openPeriodsCount: 0,
      recentJournals: [],
    } as never);

    const ovRes = await request(app)
      .get('/api/v1/admin/accounting/overview')
      .set('Cookie', [`cl_sid=${accSid}`]);
    expect(ovRes.status).toBe(200);
    expect(ovRes.body.data.inventoryValuationMethod).toBe('unconfigured');

    // CSV formula injection defense check
    const csv = buildSafeCsv(
      ['Account', 'Memo', 'Amount'],
      [['1010', '=HYPERLINK("http://evil.test","click")', 1200]],
    );
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain(`"'=HYPERLINK(""http://evil.test"",""click"")"`);
  });
});
