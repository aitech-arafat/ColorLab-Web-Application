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
import { ModuleLifecycleError } from './lifecycle.js';
import { moduleEngineService } from './moduleEngine.service.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.MODULE_MAX_PACKAGE_BYTES,
    files: 1,
  },
});

const bulkToggleSchema = z.object({
  moduleIds: z.array(z.string().min(2).max(64)).min(1).max(30),
  action: z.enum(['activate', 'deactivate']),
});

const installStagedSchema = z.object({
  activateAfterInstall: z.boolean().optional().default(false),
});

const settingsPayloadSchema = z.object({
  settings: z.record(z.string(), z.unknown()),
});

function handleModuleError(err: unknown, res: Response): boolean {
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

export const adminModulesRouter = Router();

// Strictly enforce isolated admin session (cl_admin_sid), auth & active account
adminModulesRouter.use(authenticateAdminOptional, requireAuth, requireActiveAccount);

adminModulesRouter.get(
  '/',
  requireAnyPermission('modules.view', 'modules.manage', 'settings.manage_security'),
  asyncHandler(async (req: Request, res: Response) => {
    const modules = moduleEngineService.listModules({
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
      classification: typeof req.query.classification === 'string' ? req.query.classification : undefined,
      state: typeof req.query.state === 'string' ? req.query.state : undefined,
      sortBy:
        req.query.sortBy === 'name' ||
        req.query.sortBy === 'classification' ||
        req.query.sortBy === 'state' ||
        req.query.sortBy === 'version'
          ? req.query.sortBy
          : 'classification',
      sortDir: req.query.sortDir === 'desc' ? 'desc' : 'asc',
    });

    res.status(200).json({
      success: true,
      data: {
        summary: moduleEngineService.getSummaryCounts(),
        modules,
        packagePolicy: {
          maxPackageBytes: env.MODULE_MAX_PACKAGE_BYTES,
          requireSignature: env.MODULE_REQUIRE_SIGNATURE,
          trustedKeysConfigured: Boolean(env.MODULE_TRUSTED_PUBLIC_KEYS.trim()),
        },
      },
    });
  }),
);

adminModulesRouter.get(
  '/health',
  requireAnyPermission('modules.health', 'modules.view', 'settings.view_health'),
  (_req: Request, res: Response) => {
    res.status(200).json({
      success: true,
      data: moduleEngineService.getAllHealthReports(),
    });
  },
);

adminModulesRouter.get(
  '/history',
  requireAnyPermission('modules.view_history', 'modules.view', 'audit.view'),
  asyncHandler(async (req: Request, res: Response) => {
    const limit = Number.parseInt(String(req.query.limit ?? '50'), 10);
    const moduleId = typeof req.query.moduleId === 'string' ? req.query.moduleId : undefined;
    const history = await moduleEngineService.listHistory(moduleId, Number.isFinite(limit) ? limit : 50);
    res.status(200).json({
      success: true,
      data: { history },
    });
  }),
);

adminModulesRouter.get(
  '/operations/:operationId',
  requireAnyPermission('modules.view_history', 'modules.view'),
  asyncHandler(async (req: Request, res: Response) => {
    const op = await moduleEngineService.getOperationStatus(String(req.params.operationId));
    if (!op) {
      res.status(404).json({
        success: false,
        error: { code: 'OPERATION_NOT_FOUND', message: 'Lifecycle operation not found.' },
      });
      return;
    }
    res.status(200).json({ success: true, data: op });
  }),
);

adminModulesRouter.post(
  '/packages/validate',
  csrfProtection,
  requireAnyPermission('modules.install', 'modules.manage'),
  upload.single('package'),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.file || !req.file.buffer) {
      res.status(400).json({
        success: false,
        error: { code: 'MODULE_PACKAGE_INVALID', message: 'No ZIP package file uploaded.' },
      });
      return;
    }
    const lowerName = (req.file.originalname || '').toLowerCase();
    if (!lowerName.endsWith('.zip')) {
      res.status(400).json({
        success: false,
        error: { code: 'MODULE_PACKAGE_INVALID', message: 'Only .zip module packages are accepted.' },
      });
      return;
    }

    const report = await moduleEngineService.validateAndStagePackage(req.file.buffer);
    res.status(report.valid ? 200 : 422).json({
      success: report.valid,
      data: report,
    });
  }),
);

adminModulesRouter.post(
  '/packages/:stagingId/install',
  csrfProtection,
  requireAnyPermission('modules.install', 'modules.manage'),
  asyncHandler(async (req: Request, res: Response) => {
    try {
      const parsed = installStagedSchema.parse(req.body ?? {});
      const installed = await moduleEngineService.installStagedPackage(
        String(req.params.stagingId),
        req.auth!.user.id,
        { activateAfterInstall: parsed.activateAfterInstall },
      );
      res.status(201).json({ success: true, data: installed });
    } catch (err) {
      if (handleModuleError(err, res)) return;
      throw err;
    }
  }),
);

adminModulesRouter.post(
  '/bulk-status',
  csrfProtection,
  requireAnyPermission('modules.activate', 'modules.deactivate', 'modules.manage'),
  asyncHandler(async (req: Request, res: Response) => {
    const parsed = bulkToggleSchema.parse(req.body);
    const result = await moduleEngineService.bulkToggleModules(
      parsed.moduleIds,
      parsed.action,
      req.auth!.user.id,
    );
    res.status(200).json({ success: true, data: result });
  }),
);

adminModulesRouter.get(
  '/:moduleId',
  requireAnyPermission('modules.view', 'modules.manage'),
  asyncHandler(async (req: Request, res: Response) => {
    try {
      const detail = await moduleEngineService.getModuleDetail(String(req.params.moduleId));
      res.status(200).json({ success: true, data: detail });
    } catch (err) {
      if (handleModuleError(err, res)) return;
      throw err;
    }
  }),
);

adminModulesRouter.get(
  '/:moduleId/dependencies',
  requireAnyPermission('modules.view', 'modules.manage'),
  (req: Request, res: Response) => {
    try {
      const graph = moduleEngineService.getDependencyGraph(String(req.params.moduleId));
      res.status(200).json({ success: true, data: graph });
    } catch (err) {
      if (handleModuleError(err, res)) return;
      throw err;
    }
  },
);

adminModulesRouter.get(
  '/:moduleId/dependents',
  requireAnyPermission('modules.view', 'modules.manage'),
  (req: Request, res: Response) => {
    try {
      const dependents = moduleEngineService.getDependents(String(req.params.moduleId));
      res.status(200).json({ success: true, data: dependents });
    } catch (err) {
      if (handleModuleError(err, res)) return;
      throw err;
    }
  },
);

adminModulesRouter.get(
  '/:moduleId/health',
  requireAnyPermission('modules.health', 'modules.view'),
  (req: Request, res: Response) => {
    try {
      const report = moduleEngineService.getModuleHealth(String(req.params.moduleId));
      res.status(200).json({ success: true, data: report });
    } catch (err) {
      if (handleModuleError(err, res)) return;
      throw err;
    }
  },
);

adminModulesRouter.get(
  '/:moduleId/history',
  requireAnyPermission('modules.view_history', 'modules.view'),
  asyncHandler(async (req: Request, res: Response) => {
    const limit = Number.parseInt(String(req.query.limit ?? '30'), 10);
    const history = await moduleEngineService.listHistory(
      String(req.params.moduleId),
      Number.isFinite(limit) ? limit : 30,
    );
    res.status(200).json({ success: true, data: { history } });
  }),
);

adminModulesRouter.get(
  '/:moduleId/settings',
  requireAnyPermission('modules.settings', 'modules.view'),
  asyncHandler(async (req: Request, res: Response) => {
    try {
      const settings = await moduleEngineService.getModuleSettings(String(req.params.moduleId));
      res.status(200).json({ success: true, data: { settings } });
    } catch (err) {
      if (handleModuleError(err, res)) return;
      throw err;
    }
  }),
);

adminModulesRouter.put(
  '/:moduleId/settings',
  csrfProtection,
  requireAnyPermission('modules.settings', 'modules.manage'),
  asyncHandler(async (req: Request, res: Response) => {
    try {
      const parsed = settingsPayloadSchema.parse(req.body);
      const settings = await moduleEngineService.updateModuleSettings(
        String(req.params.moduleId),
        parsed.settings,
        req.auth!.user.id,
      );
      res.status(200).json({ success: true, data: { settings } });
    } catch (err) {
      if (handleModuleError(err, res)) return;
      throw err;
    }
  }),
);

adminModulesRouter.post(
  '/:moduleId/activate',
  csrfProtection,
  requireAnyPermission('modules.activate', 'modules.manage'),
  asyncHandler(async (req: Request, res: Response) => {
    try {
      const result = await moduleEngineService.activateModule(
        String(req.params.moduleId),
        req.auth!.user.id,
      );
      res.status(200).json({ success: true, data: result });
    } catch (err) {
      if (handleModuleError(err, res)) return;
      throw err;
    }
  }),
);

adminModulesRouter.post(
  '/:moduleId/deactivate',
  csrfProtection,
  requireAnyPermission('modules.deactivate', 'modules.manage'),
  asyncHandler(async (req: Request, res: Response) => {
    try {
      const result = await moduleEngineService.deactivateModule(
        String(req.params.moduleId),
        req.auth!.user.id,
      );
      res.status(200).json({ success: true, data: result });
    } catch (err) {
      if (handleModuleError(err, res)) return;
      throw err;
    }
  }),
);

adminModulesRouter.post(
  '/:moduleId/uninstall',
  csrfProtection,
  requireAnyPermission('modules.uninstall', 'modules.manage'),
  asyncHandler(async (req: Request, res: Response) => {
    try {
      const result = await moduleEngineService.uninstallModule(
        String(req.params.moduleId),
        req.auth!.user.id,
      );
      res.status(200).json({ success: true, data: result });
    } catch (err) {
      if (handleModuleError(err, res)) return;
      throw err;
    }
  }),
);
