import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import * as database from '../src/config/database.js';
import { env } from '../src/config/env.js';
import { AppError } from '../src/errors/AppError.js';
import { artworkService } from '../src/modules/artwork/artwork.service.js';
import { authRepository } from '../src/modules/auth/auth.repository.js';
import type { RoleSlug } from '../src/modules/auth/auth.types.js';
import { productionRepository } from '../src/modules/production/production.repository.js';
import { productionService } from '../src/modules/production/production.service.js';

function mockAuthenticatedSession(
  roles: RoleSlug[],
  permissions: string[],
  userId = 1,
  sid = 'production-test-sid-0123456789abcdef',
) {
  vi.spyOn(authRepository, 'findSessionWithUser').mockResolvedValue({
    reason: null,
    row: {
      session_id: sid,
      user_id: userId,
      last_activity_at: new Date().toISOString(),
      last_reauth_at: null,
      uuid: '00000000-0000-0000-0000-000000000010',
      full_name: roles.includes('customer')
        ? 'Portal Buyer'
        : roles.includes('production_staff')
          ? 'Press Operator'
          : 'Production Manager',
      email: roles.includes('customer') ? 'buyer@colorlab.local' : 'prod@colorlab.local',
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

describe('ColorLab Printers — Phase 10 Production Management, Security & API Integration Tests', () => {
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
      appliedMigrations: 24,
      totalMigrations: 24,
      isInstalled: true,
      message: 'ready',
    });
  });

  afterEach(() => {
    env.DB_HOST = prevHost;
    env.DB_NAME = prevName;
    env.DB_USER = prevUser;
  });

  it('rejects unauthenticated access across admin production, private QC evidence, and customer tracking routes', async () => {
    const app = await createApp();
    const responses = await Promise.all([
      request(app).get('/api/v1/admin/production/dashboard'),
      request(app).get('/api/v1/admin/production/jobs'),
      request(app).get('/api/v1/admin/production/calendar'),
      request(app).get('/api/v1/admin/production/machines'),
      request(app).get('/api/v1/admin/production/reports'),
      request(app).get('/api/v1/production/qc-evidence/test-uuid-123'),
      request(app).get('/api/v1/customer/production/orders/1'),
    ]);

    for (const res of responses) {
      expect(res.status).toBe(401);
    }
  });

  it('enforces RBAC: denies customers and unauthorized sales staff, and enforces CSRF on mutations', async () => {
    const app = await createApp();
    const custSid = mockAuthenticatedSession(['customer'], ['orders.view_own'], 44);
    const [custDash, custQc, custJobs] = await Promise.all([
      request(app)
        .get('/api/v1/admin/production/dashboard')
        .set('Cookie', [`cl_sid=${custSid}`]),
      request(app)
        .get('/api/v1/production/qc-evidence/00000000-0000-0000-0000-000000000001')
        .set('Cookie', [`cl_sid=${custSid}`]),
      request(app)
        .get('/api/v1/admin/production/jobs')
        .set('Cookie', [`cl_sid=${custSid}`]),
    ]);
    expect(custDash.status).toBe(403);
    expect(custQc.status).toBe(403);
    expect(custJobs.status).toBe(403);

    // Production staff cannot manage machines, create schedules, view costs, or complete jobs
    const staffSid = mockAuthenticatedSession(
      ['production_staff'],
      ['production.view', 'production.execute_tasks', 'production.record_wastage'],
      21,
    );
    const csrfRes = await request(app).get('/api/v1/auth/csrf-token');
    const csrfCookie =
      (csrfRes.headers['set-cookie'] as string[] | undefined)
        ?.map((c) => c.split(';')[0])
        .find((c) => c.includes('csrf')) ?? '';
    const csrfToken = csrfRes.body.data.csrfToken as string;

    const [noCsrfRes, noSchedPerm, noMachinePerm, noCompletePerm, noCostPerm] = await Promise.all([
      request(app)
        .post('/api/v1/admin/production/tasks/1/action')
        .set('Cookie', [`cl_sid=${staffSid}`])
        .send({ action: 'start' }),
      request(app)
        .post('/api/v1/admin/production/schedules')
        .set('Cookie', [`cl_sid=${staffSid}`, csrfCookie])
        .set('X-CSRF-Token', csrfToken)
        .send({
          jobCardId: 1,
          scheduledStart: '2026-06-20T10:00:00Z',
          scheduledEnd: '2026-06-20T12:00:00Z',
        }),
      request(app)
        .patch('/api/v1/admin/production/machines/1')
        .set('Cookie', [`cl_sid=${staffSid}`, csrfCookie])
        .set('X-CSRF-Token', csrfToken)
        .send({ operatingStatus: 'under_maintenance' }),
      request(app)
        .post('/api/v1/admin/production/job-cards/1/complete')
        .set('Cookie', [`cl_sid=${staffSid}`, csrfCookie])
        .set('X-CSRF-Token', csrfToken)
        .send({ completionNotes: 'Done' }),
      request(app)
        .post('/api/v1/admin/production/job-cards/1/costs')
        .set('Cookie', [`cl_sid=${staffSid}`, csrfCookie])
        .set('X-CSRF-Token', csrfToken)
        .send({ costCategory: 'paper', description: 'Paper', amount: 100 }),
    ]);

    expect(noCsrfRes.status).toBe(403);
    expect(noSchedPerm.status).toBe(403);
    expect(noMachinePerm.status).toBe(403);
    expect(noCompletePerm.status).toBe(403);
    expect(noCostPerm.status).toBe(403);
  });

  it('scopes production_staff job detail access and redacts confidential production cost records', async () => {
    const app = await createApp();
    const staffSid = mockAuthenticatedSession(
      ['production_staff'],
      ['production.view', 'production.execute_tasks'],
      21,
    );

    vi.spyOn(productionRepository, 'resolveJobId').mockResolvedValue(77);
    vi.spyOn(artworkService, 'getOrderProductionContract').mockResolvedValue({
      orderId: 500,
      allArtworkItemsReady: true,
      items: [],
    });
    vi.spyOn(productionService, 'evaluateOrderEligibility').mockResolvedValue({
      orderId: 500,
      orderNumber: 'CLP-ORD-2026-000500',
      canPlanDraft: true,
      canReleaseExecution: true,
      creditOverrideAllowed: false,
      requiresArtwork: false,
      artworkReady: true,
      paymentCleared: true,
      orderConfirmed: true,
      orderNotHeldOrCancelled: true,
      blockers: [],
      checkedAt: new Date().toISOString(),
    });

    vi.spyOn(productionRepository, 'getJobFullDetail').mockResolvedValue({
      job: {
        id: 77,
        job_number: 'CLP-JOB-2026-000077',
        order_id: 500,
        order_number: 'CLP-ORD-2026-000500',
        tracking_id: 'TRK-500',
        customer_id: 44,
        customer_name_snapshot: 'Cumilla Academy',
        assigned_manager_id: 5,
        status: 'in_progress',
        requires_artwork: 0,
        artwork_status_contract: 'not_required',
        required_advance_amount: 0,
        paid_amount: 0,
        order_status_key: 'printing',
        credit_override_approved: 0,
        required_quantity: 1000,
        planned_quantity: 1000,
        production_release_eligible: 1,
        handover_ready: 0,
      } as never,
      jobCards: [
        {
          id: 88,
          job_card_number: 'CLP-JC-2026-000088',
          assigned_to: 999, // NOT assigned to user 21
          assigned_qc_staff_id: 888,
          assigned_packaging_staff_id: 777,
          current_stage_key: 'printing',
        } as never,
      ],
      tasks: [{ id: 1, assigned_staff_id: 999 } as never],
      schedules: [],
      materials: [],
      materialRequests: [],
      logs: [],
      qcInspections: [],
      defects: [],
      qcEvidence: [],
      reworks: [],
      reprints: [],
      wastages: [],
      packages: [],
      changeRequests: [],
      staffAssignments: [],
      versions: [],
      statusHistory: [],
      auditLogs: [],
      costs: [
        {
          id: 1,
          cost_stage: 'planned',
          cost_category: 'paper',
          description: 'Confidential Art Card Cost',
          amount: 12500,
          valuation_status: 'estimated',
          source_ref: null,
          recorded_by_name: 'Manager',
          created_at: '2026-06-15T10:00:00Z',
        } as never,
      ],
      orderItems: [],
      qcRecords: [],
    } as never);

    // Unassigned operator gets 403
    const deniedRes = await request(app)
      .get('/api/v1/admin/production/jobs/77')
      .set('Cookie', [`cl_sid=${staffSid}`]);
    expect(deniedRes.status).toBe(403);
    expect(deniedRes.body.error.code).toBe('FORBIDDEN_PRODUCTION_JOB_SCOPE');

    // Assigned operator succeeds via service while costs remain strictly redacted
    vi.spyOn(productionRepository, 'getJobFullDetail').mockResolvedValueOnce({
      job: {
        id: 77,
        job_number: 'CLP-JOB-2026-000077',
        order_id: 500,
        order_number: 'CLP-ORD-2026-000500',
        tracking_id: 'TRK-500',
        customer_id: 44,
        customer_name_snapshot: 'Cumilla Academy',
        assigned_manager_id: 5,
        status: 'in_progress',
        requires_artwork: 0,
        artwork_status_contract: 'not_required',
        required_advance_amount: 0,
        paid_amount: 0,
        order_status_key: 'printing',
        credit_override_approved: 0,
        required_quantity: 1000,
        planned_quantity: 1000,
        production_release_eligible: 1,
        handover_ready: 0,
      } as never,
      jobCards: [
        {
          id: 88,
          job_card_number: 'CLP-JC-2026-000088',
          assigned_to: 21, // assigned!
          assigned_qc_staff_id: null,
          assigned_packaging_staff_id: null,
          current_stage_key: 'printing',
        } as never,
      ],
      tasks: [{ id: 1, assigned_staff_id: 21 } as never],
      schedules: [],
      materials: [],
      materialRequests: [],
      logs: [],
      qcInspections: [],
      defects: [],
      qcEvidence: [],
      reworks: [],
      reprints: [],
      wastages: [],
      packages: [],
      changeRequests: [],
      staffAssignments: [],
      versions: [],
      statusHistory: [],
      auditLogs: [],
      costSummary: {
        visible: false,
        currencyCode: 'BDT',
        quotedEstimatedTotal: null,
        plannedTotal: null,
        recordedOperationalTotal: null,
        varianceAmount: null,
        variancePercent: null,
        costCompletenessStatus: 'incomplete_pending_phase11_12',
        limitationNoteEn: 'Restricted',
        limitationNoteBn: 'সংরক্ষিত',
        records: [],
      },
    } as never);

    const allowedRes = await request(app)
      .get('/api/v1/admin/production/jobs/77')
      .set('Cookie', [`cl_sid=${staffSid}`]);
    expect(allowedRes.status).toBe(200);
    expect(allowedRes.body.data.costSummary.visible).toBe(false);
    expect(allowedRes.body.data.costSummary.plannedTotal).toBeNull();
    expect(allowedRes.body.data.costSummary.records).toEqual([]);
  });

  it('allows authorized production manager actions and returns customer-safe order production tracking without exposing internal data', async () => {
    const app = await createApp();
    const mgrSid = mockAuthenticatedSession(
      ['production_manager'],
      [
        'production.view_all',
        'production.create',
        'production.release',
        'production.manage_job_cards',
        'production.manage_schedules',
        'production.manage_machines',
        'production.inspect_qc',
        'production.complete',
        'production.view_reports',
        'production.view_costs',
      ],
      3,
    );

    vi.spyOn(productionRepository, 'getDashboardSummary').mockResolvedValue({
      totalActiveJobs: 2,
      draftOrBlockedJobs: 0,
      queuedOrReleasedJobs: 1,
      inProgressJobs: 1,
      onHoldJobs: 0,
      awaitingQcJobs: 0,
      reworkRequiredJobs: 0,
      completedInRange: 0,
      handoverReadyJobs: 0,
      overdueJobs: 0,
      scheduledSlotsToday: 2,
      machinesTotal: 1,
      machinesAvailable: 1,
      machinesUnavailable: 0,
      totalWastedUnits: 0,
      wastageEntries: 0,
      stageCounts: { printing: 1 },
    });
    vi.spyOn(productionRepository, 'listStages').mockResolvedValue([]);
    vi.spyOn(productionRepository, 'listRoutingTemplates').mockResolvedValue([]);
    vi.spyOn(productionService, 'listOrdersAwaitingProduction').mockResolvedValue([]);

    const dashRes = await request(app)
      .get('/api/v1/admin/production/dashboard')
      .set('Cookie', [`cl_sid=${mgrSid}`]);
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.data.summary.totalActiveJobs).toBe(2);

    // Scheduling conflict surface returns HTTP 409 safely
    const csrfRes = await request(app).get('/api/v1/auth/csrf-token');
    const csrfCookie =
      (csrfRes.headers['set-cookie'] as string[] | undefined)
        ?.map((c) => c.split(';')[0])
        .find((c) => c.includes('csrf')) ?? '';
    const csrfToken = csrfRes.body.data.csrfToken as string;

    vi.spyOn(productionService, 'createSchedule').mockRejectedValue(
      new AppError('Machine double booked.', 409, 'PRODUCTION_SCHEDULE_CONFLICT'),
    );

    const conflictRes = await request(app)
      .post('/api/v1/admin/production/schedules')
      .set('Cookie', [`cl_sid=${mgrSid}`, csrfCookie])
      .set('X-CSRF-Token', csrfToken)
      .send({
        jobCardId: 10,
        machineId: 2,
        scheduledStart: '2026-06-20T10:00:00Z',
        scheduledEnd: '2026-06-20T12:00:00Z',
      });
    expect(conflictRes.status).toBe(409);
    expect(conflictRes.body.error.code).toBe('PRODUCTION_SCHEDULE_CONFLICT');

    // Customer tracking route enforces ownership / safe projection
    const custSid = mockAuthenticatedSession(['customer'], ['orders.view_own'], 44);
    vi.spyOn(productionService, 'getCustomerOrderProductionTracking').mockResolvedValue({
      orderId: 500,
      orderNumber: 'CLP-ORD-2026-000500',
      productionStatusContract: 'in_progress',
      overallProgressPercent: 40,
      currentCustomerStageKey: 'printing',
      currentCustomerStageEn: 'Printing',
      currentCustomerStageBn: 'প্রিন্টিং চলছে',
      expectedDeliveryDate: '2026-06-22',
      isOnHold: false,
      qualityChecked: false,
      readyForDelivery: false,
      jobs: [],
      milestones: [],
      timeline: [],
    });

    const trackRes = await request(app)
      .get('/api/v1/customer/production/orders/500')
      .set('Cookie', [`cl_sid=${custSid}`]);
    expect(trackRes.status).toBe(200);
    expect(trackRes.body.data.orderNumber).toBe('CLP-ORD-2026-000500');
    expect(trackRes.body.data.overallProgressPercent).toBe(40);
    expect(trackRes.body.data.costSummary).toBeUndefined();
    expect(trackRes.body.data.qcEvidence).toBeUndefined();
  });
});
