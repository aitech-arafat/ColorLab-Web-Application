import { Router } from 'express';
import { z } from 'zod';
import {
  authenticateOptional,
  requireActiveAccount,
  requireAnyPermission,
  requireAuth,
} from '../../middleware/auth.js';
import { csrfProtection } from '../../middleware/csrf.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { dbHealthService } from './dbHealth.service.js';

const applyRepairSchema = z.object({
  confirmed: z.boolean(),
  approvedActionIds: z
    .array(z.enum(['apply_pending_migrations', 'apply_missing_seeds', 'sync_system_version']))
    .min(1)
    .max(5),
});

export const adminSystemRouter = Router();
adminSystemRouter.use(authenticateOptional, requireAuth, requireActiveAccount);

adminSystemRouter.get(
  '/db-health',
  requireAnyPermission('settings.view_health', 'settings.manage_security'),
  asyncHandler(async (_req, res) => {
    const report = await dbHealthService.runDiagnostics();
    res.json({ success: true, data: report });
  }),
);

adminSystemRouter.post(
  '/db-health/repair-plan',
  csrfProtection,
  requireAnyPermission('settings.manage_security'),
  asyncHandler(async (_req, res) => {
    const plan = await dbHealthService.planSafeRepairs();
    res.json({ success: true, data: plan });
  }),
);

adminSystemRouter.post(
  '/db-health/repair-apply',
  csrfProtection,
  requireAnyPermission('settings.manage_security'),
  asyncHandler(async (req, res) => {
    const parsed = applyRepairSchema.parse(req.body);
    const result = await dbHealthService.applySafeRepairs(req.auth!.user.id, parsed);
    res.json({ success: true, data: result });
  }),
);
