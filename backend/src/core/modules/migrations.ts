import { computeSqlChecksum, splitSqlStatements } from '../../utils/migrationRunner.js';
import { detectImplicitCommitDdl } from '../../utils/seedRunner.js';
import type { ModuleMigrationDecl, ModuleSeederDecl } from './types.js';

export function buildNamespacedVersionKey(moduleId: string, version: string): string {
  return `${moduleId}:${version}`;
}

export interface ModuleSqlInspectionResult {
  valid: boolean;
  namespacedKey: string;
  checksum: string;
  statementCount: number;
  hasImplicitCommitDdl: boolean;
  errors: string[];
  warnings: string[];
}

export function inspectModuleMigrationSql(
  moduleId: string,
  decl: ModuleMigrationDecl,
  sql: string,
): ModuleSqlInspectionResult {
  const namespacedKey = buildNamespacedVersionKey(moduleId, decl.version);
  const errors: string[] = [];
  const warnings: string[] = [];
  const statements = splitSqlStatements(sql);
  const checksum = computeSqlChecksum(sql);

  if (statements.length === 0) {
    errors.push(`Module migration "${namespacedKey}" (${decl.file}) contains no executable SQL statements.`);
  }

  // Block destructive commands against core tables or arbitrary database drops
  const coreDropRe = /\bDROP\s+(DATABASE|SCHEMA)\b/i;
  const destructiveCoreRe =
    /\b(DROP|TRUNCATE|ALTER)\s+TABLE\s+(?:IF\s+EXISTS\s+)?`?(users|roles|permissions|permission_role|role_user|schema_migrations|schema_seeds|settings|system_info|module_registry)`?\b/i;

  for (const stmt of statements) {
    if (coreDropRe.test(stmt)) {
      errors.push(`Module migration "${namespacedKey}" contains forbidden DROP DATABASE/SCHEMA statement.`);
    }
    if (destructiveCoreRe.test(stmt)) {
      errors.push(`Module migration "${namespacedKey}" attempts to alter/drop a protected core table.`);
    }
  }

  const hasImplicitCommitDdl = detectImplicitCommitDdl(sql);
  if (hasImplicitCommitDdl) {
    warnings.push(
      `Module migration "${namespacedKey}" contains DDL causing implicit MySQL commit; statements must be idempotent.`,
    );
  }

  return {
    valid: errors.length === 0,
    namespacedKey,
    checksum,
    statementCount: statements.length,
    hasImplicitCommitDdl,
    errors,
    warnings,
  };
}

export function inspectModuleSeederSql(
  moduleId: string,
  decl: ModuleSeederDecl,
  sql: string,
  options: { nodeEnv?: string; allowDemoInProduction?: boolean } = {},
): ModuleSqlInspectionResult {
  const namespacedKey = buildNamespacedVersionKey(moduleId, decl.version);
  const errors: string[] = [];
  const warnings: string[] = [];
  const statements = splitSqlStatements(sql);
  const checksum = computeSqlChecksum(sql);
  const nodeEnv = options.nodeEnv ?? process.env.NODE_ENV ?? 'development';

  if (decl.category === 'demo_dev' && nodeEnv === 'production' && !options.allowDemoInProduction) {
    errors.push(
      `Demo/dev module seeder "${namespacedKey}" is blocked in production unless explicitly opted in.`,
    );
  }

  if (statements.length === 0) {
    errors.push(`Module seeder "${namespacedKey}" (${decl.file}) contains no executable SQL statements.`);
  }

  const hasImplicitCommitDdl = detectImplicitCommitDdl(sql);
  if (hasImplicitCommitDdl) {
    errors.push(`Module seeder "${namespacedKey}" must not contain DDL statements (CREATE/ALTER/DROP/TRUNCATE).`);
  }

  if (/\brole_permissions\b|\buser_roles\b/i.test(sql)) {
    errors.push(
      `Module seeder "${namespacedKey}" references deprecated table names (use permission_role / role_user).`,
    );
  }

  return {
    valid: errors.length === 0,
    namespacedKey,
    checksum,
    statementCount: statements.length,
    hasImplicitCommitDdl,
    errors,
    warnings,
  };
}
