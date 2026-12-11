import fs from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import * as database from '../src/config/database.js';
import { env } from '../src/config/env.js';
import { AppError } from '../src/errors/AppError.js';
import { authRepository } from '../src/modules/auth/auth.repository.js';
import type { RoleSlug } from '../src/modules/auth/auth.types.js';
import { artworkService } from '../src/modules/artwork/artwork.service.js';
import { resolveSafeArtworkFilePath } from '../src/modules/artwork/artwork.storage.js';

function mockAuthenticatedSession(
  roles: RoleSlug[],
  permissions: string[],
  userId = 1,
  sid = 'artwork-test-sid-0123456789abcdef',
) {
  vi.spyOn(authRepository, 'findSessionWithUser').mockResolvedValue({
    reason: null,
    row: {
      session_id: sid,
      user_id: userId,
      last_activity_at: new Date().toISOString(),
      last_reauth_at: null,
      uuid: '00000000-0000-0000-0000-000000000008',
      full_name: roles.includes('customer') ? 'Test Customer' : 'ColorLab Prepress',
      email: roles.includes('customer') ? 'customer@colorlab.local' : 'designer@colorlab.local',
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

describe('ColorLab Printers — Phase 08 Artwork Management API, Security & Release Gate', () => {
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

  it('rejects unauthenticated access to customer artwork, admin artwork, and private file streaming', async () => {
    const app = await createApp();
    const [custList, adminList, previewRes, downloadRes] = await Promise.all([
      request(app).get('/api/v1/customer/artwork'),
      request(app).get('/api/v1/admin/artwork'),
      request(app).get('/api/v1/artwork/files/1/preview'),
      request(app).get('/api/v1/artwork/files/1/download'),
    ]);

    expect(custList.status).toBe(401);
    expect(adminList.status).toBe(401);
    expect(previewRes.status).toBe(401);
    expect(downloadRes.status).toBe(401);
  });

  it('enforces RBAC: blocks customer from admin artwork endpoints and restricts designer without artwork.assign or manage_storage', async () => {
    const app = await createApp();
    const csrfRes = await request(app).get('/api/v1/auth/csrf-token');
    const csrfCookie =
      (csrfRes.headers['set-cookie'] as string[] | undefined)
        ?.map((c) => c.split(';')[0])
        .find((c) => c.includes('csrf')) ?? '';
    const csrfToken = csrfRes.body.data.csrfToken as string;

    const custSid = mockAuthenticatedSession(['customer'], ['orders.view_own'], 44);
    const custAdminRes = await request(app)
      .get('/api/v1/admin/artwork')
      .set('Cookie', [`cl_sid=${custSid}`]);
    expect(custAdminRes.status).toBe(403);

    const custReleaseRes = await request(app)
      .post('/api/v1/admin/artwork/1/release-production')
      .set('Cookie', [`cl_sid=${custSid}`, csrfCookie].filter(Boolean))
      .set('X-CSRF-Token', csrfToken);
    expect(custReleaseRes.status).toBe(403);

    // Designer has view_assigned + prepress_review, NOT assign or manage_storage
    const designerSid = mockAuthenticatedSession(
      ['designer'],
      ['artwork.view_assigned', 'artwork.prepress_review', 'artwork.submit_proof'],
      12,
    );
    const assignAttempt = await request(app)
      .post('/api/v1/admin/artwork/1/assign')
      .set('Cookie', [`cl_sid=${designerSid}`, csrfCookie].filter(Boolean))
      .set('X-CSRF-Token', csrfToken)
      .send({ designerUserId: 12, priority: 'high' });
    expect(assignAttempt.status).toBe(403);

    const cleanupAttempt = await request(app)
      .post('/api/v1/admin/artwork/storage/cleanup-temp')
      .set('Cookie', [`cl_sid=${designerSid}`, csrfCookie].filter(Boolean))
      .set('X-CSRF-Token', csrfToken);
    expect(cleanupAttempt.status).toBe(403);
  });

  it('enforces CSRF protection on artwork mutations', async () => {
    const app = await createApp();
    const custSid = mockAuthenticatedSession(['customer'], [], 44);

    const noCsrfApprove = await request(app)
      .post('/api/v1/customer/artwork/1/approve')
      .set('Cookie', [`cl_sid=${custSid}`])
      .send({ artworkVersionId: 2, confirmedTerms: true });
    expect(noCsrfApprove.status).toBe(403);

    const noCsrfTemp = await request(app)
      .post('/api/v1/artwork/temp')
      .set('Cookie', [`cl_sid=${custSid}`]);
    expect(noCsrfTemp.status).toBe(403);
  });

  it('blocks directory traversal on private artwork file resolution', () => {
    expect(() => resolveSafeArtworkFilePath('../secret.env')).toThrow(/PATH_TRAVERSAL_BLOCKED|Invalid/i);
    expect(() => resolveSafeArtworkFilePath('orders/../../etc/passwd')).toThrow(/PATH_TRAVERSAL_BLOCKED|Invalid/i);
    expect(() => resolveSafeArtworkFilePath('')).toThrow(/Invalid private artwork/i);

    const safe = resolveSafeArtworkFilePath('orders/12/sample-uuid.pdf');
    expect(safe.endsWith(path.join('orders', '12', 'sample-uuid.pdf'))).toBe(true);
  });

  it('rejects disallowed upload extensions on pre-checkout temp upload with 422', async () => {
    const app = await createApp();
    const csrfRes = await request(app).get('/api/v1/auth/csrf-token');
    const csrfCookie =
      (csrfRes.headers['set-cookie'] as string[] | undefined)
        ?.map((c) => c.split(';')[0])
        .find((c) => c.includes('csrf')) ?? '';
    const csrfToken = csrfRes.body.data.csrfToken as string;

    const badUpload = await request(app)
      .post('/api/v1/artwork/temp')
      .set('Cookie', [csrfCookie].filter(Boolean))
      .set('X-CSRF-Token', csrfToken)
      .attach('file', Buffer.from('MZ\x90\x00fake'), 'payload.pdf.exe');

    expect(badUpload.status).toBe(422);
    expect(badUpload.body.success).toBe(false);
  });

  it('enforces Production Release Gate and exposes order production contract for Phase 10', async () => {
    const app = await createApp();
    const csrfRes = await request(app).get('/api/v1/auth/csrf-token');
    const csrfCookie =
      (csrfRes.headers['set-cookie'] as string[] | undefined)
        ?.map((c) => c.split(';')[0])
        .find((c) => c.includes('csrf')) ?? '';
    const csrfToken = csrfRes.body.data.csrfToken as string;

    const prodMgrSid = mockAuthenticatedSession(
      ['production_manager'],
      ['artwork.view_all', 'artwork.manage_production'],
      8,
    );

    vi.spyOn(artworkService, 'releaseForProduction').mockRejectedValueOnce(
      new AppError(
        'Artwork is not ready for production release: Valid customer artwork approval has not been recorded.',
        422,
        'ARTWORK_PRODUCTION_GATE_BLOCKED',
      ),
    );

    const blockedRes = await request(app)
      .post('/api/v1/admin/artwork/5/release-production')
      .set('Cookie', [`cl_sid=${prodMgrSid}`, csrfCookie].filter(Boolean))
      .set('X-CSRF-Token', csrfToken);
    expect(blockedRes.status).toBe(422);
    expect(blockedRes.body.error.code).toBe('ARTWORK_PRODUCTION_GATE_BLOCKED');

    vi.spyOn(artworkService, 'getOrderProductionContract').mockResolvedValueOnce({
      orderId: 99,
      orderNumber: 'CLP-ORD-2026-000099',
      allArtworkItemsReady: true,
      items: [
        {
          orderItemId: 15,
          designRequestId: 5,
          requestNumber: 'CLP-ART-2026-000005',
          productNameEn: 'Corporate Business Card',
          productNameBn: 'কর্পোরেট বিজনেস কার্ড',
          quantity: 1000,
          finishedDimensions: '3.5" x 2"',
          printingMethod: 'offset',
          specSummary: {},
          finishingRequirements: ['Matte Lamination'],
          approvedArtworkVersionId: 12,
          approvedVersionNumber: 2,
          approvalId: 4,
          prepressReviewId: 3,
          prepressDecision: 'passed',
          productionReady: true,
          readinessBlockers: [],
          productionFiles: [],
        },
      ],
    });

    const contractRes = await request(app)
      .get('/api/v1/admin/artwork/orders/99/production-contract')
      .set('Cookie', [`cl_sid=${prodMgrSid}`]);
    expect(contractRes.status).toBe(200);
    expect(contractRes.body.data.contract.allArtworkItemsReady).toBe(true);
    expect(contractRes.body.data.contract.items[0].requestNumber).toBe('CLP-ART-2026-000005');
  });

  it('verifies clean-install SQL bundle includes all Phase 08 artwork tables, sequences, and permissions with zero fake data', async () => {
    const sqlPath = path.resolve(process.cwd(), 'deployment/sql/colorlab_printers_install.sql');
    const sql = await fs.readFile(sqlPath, 'utf8');

    for (const table of [
      'artwork_versions',
      'artwork_prepress_reviews',
      'artwork_feedback',
      'artwork_designer_assignments',
      'artwork_temp_uploads',
      'artwork_production_packages',
    ]) {
      expect(sql).toContain(`CREATE TABLE IF NOT EXISTS ${table}`);
    }

    for (const perm of [
      'artwork.view_all',
      'artwork.assign',
      'artwork.design_requests_manage',
      'artwork.prepress_review',
      'artwork.submit_proof',
      'artwork.manage_revisions',
      'artwork.record_customer_approval',
      'artwork.manage_production',
      'artwork.view_history',
      'artwork.manage_storage',
    ]) {
      expect(sql).toContain(`'${perm}'`);
    }

    expect(sql).toContain("'CLP-ART-'");
    expect(sql).not.toMatch(/INSERT INTO design_requests\b/i);
    expect(sql).not.toMatch(/INSERT INTO artwork_versions\b/i);
    expect(sql).not.toMatch(/INSERT INTO artwork_approvals\b/i);
  });
});
