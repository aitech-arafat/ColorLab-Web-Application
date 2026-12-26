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
import { asyncHandler } from '../../utils/asyncHandler.js';
import { notificationsService } from './notifications.service.js';

const updateEventSchema = z.object({
  isActive: z.boolean().optional(),
  inAppEnabled: z.boolean().optional(),
  emailEnabled: z.boolean().optional(),
  smsEnabled: z.boolean().optional(),
  whatsappEnabled: z.boolean().optional(),
  defaultPriority: z.enum(['low', 'normal', 'high', 'critical']).optional(),
  recipientRoles: z.array(z.string().trim().min(2).max(50)).max(12).optional(),
});

const updateTemplateSchema = z.object({
  titleEn: z.string().trim().min(2).max(200),
  titleBn: z.string().trim().min(2).max(200),
  subjectEn: z.string().trim().max(200).nullable().optional(),
  subjectBn: z.string().trim().max(200).nullable().optional(),
  bodyEn: z.string().trim().min(2).max(4000),
  bodyBn: z.string().trim().min(2).max(4000),
  isActive: z.boolean().optional(),
  changeNote: z.string().trim().max(300).optional(),
});

const previewTemplateSchema = z.object({
  language: z.enum(['en', 'bn']).default('en'),
  title: z.string().max(200),
  subject: z.string().max(200).optional(),
  body: z.string().max(4000),
  allowedVariables: z.array(z.string().max(64)).optional(),
  sampleVariables: z.record(z.string(), z.string()).optional(),
});

const updateSmtpSchema = z.object({
  host: z.string().trim().min(3).max(200),
  port: z.coerce.number().int().min(1).max(65535).default(465),
  secure: z.boolean().default(true),
  user: z.string().trim().min(1).max(191),
  password: z.string().max(300).optional(),
  fromEmail: z.string().trim().email().max(191),
  fromName: z.string().trim().min(2).max(120).default('ColorLab Printers'),
  isEnabled: z.boolean().default(false),
});

const testEmailSchema = z.object({
  toEmail: z.string().trim().email().max(191),
  language: z.enum(['en', 'bn']).default('en'),
});

const preferencesSchema = z.object({
  channels: z
    .array(
      z.object({
        channel: z.enum(['in_app', 'email', 'sms', 'whatsapp']),
        isEnabled: z.boolean(),
      }),
    )
    .optional(),
  rules: z
    .array(
      z.object({
        category: z.enum([
          'security',
          'account',
          'order',
          'quotation',
          'artwork',
          'production',
          'inventory',
          'purchase',
          'payment',
          'accounting',
          'delivery',
          'system',
          'marketing',
        ]),
        channel: z.enum(['in_app', 'email', 'sms', 'whatsapp']),
        isEnabled: z.boolean(),
        languageOverride: z.enum(['en', 'bn']).nullable().optional(),
      }),
    )
    .optional(),
});

export const adminNotificationsMgmtRouter = Router();
adminNotificationsMgmtRouter.use(authenticateOptional, requireAuth, requireActiveAccount);

adminNotificationsMgmtRouter.get(
  '/overview',
  requireAnyPermission('notifications.view', 'notifications.manage', 'notifications.view_logs'),
  asyncHandler(async (_req, res) => {
    const data = await notificationsService.getOverview();
    res.json({ success: true, data });
  }),
);

adminNotificationsMgmtRouter.get(
  '/events',
  requireAnyPermission('notifications.view', 'notifications.manage', 'notifications.manage_events'),
  asyncHandler(async (_req, res) => {
    const items = await notificationsService.listEvents();
    res.json({ success: true, data: { items } });
  }),
);

adminNotificationsMgmtRouter.put(
  '/events/:id',
  csrfProtection,
  requireAnyPermission('notifications.manage', 'notifications.manage_events'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const body = updateEventSchema.parse(req.body);
    const data = await notificationsService.updateEvent(id, req.auth!.user.id, body);
    res.json({ success: true, data });
  }),
);

adminNotificationsMgmtRouter.get(
  '/templates',
  requireAnyPermission('notifications.view', 'notifications.manage', 'notifications.manage_templates'),
  asyncHandler(async (_req, res) => {
    const items = await notificationsService.listTemplates();
    res.json({ success: true, data: { items } });
  }),
);

adminNotificationsMgmtRouter.put(
  '/templates/:id',
  csrfProtection,
  requireAnyPermission('notifications.manage', 'notifications.manage_templates'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const body = updateTemplateSchema.parse(req.body);
    const data = await notificationsService.updateTemplate(id, req.auth!.user.id, body);
    res.json({ success: true, data });
  }),
);

adminNotificationsMgmtRouter.get(
  '/templates/:id/versions',
  requireAnyPermission('notifications.view', 'notifications.manage', 'notifications.manage_templates'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const items = await notificationsService.getTemplateVersions(id);
    res.json({ success: true, data: { items } });
  }),
);

adminNotificationsMgmtRouter.post(
  '/templates/preview',
  csrfProtection,
  requireAnyPermission('notifications.view', 'notifications.manage', 'notifications.manage_templates'),
  asyncHandler(async (req, res) => {
    const body = previewTemplateSchema.parse(req.body);
    const data = notificationsService.previewTemplate(body);
    res.json({ success: true, data });
  }),
);

adminNotificationsMgmtRouter.get(
  '/providers',
  requireAnyPermission('notifications.manage', 'notifications.manage_providers'),
  asyncHandler(async (_req, res) => {
    const items = await notificationsService.listProviders();
    res.json({ success: true, data: { items } });
  }),
);

adminNotificationsMgmtRouter.put(
  '/providers/smtp',
  csrfProtection,
  requireAnyPermission('notifications.manage', 'notifications.manage_providers'),
  requireRecentReauth,
  asyncHandler(async (req, res) => {
    const body = updateSmtpSchema.parse(req.body);
    const data = await notificationsService.updateSmtpProvider(req.auth!.user.id, body);
    res.json({ success: true, data });
  }),
);

adminNotificationsMgmtRouter.post(
  '/providers/smtp/test-connection',
  csrfProtection,
  requireAnyPermission('notifications.manage', 'notifications.manage_providers'),
  asyncHandler(async (_req, res) => {
    const data = await notificationsService.testSmtpConnection();
    res.status(data.ok ? 200 : 400).json({ success: data.ok, data });
  }),
);

adminNotificationsMgmtRouter.post(
  '/providers/smtp/send-test',
  csrfProtection,
  requireAnyPermission('notifications.manage', 'notifications.manage_providers'),
  asyncHandler(async (req, res) => {
    const body = testEmailSchema.parse(req.body);
    const data = await notificationsService.sendTestEmail(body.toEmail, body.language);
    res.json({ success: true, data });
  }),
);

adminNotificationsMgmtRouter.get(
  '/queue',
  requireAnyPermission('notifications.view_logs', 'notifications.process_queue', 'notifications.manage'),
  asyncHandler(async (req, res) => {
    const q = z
      .object({
        status: z.string().optional(),
        channel: z.string().optional(),
        page: z.coerce.number().int().min(1).default(1),
        limit: z.coerce.number().int().min(1).max(100).default(25),
      })
      .parse(req.query);
    const data = await notificationsService.listQueue(q);
    res.json({ success: true, data });
  }),
);

adminNotificationsMgmtRouter.post(
  '/queue/process',
  csrfProtection,
  requireAnyPermission('notifications.process_queue', 'notifications.manage'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({ batchSize: z.coerce.number().int().min(1).max(200).optional() })
      .parse(req.body ?? {});
    const data = await notificationsService.processQueueBatch({
      actorUserId: req.auth!.user.id,
      mode: 'manual',
      batchSize: body.batchSize,
    });
    res.json({ success: true, data });
  }),
);

adminNotificationsMgmtRouter.post(
  '/queue/:id/retry',
  csrfProtection,
  requireAnyPermission('notifications.process_queue', 'notifications.manage'),
  asyncHandler(async (req, res) => {
    const data = await notificationsService.retryQueueItem(Number(req.params.id));
    res.json({ success: true, data });
  }),
);

adminNotificationsMgmtRouter.post(
  '/queue/:id/cancel',
  csrfProtection,
  requireAnyPermission('notifications.process_queue', 'notifications.manage'),
  asyncHandler(async (req, res) => {
    const data = await notificationsService.cancelQueueItem(Number(req.params.id));
    res.json({ success: true, data });
  }),
);

adminNotificationsMgmtRouter.get(
  '/logs',
  requireAnyPermission('notifications.view_logs', 'notifications.manage'),
  asyncHandler(async (req, res) => {
    const q = z
      .object({
        channel: z.string().optional(),
        page: z.coerce.number().int().min(1).default(1),
        limit: z.coerce.number().int().min(1).max(100).default(30),
      })
      .parse(req.query);
    const data = await notificationsService.listDeliveryLogs(q);
    res.json({ success: true, data });
  }),
);

export const userNotificationPreferencesRouter = Router();
userNotificationPreferencesRouter.use(authenticateOptional, requireAuth, requireActiveAccount);

userNotificationPreferencesRouter.get(
  '/preferences',
  asyncHandler(async (req, res) => {
    const data = await notificationsService.getUserPreferences(req.auth!.user.id);
    res.json({ success: true, data });
  }),
);

userNotificationPreferencesRouter.put(
  '/preferences',
  csrfProtection,
  asyncHandler(async (req, res) => {
    const body = preferencesSchema.parse(req.body);
    const data = await notificationsService.updateUserPreferences(req.auth!.user.id, body);
    res.json({ success: true, data });
  }),
);
