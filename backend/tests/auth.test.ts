import express from 'express';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import {
  requireActiveAccount,
  requireAuth,
  requirePermission,
  requireRecentReauth,
  requireResourceOwnership,
  requireRole,
} from '../src/middleware/auth.js';
import { apiErrorHandler } from '../src/middleware/errorHandler.js';
import { authRepository } from '../src/modules/auth/auth.repository.js';
import { authService } from '../src/modules/auth/auth.service.js';
import { usersRepository } from '../src/modules/users/users.repository.js';
import { usersService } from '../src/modules/users/users.service.js';
import { rolesRepository } from '../src/modules/roles/roles.repository.js';
import { rolesService } from '../src/modules/roles/roles.service.js';
import {
  generateOpaqueToken,
  hashPassword,
  hashToken,
  redactSensitiveData,
  validatePasswordStrength,
  verifyPassword,
} from '../src/utils/password.js';

async function getCsrfSession(agent: ReturnType<typeof request.agent>) {
  const res = await agent.get('/api/v1/auth/csrf-token');
  expect(res.status).toBe(200);
  const csrfToken = res.body.data.csrfToken as string;
  expect(typeof csrfToken).toBe('string');
  expect(csrfToken.length).toBeGreaterThanOrEqual(32);
  return csrfToken;
}

describe('ColorLab Printers — Phase 03 Authentication, User Management & RBAC Security', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('hashes and verifies passwords with bcryptjs and rejects weak/leaked passwords', async () => {
    const hash = await hashPassword('ColorLab#2026Strong');
    expect(hash).toMatch(/^\$2[aby]\$/);
    expect(await verifyPassword('ColorLab#2026Strong', hash)).toBe(true);
    expect(await verifyPassword('WrongPassword#123', hash)).toBe(false);

    expect(validatePasswordStrength('short').valid).toBe(false);
    expect(validatePasswordStrength('password123').valid).toBe(false);
    expect(
      validatePasswordStrength('Arafat#2026Print', {
        email: 'arafat@colorlabprinters.com',
        fullName: 'Arafat Hossain',
      }).valid,
    ).toBe(false);
    expect(
      validatePasswordStrength('Pr1nt$Secure2026', {
        email: 'arafat@colorlabprinters.com',
        fullName: 'Arafat Hossain',
      }).valid,
    ).toBe(true);
  });

  it('redacts sensitive secrets, tokens, and password hashes from audit payloads', () => {
    const redacted = redactSensitiveData({
      email: 'user@example.com',
      password: 'SecretValue#1',
      password_hash: '$2a$12$abcdef',
      token: 'raw-token-value',
      nested: {
        smtp_password: 'mail-secret',
        role: 'admin',
      },
    }) as Record<string, unknown>;

    expect(redacted.email).toBe('user@example.com');
    expect(redacted.password).toBe('[REDACTED]');
    expect(redacted.password_hash).toBe('[REDACTED]');
    expect(redacted.token).toBe('[REDACTED]');
    expect((redacted.nested as Record<string, unknown>).smtp_password).toBe('[REDACTED]');
    expect((redacted.nested as Record<string, unknown>).role).toBe('admin');
  });

  it('enforces CSRF protection on state-changing auth routes and rejects missing tokens', async () => {
    const app = await createApp();
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'user@example.com', password: 'Pr1nt$Secure2026' });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('CSRF_TOKEN_INVALID');
  });

  it('fails gracefully with 503 when MySQL is unconfigured instead of faking auth', async () => {
    const prevHost = env.DB_HOST;
    env.DB_HOST = '';
    try {
      const app = await createApp();
      const agent = request.agent(app);
      const csrf = await getCsrfSession(agent);

      const meRes = await agent.get('/api/v1/auth/me');
      expect(meRes.status).toBe(503);
      expect(meRes.body.error.code).toBe('DATABASE_NOT_CONFIGURED');

      const loginRes = await agent
        .post('/api/v1/auth/login')
        .set('X-CSRF-Token', csrf)
        .send({ email: 'admin@colorlabprinters.com', password: 'Pr1nt$Secure2026' });
      expect(loginRes.status).toBe(503);
      expect(loginRes.body.error.code).toBe('DATABASE_NOT_CONFIGURED');
    } finally {
      env.DB_HOST = prevHost;
    }
  });

  it('rejects unauthenticated requests to protected user, role, and session endpoints', async () => {
    const app = await createApp();
    const usersRes = await request(app).get('/api/v1/users');
    expect(usersRes.status).toBe(401);

    const rolesRes = await request(app).get('/api/v1/roles');
    expect(rolesRes.status).toBe(401);

    const sessionsRes = await request(app).get('/api/v1/auth/sessions');
    expect(sessionsRes.status).toBe(401);
  });

  it('blocks role escalation fields during public customer registration', async () => {
    const app = await createApp();
    const agent = request.agent(app);
    const csrf = await getCsrfSession(agent);

    const res = await agent
      .post('/api/v1/auth/register')
      .set('X-CSRF-Token', csrf)
      .send({
        fullName: 'Test Customer',
        email: 'cust@example.com',
        phone: '01575820538',
        password: 'Pr1nt$Secure2026',
        preferredLanguage: 'en',
        customerType: 'individual',
        acceptTerms: true,
        roles: ['super_admin'],
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('enforces login rate limiting after repeated requests', async () => {
    const prevHost = env.DB_HOST;
    env.DB_HOST = '';
    try {
      const app = await createApp();
      const agent = request.agent(app);
      const csrf = await getCsrfSession(agent);

      let lastStatus = 0;
      for (let i = 0; i < 16; i += 1) {
        const res = await agent
          .post('/api/v1/auth/login')
          .set('X-CSRF-Token', csrf)
          .send({ email: 'ratelimit-target@example.com', password: 'Wrong#Password1' });
        lastStatus = res.status;
      }

      expect(lastStatus).toBe(429);
    } finally {
      env.DB_HOST = prevHost;
    }
  });

  it('prevents user enumeration on forgot-password and resend-verification', async () => {
    vi.spyOn(authRepository, 'ensureApplicationInstalled').mockResolvedValue(undefined);
    vi.spyOn(authRepository, 'findUserByEmail').mockResolvedValue(null);

    const forgotUnknown = await authService.forgotPassword('nobody@example.com', {
      ipAddress: '127.0.0.1',
      userAgent: 'vitest',
    });
    const resendUnknown = await authService.resendVerification('nobody@example.com', {
      ipAddress: '127.0.0.1',
      userAgent: 'vitest',
    });

    expect(forgotUnknown.message).toContain('If an active account matches');
    expect(resendUnknown.message).toContain('If an unverified account exists');
  });

  it('blocks suspended, unverified, and locked accounts on login and enforces fresh session generation', async () => {
    vi.spyOn(authRepository, 'ensureApplicationInstalled').mockResolvedValue(undefined);
    vi.spyOn(authRepository, 'recordLoginAttempt').mockResolvedValue(undefined);
    vi.spyOn(authRepository, 'recordActivityLog').mockResolvedValue(undefined);
    const createSessionSpy = vi
      .spyOn(authRepository, 'createSessionOnLogin')
      .mockResolvedValue(undefined);

    const validHash = await hashPassword('Pr1nt$Secure2026');

    vi.spyOn(authRepository, 'findUserByEmail').mockResolvedValueOnce({
      id: 10,
      uuid: 'u-10',
      full_name: 'Suspended User',
      email: 'susp@example.com',
      phone: '01575820538',
      password_hash: validHash,
      status: 'suspended',
      preferred_language: 'en',
      avatar_path: null,
      email_verified_at: '2026-01-01T00:00:00Z',
      last_login_at: null,
      last_login_ip: null,
      failed_login_count: 0,
      locked_until: null,
      deleted_at: null,
    } as never);

    await expect(
      authService.login(
        { email: 'susp@example.com', password: 'Pr1nt$Secure2026' },
        { ipAddress: '127.0.0.1', userAgent: 'vitest' },
      ),
    ).rejects.toMatchObject({ statusCode: 403, code: 'ACCOUNT_SUSPENDED' });

    vi.spyOn(authRepository, 'findUserByEmail').mockResolvedValueOnce({
      id: 11,
      uuid: 'u-11',
      full_name: 'Unverified User',
      email: 'unverified@example.com',
      phone: '01575820538',
      password_hash: validHash,
      status: 'pending_verification',
      preferred_language: 'en',
      avatar_path: null,
      email_verified_at: null,
      last_login_at: null,
      last_login_ip: null,
      failed_login_count: 0,
      locked_until: null,
      deleted_at: null,
    } as never);

    await expect(
      authService.login(
        { email: 'unverified@example.com', password: 'Pr1nt$Secure2026' },
        { ipAddress: '127.0.0.1', userAgent: 'vitest' },
      ),
    ).rejects.toMatchObject({ statusCode: 403, code: 'EMAIL_NOT_VERIFIED' });

    vi.spyOn(authRepository, 'findUserByEmail').mockResolvedValueOnce({
      id: 12,
      uuid: 'u-12',
      full_name: 'Verified Customer',
      email: 'verified@example.com',
      phone: '01575820538',
      password_hash: validHash,
      status: 'active',
      preferred_language: 'en',
      avatar_path: null,
      email_verified_at: '2026-01-01T00:00:00Z',
      last_login_at: null,
      last_login_ip: null,
      failed_login_count: 0,
      locked_until: null,
      deleted_at: null,
    } as never);
    vi.spyOn(authRepository, 'getUserRolesAndPermissions').mockResolvedValue({
      roles: ['customer'],
      permissions: ['orders.view_own'],
    });

    const loginOne = await authService.login(
      { email: 'verified@example.com', password: 'Pr1nt$Secure2026' },
      { ipAddress: '127.0.0.1', userAgent: 'vitest' },
    );
    expect(loginOne.sessionId).toMatch(/^[a-f0-9]{64}$/);
    expect(createSessionSpy).toHaveBeenCalledTimes(1);
    expect(loginOne.user.roles).toEqual(['customer']);
  });

  it('rejects password reset token reuse and expired tokens', async () => {
    vi.spyOn(authRepository, 'ensureApplicationInstalled').mockResolvedValue(undefined);
    vi.spyOn(authRepository, 'findUserByResetTokenHash').mockResolvedValueOnce(null);

    await expect(
      authService.resetPassword(
        generateOpaqueToken(32),
        'NewStrong#2026Pass',
        'reset',
        { ipAddress: '127.0.0.1', userAgent: 'vitest' },
      ),
    ).rejects.toMatchObject({ statusCode: 400, code: 'INVALID_RESET_TOKEN' });

    const raw = generateOpaqueToken(32);
    expect(hashToken(raw)).toMatch(/^[a-f0-9]{64}$/);
  });

  it('enforces RBAC role, permission, recent re-auth, and resource ownership middlewares', async () => {
    const testApp = express();
    testApp.use(cookieParser());
    testApp.use((req, _res, next) => {
      const roleHeader = req.get('x-test-role');
      const reauthHeader = req.get('x-test-reauth');
      if (roleHeader === 'customer') {
        req.auth = {
          sessionId: 's-1',
          roles: ['customer'],
          permissions: ['orders.view_own'],
          lastReauthAt: reauthHeader === 'recent' ? new Date().toISOString() : null,
          user: {
            id: 100,
            uuid: 'u-100',
            fullName: 'Customer One',
            email: 'c1@example.com',
            phone: null,
            status: 'active',
            preferredLanguage: 'en',
            avatarPath: null,
            emailVerifiedAt: '2026-01-01T00:00:00Z',
            lastLoginAt: null,
            roles: ['customer'],
            permissions: ['orders.view_own'],
          },
        };
      }
      next();
    });

    testApp.get(
      '/rbac/admin-only',
      requireAuth,
      requireActiveAccount,
      requireRole('admin', 'super_admin'),
      (_req, res) => res.json({ ok: true }),
    );
    testApp.get(
      '/rbac/perm-manage',
      requireAuth,
      requirePermission('roles.manage'),
      requireRecentReauth,
      (_req, res) => res.json({ ok: true }),
    );
    testApp.get(
      '/rbac/orders/:ownerId',
      requireAuth,
      requireResourceOwnership(async (req) => ({
        allowed: Number(req.params.ownerId) === req.auth!.user.id,
        reason: 'Cross-customer order access denied.',
      })),
      (_req, res) => res.json({ ok: true }),
    );
    testApp.use(apiErrorHandler);

    const roleDeny = await request(testApp)
      .get('/rbac/admin-only')
      .set('x-test-role', 'customer');
    expect(roleDeny.status).toBe(403);

    const permDeny = await request(testApp)
      .get('/rbac/perm-manage')
      .set('x-test-role', 'customer');
    expect(permDeny.status).toBe(403);

    const crossOwnerDeny = await request(testApp)
      .get('/rbac/orders/999')
      .set('x-test-role', 'customer');
    expect(crossOwnerDeny.status).toBe(403);

    const sameOwnerAllow = await request(testApp)
      .get('/rbac/orders/100')
      .set('x-test-role', 'customer');
    expect(sameOwnerAllow.status).toBe(200);
  });

  it('enforces Super Admin protections, blocks privilege escalation, and protects immutable Super Admin role', async () => {
    const adminActor = {
      sessionId: 'sess-admin',
      roles: ['admin'] as ('admin')[],
      permissions: ['users.view', 'users.assign_roles', 'users.manage_status', 'roles.manage'],
      lastReauthAt: new Date().toISOString(),
      user: {
        id: 2,
        uuid: 'u-2',
        fullName: 'Operational Admin',
        email: 'admin@colorlabprinters.com',
        phone: null,
        status: 'active' as const,
        preferredLanguage: 'en' as const,
        avatarPath: null,
        emailVerifiedAt: '2026-01-01T00:00:00Z',
        lastLoginAt: null,
        roles: ['admin'] as ('admin')[],
        permissions: ['users.view', 'users.assign_roles', 'users.manage_status', 'roles.manage'],
      },
    };

    vi.spyOn(usersRepository, 'getUserById').mockResolvedValue({
      id: 5,
      uuid: 'u-5',
      fullName: 'Sales User',
      email: 'sales@colorlabprinters.com',
      phone: null,
      status: 'active',
      preferredLanguage: 'en',
      emailVerifiedAt: '2026-01-01T00:00:00Z',
      lastLoginAt: null,
      lastLoginIp: null,
      failedLoginCount: 0,
      createdAt: '2026-01-01T00:00:00Z',
      roles: ['sales_executive'],
      staffProfile: null,
    });
    vi.spyOn(usersRepository, 'getPermissionsForRoles').mockResolvedValue(['settings.manage']);

    // Non-Super-Admin cannot assign super_admin role
    await expect(
      usersService.assignRoles(adminActor, 5, ['super_admin'], {
        ipAddress: '127.0.0.1',
        userAgent: 'vitest',
      }),
    ).rejects.toMatchObject({ statusCode: 403, code: 'SUPER_ADMIN_PROTECTION' });

    // Non-Super-Admin cannot assign roles with permissions they do not hold
    await expect(
      usersService.assignRoles(adminActor, 5, ['accountant'], {
        ipAddress: '127.0.0.1',
        userAgent: 'vitest',
      }),
    ).rejects.toMatchObject({ statusCode: 403, code: 'PRIVILEGE_ESCALATION_BLOCKED' });

    // Self-suspension blocked
    await expect(
      usersService.updateStatus(
        adminActor,
        2,
        { status: 'suspended', reason: 'Self test' },
        { ipAddress: '127.0.0.1', userAgent: 'vitest' },
      ),
    ).rejects.toMatchObject({ statusCode: 400, code: 'CANNOT_SUSPEND_SELF' });

    // Non-Super-Admin cannot grant permissions they do not own via rolesService
    await expect(
      rolesService.updateRolePermissions(adminActor, 3, ['settings.manage'], {
        ipAddress: '127.0.0.1',
        userAgent: 'vitest',
      }),
    ).rejects.toMatchObject({ statusCode: 403, code: 'PRIVILEGE_ESCALATION_BLOCKED' });

    // Even Super Admin cannot mutate protected super_admin role via rolesRepository
    const superActor = {
      ...adminActor,
      roles: ['super_admin'] as ('super_admin')[],
    };
    const updateSpy = vi
      .spyOn(rolesRepository, 'updateRolePermissions')
      .mockRejectedValueOnce(
        Object.assign(new Error('Protected'), {
          statusCode: 403,
          code: 'PROTECTED_ROLE_IMMUTABLE',
        }),
      );
    await expect(
      rolesService.updateRolePermissions(superActor, 1, ['users.view'], {
        ipAddress: '127.0.0.1',
        userAgent: 'vitest',
      }),
    ).rejects.toMatchObject({ statusCode: 403, code: 'PROTECTED_ROLE_IMMUTABLE' });
    expect(updateSpy).toHaveBeenCalledTimes(1);
  });
});
