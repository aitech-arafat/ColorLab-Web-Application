import { Router } from 'express';
import {
  authenticateOptional,
  requireActiveAccount,
  requireAuth,
  requirePermission,
  requireRecentReauth,
} from '../../middleware/auth.js';
import { csrfProtection } from '../../middleware/csrf.js';
import { validateRequest } from '../../middleware/validate.js';
import { rolesController } from './roles.controller.js';
import { roleIdParamSchema, updateRolePermissionsSchema } from './roles.validator.js';

export const rolesRouter = Router();
export const permissionsRouter = Router();

rolesRouter.use(authenticateOptional, requireAuth, requireActiveAccount);
permissionsRouter.use(authenticateOptional, requireAuth, requireActiveAccount);

rolesRouter.get('/', requirePermission('roles.view'), (req, res, next) =>
  rolesController.listRoles(req, res, next),
);

rolesRouter.get(
  '/:id',
  requirePermission('roles.view'),
  validateRequest({ params: roleIdParamSchema }),
  (req, res, next) => rolesController.getRole(req, res, next),
);

rolesRouter.put(
  '/:id/permissions',
  csrfProtection,
  requirePermission('roles.manage'),
  requireRecentReauth,
  validateRequest({ params: roleIdParamSchema, body: updateRolePermissionsSchema }),
  (req, res, next) => rolesController.updateRolePermissions(req, res, next),
);

permissionsRouter.get('/', requirePermission('roles.view'), (req, res, next) =>
  rolesController.listPermissions(req, res, next),
);
