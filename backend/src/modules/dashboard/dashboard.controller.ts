import type { Request, Response } from 'express';
import { AppError } from '../../errors/AppError.js';
import { dashboardService } from './dashboard.service.js';
import {
  auditLogsQuerySchema,
  dashboardRangeQuerySchema,
  globalSearchQuerySchema,
  notificationsQuerySchema,
} from './dashboard.validator.js';

export class DashboardController {
  async overview(req: Request, res: Response) {
    const parsed = dashboardRangeQuerySchema.parse(req.query);
    const data = await dashboardService.getOverview(req.auth!, parsed);
    res.json({ success: true, data });
  }

  async orderActivity(req: Request, res: Response) {
    const parsed = dashboardRangeQuerySchema.parse(req.query);
    const data = await dashboardService.getOrderActivity(req.auth!, parsed);
    res.json({ success: true, data });
  }

  async customerActivity(req: Request, res: Response) {
    const parsed = dashboardRangeQuerySchema.parse(req.query);
    const data = await dashboardService.getCustomerActivity(req.auth!, parsed);
    res.json({ success: true, data });
  }

  async quotationSummary(req: Request, res: Response) {
    const parsed = dashboardRangeQuerySchema.parse(req.query);
    const data = await dashboardService.getQuotationSummary(req.auth!, parsed);
    res.json({ success: true, data });
  }

  async artworkSummary(req: Request, res: Response) {
    const parsed = dashboardRangeQuerySchema.parse(req.query);
    const data = await dashboardService.getArtworkSummary(req.auth!, parsed);
    res.json({ success: true, data });
  }

  async actionCenter(req: Request, res: Response) {
    const items = await dashboardService.getActionCenter(req.auth!);
    res.json({ success: true, data: { items } });
  }

  async search(req: Request, res: Response) {
    const parsed = globalSearchQuerySchema.parse(req.query);
    const data = await dashboardService.globalSearch(req.auth!, parsed.q);
    res.json({ success: true, data });
  }

  async listNotifications(req: Request, res: Response) {
    const parsed = notificationsQuerySchema.parse(req.query);
    const data = await dashboardService.listNotifications(req.auth!.user.id, parsed);
    res.json({ success: true, data });
  }

  async markNotificationRead(req: Request, res: Response) {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new AppError('Invalid notification ID.', 422, 'INVALID_ID');
    }
    const data = await dashboardService.markNotificationRead(req.auth!.user.id, id);
    res.json({ success: true, data });
  }

  async markAllNotificationsRead(req: Request, res: Response) {
    const data = await dashboardService.markAllNotificationsRead(req.auth!.user.id);
    res.json({ success: true, data });
  }

  async listAuditLogs(req: Request, res: Response) {
    const parsed = auditLogsQuerySchema.parse(req.query);
    const data = await dashboardService.listAuditLogs(parsed);
    res.json({ success: true, data });
  }

  async operationalReports(req: Request, res: Response) {
    const parsed = dashboardRangeQuerySchema.parse(req.query);
    const data = await dashboardService.getOperationalReports(req.auth!, parsed);
    res.json({ success: true, data });
  }
}

export const dashboardController = new DashboardController();
