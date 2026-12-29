import { Router, type Request, type Response } from 'express';
import { checkDatabaseReadiness } from '../../config/database.js';
import { isSmtpConfigured } from '../../config/env.js';
import { inspectInstallState } from '../../config/installState.js';
import { BACKEND_MODULES, SYSTEM_ROLES } from '../../config/constants.js';
import { getCoreBootstrapStatus } from '../../core/bootstrap/bootstrap.js';
import { evaluateApplicationReadiness } from '../../core/health/readiness.js';
import { getUpdateMaintenanceStatus } from '../../core/updates/maintenance.js';
import { resolveRuntimeVersionSnapshot } from '../../core/versioning/schemaVersion.js';
import { CORE_VERSION_INFO } from '../../core/versioning/version.js';
import { loadMigrationFiles } from '../../utils/migrationRunner.js';

export const healthRouter = Router();

healthRouter.get('/health', (_req: Request, res: Response) => {
  res.status(200).json({
    ok: true,
    service: 'ColorLab Printers API',
    version: CORE_VERSION_INFO.appVersion,
    coreVersion: CORE_VERSION_INFO.coreVersion,
    expectedSchemaVersion: CORE_VERSION_INFO.schemaVersion,
    releaseChannel: CORE_VERSION_INFO.releaseChannel,
    bootstrapState: getCoreBootstrapStatus().state,
    updateMaintenanceActive: getUpdateMaintenanceStatus().active,
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

healthRouter.get('/ready', async (_req: Request, res: Response) => {
  const migrationFiles = await loadMigrationFiles();
  const [readiness, installState] = await Promise.all([
    checkDatabaseReadiness(migrationFiles.length),
    Promise.resolve(inspectInstallState()),
  ]);
  const evaluated = evaluateApplicationReadiness({
    bootstrapState: getCoreBootstrapStatus().state === 'uninitialized' ? 'ready' : getCoreBootstrapStatus().state,
    installed: installState.installed,
    maintenanceMode: getUpdateMaintenanceStatus().active,
    databaseStatus: readiness.status,
  });

  if (readiness.status !== 'ready') {
    res.status(503).json({
      ok: false,
      state: evaluated.status,
      database: readiness.status,
      timestamp: new Date().toISOString(),
    });
    return;
  }

  res.status(200).json({
    ok: true,
    state: evaluated.status,
    database: readiness.status,
    latencyMs: readiness.latencyMs,
    timestamp: new Date().toISOString(),
  });
});

healthRouter.get('/system/overview', async (_req: Request, res: Response) => {
  const migrationFiles = await loadMigrationFiles();
  const [readiness, installState, versionSnapshot] = await Promise.all([
    checkDatabaseReadiness(migrationFiles.length),
    Promise.resolve(inspectInstallState()),
    resolveRuntimeVersionSnapshot(),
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
        phase: `V2.0 Phase 20 (${CORE_VERSION_INFO.appVersion})`,
        version: CORE_VERSION_INFO.appVersion,
        coreVersion: CORE_VERSION_INFO.coreVersion,
        expectedSchemaVersion: versionSnapshot.expectedSchemaVersion,
        actualAppliedSchemaVersion: versionSnapshot.actualAppliedSchemaVersion,
        schemaStatus: versionSnapshot.schemaStatus,
        releaseChannel: CORE_VERSION_INFO.releaseChannel,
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
