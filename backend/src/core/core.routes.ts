import { Router, type Request, type Response } from 'express';
import { env } from '../config/env.js';
import {
  authenticateAdminOptional,
  requireActiveAccount,
  requireAnyPermission,
  requireAuth,
} from '../middleware/auth.js';
import { getCoreArchitectureSummary } from './bootstrap/bootstrap.js';
import { moduleEngineService } from './modules/moduleEngine.service.js';
import { coreAdminNavigationRegistry } from './navigation/adminNavigation.js';

export const adminCoreRouter = Router();

adminCoreRouter.use(authenticateAdminOptional, requireAuth, requireActiveAccount);

/**
 * Returns non-secret WordPress-inspired Core architecture metadata,
 * version state, bootstrap steps, built-in module catalog, theme contract,
 * hook extension points, and registered services.
 */
adminCoreRouter.get(
  '/info',
  requireAnyPermission('settings.view_health', 'settings.manage_security', 'settings.view'),
  (_req: Request, res: Response) => {
    res.status(200).json({
      success: true,
      data: getCoreArchitectureSummary(),
    });
  },
);

/**
 * Returns the authenticated admin user's permission-filtered centralized navigation registry.
 * Notice: ADMIN_BASE_PATH is intentionally NOT exposed to unauthenticated public callers.
 */
adminCoreRouter.get('/navigation', (req: Request, res: Response) => {
  const activeModuleIds = moduleEngineService.getActiveModuleIds();
  const groups = coreAdminNavigationRegistry.buildForUser({
    roles: req.auth!.roles,
    permissions: req.auth!.permissions,
    adminBasePath: env.ADMIN_BASE_PATH,
    currentPath: typeof req.query.path === 'string' ? req.query.path : undefined,
    activeModuleIds,
  });

  res.status(200).json({
    success: true,
    data: {
      groups,
      activeModules: Array.from(activeModuleIds).sort(),
    },
  });
});
