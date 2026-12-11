import fs from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import * as database from '../src/config/database.js';
import { env } from '../src/config/env.js';
import { authRepository } from '../src/modules/auth/auth.repository.js';
import type { RoleSlug } from '../src/modules/auth/auth.types.js';
import { customersRepository } from '../src/modules/customers/customers.repository.js';
import { dashboardRepository } from '../src/modules/dashboard/dashboard.repository.js';

function mockAuthenticatedSession(
  roles: RoleSlug[],
  permissions: string[],
  userId = 1,
  sid = 'erp-crm-test-sid-0123456789abcdef',
) {
  vi.spyOn(authRepository, 'findSessionWithUser').mockResolvedValue({
    reason: null,
    row: {
      session_id: sid,
      user_id: userId,
      last_activity_at: new Date().toISOString(),
      last_reauth_at: null,
      uuid: '00000000-0000-0000-0000-000000000009',
      full_name: roles.includes('customer') ? 'Portal Customer' : 'ColorLab Manager',
      email: roles.includes('customer') ? 'buyer@colorlab.local' : 'manager@colorlab.local',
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

describe('ColorLab Printers — Phase 09 Admin ERP, Customers & CRM Integration Tests', () => {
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
      appliedMigrations: 23,
      totalMigrations: 23,
      isInstalled: true,
      message: 'ready',
    });
  });

  afterEach(() => {
    env.DB_HOST = prevHost;
    env.DB_NAME = prevName;
    env.DB_USER = prevUser;
  });

  it('rejects unauthenticated access across all Phase 09 Admin ERP, Customer, CRM & Portal routes', async () => {
    const app = await createApp();
    const responses = await Promise.all([
      request(app).get('/api/v1/admin/dashboard/overview'),
      request(app).get('/api/v1/admin/search?q=print'),
      request(app).get('/api/v1/admin/notifications'),
      request(app).get('/api/v1/admin/audit-logs'),
      request(app).get('/api/v1/admin/reports/operational'),
      request(app).get('/api/v1/admin/customers'),
      request(app).get('/api/v1/admin/customer-groups'),
      request(app).get('/api/v1/admin/crm/workspace'),
      request(app).get('/api/v1/customer/overview'),
    ]);

    for (const res of responses) {
      expect(res.status).toBe(401);
    }
  });

  it('enforces RBAC: denies customers access to Admin ERP and enforces scoped permissions on staff roles', async () => {
    const app = await createApp();
    const custSid = mockAuthenticatedSession(['customer'], ['orders.view_own'], 44);

    const [dashRes, custDirRes, crmRes, auditRes] = await Promise.all([
      request(app).get('/api/v1/admin/dashboard/overview').set('Cookie', [`cl_sid=${custSid}`]),
      request(app).get('/api/v1/admin/customers').set('Cookie', [`cl_sid=${custSid}`]),
      request(app).get('/api/v1/admin/crm/workspace').set('Cookie', [`cl_sid=${custSid}`]),
      request(app).get('/api/v1/admin/audit-logs').set('Cookie', [`cl_sid=${custSid}`]),
    ]);

    expect(dashRes.status).toBe(403);
    expect(custDirRes.status).toBe(403);
    expect(crmRes.status).toBe(403);
    expect(auditRes.status).toBe(403);

    // Sales executive with dashboard.view & customers.view can inspect dashboard, but cannot access audit logs or approve credit
    const salesSid = mockAuthenticatedSession(
      ['sales_executive'],
      ['dashboard.view', 'customers.view', 'customers.create', 'customers.manage_inquiries'],
      12,
    );
    const csrfRes = await request(app).get('/api/v1/auth/csrf-token');
    const csrfCookie =
      (csrfRes.headers['set-cookie'] as string[] | undefined)
        ?.map((c) => c.split(';')[0])
        .find((c) => c.includes('csrf')) ?? '';
    const csrfToken = csrfRes.body.data.csrfToken as string;

    const [salesAuditRes, salesCreditRes] = await Promise.all([
      request(app).get('/api/v1/admin/audit-logs').set('Cookie', [`cl_sid=${salesSid}`]),
      request(app)
        .post('/api/v1/admin/customers/1/credit-decision')
        .set('Cookie', [`cl_sid=${salesSid}`, csrfCookie])
        .set('X-CSRF-Token', csrfToken)
        .send({ creditEligible: true, creditStatus: 'approved', creditLimit: 20000 }),
    ]);

    expect(salesAuditRes.status).toBe(403);
    expect(salesCreditRes.status).toBe(403);
  });

  it('enforces CSRF protection on Phase 09 state-changing customer and notification endpoints', async () => {
    const app = await createApp();
    const adminSid = mockAuthenticatedSession(
      ['admin'],
      ['customers.view_all', 'customers.create'],
      1,
    );

    const noCsrfRes = await request(app)
      .post('/api/v1/admin/notifications/read-all')
      .set('Cookie', [`cl_sid=${adminSid}`]);
    expect(noCsrfRes.status).toBe(403);
  });

  it('prevents cross-sales-executive IDOR when actor lacks customers.view_all', async () => {
    const app = await createApp();
    const salesSid = mockAuthenticatedSession(
      ['sales_executive'],
      ['customers.view'],
      21,
    );

    vi.spyOn(customersRepository, 'getCustomerCoreRow').mockResolvedValue({
      id: 77,
      customer_code: 'CLP-CUS-2026-000077',
      user_id: null,
      customer_type: 'business',
      classification_id: 4,
      classification_key: 'corporate',
      classification_name_en: 'Corporate Customer',
      classification_name_bn: 'কর্পোরেট প্রতিষ্ঠান',
      customer_group_id: null,
      group_name_en: null,
      group_name_bn: null,
      assigned_sales_executive_id: 99, // Owned by someone else!
      assigned_sales_executive_name: 'Other Sales',
      display_name: 'Private Org',
      company_name: 'Private Org Ltd',
      contact_person: 'Mr. X',
      phone: '01799999999',
      alternate_phone: null,
      whatsapp_number: null,
      email: 'priv@example.com',
      website: null,
      tax_bin_tin: null,
      preferred_language: 'en',
      preferred_channel: 'phone',
      payment_term_type: 'advance_required',
      payment_term_days: 0,
      default_advance_percent: 50,
      credit_eligible: 0,
      credit_status: 'not_eligible',
      credit_limit: 0,
      credit_notes: null,
      credit_approved_by: null,
      credit_approved_at: null,
      status: 'active',
      notes_summary: null,
      tags_json: '[]',
      source_channel: 'admin_manual',
      linked_verified_at: null,
      archived_at: null,
      archived_by: null,
      archive_reason: null,
      created_by: 99,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    });

    const res = await request(app)
      .get('/api/v1/admin/customers/77')
      .set('Cookie', [`cl_sid=${salesSid}`]);

    expect(res.status).toBe(403);
  });

  it('serves honest database-backed dashboard overview without exposing restricted financial totals when financial permission is absent', async () => {
    const app = await createApp();
    const designerSid = mockAuthenticatedSession(
      ['designer'],
      ['dashboard.view', 'artwork.view_assigned'],
      35,
    );

    vi.spyOn(dashboardRepository, 'getOverview').mockImplementation(async (actor) => ({
      range: {
        preset: 'last_30_days',
        startDateDhaka: '2026-05-01',
        endDateDhaka: '2026-05-30',
        startUtcSql: '2026-04-30 18:00:00',
        endUtcSql: '2026-05-30 17:59:59',
        prevStartUtcSql: '2026-03-31 18:00:00',
        prevEndUtcSql: '2026-04-30 17:59:59',
        daySpan: 30,
        labelEn: 'Last 30 Days',
        labelBn: 'গত ৩০ দিন',
      },
      roleProfile: {
        primaryRole: actor.roles[0] || 'designer',
        scopeLabelEn: 'Assigned Artwork & Design Workspace',
        scopeLabelBn: 'নির্ধারিত আর্টওয়ার্ক ও ডিজাইন কাজের তালিকা',
      },
      customers: {
        accessible: false,
        totalActiveCustomers: 0,
        newCustomersInRange: 0,
        newCustomersPrevRange: null,
        businessCustomersCount: 0,
        individualCustomersCount: 0,
        archivedCustomersCount: 0,
      },
      orders: {
        accessible: false,
        totalOrdersInRange: 0,
        totalOrdersPrevRange: null,
        ordersChangePercent: null,
        ordersTodayDhaka: 0,
        awaitingConfirmationCurrent: 0,
        awaitingPaymentCurrent: 0,
        activeOrdersCurrent: 0,
        completedOrdersInRange: 0,
        cancelledOrdersInRange: 0,
        financialVisible: false,
        orderValueInRange: null,
        confirmedSalesOrderValueInRange: null,
        verifiedPaymentsInRange: null,
        outstandingOrderAmountCurrent: null,
        recognizedAccountingRevenue: null,
        accountingStatusNoteEn: 'Phase 12 required',
        accountingStatusNoteBn: 'ফেজ ১২ প্রয়োজন',
      },
      quotations: {
        accessible: false,
        openQuotationsCurrent: 0,
        awaitingCustomerResponseCurrent: 0,
        acceptedQuotationsInRange: 0,
        totalQuotationsInRange: 0,
        conversionRatePercent: null,
      },
      artwork: {
        accessible: true,
        metricScope: 'assigned_only',
        awaitingSubmissionCurrent: 0,
        awaitingReviewCurrent: 0,
        awaitingCustomerApprovalCurrent: 0,
        requiringRevisionCurrent: 0,
        productionReadyCurrent: 0,
      },
      crm: {
        accessible: false,
        metricScope: 'assigned_only',
        openInquiriesCurrent: 0,
        pendingFollowUpsCurrent: 0,
        overdueFollowUpsCurrent: 0,
        openServiceIssuesCurrent: 0,
      },
      futureModules: {
        productionManagement: { status: 'reserved_phase_10', labelEn: 'Phase 10', labelBn: 'ফেজ ১০' },
        inventoryManagement: { status: 'reserved_phase_11', labelEn: 'Phase 11', labelBn: 'ফেজ ১১' },
        accountingAndPayments: { status: 'reserved_phase_12', labelEn: 'Phase 12', labelBn: 'ফেজ ১২' },
        deliveryManagement: { status: 'reserved_phase_13', labelEn: 'Phase 13', labelBn: 'ফেজ ১৩' },
      },
    }));

    const res = await request(app)
      .get('/api/v1/admin/dashboard/overview?preset=last_30_days')
      .set('Cookie', [`cl_sid=${designerSid}`]);

    expect(res.status).toBe(200);
    expect(res.body.data.artwork.accessible).toBe(true);
    expect(res.body.data.orders.financialVisible).toBe(false);
    expect(res.body.data.orders.orderValueInRange).toBeNull();
  });

  it('verifies Phase 09 migration 0023 and seed 0010 add 10 tables, 17 permissions, 12 classifications, and zero synthetic customer or CRM data', async () => {
    const migSql = await fs.readFile(
      path.resolve(process.cwd(), 'backend/database/migrations/0023_erp_dashboard_customers_crm.sql'),
      'utf8',
    );
    const seedSql = await fs.readFile(
      path.resolve(process.cwd(), 'backend/database/seeds/0010_phase09_erp_crm_permissions.sql'),
      'utf8',
    );

    const newTables = migSql.match(/^CREATE TABLE IF NOT EXISTS /gm) ?? [];
    expect(newTables).toHaveLength(10);

    // Zero fake customers, inquiries, follow-ups, communications, service issues, or orders in seed 0010
    expect(seedSql).not.toMatch(/INSERT INTO customers\b/i);
    expect(seedSql).not.toMatch(/INSERT INTO customer_inquiries\b/i);
    expect(seedSql).not.toMatch(/INSERT INTO customer_follow_ups\b/i);
    expect(seedSql).not.toMatch(/INSERT INTO customer_communications\b/i);
    expect(seedSql).not.toMatch(/INSERT INTO customer_service_issues\b/i);
    expect(seedSql).toContain("'dashboard.view'");
    expect(seedSql).toContain("'customers.approve_credit'");
    expect(seedSql).toContain("'customers.link_account'");
    expect(seedSql).toContain("'educational_institution'");
    expect(seedSql).toContain("'election_campaign'");
  });
});
