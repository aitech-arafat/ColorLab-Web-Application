import { Router, type Request, type Response } from 'express';
import { checkDatabaseReadiness } from '../../config/database.js';
import { isSmtpConfigured } from '../../config/env.js';
import { inspectInstallState } from '../../config/installState.js';
import { BACKEND_MODULES, SYSTEM_ROLES } from '../../config/constants.js';
import { loadMigrationFiles } from '../../utils/migrationRunner.js';

export const healthRouter = Router();

healthRouter.get('/health', (_req: Request, res: Response) => {
  res.status(200).json({
    ok: true,
    service: 'ColorLab Printers API',
    version: '0.4.0',
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

healthRouter.get('/ready', async (_req: Request, res: Response) => {
  const migrationFiles = await loadMigrationFiles();
  const readiness = await checkDatabaseReadiness(migrationFiles.length);

  if (readiness.status !== 'ready') {
    res.status(503).json({
      ok: false,
      database: readiness.status,
      timestamp: new Date().toISOString(),
    });
    return;
  }

  res.status(200).json({
    ok: true,
    database: readiness.status,
    latencyMs: readiness.latencyMs,
    timestamp: new Date().toISOString(),
  });
});

healthRouter.get('/system/overview', async (_req: Request, res: Response) => {
  const migrationFiles = await loadMigrationFiles();
  const [readiness, installState] = await Promise.all([
    checkDatabaseReadiness(migrationFiles.length),
    Promise.resolve(inspectInstallState()),
  ]);

  res.status(200).json({
    success: true,
    data: {
      business: {
        name: 'ColorLab Printers',
        address: 'Laksam Bypass, Cumilla, Bangladesh',
        phone: '01575820538',
        website: 'https://colorlabprinters.com',
        currency: 'BDT',
        currencySymbol: '৳',
        supportedLanguages: ['en', 'bn'],
      },
      platform: {
        phase: 'Phase 04 — Public Storefront & Commercial UI/UX',
        apiPrefix: '/api/v1',
        databaseStatus: readiness.status,
        installed: installState.installed,
        smtpConfigured: isSmtpConfigured(),
        rolesCount: SYSTEM_ROLES.length,
        modulesCount: BACKEND_MODULES.length,
      },
    },
  });
});
