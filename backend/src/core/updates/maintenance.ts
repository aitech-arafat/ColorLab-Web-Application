import fs from 'node:fs/promises';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';
import type { UpdateMaintenanceStatus } from './types.js';

const DEFAULT_MAINTENANCE_STATE: UpdateMaintenanceStatus = {
  active: false,
  reason: null,
  operationId: null,
  startedAt: null,
  retryAfterSeconds: 120,
  messageEn: 'ColorLab Printers is undergoing a scheduled update. Please try again shortly.',
  messageBn: 'কালারল্যাব প্রিন্টার্সে নির্ধারিত আপডেট চলছে। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন।',
};

let currentStatus: UpdateMaintenanceStatus = { ...DEFAULT_MAINTENANCE_STATE };
let stateFilePath: string | null = null;

export function configureUpdateMaintenanceFile(stagingDir: string): void {
  stateFilePath = path.join(path.resolve(process.cwd(), stagingDir), '.update-maintenance.json');
}

export async function loadUpdateMaintenanceFromDisk(): Promise<UpdateMaintenanceStatus> {
  if (!stateFilePath) return { ...currentStatus };
  try {
    const raw = await fs.readFile(stateFilePath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<UpdateMaintenanceStatus>;
    if (parsed && typeof parsed.active === 'boolean') {
      currentStatus = {
        ...DEFAULT_MAINTENANCE_STATE,
        ...parsed,
      };
    }
  } catch {
    // No maintenance file means normal operation
  }
  return { ...currentStatus };
}

export function getUpdateMaintenanceStatus(): UpdateMaintenanceStatus {
  return { ...currentStatus };
}

export async function enableUpdateMaintenance(params: {
  operationId: string;
  reason: string;
  retryAfterSeconds?: number;
}): Promise<UpdateMaintenanceStatus> {
  currentStatus = {
    active: true,
    reason: params.reason,
    operationId: params.operationId,
    startedAt: new Date().toISOString(),
    retryAfterSeconds: params.retryAfterSeconds ?? 120,
    messageEn: DEFAULT_MAINTENANCE_STATE.messageEn,
    messageBn: DEFAULT_MAINTENANCE_STATE.messageBn,
  };
  if (stateFilePath) {
    try {
      await fs.mkdir(path.dirname(stateFilePath), { recursive: true });
      await fs.writeFile(stateFilePath, JSON.stringify(currentStatus, null, 2), 'utf8');
    } catch {
      // Keep in-memory state active even if disk write fails
    }
  }
  return { ...currentStatus };
}

export async function disableUpdateMaintenance(): Promise<UpdateMaintenanceStatus> {
  currentStatus = { ...DEFAULT_MAINTENANCE_STATE };
  if (stateFilePath) {
    try {
      await fs.unlink(stateFilePath);
    } catch {
      // Ignore if file already absent
    }
  }
  return { ...currentStatus };
}

const MUTATION_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

const ALLOWED_PATH_PREFIXES_DURING_MAINTENANCE = [
  '/api/v1/health',
  '/api/v1/admin/updates',
  '/api/v1/auth/admin',
  '/api/v1/admin/auth',
  '/api/v1/auth/reauth',
];

/**
 * Pure decision helper: determines whether a request should be blocked with 503
 * during update-aware maintenance mode.
 */
export function shouldBlockRequestDuringMaintenance(
  method: string,
  reqPath: string,
  maintenanceActive: boolean,
): boolean {
  if (!maintenanceActive) return false;
  if (!MUTATION_METHODS.has(method.toUpperCase())) return false;
  if (!reqPath.startsWith('/api/')) return false;
  for (const prefix of ALLOWED_PATH_PREFIXES_DURING_MAINTENANCE) {
    if (reqPath === prefix || reqPath.startsWith(`${prefix}/`)) {
      return false;
    }
  }
  return true;
}

/**
 * Express middleware that blocks business mutations (checkout, orders, payments,
 * inventory, accounting, production, delivery) with HTTP 503 + Retry-After
 * during active updates while preserving health checks and authorized recovery.
 */
export function updateMaintenanceGuard(req: Request, res: Response, next: NextFunction): void {
  const status = getUpdateMaintenanceStatus();
  const targetPath = req.originalUrl ? req.originalUrl.split('?')[0] : req.path;
  if (shouldBlockRequestDuringMaintenance(req.method, targetPath, status.active)) {
    res.setHeader('Retry-After', String(status.retryAfterSeconds));
    res.status(503).json({
      success: false,
      error: {
        code: 'UPDATE_MAINTENANCE_ACTIVE',
        message: status.messageEn,
        messageBn: status.messageBn,
        retryAfterSeconds: status.retryAfterSeconds,
      },
    });
    return;
  }
  next();
}
