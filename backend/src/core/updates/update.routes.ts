import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { env } from '../../config/env.js';
import {
  authenticateAdminOptional,
  requireActiveAccount,
  requireAnyPermission,
  requireAuth,
  requireRecentReauth,
} from '../../middleware/auth.js';
import { csrfProtection } from '../../middleware/csrf.js';
import { createRateLimiter } from '../../middleware/security.js';
import { UpdateEngineError } from './types.js';
import { updateEngineService } from './updateEngine.service.js';

const router = Router();

const uploadZip = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.UPDATE_MAX_PACKAGE_BYTES,
    files: 1,
  },
});

const updateLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 60,
  keyPrefix: 'admin-updates',
});

// Strict administrative isolation: isolated cl_admin_sid cookie + active account
router.use(authenticateAdminOptional, requireAuth, requireActiveAccount, updateLimiter);

function handleUpdateError(err: unknown, res: Response, next: NextFunction): void {
  if (err instanceof UpdateEngineError) {
    res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        details: err.details,
      },
    });
    return;
  }
  next(err);
}

// ─── Read / Overview ─────────────────────────────────────────────────────────

router.get(
  '/overview',
  requireAnyPermission('updates.view', 'modules.update', 'themes.update'),
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await updateEngineService.getOverview();
      res.json({ success: true, data });
    } catch (err) {
      handleUpdateError(err, res, next);
    }
  },
);

router.get(
  '/targets',
  requireAnyPermission('updates.view', 'modules.update', 'themes.update'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await updateEngineService.initialize();
      const rawType = typeof req.query.type === 'string' ? req.query.type : undefined;
      const targetType =
        rawType === 'core' || rawType === 'module' || rawType === 'theme' ? rawType : undefined;
      res.json({
        success: true,
        data: updateEngineService.listInstalledTargets({ targetType }),
      });
    } catch (err) {
      handleUpdateError(err, res, next);
    }
  },
);

router.get(
  '/releases',
  requireAnyPermission('updates.view', 'modules.update', 'themes.update'),
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      await updateEngineService.initialize();
      res.json({ success: true, data: updateEngineService.listReleases() });
    } catch (err) {
      handleUpdateError(err, res, next);
    }
  },
);

router.get(
  '/history',
  requireAnyPermission('updates.view_history', 'updates.view'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await updateEngineService.initialize();
      const limit = Math.min(Number(req.query.limit ?? 50) || 50, 200);
      res.json({
        success: true,
        data: {
          operations: updateEngineService.listOperations(limit),
          backups: updateEngineService.listBackups(),
        },
      });
    } catch (err) {
      handleUpdateError(err, res, next);
    }
  },
);

router.get(
  '/operations/:operationId',
  requireAnyPermission('updates.view', 'updates.view_history'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await updateEngineService.initialize();
      const op = updateEngineService.getOperation(String(req.params.operationId));
      if (!op) {
        res.status(404).json({
          success: false,
          error: { code: 'UPDATE_NOT_FOUND', message: 'Update operation not found.' },
        });
        return;
      }
      res.json({ success: true, data: op });
    } catch (err) {
      handleUpdateError(err, res, next);
    }
  },
);

router.get(
  '/plans',
  requireAnyPermission('updates.view', 'updates.plan'),
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      await updateEngineService.initialize();
      res.json({ success: true, data: updateEngineService.listPlans() });
    } catch (err) {
      handleUpdateError(err, res, next);
    }
  },
);

router.get(
  '/providers',
  requireAnyPermission('updates.view', 'updates.manage_providers'),
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      await updateEngineService.initialize();
      res.json({ success: true, data: updateEngineService.listProviders() });
    } catch (err) {
      handleUpdateError(err, res, next);
    }
  },
);

router.get(
  '/publishers',
  requireAnyPermission('updates.view', 'updates.manage_publishers'),
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      await updateEngineService.initialize();
      res.json({ success: true, data: updateEngineService.listTrustedPublishers() });
    } catch (err) {
      handleUpdateError(err, res, next);
    }
  },
);

router.get(
  '/settings',
  requireAnyPermission('updates.view', 'updates.manage_settings'),
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      await updateEngineService.initialize();
      res.json({ success: true, data: updateEngineService.getSettings() });
    } catch (err) {
      handleUpdateError(err, res, next);
    }
  },
);

router.get(
  '/recovery',
  requireAnyPermission('updates.view', 'updates.recover'),
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      await updateEngineService.initialize();
      res.json({
        success: true,
        data: {
          records: updateEngineService.listRecoveries(),
          summary: updateEngineService.getSummary(),
        },
      });
    } catch (err) {
      handleUpdateError(err, res, next);
    }
  },
);

// ─── Mutations (CSRF + RBAC + Reauth for high-impact actions) ────────────────

router.post(
  '/check',
  csrfProtection,
  requireAnyPermission('updates.check'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const providerId =
        typeof req.body?.providerId === 'string' ? req.body.providerId.trim() : undefined;
      const result = await updateEngineService.checkForUpdates({
        providerId,
        actorUserId: req.auth?.user.id ?? null,
      });
      res.json({ success: true, data: result });
    } catch (err) {
      handleUpdateError(err, res, next);
    }
  },
);

router.post(
  '/upload/validate',
  csrfProtection,
  requireAnyPermission('updates.upload', 'modules.update', 'themes.update'),
  uploadZip.single('package'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.file || !req.file.buffer) {
        res.status(400).json({
          success: false,
          error: { code: 'UPDATE_PACKAGE_INVALID', message: 'Upload a .zip update package under field "package".' },
        });
        return;
      }
      const expectedTargetType =
        req.body?.targetType === 'core' ||
        req.body?.targetType === 'module' ||
        req.body?.targetType === 'theme'
          ? req.body.targetType
          : undefined;
      const expectedTargetId =
        typeof req.body?.targetId === 'string' && req.body.targetId.trim()
          ? req.body.targetId.trim()
          : undefined;

      const result = await updateEngineService.stageManualZipPackage(req.file.buffer, {
        expectedTargetType,
        expectedTargetId,
        actorUserId: req.auth?.user.id ?? null,
      });
      res.status(result.report.valid ? 200 : 422).json({
        success: result.report.valid,
        data: result,
      });
    } catch (err) {
      handleUpdateError(err, res, next);
    }
  },
);

const planSchema = z.object({
  targets: z
    .array(
      z.object({
        targetType: z.enum(['core', 'module', 'theme']),
        targetId: z.string().min(2).max(100),
        releaseId: z.string().min(2).max(200),
      }),
    )
    .min(1)
    .max(30),
});

router.post(
  '/plans',
  csrfProtection,
  requireAnyPermission('updates.plan', 'modules.update', 'themes.update', 'updates.core', 'updates.bulk'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = planSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          error: {
            code: 'UPDATE_MANIFEST_INVALID',
            message: 'Invalid update plan request.',
            details: parsed.error.flatten().fieldErrors,
          },
        });
        return;
      }
      const plan = await updateEngineService.createPlan(
        parsed.data.targets,
        req.auth?.user.id ?? null,
      );
      res.status(plan.valid ? 201 : 409).json({ success: plan.valid, data: plan });
    } catch (err) {
      handleUpdateError(err, res, next);
    }
  },
);

router.post(
  '/plans/:planId/execute',
  csrfProtection,
  requireAnyPermission('updates.core', 'updates.bulk', 'modules.update', 'themes.update'),
  requireRecentReauth,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const planId = String(req.params.planId);
      const manualBackupConfirmed = Boolean(req.body?.manualBackupConfirmed);
      const backupId = typeof req.body?.backupId === 'string' ? req.body.backupId : null;
      const op = await updateEngineService.executePlan(planId, {
        actorUserId: req.auth?.user.id ?? null,
        manualBackupConfirmed,
        backupId,
      });
      res.status(op.state === 'completed' ? 200 : 409).json({
        success: op.state === 'completed',
        data: op,
      });
    } catch (err) {
      handleUpdateError(err, res, next);
    }
  },
);

const providerSchema = z.object({
  providerId: z.string().regex(/^[a-z0-9][a-z0-9-_]{1,64}$/),
  name: z.string().min(2).max(160),
  providerType: z.enum(['manual_zip', 'remote_repository']),
  baseUrl: z.string().url().max(500).nullable().optional(),
  allowedTargetTypes: z.array(z.enum(['core', 'module', 'theme'])).min(1),
  enabled: z.boolean(),
  trustedPublisherIds: z.array(z.string().max(100)).default([]),
  allowPrereleases: z.boolean().default(false),
});

router.put(
  '/providers/:providerId',
  csrfProtection,
  requireAnyPermission('updates.manage_providers'),
  requireRecentReauth,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = providerSchema.safeParse({
        ...req.body,
        providerId: String(req.params.providerId),
      });
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          error: { code: 'UPDATE_PROVIDER_NOT_FOUND', message: 'Invalid provider configuration.' },
        });
        return;
      }
      const saved = await updateEngineService.upsertProvider(
        parsed.data,
        req.auth?.user.id ?? null,
      );
      res.json({ success: true, data: saved });
    } catch (err) {
      handleUpdateError(err, res, next);
    }
  },
);

router.delete(
  '/providers/:providerId',
  csrfProtection,
  requireAnyPermission('updates.manage_providers'),
  requireRecentReauth,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await updateEngineService.deleteProvider(String(req.params.providerId));
      res.json({ success: true });
    } catch (err) {
      handleUpdateError(err, res, next);
    }
  },
);

const publisherSchema = z.object({
  publisherId: z.string().regex(/^[a-z0-9][a-z0-9-_]{1,64}$/),
  displayName: z.string().min(2).max(160),
  keyId: z.string().min(2).max(100),
  publicKeyPem: z.string().min(32).max(4096),
  allowedTargetTypes: z.array(z.enum(['core', 'module', 'theme'])).min(1),
  allowedTargetIds: z.array(z.string().max(100)).default([]),
  status: z.enum(['active', 'rotated', 'revoked']).default('active'),
  validFrom: z.string().min(4).max(64),
  validUntil: z.string().min(4).max(64).nullable().optional(),
  notes: z.string().max(500).nullable().optional(),
});

router.post(
  '/publishers',
  csrfProtection,
  requireAnyPermission('updates.manage_publishers'),
  requireRecentReauth,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = publisherSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          error: { code: 'UPDATE_PUBLISHER_UNTRUSTED', message: 'Invalid trusted publisher payload.' },
        });
        return;
      }
      const saved = await updateEngineService.upsertTrustedPublisher(
        {
          ...parsed.data,
          validUntil: parsed.data.validUntil ?? null,
          notes: parsed.data.notes ?? null,
        },
        req.auth?.user.id ?? null,
      );
      res.status(201).json({ success: true, data: saved });
    } catch (err) {
      handleUpdateError(err, res, next);
    }
  },
);

router.post(
  '/publishers/:publisherId/:keyId/revoke',
  csrfProtection,
  requireAnyPermission('updates.manage_publishers'),
  requireRecentReauth,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const updated = await updateEngineService.revokeTrustedPublisherKey(
        String(req.params.publisherId),
        String(req.params.keyId),
        req.auth?.user.id ?? null,
      );
      res.json({ success: true, data: updated });
    } catch (err) {
      handleUpdateError(err, res, next);
    }
  },
);

const settingsPatchSchema = z.object({
  releaseChannel: z.enum(['stable', 'beta', 'alpha', 'prerelease', 'development']).optional(),
  checkFrequency: z.enum(['manual', 'daily', 'weekly']).optional(),
  backupRetentionCount: z.number().int().min(1).max(100).optional(),
  packageRetentionDays: z.number().int().min(1).max(365).optional(),
  maintenanceEnabledOnCore: z.boolean().optional(),
});

router.patch(
  '/settings',
  csrfProtection,
  requireAnyPermission('updates.manage_settings'),
  requireRecentReauth,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = settingsPatchSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          error: { code: 'UPDATE_MANIFEST_INVALID', message: 'Invalid update settings payload.' },
        });
        return;
      }
      const updated = await updateEngineService.updateSettings(
        parsed.data,
        req.auth?.user.id ?? null,
      );
      res.json({ success: true, data: updated });
    } catch (err) {
      handleUpdateError(err, res, next);
    }
  },
);

router.post(
  '/recovery/:recoveryId/resolve',
  csrfProtection,
  requireAnyPermission('updates.recover'),
  requireRecentReauth,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const notes = typeof req.body?.notes === 'string' ? req.body.notes : 'Marked resolved by administrator.';
      const rec = await updateEngineService.resolveRecovery(
        String(req.params.recoveryId),
        notes,
        req.auth?.user.id ?? null,
      );
      res.json({ success: true, data: rec });
    } catch (err) {
      handleUpdateError(err, res, next);
    }
  },
);

router.post(
  '/recovery/clear-maintenance',
  csrfProtection,
  requireAnyPermission('updates.recover'),
  requireRecentReauth,
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const status = await updateEngineService.clearMaintenanceMode();
      res.json({ success: true, data: status });
    } catch (err) {
      handleUpdateError(err, res, next);
    }
  },
);

router.post(
  '/recovery/clear-lock',
  csrfProtection,
  requireAnyPermission('updates.recover'),
  requireRecentReauth,
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await updateEngineService.clearStaleLock();
      res.json({ success: true, data: result });
    } catch (err) {
      handleUpdateError(err, res, next);
    }
  },
);

router.post(
  '/health-check',
  csrfProtection,
  requireAnyPermission('updates.view', 'updates.recover'),
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await updateEngineService.runPostUpdateHealthChecks();
      res.json({ success: true, data: result });
    } catch (err) {
      handleUpdateError(err, res, next);
    }
  },
);

export const updateRouter = router;
