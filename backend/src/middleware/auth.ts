import type { NextFunction, Request, Response } from 'express';
import type { SystemRole } from '../config/constants.js';
import { env, isDatabaseConfigured } from '../config/env.js';
import { AppError } from '../errors/AppError.js';
import { authRepository } from '../modules/auth/auth.repository.js';
import type { AuthContextData } from '../modules/auth/auth.types.js';
import { getSessionCookieOptions } from './security.js';

export const SESSION_COOKIE_NAME = 'cl_sid';
export const ADMIN_SESSION_COOKIE_NAME = 'cl_admin_sid';

export const AUTH_SESSION_ISOLATION_POLICY = Object.freeze({
  storefrontCookieName: SESSION_COOKIE_NAME,
  adminCookieName: ADMIN_SESSION_COOKIE_NAME,
  adminPathHeader: 'x-clp-surface',
  enforceSeparateAdminSession: true,
  disallowCustomerRoleOnAdmin: true,
});

export function isAdminEligibleRoles(roles: readonly SystemRole[]): boolean {
  return roles.some((role) => role !== 'customer');
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContextData;
      authSurface?: 'storefront' | 'admin';
      authError?: 'SESSION_EXPIRED' | 'SESSION_REVOKED' | 'ACCOUNT_INACTIVE' | 'ADMIN_ACCESS_REQUIRED';
    }
  }
}

async function resolveSessionCookie(
  req: Request,
  res: Response,
  cookieName: string,
  surface: 'storefront' | 'admin',
  requireAdminRole: boolean,
): Promise<boolean> {
  const sessionId = req.cookies?.[cookieName];
  if (typeof sessionId !== 'string' || sessionId.length < 32) {
    return false;
  }

  if (!isDatabaseConfigured()) {
    return false;
  }

  const { row, reason } = await authRepository.findSessionWithUser(sessionId);
  if (!row) {
    res.clearCookie(cookieName, getSessionCookieOptions(req));
    if (reason === 'EXPIRED') {
      req.authError = 'SESSION_EXPIRED';
    } else if (reason === 'REVOKED') {
      req.authError = 'SESSION_REVOKED';
    }
    return true;
  }

  if (row.deleted_at || row.status === 'suspended' || row.status === 'locked') {
    res.clearCookie(cookieName, getSessionCookieOptions(req));
    req.authError = 'ACCOUNT_INACTIVE';
    return true;
  }

  const userId = Number(row.user_id);
  const { roles, permissions } = await authRepository.getUserRolesAndPermissions(userId);

  if (requireAdminRole && !isAdminEligibleRoles(roles)) {
    res.clearCookie(cookieName, getSessionCookieOptions(req));
    req.authError = 'ADMIN_ACCESS_REQUIRED';
    return true;
  }

  const summary = authRepository.toUserSummary(row, roles, permissions);

  // Extend rolling idle expiry when more than 60 seconds have elapsed since last activity
  const lastActivityMs = row.last_activity_at ? new Date(row.last_activity_at).getTime() : 0;
  if (Date.now() - lastActivityMs > 60_000) {
    const nextIdle = new Date(Date.now() + env.SESSION_IDLE_TTL_MINUTES * 60 * 1000);
    await authRepository.touchSessionActivity(row.session_id, nextIdle);
  }

  req.auth = {
    sessionId: row.session_id,
    user: summary,
    roles,
    permissions,
    lastReauthAt: row.last_reauth_at ? new Date(row.last_reauth_at).toISOString() : null,
  };
  req.authSurface = surface;
  return true;
}

/**
 * Strictly authenticates against the isolated administration session cookie (`cl_admin_sid`)
 * ONLY. Never falls back to a customer/storefront `cl_sid` cookie.
 */
export async function authenticateAdminOptional(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    await resolveSessionCookie(req, res, ADMIN_SESSION_COOKIE_NAME, 'admin', true);
    next();
  } catch (error) {
    next(error);
  }
}

export async function authenticateOptional(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const isAdminApiPath = (req.originalUrl || req.path || '').startsWith('/api/v1/admin/');
    if (isAdminApiPath && req.cookies?.[ADMIN_SESSION_COOKIE_NAME]) {
      await resolveSessionCookie(req, res, ADMIN_SESSION_COOKIE_NAME, 'admin', true);
      next();
      return;
    }

    await resolveSessionCookie(req, res, SESSION_COOKIE_NAME, 'storefront', false);
    next();
  } catch (error) {
    next(error);
  }
}

export function requireAdminEligible(req: Request, _res: Response, next: NextFunction): void {
  if (!req.auth) {
    if (req.authError === 'ADMIN_ACCESS_REQUIRED') {
      next(
        new AppError(
          'Administrative privileges are required to access this workspace.',
          403,
          'ADMIN_ACCESS_REQUIRED',
        ),
      );
      return;
    }
    next(new AppError('Authentication is required to access this resource.', 401, 'UNAUTHORIZED'));
    return;
  }

  if (!isAdminEligibleRoles(req.auth.roles)) {
    next(
      new AppError(
        'Customer accounts cannot access the administration workspace.',
        403,
        'ADMIN_ACCESS_REQUIRED',
      ),
    );
    return;
  }

  next();
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  if (req.auth) {
    next();
    return;
  }

  if (req.authError === 'SESSION_EXPIRED') {
    next(new AppError('Your session has expired. Please sign in again.', 401, 'SESSION_EXPIRED'));
    return;
  }
  if (req.authError === 'SESSION_REVOKED') {
    next(
      new AppError(
        'Your session was revoked. Please sign in again.',
        401,
        'SESSION_REVOKED',
      ),
    );
    return;
  }

  next(new AppError('Authentication is required to access this resource.', 401, 'UNAUTHORIZED'));
}

export function requireActiveAccount(req: Request, _res: Response, next: NextFunction): void {
  if (!req.auth) {
    next(new AppError('Authentication required.', 401, 'UNAUTHORIZED'));
    return;
  }

  if (req.auth.user.status === 'suspended') {
    next(new AppError('Your account is suspended.', 403, 'ACCOUNT_SUSPENDED'));
    return;
  }
  if (req.auth.user.status === 'locked') {
    next(new AppError('Your account is temporarily locked.', 423, 'ACCOUNT_LOCKED'));
    return;
  }
  if (req.auth.user.status !== 'active') {
    next(new AppError('Your account is not active.', 403, 'ACCOUNT_NOT_ACTIVE'));
    return;
  }

  next();
}

export function requireVerifiedEmail(req: Request, _res: Response, next: NextFunction): void {
  if (!req.auth) {
    next(new AppError('Authentication required.', 401, 'UNAUTHORIZED'));
    return;
  }
  if (!req.auth.user.emailVerifiedAt) {
    next(
      new AppError(
        'Email verification is required to perform this action.',
        403,
        'EMAIL_NOT_VERIFIED',
      ),
    );
    return;
  }
  next();
}

export function requireRecentReauth(req: Request, _res: Response, next: NextFunction): void {
  if (!req.auth) {
    next(new AppError('Authentication required.', 401, 'UNAUTHORIZED'));
    return;
  }

  const reauthMs = req.auth.lastReauthAt ? new Date(req.auth.lastReauthAt).getTime() : 0;
  const maxAgeMs = env.REAUTH_TTL_MINUTES * 60 * 1000;
  if (!reauthMs || Date.now() - reauthMs > maxAgeMs) {
    next(
      new AppError(
        'Please confirm your password before performing this sensitive security action.',
        403,
        'REAUTHENTICATION_REQUIRED',
      ),
    );
    return;
  }
  next();
}

export function requireRole(...allowedRoles: SystemRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      next(new AppError('Authentication required.', 401, 'UNAUTHORIZED'));
      return;
    }

    const hasMatch = req.auth.roles.some((role) => allowedRoles.includes(role));
    if (!hasMatch) {
      next(
        new AppError(
          'You do not have the required role to access this resource.',
          403,
          'FORBIDDEN',
        ),
      );
      return;
    }

    next();
  };
}

export function requirePermission(permissionKey: string) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      next(new AppError('Authentication required.', 401, 'UNAUTHORIZED'));
      return;
    }

    if (req.auth.roles.includes('super_admin')) {
      next();
      return;
    }

    if (!req.auth.permissions.includes(permissionKey)) {
      next(
        new AppError(
          'You do not have permission to perform this action.',
          403,
          'FORBIDDEN',
        ),
      );
      return;
    }

    next();
  };
}

export function requireAnyPermission(...permissionKeys: string[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      next(new AppError('Authentication required.', 401, 'UNAUTHORIZED'));
      return;
    }

    if (req.auth.roles.includes('super_admin')) {
      next();
      return;
    }

    const hasAny = permissionKeys.some((key) => req.auth!.permissions.includes(key));
    if (!hasAny) {
      next(
        new AppError(
          'You do not have permission to access this resource.',
          403,
          'FORBIDDEN',
        ),
      );
      return;
    }

    next();
  };
}

export type ResourceOwnershipResolver = (req: Request) => Promise<{
  allowed: boolean;
  reason?: string;
}>;

export function requireResourceOwnership(resolver: ResourceOwnershipResolver) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) {
        next(new AppError('Authentication required.', 401, 'UNAUTHORIZED'));
        return;
      }

      if (req.auth.roles.includes('super_admin')) {
        next();
        return;
      }

      const verdict = await resolver(req);
      if (!verdict.allowed) {
        next(
          new AppError(
            verdict.reason || 'You do not have access to this resource record.',
            403,
            'FORBIDDEN',
          ),
        );
        return;
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}
