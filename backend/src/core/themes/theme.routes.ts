import { Router, type Request, type Response } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { env } from '../../config/env.js';
import {
  authenticateAdminOptional,
  requireActiveAccount,
  requireAnyPermission,
  requireAuth,
} from '../../middleware/auth.js';
import { csrfProtection } from '../../middleware/csrf.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { ModuleLifecycleError } from '../modules/lifecycle.js';
import { themeEngineService } from './themeEngine.service.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.THEME_MAX_PACKAGE_BYTES,
    files: 1,
  },
});

const installStagedSchema = z.object({
  activateAfterInstall: z.boolean().optional().default(false),
});

const settingsPayloadSchema = z.object({
  settings: z.record(z.string(), z.unknown()),
});

const createPreviewSchema = z.object({
  useDraftSettings: z.boolean().optional().default(true),
  ttlMinutes: z.number().int().min(5).max(120).optional(),
});

function handleThemeError(err: unknown, res: Response): boolean {
  if (err instanceof ModuleLifecycleError) {
    res.status(err.httpStatus).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
      },
    });
    return true;
  }
  return false;
}

/**
 * Public Storefront Theme API (/api/v1/public/theme)
 * - Never leaks admin credentials, unpublished draft settings (unless valid preview token), or private assets.
 */
export const publicThemeRouter = Router();

publicThemeRouter.get(
  '/active',
  asyncHandler(async (_req: Request, res: Response) => {
    const theme = await themeEngineService.resolveStorefrontTheme();
    res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
    res.status(200).json({ success: true, data: theme });
  }),
);

publicThemeRouter.get(
  '/preview/:token',
  asyncHandler(async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'private, no-store, no-cache, must-revalidate');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
    try {
      const theme = await themeEngineService.resolveStorefrontTheme({
        previewToken: String(req.params.token),
      });
      res.status(200).json({ success: true, data: theme });
    } catch (err) {
      if (handleThemeError(err, res)) return;
      throw err;
    }
  }),
);

publicThemeRouter.get(
  /^\/assets\/([a-z0-9-]+)\/(.+)$/,
  asyncHandler(async (req: Request, res: Response) => {
    try {
      const themeId = String(req.params[0] ?? '');
      const assetPath = String(req.params[1] ?? '');
      const resolved = await themeEngineService.resolveThemeAssetPath(themeId, assetPath);
      res.setHeader('Content-Type', resolved.contentType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.sendFile(resolved.absolutePath);
    } catch (err) {
      if (handleThemeError(err, res)) return;
      throw err;
    }
  }),
);

/**
 * Administrative Theme Manager API (/api/v1/admin/themes)
 * Strictly enforces isolated admin session (`cl_admin_sid`), RBAC permissions & CSRF.
 */
export const adminThemesRouter = Router();
adminThemesRouter.use(authenticateAdminOptional, requireAuth, requireActiveAccount);

adminThemesRouter.get(
  '/',
  requireAnyPermission('themes.view', 'themes.customize', 'themes.manage', 'settings.manage'),
  (_req: Request, res: Response) => {
    const listing = themeEngineService.listThemes();
    res.status(200).json({
      success: true,
      data: {
        ...listing,
        packagePolicy: {
          maxPackageBytes: env.THEME_MAX_PACKAGE_BYTES,
          requireSignature: env.THEME_REQUIRE_SIGNATURE,
          trustedKeysConfigured: Boolean(env.THEME_TRUSTED_PUBLIC_KEYS.trim()),
          previewTtlMinutes: env.THEME_PREVIEW_TTL_MINUTES,
        },
      },
    });
  },
);

adminThemesRouter.get(
  '/active',
  requireAnyPermission('themes.view', 'themes.customize', 'themes.manage'),
  asyncHandler(async (_req: Request, res: Response) => {
    const theme = await themeEngineService.resolveStorefrontTheme();
    res.status(200).json({ success: true, data: theme });
  }),
);

adminThemesRouter.get(
  '/health',
  requireAnyPermission('themes.health', 'themes.view', 'settings.view_health'),
  (_req: Request, res: Response) => {
    res.status(200).json({ success: true, data: themeEngineService.getAllHealthReports() });
  },
);

adminThemesRouter.get(
  '/history',
  requireAnyPermission('themes.view_history', 'themes.view', 'audit.view'),
  asyncHandler(async (req: Request, res: Response) => {
    const limit = Number.parseInt(String(req.query.limit ?? '50'), 10);
    const themeId = typeof req.query.themeId === 'string' ? req.query.themeId : undefined;
    const history = await themeEngineService.listHistory(themeId, Number.isFinite(limit) ? limit : 50);
    res.status(200).json({ success: true, data: { history } });
  }),
);

adminThemesRouter.get(
  '/operations/:operationId',
  requireAnyPermission('themes.view_history', 'themes.view'),
  asyncHandler(async (req: Request, res: Response) => {
    const op = await themeEngineService.getOperationStatus(String(req.params.operationId));
    if (!op) {
      res.status(404).json({
        success: false,
        error: { code: 'OPERATION_NOT_FOUND', message: 'Theme operation not found.' },
      });
      return;
    }
    res.status(200).json({ success: true, data: op });
  }),
);

adminThemesRouter.post(
  '/packages/validate',
  csrfProtection,
  requireAnyPermission('themes.install', 'themes.manage'),
  upload.single('package'),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.file || !req.file.buffer) {
      res.status(400).json({
        success: false,
        error: { code: 'THEME_PACKAGE_INVALID', message: 'No ZIP package file uploaded.' },
      });
      return;
    }
    const lowerName = (req.file.originalname || '').toLowerCase();
    if (!lowerName.endsWith('.zip')) {
      res.status(400).json({
        success: false,
        error: { code: 'THEME_PACKAGE_INVALID', message: 'Only .zip theme packages are accepted.' },
      });
      return;
    }
    const report = await themeEngineService.validateAndStagePackage(req.file.buffer);
    res.status(report.valid ? 200 : 422).json({
      success: report.valid,
      data: report,
    });
  }),
);

adminThemesRouter.post(
  '/packages/:stagingId/install',
  csrfProtection,
  requireAnyPermission('themes.install', 'themes.manage'),
  asyncHandler(async (req: Request, res: Response) => {
    try {
      const parsed = installStagedSchema.parse(req.body ?? {});
      const installed = await themeEngineService.installStagedPackage(
        String(req.params.stagingId),
        req.auth!.user.id,
        { activateAfterInstall: parsed.activateAfterInstall },
      );
      res.status(201).json({ success: true, data: installed });
    } catch (err) {
      if (handleThemeError(err, res)) return;
      throw err;
    }
  }),
);

adminThemesRouter.delete(
  '/preview/:previewId',
  csrfProtection,
  requireAnyPermission('themes.preview', 'themes.customize', 'themes.manage'),
  asyncHandler(async (req: Request, res: Response) => {
    const result = await themeEngineService.revokePreviewSession(String(req.params.previewId));
    res.status(200).json({ success: true, data: result });
  }),
);

adminThemesRouter.get(
  '/:themeId',
  requireAnyPermission('themes.view', 'themes.customize', 'themes.manage'),
  asyncHandler(async (req: Request, res: Response) => {
    try {
      const detail = await themeEngineService.getThemeDetail(String(req.params.themeId));
      res.status(200).json({ success: true, data: detail });
    } catch (err) {
      if (handleThemeError(err, res)) return;
      throw err;
    }
  }),
);

adminThemesRouter.get(
  '/:themeId/health',
  requireAnyPermission('themes.health', 'themes.view'),
  (req: Request, res: Response) => {
    try {
      const report = themeEngineService.getThemeHealth(String(req.params.themeId));
      res.status(200).json({ success: true, data: report });
    } catch (err) {
      if (handleThemeError(err, res)) return;
      throw err;
    }
  },
);

adminThemesRouter.get(
  '/:themeId/history',
  requireAnyPermission('themes.view_history', 'themes.view'),
  asyncHandler(async (req: Request, res: Response) => {
    const limit = Number.parseInt(String(req.query.limit ?? '30'), 10);
    const history = await themeEngineService.listHistory(
      String(req.params.themeId),
      Number.isFinite(limit) ? limit : 30,
    );
    res.status(200).json({ success: true, data: { history } });
  }),
);

adminThemesRouter.post(
  '/:themeId/install',
  csrfProtection,
  requireAnyPermission('themes.install', 'themes.manage'),
  asyncHandler(async (req: Request, res: Response) => {
    try {
      const installed = await themeEngineService.installDiscoveredTheme(
        String(req.params.themeId),
        req.auth!.user.id,
      );
      res.status(201).json({ success: true, data: installed });
    } catch (err) {
      if (handleThemeError(err, res)) return;
      throw err;
    }
  }),
);

adminThemesRouter.post(
  '/:themeId/activate',
  csrfProtection,
  requireAnyPermission('themes.activate', 'themes.switch', 'themes.manage'),
  asyncHandler(async (req: Request, res: Response) => {
    try {
      const activated = await themeEngineService.activateTheme(
        String(req.params.themeId),
        req.auth!.user.id,
      );
      res.status(200).json({ success: true, data: activated });
    } catch (err) {
      if (handleThemeError(err, res)) return;
      throw err;
    }
  }),
);

adminThemesRouter.post(
  '/:themeId/uninstall',
  csrfProtection,
  requireAnyPermission('themes.uninstall', 'themes.manage'),
  asyncHandler(async (req: Request, res: Response) => {
    try {
      const result = await themeEngineService.uninstallTheme(
        String(req.params.themeId),
        req.auth!.user.id,
      );
      res.status(200).json({ success: true, data: result });
    } catch (err) {
      if (handleThemeError(err, res)) return;
      throw err;
    }
  }),
);

adminThemesRouter.get(
  '/:themeId/settings',
  requireAnyPermission('themes.customize', 'themes.view', 'themes.manage'),
  asyncHandler(async (req: Request, res: Response) => {
    try {
      const settings = await themeEngineService.getThemeSettings(String(req.params.themeId));
      res.status(200).json({ success: true, data: settings });
    } catch (err) {
      if (handleThemeError(err, res)) return;
      throw err;
    }
  }),
);

adminThemesRouter.put(
  '/:themeId/settings/draft',
  csrfProtection,
  requireAnyPermission('themes.customize', 'themes.manage'),
  asyncHandler(async (req: Request, res: Response) => {
    try {
      const parsed = settingsPayloadSchema.parse(req.body);
      const settings = await themeEngineService.saveSettingsDraft(
        String(req.params.themeId),
        parsed.settings,
        req.auth!.user.id,
      );
      res.status(200).json({ success: true, data: settings });
    } catch (err) {
      if (handleThemeError(err, res)) return;
      throw err;
    }
  }),
);

adminThemesRouter.post(
  '/:themeId/settings/publish',
  csrfProtection,
  requireAnyPermission('themes.customize', 'themes.manage'),
  asyncHandler(async (req: Request, res: Response) => {
    try {
      const overrides =
        req.body && typeof req.body === 'object' && 'settings' in req.body
          ? settingsPayloadSchema.parse(req.body).settings
          : undefined;
      const settings = await themeEngineService.publishSettings(
        String(req.params.themeId),
        req.auth!.user.id,
        overrides,
      );
      res.status(200).json({ success: true, data: settings });
    } catch (err) {
      if (handleThemeError(err, res)) return;
      throw err;
    }
  }),
);

adminThemesRouter.post(
  '/:themeId/settings/discard',
  csrfProtection,
  requireAnyPermission('themes.customize', 'themes.manage'),
  asyncHandler(async (req: Request, res: Response) => {
    try {
      const settings = await themeEngineService.discardSettingsDraft(
        String(req.params.themeId),
        req.auth!.user.id,
      );
      res.status(200).json({ success: true, data: settings });
    } catch (err) {
      if (handleThemeError(err, res)) return;
      throw err;
    }
  }),
);

adminThemesRouter.post(
  '/:themeId/settings/reset',
  csrfProtection,
  requireAnyPermission('themes.customize', 'themes.manage'),
  asyncHandler(async (req: Request, res: Response) => {
    try {
      const settings = await themeEngineService.resetThemeSettings(
        String(req.params.themeId),
        req.auth!.user.id,
      );
      res.status(200).json({ success: true, data: settings });
    } catch (err) {
      if (handleThemeError(err, res)) return;
      throw err;
    }
  }),
);

adminThemesRouter.post(
  '/:themeId/preview',
  csrfProtection,
  requireAnyPermission('themes.preview', 'themes.customize', 'themes.manage'),
  asyncHandler(async (req: Request, res: Response) => {
    try {
      const parsed = createPreviewSchema.parse(req.body ?? {});
      const preview = await themeEngineService.createPreviewSession({
        themeId: String(req.params.themeId),
        actorId: req.auth!.user.id,
        useDraftSettings: parsed.useDraftSettings,
        ttlMinutes: parsed.ttlMinutes,
      });
      res.status(201).json({ success: true, data: preview });
    } catch (err) {
      if (handleThemeError(err, res)) return;
      throw err;
    }
  }),
);
