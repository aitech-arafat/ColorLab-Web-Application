import crypto from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { AppError } from '../../errors/AppError.js';
import { csrfProtection } from '../../middleware/csrf.js';
import {
  createRateLimiter,
  getRequestMeta,
  getSessionCookieOptions,
} from '../../middleware/security.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import {
  signInstallSessionCookie,
  verifyInstallSessionCookie,
} from './installer.pure.js';
import { installerService } from './installer.service.js';

const INSTALL_COOKIE_NAME = 'cl_install_session';
const INSTALL_SESSION_TTL_MS = 45 * 60 * 1000;

export const installerRouter = Router();

const authLimiter = createRateLimiter({
  windowMs: 15 * 60_000,
  maxRequests: 10,
  keyPrefix: 'install-auth',
});

const stepLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 40,
  keyPrefix: 'install-step',
});

function requireInstallSession(req: Request, _res: Response, next: NextFunction): void {
  const secret = (process.env.INSTALL_SETUP_SECRET ?? '').trim();
  if (!secret || secret.length < 16) {
    next(
      new AppError(
        'INSTALL_SETUP_SECRET (minimum 16 characters) is not configured on the server.',
        503,
        'SETUP_SECRET_NOT_CONFIGURED',
      ),
    );
    return;
  }
  const verified = verifyInstallSessionCookie(req.cookies?.[INSTALL_COOKIE_NAME], secret);
  if (!verified.valid) {
    next(
      new AppError(
        'Installation authorization session missing or expired. Re-enter the setup key.',
        401,
        'INSTALL_SESSION_REQUIRED',
      ),
    );
    return;
  }
  next();
}

// Public safe status endpoint (never reveals secrets, hostnames, usernames, or paths)
installerRouter.get(
  '/status',
  asyncHandler(async (req: Request, res: Response) => {
    const status = await installerService.getPublicStatus();
    const secret = (process.env.INSTALL_SETUP_SECRET ?? '').trim();
    const authorized =
      !status.installed && secret.length >= 16
        ? verifyInstallSessionCookie(req.cookies?.[INSTALL_COOKIE_NAME], secret).valid
        : false;
    res.status(200).json({ success: true, data: { ...status, authorized } });
  }),
);

// Step 1 — Setup Authorization
installerRouter.post(
  '/authorize',
  authLimiter,
  csrfProtection,
  asyncHandler(async (req: Request, res: Response) => {
    const body = z
      .object({ setupKey: z.string().min(1).max(256) })
      .strict()
      .parse(req.body);

    const result = await installerService.authorizeSetup(body.setupKey);
    const secret = (process.env.INSTALL_SETUP_SECRET ?? '').trim();
    const nonce = crypto.randomBytes(24).toString('hex');
    const cookieValue = signInstallSessionCookie(nonce, secret, Date.now() + INSTALL_SESSION_TTL_MS);

    res.cookie(INSTALL_COOKIE_NAME, cookieValue, getSessionCookieOptions(req, INSTALL_SESSION_TTL_MS));
    res.status(200).json({ success: true, data: result });
  }),
);

// Protected session checkpoint retrieval
installerRouter.get(
  '/state',
  stepLimiter,
  requireInstallSession,
  asyncHandler(async (_req: Request, res: Response) => {
    const data = await installerService.getSessionState();
    res.status(200).json({ success: true, data });
  }),
);

// Step 2 — Requirements Check
installerRouter.get(
  '/requirements',
  stepLimiter,
  requireInstallSession,
  asyncHandler(async (_req: Request, res: Response) => {
    const data = await installerService.runRequirementsCheck();
    res.status(200).json({ success: true, data });
  }),
);

installerRouter.post(
  '/requirements/confirm',
  stepLimiter,
  csrfProtection,
  requireInstallSession,
  asyncHandler(async (_req: Request, res: Response) => {
    const data = await installerService.confirmRequirements();
    res.status(200).json({ success: true, data });
  }),
);

// Step 3 — Database Test & Configure
const dbConfigSchema = z
  .object({
    host: z.string().trim().min(1).max(253),
    port: z.coerce.number().int().min(1).max(65535).default(3306),
    name: z.string().trim().min(1).max(128),
    user: z.string().trim().min(1).max(128),
    password: z.string().max(256).default(''),
    appUrl: z.string().trim().url().max(255).optional(),
  })
  .strict();

installerRouter.post(
  '/database/test',
  stepLimiter,
  csrfProtection,
  requireInstallSession,
  asyncHandler(async (req: Request, res: Response) => {
    const input = dbConfigSchema.parse(req.body);
    const data = await installerService.testDatabaseConnection(input);
    res.status(200).json({ success: true, data });
  }),
);

installerRouter.post(
  '/database/configure',
  stepLimiter,
  csrfProtection,
  requireInstallSession,
  asyncHandler(async (req: Request, res: Response) => {
    const input = dbConfigSchema.parse(req.body);
    const data = await installerService.configureDatabase(input);
    res.status(200).json({ success: true, data });
  }),
);

// Step 4 — Migrations & Baseline Seeders
installerRouter.get(
  '/migrations/status',
  stepLimiter,
  requireInstallSession,
  asyncHandler(async (_req: Request, res: Response) => {
    const data = await installerService.getMigrationsOverview();
    res.status(200).json({ success: true, data });
  }),
);

installerRouter.post(
  '/migrations/run',
  stepLimiter,
  csrfProtection,
  requireInstallSession,
  asyncHandler(async (req: Request, res: Response) => {
    const body = z
      .object({ forceReapplySeeds: z.boolean().optional().default(false) })
      .strict()
      .parse(req.body ?? {});
    const data = await installerService.runMigrationsAndSeeds(body);
    res.status(200).json({ success: true, data });
  }),
);

// Step 5 — Business Configuration
const businessSchema = z
  .object({
    businessName: z.string().trim().min(2).max(180),
    businessNameBn: z.string().trim().min(2).max(180),
    businessAddress: z.string().trim().min(5).max(300),
    businessPhone: z.string().trim().min(6).max(30),
    businessEmail: z.string().trim().email().max(191).or(z.literal('')).optional(),
    businessWebsite: z.string().trim().url().max(255).or(z.literal('')).optional(),
    defaultLanguage: z.enum(['en', 'bn']).default('en'),
    defaultTimezone: z.string().trim().min(3).max(64).default('Asia/Dhaka'),
    defaultCurrency: z.string().trim().regex(/^[A-Z]{3}$/).default('BDT'),
  })
  .strict();

installerRouter.post(
  '/business',
  stepLimiter,
  csrfProtection,
  requireInstallSession,
  asyncHandler(async (req: Request, res: Response) => {
    const input = businessSchema.parse(req.body);
    const data = await installerService.saveBusinessConfiguration(input);
    res.status(200).json({ success: true, data });
  }),
);

// Step 6 — Initial Super Admin Account
installerRouter.get(
  '/admin/existing',
  stepLimiter,
  requireInstallSession,
  asyncHandler(async (_req: Request, res: Response) => {
    const data = await installerService.getExistingSuperAdmin();
    res.status(200).json({ success: true, data });
  }),
);

const superAdminSchema = z
  .object({
    fullName: z.string().trim().min(2).max(150).default('Administrator'),
    email: z.string().trim().email().max(191).optional().default('admin@example.com'),
    phone: z.string().trim().min(6).max(30).optional().default('01575820538'),
    password: z.string().max(128).optional().default(''),
    confirmPassword: z.string().max(128).optional().default(''),
    preferredLanguage: z.enum(['en', 'bn']).default('en'),
    useExisting: z.boolean().optional().default(false),
  })
  .strict();

installerRouter.post(
  '/admin',
  stepLimiter,
  csrfProtection,
  requireInstallSession,
  asyncHandler(async (req: Request, res: Response) => {
    const input = superAdminSchema.parse(req.body);
    const data = await installerService.createSuperAdmin(input);
    res.status(200).json({ success: true, data });
  }),
);

// Step 7 — Review, Finalize & Permanent Lock
installerRouter.get(
  '/finalize/summary',
  stepLimiter,
  requireInstallSession,
  asyncHandler(async (_req: Request, res: Response) => {
    const data = await installerService.getFinalizeSummary();
    res.status(200).json({ success: true, data });
  }),
);

installerRouter.post(
  '/finalize',
  stepLimiter,
  csrfProtection,
  requireInstallSession,
  asyncHandler(async (req: Request, res: Response) => {
    const meta = getRequestMeta(req);
    const data = await installerService.finalizeAndLock(meta.ipAddress, meta.userAgent);
    res.clearCookie(INSTALL_COOKIE_NAME, getSessionCookieOptions(req));
    res.status(200).json({ success: true, data });
  }),
);
