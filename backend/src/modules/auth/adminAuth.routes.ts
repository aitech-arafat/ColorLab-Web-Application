import { Router, type NextFunction, type Request, type Response } from 'express';
import { env } from '../../config/env.js';
import { coreHookRegistry } from '../../core/hooks/hookRegistry.js';
import { AppError } from '../../errors/AppError.js';
import {
  ADMIN_SESSION_COOKIE_NAME,
  authenticateAdminOptional,
  isAdminEligibleRoles,
  requireActiveAccount,
  requireAdminEligible,
  requireAuth,
} from '../../middleware/auth.js';
import { csrfProtection, issueCsrfToken } from '../../middleware/csrf.js';
import { createRateLimiter, getSessionCookieOptions } from '../../middleware/security.js';
import { validateRequest } from '../../middleware/validate.js';
import { authRepository } from './auth.repository.js';
import { authService } from './auth.service.js';
import type { RequestMeta } from './auth.types.js';
import {
  changePasswordSchema,
  loginSchema,
  reauthSchema,
} from './auth.validator.js';

function getRequestMeta(req: Request): RequestMeta {
  return {
    ipAddress: req.ip || req.socket.remoteAddress || '0.0.0.0',
    userAgent: req.get('user-agent') || 'unknown',
  };
}

const adminLoginRateLimiter = createRateLimiter({
  windowMs: 15 * 60_000,
  maxRequests: 10,
  keyPrefix: 'admin-auth-login',
  keyGenerator: (req) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    return `${req.ip || 'unknown'}:${email}`;
  },
});

/**
 * Isolated Administration Authentication Router (`/api/v1/admin/auth/*`).
 * Reuses the single authoritative `users` table, bcrypt password hashes, lockout policy,
 * CSRF protection, and audit logging — while issuing and reading strictly the separate
 * `cl_admin_sid` cookie so admin and customer portal sessions remain isolated.
 */
export const adminAuthRouter = Router();

adminAuthRouter.get('/csrf-token', (req: Request, res: Response) => {
  const csrfToken = issueCsrfToken(req, res);
  res.status(200).json({
    success: true,
    data: { csrfToken },
  });
});

adminAuthRouter.get(
  '/me',
  authenticateAdminOptional,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.auth) {
        const code = req.authError ?? 'UNAUTHORIZED';
        res.status(code === 'ADMIN_ACCESS_REQUIRED' ? 403 : 401).json({
          success: false,
          error: {
            code,
            message:
              code === 'SESSION_EXPIRED'
                ? 'Your administrative session has expired. Please sign in again.'
                : code === 'ADMIN_ACCESS_REQUIRED'
                  ? 'Administrative privileges are required.'
                  : 'No active administrative session.',
          },
        });
        return;
      }

      await authRepository.ensureApplicationInstalled();

      res.status(200).json({
        success: true,
        data: {
          user: req.auth.user,
          lastReauthAt: req.auth.lastReauthAt,
          surface: 'admin',
        },
      });
    } catch (error) {
      next(error);
    }
  },
);

adminAuthRouter.post(
  '/login',
  csrfProtection,
  adminLoginRateLimiter,
  validateRequest({ body: loginSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const meta = getRequestMeta(req);
      const result = await authService.login(req.body, meta);

      if (!isAdminEligibleRoles(result.user.roles)) {
        // Immediately revoke the newly created session so customer accounts cannot hold admin sessions
        await authService.logout(result.sessionId, result.user.id, meta).catch(() => undefined);
        await authRepository.recordSecurityEvent({
          userId: result.user.id,
          eventType: 'ADMIN_LOGIN_DENIED_CUSTOMER_ROLE',
          severity: 'warning',
          ipAddress: meta.ipAddress,
        }).catch(() => undefined);
        throw new AppError(
          'This account does not have permission to access the administration workspace.',
          403,
          'ADMIN_ACCESS_REQUIRED',
        );
      }

      const maxAgeMs = env.SESSION_ABSOLUTE_TTL_HOURS * 60 * 60 * 1000;
      res.cookie(ADMIN_SESSION_COOKIE_NAME, result.sessionId, getSessionCookieOptions(req, maxAgeMs));
      const csrfToken = issueCsrfToken(req, res);

      await coreHookRegistry.doAction('auth.admin_login.succeeded', {
        userId: result.user.id,
        roles: result.user.roles,
        timestamp: new Date().toISOString(),
      });

      res.status(200).json({
        success: true,
        data: {
          user: result.user,
          csrfToken,
          surface: 'admin',
        },
      });
    } catch (error) {
      next(error);
    }
  },
);

adminAuthRouter.post(
  '/logout',
  csrfProtection,
  authenticateAdminOptional,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (req.auth) {
        await authService.logout(req.auth.sessionId, req.auth.user.id, getRequestMeta(req));
        await coreHookRegistry.doAction('auth.admin_logout.completed', {
          userId: req.auth.user.id,
          timestamp: new Date().toISOString(),
        });
      }
      // Clear ONLY the admin session cookie — customer storefront session remains untouched
      res.clearCookie(ADMIN_SESSION_COOKIE_NAME, getSessionCookieOptions(req));
      res.status(200).json({
        success: true,
        data: { loggedOut: true, surface: 'admin' },
      });
    } catch (error) {
      next(error);
    }
  },
);

adminAuthRouter.post(
  '/logout-all',
  csrfProtection,
  authenticateAdminOptional,
  requireAuth,
  requireAdminEligible,
  requireActiveAccount,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const revokedCount = await authService.logoutAll(req.auth!.user.id, getRequestMeta(req));
      res.clearCookie(ADMIN_SESSION_COOKIE_NAME, getSessionCookieOptions(req));
      res.status(200).json({
        success: true,
        data: { loggedOutAll: true, revokedCount },
      });
    } catch (error) {
      next(error);
    }
  },
);

adminAuthRouter.post(
  '/reauthenticate',
  csrfProtection,
  authenticateAdminOptional,
  requireAuth,
  requireAdminEligible,
  requireActiveAccount,
  validateRequest({ body: reauthSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await authService.reauthenticate(
        req.auth!.user.id,
        req.auth!.sessionId,
        req.body.password,
        getRequestMeta(req),
      );
      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  },
);

adminAuthRouter.post(
  '/change-password',
  csrfProtection,
  authenticateAdminOptional,
  requireAuth,
  requireAdminEligible,
  requireActiveAccount,
  validateRequest({ body: changePasswordSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { newSessionId } = await authService.changePassword(
        req.auth!.user.id,
        req.auth!.sessionId,
        req.body.currentPassword,
        req.body.newPassword,
        getRequestMeta(req),
      );
      const maxAgeMs = env.SESSION_ABSOLUTE_TTL_HOURS * 60 * 60 * 1000;
      res.cookie(ADMIN_SESSION_COOKIE_NAME, newSessionId, getSessionCookieOptions(req, maxAgeMs));
      res.status(200).json({
        success: true,
        data: { changed: true },
      });
    } catch (error) {
      next(error);
    }
  },
);

adminAuthRouter.get(
  '/sessions',
  authenticateAdminOptional,
  requireAuth,
  requireAdminEligible,
  requireActiveAccount,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const sessions = await authService.listSessions(req.auth!.user.id, req.auth!.sessionId);
      res.status(200).json({
        success: true,
        data: { sessions },
      });
    } catch (error) {
      next(error);
    }
  },
);
