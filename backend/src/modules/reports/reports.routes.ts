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
import type { DashboardDatePreset } from '../dashboard/dashboard.types.js';
import { reportsService } from './reports.service.js';

const reportQuerySchema = z.object({
  preset: z
    .enum(['today', 'yesterday', 'last_7_days', 'last_30_days', 'this_month', 'last_month', 'this_year', 'custom'])
    .optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

const savedReportSchema = z.object({
  reportKey: z.string().trim().min(2).max(80),
  titleEn: z.string().trim().min(2).max(160),
  titleBn: z.string().trim().min(2).max(160),
  description: z.string().trim().max(400).optional(),
  filters: z.record(z.string(), z.unknown()).optional(),
  defaultFormat: z.enum(['csv', 'xlsx', 'print']).default('csv'),
  isShared: z.boolean().default(false),
});

export const centralizedReportsRouter = Router();
centralizedReportsRouter.use(authenticateOptional, requireAuth, requireActiveAccount);

centralizedReportsRouter.get(
  '/registry',
  asyncHandler(async (req, res) => {
    const items = reportsService.listRegistry(req.auth!);
    res.json({ success: true, data: { items } });
  }),
);

centralizedReportsRouter.get(
  '/saved',
  asyncHandler(async (req, res) => {
    const items = await reportsService.listSavedReports(req.auth!);
    res.json({ success: true, data: { items } });
  }),
);

centralizedReportsRouter.post(
  '/saved',
  csrfProtection,
  requireAnyPermission(
    'reports.manage_saved',
    'reports.view_operational',
    'reports.view_financial',
    'reports.view_executive',
  ),
  asyncHandler(async (req, res) => {
    const body = savedReportSchema.parse(req.body);
    const data = await reportsService.createSavedReport(req.auth!, body);
    res.status(201).json({ success: true, data });
  }),
);

centralizedReportsRouter.delete(
  '/saved/:id',
  csrfProtection,
  asyncHandler(async (req, res) => {
    const data = await reportsService.deleteSavedReport(req.auth!, Number(req.params.id));
    res.json({ success: true, data });
  }),
);

centralizedReportsRouter.get(
  '/export-history',
  requireAnyPermission('reports.view_exports', 'reports.export', 'reports.view_operational', 'reports.view_financial'),
  asyncHandler(async (req, res) => {
    const limit = Number(req.query.limit ?? 50);
    const items = await reportsService.listExportHistory(Number.isFinite(limit) ? limit : 50);
    res.json({ success: true, data: { items } });
  }),
);

centralizedReportsRouter.get(
  '/:reportKey/export',
  requireAnyPermission('reports.export', 'reports.view_operational', 'reports.view_financial', 'reports.view_executive'),
  asyncHandler(async (req, res) => {
    const reportKey = String(req.params.reportKey);
    const q = reportQuerySchema
      .extend({
        format: z.enum(['csv', 'xlsx', 'print']).default('csv'),
        lang: z.enum(['en', 'bn']).default('en'),
      })
      .parse(req.query);
    const out = await reportsService.exportReport(req.auth!, reportKey, q.format, {
      preset: q.preset as DashboardDatePreset | undefined,
      from: q.from,
      to: q.to,
      language: q.lang,
    });
    if (q.format === 'print') {
      res.setHeader('Content-Type', out.contentType);
      res.send(out.body);
      return;
    }
    res.setHeader('Content-Type', out.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${out.filename.replace(/[\r\n"\\]/g, '_')}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(out.body);
  }),
);

centralizedReportsRouter.get(
  '/:reportKey',
  asyncHandler(async (req, res) => {
    const reportKey = String(req.params.reportKey);
    const q = reportQuerySchema.parse(req.query);
    const data = await reportsService.runReport(req.auth!, reportKey, {
      preset: q.preset as DashboardDatePreset | undefined,
      from: q.from,
      to: q.to,
    });
    res.json({ success: true, data });
  }),
);
