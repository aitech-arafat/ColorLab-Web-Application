import multer from 'multer';
import { Router } from 'express';
import { z } from 'zod';
import {
  authenticateOptional,
  requireActiveAccount,
  requireAnyPermission,
  requireAuth,
  requireRecentReauth,
} from '../../middleware/auth.js';
import { csrfProtection } from '../../middleware/csrf.js';
import { env } from '../../config/env.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { settingsService } from './settings.service.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.BRANDING_MAX_FILE_BYTES },
});

export const publicSettingsRouter = Router();
publicSettingsRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    const data = await settingsService.getPublicSettings();
    res.json({ success: true, data });
  }),
);

export const publicBrandingRouter = Router();
publicBrandingRouter.get(
  '/:filename',
  asyncHandler(async (req, res) => {
    const filename = String(req.params.filename);
    const filePath = await settingsService.resolveBrandingFilePath(filename);
    if (!filePath) {
      res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Asset not found.' } });
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.sendFile(filePath);
  }),
);

export const adminSettingsRouter = Router();
adminSettingsRouter.use(authenticateOptional, requireAuth, requireActiveAccount);

adminSettingsRouter.get(
  '/',
  requireAnyPermission('settings.view', 'settings.manage'),
  asyncHandler(async (req, res) => {
    const group = typeof req.query.group === 'string' ? req.query.group : undefined;
    const data = await settingsService.listAdminSettings(group);
    res.json({ success: true, data });
  }),
);

adminSettingsRouter.put(
  '/',
  csrfProtection,
  requireAnyPermission(
    'settings.manage',
    'settings.manage_business',
    'settings.manage_content',
    'settings.manage_localization',
    'settings.manage_security',
  ),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        updates: z
          .array(
            z.object({
              settingKey: z.string().trim().min(2).max(120),
              value: z.string().max(4000),
              reason: z.string().trim().max(300).optional(),
            }),
          )
          .min(1)
          .max(50),
      })
      .parse(req.body);
    const reauthAt = (req.auth as { session?: { lastReauthAt?: string | null } } | undefined)?.session
      ?.lastReauthAt;
    const hasRecentReauth = Boolean(
      reauthAt && Date.now() - new Date(reauthAt).getTime() <= env.REAUTH_TTL_MINUTES * 60_000,
    );
    const data = await settingsService.updateSettingsBatch(req.auth!.user.id, body.updates, hasRecentReauth);
    res.json({ success: true, data });
  }),
);

adminSettingsRouter.get(
  '/invoice',
  requireAnyPermission('settings.view', 'settings.manage', 'settings.manage_documents'),
  asyncHandler(async (_req, res) => {
    const data = await settingsService.getInvoiceSettings();
    res.json({ success: true, data });
  }),
);

adminSettingsRouter.put(
  '/invoice',
  csrfProtection,
  requireAnyPermission('settings.manage', 'settings.manage_documents'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        businessLegalName: z.string().max(200).optional(),
        taxLabel: z.string().max(40).default('VAT'),
        taxRegistrationNumber: z.string().max(80).optional(),
        defaultTaxRate: z.coerce.number().min(0).max(100).default(0),
        taxInclusive: z.boolean().default(false),
        footerNoteEn: z.string().max(500).optional(),
        footerNoteBn: z.string().max(500).optional(),
        paymentTermsEn: z.string().max(500).optional(),
        paymentTermsBn: z.string().max(500).optional(),
        showBusinessLogo: z.boolean().default(true),
        showBankDetails: z.boolean().default(false),
        bankDetailsText: z.string().max(500).optional(),
        showSignatureLine: z.boolean().default(true),
        defaultDueDays: z.coerce.number().int().min(0).max(365).default(0),
        paperSize: z.enum(['A4', 'Letter', 'A5']).default('A4'),
      })
      .parse(req.body);
    const data = await settingsService.updateInvoiceSettings(body);
    res.json({ success: true, data });
  }),
);

adminSettingsRouter.get(
  '/sequences',
  requireAnyPermission('settings.view', 'settings.manage', 'settings.manage_documents'),
  asyncHandler(async (_req, res) => {
    const items = await settingsService.listDocumentSequences();
    res.json({ success: true, data: { items } });
  }),
);

adminSettingsRouter.put(
  '/sequences/:id',
  csrfProtection,
  requireAnyPermission('settings.manage', 'settings.manage_documents'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        prefix: z.string().trim().min(2).max(20),
        paddingLength: z.coerce.number().int().min(4).max(10).optional(),
      })
      .parse(req.body);
    const data = await settingsService.updateDocumentSequencePrefix(
      Number(req.params.id),
      body.prefix,
      body.paddingLength,
    );
    res.json({ success: true, data });
  }),
);

adminSettingsRouter.post(
  '/branding/:kind',
  csrfProtection,
  requireAnyPermission('settings.manage', 'settings.manage_business'),
  upload.single('file'),
  asyncHandler(async (req, res) => {
    const kind = req.params.kind === 'favicon' ? 'favicon' : 'logo';
    if (!req.file) {
      res.status(400).json({ success: false, error: { code: 'FILE_REQUIRED', message: 'Image file is required.' } });
      return;
    }
    const data = await settingsService.saveBrandingAsset(kind, req.file, req.auth!.user.id);
    res.json({ success: true, data });
  }),
);

adminSettingsRouter.get(
  '/feature-flags',
  requireAnyPermission('settings.view', 'settings.manage', 'settings.manage_features'),
  asyncHandler(async (_req, res) => {
    const items = await settingsService.listFeatureFlags();
    res.json({ success: true, data: { items } });
  }),
);

adminSettingsRouter.put(
  '/feature-flags/:flagKey',
  csrfProtection,
  requireAnyPermission('settings.manage', 'settings.manage_features'),
  asyncHandler(async (req, res) => {
    const body = z.object({ isEnabled: z.boolean() }).parse(req.body);
    const data = await settingsService.toggleFeatureFlag(
      String(req.params.flagKey),
      body.isEnabled,
      req.auth!.user.id,
    );
    res.json({ success: true, data });
  }),
);

adminSettingsRouter.get(
  '/integrations',
  requireAnyPermission('settings.view', 'settings.manage', 'settings.manage_integrations'),
  asyncHandler(async (_req, res) => {
    const items = await settingsService.listIntegrations();
    res.json({ success: true, data: { items } });
  }),
);

adminSettingsRouter.get(
  '/content',
  requireAnyPermission('settings.view', 'settings.manage', 'settings.manage_content'),
  asyncHandler(async (req, res) => {
    const key = typeof req.query.contentKey === 'string' ? req.query.contentKey : undefined;
    const items = await settingsService.listPublicContent(key);
    res.json({ success: true, data: { items } });
  }),
);

adminSettingsRouter.post(
  '/content',
  csrfProtection,
  requireAnyPermission('settings.manage', 'settings.manage_content'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        contentKey: z.string().trim().min(2).max(80),
        languageCode: z.enum(['en', 'bn']),
        title: z.string().trim().min(2).max(200),
        body: z.string().min(1).max(40000),
        publishNow: z.boolean().default(true),
      })
      .parse(req.body);
    const data = await settingsService.savePublicContentVersion(req.auth!.user.id, body);
    res.status(201).json({ success: true, data });
  }),
);

adminSettingsRouter.get(
  '/storage',
  requireAnyPermission('settings.view', 'settings.manage', 'settings.manage_storage'),
  asyncHandler(async (_req, res) => {
    const data = await settingsService.getStorageMetrics();
    res.json({ success: true, data });
  }),
);

adminSettingsRouter.post(
  '/storage/retention-dry-run',
  csrfProtection,
  requireAnyPermission('settings.manage', 'settings.manage_storage'),
  asyncHandler(async (req, res) => {
    const body = z.object({ days: z.coerce.number().int().min(7).max(1825).default(90) }).parse(req.body ?? {});
    const data = await settingsService.runRetentionDryRun(body.days);
    res.json({ success: true, data });
  }),
);

adminSettingsRouter.get(
  '/backups',
  requireAnyPermission('settings.view', 'settings.manage', 'settings.manage_backups'),
  asyncHandler(async (_req, res) => {
    const data = await settingsService.listBackups();
    res.json({ success: true, data });
  }),
);

adminSettingsRouter.post(
  '/backups',
  csrfProtection,
  requireAnyPermission('settings.manage', 'settings.manage_backups'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        backupType: z.enum(['manual_sql_note', 'settings_export', 'external_cpanel_recorded']),
        label: z.string().trim().min(2).max(160),
        fileReference: z.string().max(300).optional(),
        checksumSha256: z.string().max(64).optional(),
        sizeBytes: z.coerce.number().int().min(0).optional(),
        notes: z.string().max(500).optional(),
      })
      .parse(req.body);
    const data = await settingsService.recordBackupNote(req.auth!.user.id, body);
    res.status(201).json({ success: true, data });
  }),
);

adminSettingsRouter.get(
  '/backups/export-config',
  requireAnyPermission('settings.manage', 'settings.manage_backups'),
  asyncHandler(async (req, res) => {
    const out = await settingsService.exportSanitizedConfigBackup(req.auth!.user.id);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="colorlab_settings_backup.json"');
    res.setHeader('X-Backup-Checksum-Sha256', out.checksum);
    res.send(out.payload);
  }),
);

adminSettingsRouter.get(
  '/health',
  requireAnyPermission('settings.view', 'settings.view_health', 'settings.manage'),
  asyncHandler(async (_req, res) => {
    const data = await settingsService.getSystemHealthAndInfo();
    res.json({ success: true, data });
  }),
);

adminSettingsRouter.get(
  '/maintenance',
  requireAnyPermission('settings.view', 'settings.manage', 'settings.manage_maintenance'),
  asyncHandler(async (_req, res) => {
    const data = await settingsService.getMaintenanceStatus();
    res.json({ success: true, data });
  }),
);

adminSettingsRouter.put(
  '/maintenance',
  csrfProtection,
  requireAnyPermission('settings.manage', 'settings.manage_maintenance'),
  requireRecentReauth,
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        isEnabled: z.boolean(),
        messageEn: z.string().max(500).optional(),
        messageBn: z.string().max(500).optional(),
      })
      .parse(req.body);
    const data = await settingsService.setMaintenanceMode(req.auth!.user.id, body);
    res.json({ success: true, data });
  }),
);

adminSettingsRouter.get(
  '/history',
  requireAnyPermission('settings.view', 'settings.view_history', 'settings.manage'),
  asyncHandler(async (req, res) => {
    const key = typeof req.query.settingKey === 'string' ? req.query.settingKey : undefined;
    const limit = Number(req.query.limit ?? 60);
    const items = await settingsService.listSettingsHistory(key, Number.isFinite(limit) ? limit : 60);
    res.json({ success: true, data: { items } });
  }),
);
