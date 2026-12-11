import { AppError } from '../../errors/AppError.js';
import type { AuthContextData } from '../auth/auth.types.js';
import { resolveDhakaDateRange } from './dashboard.dateRange.js';
import { dashboardRepository } from './dashboard.repository.js';
import type { DashboardDatePreset } from './dashboard.types.js';

export class DashboardService {
  resolveRange(query: { preset?: DashboardDatePreset; from?: string; to?: string }) {
    return resolveDhakaDateRange({
      preset: query.preset,
      from: query.from,
      to: query.to,
    });
  }

  async getOverview(actor: AuthContextData, query: { preset?: DashboardDatePreset; from?: string; to?: string }) {
    const range = this.resolveRange(query);
    return dashboardRepository.getOverview(actor, range);
  }

  async getOrderActivity(actor: AuthContextData, query: { preset?: DashboardDatePreset; from?: string; to?: string }) {
    const range = this.resolveRange(query);
    return dashboardRepository.getOrderActivitySeries(actor, range);
  }

  async getCustomerActivity(actor: AuthContextData, query: { preset?: DashboardDatePreset; from?: string; to?: string }) {
    const range = this.resolveRange(query);
    return dashboardRepository.getCustomerActivitySeries(actor, range);
  }

  async getQuotationSummary(actor: AuthContextData, query: { preset?: DashboardDatePreset; from?: string; to?: string }) {
    const range = this.resolveRange(query);
    return dashboardRepository.getQuotationSummary(actor, range);
  }

  async getArtworkSummary(actor: AuthContextData, query: { preset?: DashboardDatePreset; from?: string; to?: string }) {
    const range = this.resolveRange(query);
    return dashboardRepository.getArtworkSummary(actor, range);
  }

  async getActionCenter(actor: AuthContextData) {
    return dashboardRepository.getActionCenter(actor);
  }

  async globalSearch(actor: AuthContextData, q: string) {
    const groups = await dashboardRepository.globalSearch(actor, q);
    return { query: q.trim(), groups };
  }

  async listNotifications(
    userId: number,
    query: {
      isRead: 'all' | 'unread' | 'read';
      eventKey?: string;
      from?: string;
      to?: string;
      page: number;
      limit: number;
    },
  ) {
    let fromUtcSql: string | undefined;
    let toUtcSql: string | undefined;
    if (query.from && query.to) {
      const range = resolveDhakaDateRange({ preset: 'custom', from: query.from, to: query.to });
      fromUtcSql = range.startUtcSql;
      toUtcSql = range.endUtcSql;
    }

    return dashboardRepository.listUserNotifications({
      userId,
      isRead: query.isRead,
      eventKey: query.eventKey,
      fromUtcSql,
      toUtcSql,
      page: query.page,
      limit: query.limit,
    });
  }

  async markNotificationRead(userId: number, notificationId: number) {
    const updated = await dashboardRepository.markNotificationRead(userId, notificationId);
    if (!updated) {
      throw new AppError('Notification not found.', 404, 'NOTIFICATION_NOT_FOUND');
    }
    return { marked: true };
  }

  async markAllNotificationsRead(userId: number) {
    const updatedCount = await dashboardRepository.markAllNotificationsRead(userId);
    return { updatedCount };
  }

  async listAuditLogs(query: {
    source: 'all' | 'system' | 'activity' | 'security';
    actorUserId?: number;
    moduleKey?: string;
    actionType?: string;
    entityType?: string;
    from?: string;
    to?: string;
    q?: string;
    page: number;
    limit: number;
  }) {
    let fromUtcSql: string | undefined;
    let toUtcSql: string | undefined;
    if (query.from && query.to) {
      const range = resolveDhakaDateRange({ preset: 'custom', from: query.from, to: query.to });
      fromUtcSql = range.startUtcSql;
      toUtcSql = range.endUtcSql;
    }

    return dashboardRepository.listAuditLogs({
      source: query.source,
      actorUserId: query.actorUserId,
      moduleKey: query.moduleKey,
      actionType: query.actionType,
      entityType: query.entityType,
      fromUtcSql,
      toUtcSql,
      q: query.q,
      page: query.page,
      limit: query.limit,
    });
  }

  async getOperationalReports(
    actor: AuthContextData,
    query: { preset?: DashboardDatePreset; from?: string; to?: string },
  ) {
    const range = this.resolveRange(query);
    return dashboardRepository.getOperationalReports(actor, range);
  }
}

export const dashboardService = new DashboardService();
