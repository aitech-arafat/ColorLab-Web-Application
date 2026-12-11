import { z } from 'zod';

export const dashboardRangeQuerySchema = z.object({
  preset: z
    .enum([
      'today',
      'yesterday',
      'last_7_days',
      'last_30_days',
      'this_week',
      'this_month',
      'previous_month',
      'this_year',
      'custom',
    ])
    .optional()
    .default('last_30_days'),
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
});

export const globalSearchQuerySchema = z.object({
  q: z.string().trim().min(1, 'Enter at least 1 character to search.').max(100),
});

export const notificationsQuerySchema = z.object({
  isRead: z.enum(['all', 'unread', 'read']).optional().default('all'),
  eventKey: z.string().trim().max(80).optional(),
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const auditLogsQuerySchema = z.object({
  source: z.enum(['all', 'system', 'activity', 'security']).optional().default('all'),
  actorUserId: z.coerce.number().int().positive().optional(),
  moduleKey: z.string().trim().max(64).optional(),
  actionType: z.string().trim().max(80).optional(),
  entityType: z.string().trim().max(64).optional(),
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  q: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(25),
});
