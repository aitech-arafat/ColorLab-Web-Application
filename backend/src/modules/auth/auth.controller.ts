import type { NextFunction, Request, Response } from 'express';
import { env } from '../../config/env.js';
import { SESSION_COOKIE_NAME } from '../../middleware/auth.js';
import { issueCsrfToken } from '../../middleware/csrf.js';
import { getSessionCookieOptions } from '../../middleware/security.js';
import { hashToken } from '../../utils/password.js';
import { cartRepository } from '../cart/cart.repository.js';
import { CART_COOKIE_NAME, cartService } from '../cart/cart.service.js';
import { authRepository } from './auth.repository.js';
import { authService } from './auth.service.js';
import type { RequestMeta } from './auth.types.js';

function getRequestMeta(req: Request): RequestMeta {
  return {
    ipAddress: req.ip || req.socket.remoteAddress || '0.0.0.0',
    userAgent: req.get('user-agent') || 'unknown',
  };
}

export class AuthController {
  getCsrfToken(req: Request, res: Response): void {
    const csrfToken = issueCsrfToken(req, res);
    res.status(200).json({
      success: true,
      data: { csrfToken },
    });
  }

  async register(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await authService.registerCustomer(req.body, getRequestMeta(req));
      res.status(201).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async verifyEmail(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await authService.verifyEmail(
        req.body.token,
        req.body.mode ?? 'verify',
        getRequestMeta(req),
      );
      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async resendVerification(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await authService.resendVerification(req.body.email, getRequestMeta(req));
      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async login(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await authService.login(req.body, getRequestMeta(req));
      const guestCartRaw = req.cookies?.[CART_COOKIE_NAME];
      if (typeof guestCartRaw === 'string' && guestCartRaw.length >= 24) {
        try {
          const customer = await cartRepository.ensureCustomerForUser(result.user.id);
          await cartService.mergeGuestCartIntoCustomerCart(
            hashToken(guestCartRaw),
            Number(customer.id),
            customer.customer_group_id ? Number(customer.customer_group_id) : null,
          );
          res.clearCookie(CART_COOKIE_NAME, getSessionCookieOptions(req));
        } catch {
          // Guest cart merge failures should not block authenticated sign-in
        }
      }
      const maxAgeMs = env.SESSION_ABSOLUTE_TTL_HOURS * 60 * 60 * 1000;
      res.cookie(SESSION_COOKIE_NAME, result.sessionId, getSessionCookieOptions(req, maxAgeMs));
      const csrfToken = issueCsrfToken(req, res);

      res.status(200).json({
        success: true,
        data: {
          user: result.user,
          csrfToken,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async logout(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (req.auth) {
        await authService.logout(req.auth.sessionId, req.auth.user.id, getRequestMeta(req));
      }
      res.clearCookie(SESSION_COOKIE_NAME, getSessionCookieOptions(req));
      res.status(200).json({
        success: true,
        data: { loggedOut: true },
      });
    } catch (error) {
      next(error);
    }
  }

  async logoutAll(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const revokedCount = await authService.logoutAll(req.auth!.user.id, getRequestMeta(req));
      res.clearCookie(SESSION_COOKIE_NAME, getSessionCookieOptions(req));
      res.status(200).json({
        success: true,
        data: { loggedOutAll: true, revokedCount },
      });
    } catch (error) {
      next(error);
    }
  }

  async me(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await authRepository.ensureApplicationInstalled();
      if (!req.auth) {
        res.status(401).json({
          success: false,
          error: {
            code: req.authError ?? 'UNAUTHORIZED',
            message:
              req.authError === 'SESSION_EXPIRED'
                ? 'Your session has expired. Please sign in again.'
                : 'No active authenticated session.',
          },
        });
        return;
      }

      res.status(200).json({
        success: true,
        data: {
          user: req.auth.user,
          lastReauthAt: req.auth.lastReauthAt,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async forgotPassword(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await authService.forgotPassword(req.body.email, getRequestMeta(req));
      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async resetPassword(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await authService.resetPassword(
        req.body.token,
        req.body.newPassword,
        req.body.mode ?? 'reset',
        getRequestMeta(req),
      );
      res.clearCookie(SESSION_COOKIE_NAME, getSessionCookieOptions(req));
      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async changePassword(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { newSessionId } = await authService.changePassword(
        req.auth!.user.id,
        req.auth!.sessionId,
        req.body.currentPassword,
        req.body.newPassword,
        getRequestMeta(req),
      );

      const maxAgeMs = env.SESSION_ABSOLUTE_TTL_HOURS * 60 * 60 * 1000;
      res.cookie(SESSION_COOKIE_NAME, newSessionId, getSessionCookieOptions(req, maxAgeMs));
      res.status(200).json({
        success: true,
        data: { changed: true },
      });
    } catch (error) {
      next(error);
    }
  }

  async reauthenticate(req: Request, res: Response, next: NextFunction): Promise<void> {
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
  }

  async updateProfile(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await authService.updateProfile(
        req.auth!.user.id,
        req.body,
        getRequestMeta(req),
      );
      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async listSessions(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const sessions = await authService.listSessions(req.auth!.user.id, req.auth!.sessionId);
      res.status(200).json({
        success: true,
        data: { sessions },
      });
    } catch (error) {
      next(error);
    }
  }

  async revokeSession(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const sessionId = String(req.params.sessionId || '');
      await authService.revokeOwnSession(req.auth!.user.id, sessionId, getRequestMeta(req));
      if (sessionId === req.auth!.sessionId) {
        res.clearCookie(SESSION_COOKIE_NAME, getSessionCookieOptions(req));
      }
      res.status(200).json({
        success: true,
        data: { revoked: true },
      });
    } catch (error) {
      next(error);
    }
  }
}

export const authController = new AuthController();
