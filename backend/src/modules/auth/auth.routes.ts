import { Router } from 'express';
import {
  authenticateOptional,
  requireActiveAccount,
  requireAuth,
} from '../../middleware/auth.js';
import { csrfProtection } from '../../middleware/csrf.js';
import { createRateLimiter } from '../../middleware/security.js';
import { validateRequest } from '../../middleware/validate.js';
import { authController } from './auth.controller.js';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  reauthSchema,
  registerSchema,
  resendVerificationSchema,
  resetPasswordSchema,
  updateProfileSchema,
  verifyEmailSchema,
} from './auth.validator.js';

export const authRouter = Router();

const loginRateLimiter = createRateLimiter({
  windowMs: 15 * 60_000,
  maxRequests: 15,
  keyPrefix: 'auth-login',
  keyGenerator: (req) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    return `${req.ip || 'unknown'}:${email}`;
  },
});

const registerRateLimiter = createRateLimiter({
  windowMs: 15 * 60_000,
  maxRequests: 10,
  keyPrefix: 'auth-register',
});

const recoveryRateLimiter = createRateLimiter({
  windowMs: 15 * 60_000,
  maxRequests: 8,
  keyPrefix: 'auth-recovery',
});

authRouter.get('/csrf-token', (req, res) => authController.getCsrfToken(req, res));

authRouter.get('/me', authenticateOptional, (req, res, next) =>
  authController.me(req, res, next),
);

authRouter.post(
  '/register',
  csrfProtection,
  registerRateLimiter,
  validateRequest({ body: registerSchema }),
  (req, res, next) => authController.register(req, res, next),
);

authRouter.post(
  '/verify-email',
  csrfProtection,
  recoveryRateLimiter,
  validateRequest({ body: verifyEmailSchema }),
  (req, res, next) => authController.verifyEmail(req, res, next),
);

authRouter.post(
  '/resend-verification',
  csrfProtection,
  recoveryRateLimiter,
  validateRequest({ body: resendVerificationSchema }),
  (req, res, next) => authController.resendVerification(req, res, next),
);

authRouter.post(
  '/login',
  csrfProtection,
  loginRateLimiter,
  validateRequest({ body: loginSchema }),
  (req, res, next) => authController.login(req, res, next),
);

authRouter.post(
  '/forgot-password',
  csrfProtection,
  recoveryRateLimiter,
  validateRequest({ body: forgotPasswordSchema }),
  (req, res, next) => authController.forgotPassword(req, res, next),
);

authRouter.post(
  '/reset-password',
  csrfProtection,
  recoveryRateLimiter,
  validateRequest({ body: resetPasswordSchema }),
  (req, res, next) => authController.resetPassword(req, res, next),
);

authRouter.post('/logout', csrfProtection, authenticateOptional, (req, res, next) =>
  authController.logout(req, res, next),
);

authRouter.post(
  '/logout-all',
  csrfProtection,
  authenticateOptional,
  requireAuth,
  requireActiveAccount,
  (req, res, next) => authController.logoutAll(req, res, next),
);

authRouter.post(
  '/change-password',
  csrfProtection,
  authenticateOptional,
  requireAuth,
  requireActiveAccount,
  validateRequest({ body: changePasswordSchema }),
  (req, res, next) => authController.changePassword(req, res, next),
);

authRouter.post(
  '/reauthenticate',
  csrfProtection,
  authenticateOptional,
  requireAuth,
  requireActiveAccount,
  validateRequest({ body: reauthSchema }),
  (req, res, next) => authController.reauthenticate(req, res, next),
);

authRouter.patch(
  '/profile',
  csrfProtection,
  authenticateOptional,
  requireAuth,
  requireActiveAccount,
  validateRequest({ body: updateProfileSchema }),
  (req, res, next) => authController.updateProfile(req, res, next),
);

authRouter.get(
  '/sessions',
  authenticateOptional,
  requireAuth,
  requireActiveAccount,
  (req, res, next) => authController.listSessions(req, res, next),
);

authRouter.delete(
  '/sessions/:sessionId',
  csrfProtection,
  authenticateOptional,
  requireAuth,
  requireActiveAccount,
  (req, res, next) => authController.revokeSession(req, res, next),
);
