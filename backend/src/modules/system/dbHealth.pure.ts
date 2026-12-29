export type HealthSeverity = 'info' | 'warning' | 'error' | 'critical';

export type HealthCategory =
  | 'connectivity'
  | 'migrations'
  | 'seeders'
  | 'schema'
  | 'rbac'
  | 'settings'
  | 'integrity'
  | 'version';

export interface DbHealthFinding {
  id: string;
  category: HealthCategory;
  severity: HealthSeverity;
  code: string;
  message: string;
  recommendation: string;
  autoRepairable: boolean;
  safeRepairActionId?: string;
}

export interface SafeRepairAction {
  id: string;
  category: HealthCategory;
  actionType: 'apply_pending_migrations' | 'apply_missing_seeds' | 'sync_system_version';
  description: string;
  destructive: false;
  requiresBackup: boolean;
}

export interface RepairPlan {
  generatedAt: string;
  dryRun: true;
  healthy: boolean;
  totalActions: number;
  requiresBackup: boolean;
  actions: SafeRepairAction[];
  manualOnlyFindings: DbHealthFinding[];
}

export interface DbHealthSnapshot {
  connected: boolean;
  databaseConfigured: boolean;
  expectedSchemaVersion: string;
  recordedSchemaVersion: string | null;
  expectedTables: string[];
  existingTables: string[];
  missingCriticalColumns: Array<{ table: string; column: string }>;
  pendingMigrations: string[];
  failedMigrations: string[];
  checksumMismatchMigrations: string[];
  missingMigrationFiles: string[];
  pendingSeeds: string[];
  failedSeeds: string[];
  outdatedSeeds: string[];
  missingCoreRoles: string[];
  missingSystemSettings: string[];
  invalidRolePermissionCount: number;
  orphanedOrderItemCount: number;
  orphanedProductTranslationCount: number;
  duplicateSettingKeyCount: number;
}

export interface DbHealthReport {
  checkedAt: string;
  overallStatus: 'healthy' | 'degraded' | 'unhealthy' | 'unavailable';
  summary: {
    critical: number;
    error: number;
    warning: number;
    info: number;
    autoRepairable: number;
  };
  findings: DbHealthFinding[];
  metrics: {
    expectedTables: number;
    existingTables: number;
    missingTables: number;
    pendingMigrations: number;
    failedMigrations: number;
    pendingSeeds: number;
    failedSeeds: number;
    outdatedSeeds: number;
    missingCoreRoles: number;
    missingSystemSettings: number;
    invalidRolePermissionCount: number;
    orphanedOrderItemCount: number;
    orphanedProductTranslationCount: number;
    duplicateSettingKeyCount: number;
  };
}

export const CORE_ROLE_KEYS = [
  'super_admin',
  'admin',
  'manager',
  'sales_executive',
  'designer',
  'production_manager',
  'production_staff',
  'inventory_manager',
  'accountant',
  'delivery_staff',
  'customer',
] as const;

export const REQUIRED_SYSTEM_SETTINGS = [
  'business_name',
  'business_address',
  'business_phone',
  'business_website',
  'default_language',
  'default_currency',
  'currency_symbol',
  'default_timezone',
  'storage_timezone',
] as const;

export const CRITICAL_SCHEMA_COLUMNS: ReadonlyArray<{ table: string; column: string }> = [
  { table: 'schema_migrations', column: 'checksum' },
  { table: 'schema_seeds', column: 'checksum' },
  { table: 'settings', column: 'setting_key' },
  { table: 'settings', column: 'setting_value' },
  { table: 'permission_role', column: 'role_id' },
  { table: 'permission_role', column: 'permission_id' },
  { table: 'role_user', column: 'user_id' },
  { table: 'role_user', column: 'role_id' },
  { table: 'accounting_event_mappings', column: 'module_key' },
  { table: 'accounting_event_mappings', column: 'is_auto_post_enabled' },
  { table: 'categories', column: 'name_en' },
  { table: 'categories', column: 'name_bn' },
];

export function evaluateDbHealth(snapshot: DbHealthSnapshot, nowIso = new Date().toISOString()): DbHealthReport {
  const findings: DbHealthFinding[] = [];
  const existingTableSet = new Set(snapshot.existingTables);
  const missingTables = snapshot.expectedTables.filter((t) => !existingTableSet.has(t));

  if (!snapshot.databaseConfigured) {
    findings.push({
      id: 'connectivity.not_configured',
      category: 'connectivity',
      severity: 'critical',
      code: 'DATABASE_NOT_CONFIGURED',
      message: 'MySQL database environment variables are not configured.',
      recommendation: 'Configure DB_HOST, DB_NAME, DB_USER, and DB_PASSWORD before running diagnostics.',
      autoRepairable: false,
    });
  } else if (!snapshot.connected) {
    findings.push({
      id: 'connectivity.unreachable',
      category: 'connectivity',
      severity: 'critical',
      code: 'DATABASE_UNREACHABLE',
      message: 'MySQL database server could not be reached.',
      recommendation: 'Verify MySQL service status, credentials, host permissions, and network firewall rules.',
      autoRepairable: false,
    });
  }

  if (snapshot.failedMigrations.length > 0) {
    findings.push({
      id: 'migrations.failed',
      category: 'migrations',
      severity: 'critical',
      code: 'MIGRATIONS_FAILED',
      message: `Failed migration(s) detected: ${snapshot.failedMigrations.join(', ')}.`,
      recommendation: 'Take a backup, inspect partial DDL state manually, resolve the failed ledger entry, then re-run migrations.',
      autoRepairable: false,
    });
  }

  if (snapshot.checksumMismatchMigrations.length > 0) {
    findings.push({
      id: 'migrations.checksum_mismatch',
      category: 'migrations',
      severity: 'error',
      code: 'MIGRATION_CHECKSUM_MISMATCH',
      message: `Applied migration checksum mismatch: ${snapshot.checksumMismatchMigrations.join(', ')}.`,
      recommendation: 'Restore the original applied migration file and place any new schema changes in a forward-compatible migration.',
      autoRepairable: false,
    });
  }

  if (snapshot.missingMigrationFiles.length > 0) {
    findings.push({
      id: 'migrations.missing_files',
      category: 'migrations',
      severity: 'warning',
      code: 'MIGRATION_FILES_MISSING',
      message: `Applied migration ledger entries missing on disk: ${snapshot.missingMigrationFiles.join(', ')}.`,
      recommendation: 'Verify deployment package completeness before upgrading.',
      autoRepairable: false,
    });
  }

  if (snapshot.pendingMigrations.length > 0 && snapshot.connected) {
    findings.push({
      id: 'migrations.pending',
      category: 'migrations',
      severity: 'warning',
      code: 'MIGRATIONS_PENDING',
      message: `${snapshot.pendingMigrations.length} pending migration(s): ${snapshot.pendingMigrations.join(', ')}.`,
      recommendation: 'Back up the database and apply pending migrations via the safe repair plan.',
      autoRepairable: true,
      safeRepairActionId: 'apply_pending_migrations',
    });
  }

  if (missingTables.length > 0 && snapshot.connected) {
    findings.push({
      id: 'schema.missing_tables',
      category: 'schema',
      severity: 'critical',
      code: 'MISSING_TABLES',
      message: `${missingTables.length} expected table(s) missing: ${missingTables.slice(0, 12).join(', ')}${missingTables.length > 12 ? '...' : ''}.`,
      recommendation: 'Review migration status and apply pending migrations after verifying a full database backup.',
      autoRepairable: snapshot.pendingMigrations.length > 0 && snapshot.failedMigrations.length === 0,
      safeRepairActionId:
        snapshot.pendingMigrations.length > 0 && snapshot.failedMigrations.length === 0
          ? 'apply_pending_migrations'
          : undefined,
    });
  }

  if (snapshot.missingCriticalColumns.length > 0 && snapshot.connected) {
    const label = snapshot.missingCriticalColumns.map((c) => `${c.table}.${c.column}`).join(', ');
    findings.push({
      id: 'schema.missing_columns',
      category: 'schema',
      severity: 'critical',
      code: 'MISSING_COLUMNS',
      message: `Missing critical schema column(s): ${label}.`,
      recommendation: 'Inspect applied migrations and run a forward-compatible migration to add missing columns.',
      autoRepairable: false,
    });
  }

  if (snapshot.failedSeeds.length > 0) {
    findings.push({
      id: 'seeders.failed',
      category: 'seeders',
      severity: 'error',
      code: 'SEEDERS_FAILED',
      message: `Failed seeder(s): ${snapshot.failedSeeds.join(', ')}.`,
      recommendation: 'Inspect the seeder ledger error message and re-apply the corrected idempotent seeder.',
      autoRepairable: true,
      safeRepairActionId: 'apply_missing_seeds',
    });
  }

  if (snapshot.pendingSeeds.length > 0 && snapshot.connected) {
    findings.push({
      id: 'seeders.pending',
      category: 'seeders',
      severity: 'warning',
      code: 'SEEDERS_PENDING',
      message: `${snapshot.pendingSeeds.length} pending baseline seeder(s): ${snapshot.pendingSeeds.join(', ')}.`,
      recommendation: 'Run idempotent baseline seeders to populate missing system records without overwriting customizations.',
      autoRepairable: true,
      safeRepairActionId: 'apply_missing_seeds',
    });
  }

  if (snapshot.outdatedSeeds.length > 0 && snapshot.connected) {
    findings.push({
      id: 'seeders.outdated',
      category: 'seeders',
      severity: 'info',
      code: 'SEEDERS_OUTDATED',
      message: `${snapshot.outdatedSeeds.length} seeder(s) have updated definitions on disk: ${snapshot.outdatedSeeds.join(', ')}.`,
      recommendation: 'Review changes and re-apply updated non-destructive seeders during maintenance window.',
      autoRepairable: true,
      safeRepairActionId: 'apply_missing_seeds',
    });
  }

  if (snapshot.missingCoreRoles.length > 0 && snapshot.connected) {
    findings.push({
      id: 'rbac.missing_roles',
      category: 'rbac',
      severity: 'critical',
      code: 'MISSING_CORE_ROLES',
      message: `Missing required RBAC role(s): ${snapshot.missingCoreRoles.join(', ')}.`,
      recommendation: 'Re-apply baseline system seeders to restore missing core role records.',
      autoRepairable: true,
      safeRepairActionId: 'apply_missing_seeds',
    });
  }

  if (snapshot.missingSystemSettings.length > 0 && snapshot.connected) {
    findings.push({
      id: 'settings.missing_required',
      category: 'settings',
      severity: 'warning',
      code: 'MISSING_SYSTEM_SETTINGS',
      message: `Missing required setting key(s): ${snapshot.missingSystemSettings.join(', ')}.`,
      recommendation: 'Re-apply non-destructive baseline seeders to restore missing defaults.',
      autoRepairable: true,
      safeRepairActionId: 'apply_missing_seeds',
    });
  }

  if (snapshot.invalidRolePermissionCount > 0) {
    findings.push({
      id: 'rbac.invalid_mappings',
      category: 'rbac',
      severity: 'error',
      code: 'INVALID_ROLE_PERMISSION_MAPPINGS',
      message: `${snapshot.invalidRolePermissionCount} orphaned permission_role mapping(s) detected.`,
      recommendation: 'Inspect orphaned rows manually before removing invalid mappings. Auto-deletion is intentionally disabled.',
      autoRepairable: false,
    });
  }

  if (snapshot.orphanedOrderItemCount > 0) {
    findings.push({
      id: 'integrity.orphaned_order_items',
      category: 'integrity',
      severity: 'error',
      code: 'ORPHANED_ORDER_ITEMS',
      message: `${snapshot.orphanedOrderItemCount} orphaned order item record(s) reference missing orders.`,
      recommendation: 'Back up and audit orphaned order records manually; automatic deletion is disabled.',
      autoRepairable: false,
    });
  }

  if (snapshot.orphanedProductTranslationCount > 0) {
    findings.push({
      id: 'integrity.orphaned_product_translations',
      category: 'integrity',
      severity: 'warning',
      code: 'ORPHANED_PRODUCT_TRANSLATIONS',
      message: `${snapshot.orphanedProductTranslationCount} orphaned product translation(s) reference missing products.`,
      recommendation: 'Review orphaned rows manually before cleanup.',
      autoRepairable: false,
    });
  }

  if (snapshot.duplicateSettingKeyCount > 0) {
    findings.push({
      id: 'integrity.duplicate_settings',
      category: 'integrity',
      severity: 'error',
      code: 'DUPLICATE_SYSTEM_SETTINGS',
      message: `${snapshot.duplicateSettingKeyCount} duplicate setting_key entries detected in settings table.`,
      recommendation: 'Review duplicates manually and retain the active administrator-configured value.',
      autoRepairable: false,
    });
  }

  if (
    snapshot.connected &&
    snapshot.recordedSchemaVersion !== snapshot.expectedSchemaVersion &&
    snapshot.failedMigrations.length === 0
  ) {
    findings.push({
      id: 'version.mismatch',
      category: 'version',
      severity: 'info',
      code: 'SCHEMA_VERSION_MISMATCH',
      message: `Recorded system_info schema_version (${snapshot.recordedSchemaVersion ?? 'none'}) differs from expected (${snapshot.expectedSchemaVersion}).`,
      recommendation: 'Sync system_info version metadata after verifying all migrations are applied.',
      autoRepairable: snapshot.pendingMigrations.length === 0,
      safeRepairActionId: snapshot.pendingMigrations.length === 0 ? 'sync_system_version' : undefined,
    });
  }

  const summary = {
    critical: findings.filter((f) => f.severity === 'critical').length,
    error: findings.filter((f) => f.severity === 'error').length,
    warning: findings.filter((f) => f.severity === 'warning').length,
    info: findings.filter((f) => f.severity === 'info').length,
    autoRepairable: findings.filter((f) => f.autoRepairable).length,
  };

  let overallStatus: DbHealthReport['overallStatus'] = 'healthy';
  if (!snapshot.databaseConfigured || !snapshot.connected) {
    overallStatus = 'unavailable';
  } else if (summary.critical > 0 || summary.error > 0) {
    overallStatus = 'unhealthy';
  } else if (summary.warning > 0) {
    overallStatus = 'degraded';
  }

  return {
    checkedAt: nowIso,
    overallStatus,
    summary,
    findings,
    metrics: {
      expectedTables: snapshot.expectedTables.length,
      existingTables: snapshot.existingTables.length,
      missingTables: missingTables.length,
      pendingMigrations: snapshot.pendingMigrations.length,
      failedMigrations: snapshot.failedMigrations.length,
      pendingSeeds: snapshot.pendingSeeds.length,
      failedSeeds: snapshot.failedSeeds.length,
      outdatedSeeds: snapshot.outdatedSeeds.length,
      missingCoreRoles: snapshot.missingCoreRoles.length,
      missingSystemSettings: snapshot.missingSystemSettings.length,
      invalidRolePermissionCount: snapshot.invalidRolePermissionCount,
      orphanedOrderItemCount: snapshot.orphanedOrderItemCount,
      orphanedProductTranslationCount: snapshot.orphanedProductTranslationCount,
      duplicateSettingKeyCount: snapshot.duplicateSettingKeyCount,
    },
  };
}

export function buildSafeRepairPlan(
  report: DbHealthReport,
  nowIso = new Date().toISOString(),
): RepairPlan {
  const actionMap = new Map<string, SafeRepairAction>();
  const manualOnlyFindings: DbHealthFinding[] = [];

  for (const finding of report.findings) {
    if (!finding.autoRepairable || !finding.safeRepairActionId) {
      manualOnlyFindings.push(finding);
      continue;
    }

    if (finding.safeRepairActionId === 'apply_pending_migrations' && !actionMap.has('apply_pending_migrations')) {
      actionMap.set('apply_pending_migrations', {
        id: 'apply_pending_migrations',
        category: 'migrations',
        actionType: 'apply_pending_migrations',
        description: 'Apply pending forward-compatible SQL migrations without dropping tables or deleting business data.',
        destructive: false,
        requiresBackup: true,
      });
    } else if (finding.safeRepairActionId === 'apply_missing_seeds' && !actionMap.has('apply_missing_seeds')) {
      actionMap.set('apply_missing_seeds', {
        id: 'apply_missing_seeds',
        category: 'seeders',
        actionType: 'apply_missing_seeds',
        description: 'Re-apply idempotent required system seeders to restore missing roles, permissions, and defaults without overwriting customized settings.',
        destructive: false,
        requiresBackup: false,
      });
    } else if (finding.safeRepairActionId === 'sync_system_version' && !actionMap.has('sync_system_version')) {
      actionMap.set('sync_system_version', {
        id: 'sync_system_version',
        category: 'version',
        actionType: 'sync_system_version',
        description: 'Update system_info schema_version and blueprint_phase metadata to match the verified applied migrations.',
        destructive: false,
        requiresBackup: false,
      });
    }
  }

  const actions = [...actionMap.values()];
  return {
    generatedAt: nowIso,
    dryRun: true,
    healthy: report.overallStatus === 'healthy' && actions.length === 0,
    totalActions: actions.length,
    requiresBackup: actions.some((a) => a.requiresBackup),
    actions,
    manualOnlyFindings,
  };
}
