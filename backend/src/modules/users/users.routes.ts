import { Router } from 'express';
import {
  authenticateOptional,
  requireActiveAccount,
  requireAnyPermission,
  requireAuth,
  requirePermission,
  requireRecentReauth,
} from '../../middleware/auth.js';
import { csrfProtection } from '../../middleware/csrf.js';
import { validateRequest } from '../../middleware/validate.js';
import { usersController } from './users.controller.js';
import {
  assignUserRolesSchema,
  createStaffUserSchema,
  listUsersQuerySchema,
  updateUserSchema,
  updateUserStatusSchema,
  userIdParamSchema,
} from './users.validator.js';

export const usersRouter = Router();

usersRouter.use(authenticateOptional, requireAuth, requireActiveAccount);

usersRouter.get(
  '/',
  requirePermission('users.view'),
  validateRequest({ query: listUsersQuerySchema }),
  (req, res, next) => usersController.list(req, res, next),
);

usersRouter.get(
  '/audit-logs',
  requirePermission('audit.view'),
  (req, res, next) => usersController.auditLogs(req, res, next),
);

usersRouter.post(
  '/',
  csrfProtection,
  requirePermission('users.create'),
  validateRequest({ body: createStaffUserSchema }),
  (req, res, next) => usersController.create(req, res, next),
);

usersRouter.get(
  '/:id',
  requirePermission('users.view'),
  validateRequest({ params: userIdParamSchema }),
  (req, res, next) => usersController.getById(req, res, next),
);

usersRouter.patch(
  '/:id',
  csrfProtection,
  requirePermission('users.update'),
  validateRequest({ params: userIdParamSchema, body: updateUserSchema }),
  (req, res, next) => usersController.update(req, res, next),
);

usersRouter.patch(
  '/:id/status',
  csrfProtection,
  requirePermission('users.manage_status'),
  validateRequest({ params: userIdParamSchema, body: updateUserStatusSchema }),
  (req, res, next) => usersController.updateStatus(req, res, next),
);

usersRouter.put(
  '/:id/roles',
  csrfProtection,
  requirePermission('users.assign_roles'),
  requireRecentReauth,
  validateRequest({ params: userIdParamSchema, body: assignUserRolesSchema }),
  (req, res, next) => usersController.assignRoles(req, res, next),
);

usersRouter.post(
  '/:id/revoke-sessions',
  csrfProtection,
  requirePermission('auth.revoke_user_sessions'),
  validateRequest({ params: userIdParamSchema }),
  (req, res, next) => usersController.revokeSessions(req, res, next),
);

usersRouter.get(
  '/:id/activity',
  requireAnyPermission('audit.view', 'users.view'),
  validateRequest({ params: userIdParamSchema }),
  (req, res, next) => usersController.activity(req, res, next),
);

usersRouter.get(
  '/:id/login-history',
  requireAnyPermission('audit.view', 'users.view'),
  validateRequest({ params: userIdParamSchema }),
  (req, res, next) => usersController.loginHistory(req, res, next),
);
