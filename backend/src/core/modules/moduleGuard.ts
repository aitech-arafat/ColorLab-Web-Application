import type { Request, Response, NextFunction } from 'express';
import { moduleEngineService } from './moduleEngine.service.js';

/**
 * Runtime module enforcement guard.
 * Blocks API execution when a module is disabled (423), not installed (404),
 * or incompatible (422) — even for users holding RBAC permissions.
 */
export function requireModuleActive(moduleId: string) {
  return (_req: Request, res: Response, next: NextFunction): void => {
    const check = moduleEngineService.checkRuntimeAccess(moduleId);
    if (!check.allowed) {
      res.status(check.httpStatus).json({
        success: false,
        error: {
          code: check.code,
          message: check.message,
          moduleId,
        },
      });
      return;
    }
    next();
  };
}
