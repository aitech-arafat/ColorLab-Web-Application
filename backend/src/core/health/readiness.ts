import type { BootstrapState } from '../contracts/index.js';

export interface ReadinessEvaluationInput {
  bootstrapState: BootstrapState;
  installed: boolean;
  maintenanceMode: boolean;
  databaseStatus: string;
}

export interface SafeReadinessSnapshot {
  status: BootstrapState;
  httpStatus: 200 | 503;
  message: string;
}

/**
 * Classifies runtime application readiness cleanly without exposing secrets,
 * stack traces, SQL errors, or internal filesystem paths.
 */
export function evaluateApplicationReadiness(
  input: ReadinessEvaluationInput,
): SafeReadinessSnapshot {
  if (input.bootstrapState === 'failed') {
    return {
      status: 'failed',
      httpStatus: 503,
      message: 'Application core failed to initialize cleanly.',
    };
  }
  if (input.bootstrapState === 'initializing' || input.bootstrapState === 'uninitialized') {
    return {
      status: 'initializing',
      httpStatus: 503,
      message: 'Application core is initializing.',
    };
  }
  if (input.maintenanceMode) {
    return {
      status: 'maintenance',
      httpStatus: 503,
      message: 'Application is currently in scheduled maintenance mode.',
    };
  }
  if (!input.installed) {
    return {
      status: 'uninstalled',
      httpStatus: 503,
      message: 'Application installation has not been completed.',
    };
  }
  if (input.databaseStatus !== 'ready') {
    return {
      status: 'database_unavailable',
      httpStatus: 503,
      message: 'Database service is not currently ready.',
    };
  }

  return {
    status: 'ready',
    httpStatus: 200,
    message: 'Application core is ready.',
  };
}
