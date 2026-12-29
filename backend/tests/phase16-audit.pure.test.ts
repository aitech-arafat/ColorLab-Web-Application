import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { mapDatabaseError } from '../src/config/database.js';
import {
  buildSafeRepairPlan,
  evaluateDbHealth,
  type DbHealthSnapshot,
} from '../src/modules/system/dbHealth.pure.js';
import { isEscapedByBackslash, splitSqlStatements } from '../src/utils/migrationRunner.js';
import {
  classifySeeder,
  detectImplicitCommitDdl,
  shouldRunSeederInEnvironment,
  validateSeedDependencies,
  type SeedFile,
} from '../src/utils/seedRunner.js';

function makeHealthySnapshot(): DbHealthSnapshot {
  return {
    connected: true,
    databaseConfigured: true,
    expectedSchemaVersion: '0029',
    recordedSchemaVersion: '0029',
    expectedTables: ['users', 'roles', 'permissions', 'permission_role', 'settings'],
    existingTables: ['users', 'roles', 'permissions', 'permission_role', 'settings'],
    missingCriticalColumns: [],
    pendingMigrations: [],
    failedMigrations: [],
    checksumMismatchMigrations: [],
    missingMigrationFiles: [],
    pendingSeeds: [],
    failedSeeds: [],
    outdatedSeeds: [],
    missingCoreRoles: [],
    missingSystemSettings: [],
    invalidRolePermissionCount: 0,
    orphanedOrderItemCount: 0,
    orphanedProductTranslationCount: 0,
    duplicateSettingKeyCount: 0,
  };
}

describe('Phase 16 — SQL Statement Splitter & Escape Handling', () => {
  it('correctly identifies odd vs even preceding backslash counts', () => {
    assert.equal(isEscapedByBackslash("'\\'", 2), true);
    assert.equal(isEscapedByBackslash("'\\\\'", 3), false);
    assert.equal(isEscapedByBackslash("'\\\\\\'", 4), true);
    assert.equal(isEscapedByBackslash("'a'", 2), false);
  });

  it('splits statements safely when string literal ends with an escaped backslash', () => {
    const sql = `
      INSERT INTO settings (setting_key, setting_value) VALUES ('win_path', 'C:\\\\temp\\\\');
      INSERT INTO settings (setting_key, setting_value) VALUES ('next_key', 'ok');
    `;
    const stmts = splitSqlStatements(sql);
    assert.equal(stmts.length, 2);
    assert.match(stmts[0], /'win_path'/);
    assert.match(stmts[1], /'next_key'/);
  });

  it('handles escaped quotes, comments, and semicolons inside strings', () => {
    const sql = `
      -- comment; ignored
      INSERT INTO notes (body) VALUES ('It''s a test; still one statement');
      /* block; comment */
      UPDATE settings SET setting_value = "a\\"b;c" WHERE setting_key = 'x';
    `;
    const stmts = splitSqlStatements(sql);
    assert.equal(stmts.length, 2);
    assert.match(stmts[0], /still one statement/);
    assert.match(stmts[1], /UPDATE settings/);
  });
});

describe('Phase 16 — Seeder Classification, Dependencies & Environment Guards', () => {
  it('classifies required system vs optional vs demo seeders accurately', () => {
    assert.equal(classifySeeder('0001', '0001_roles_and_permissions.sql').category, 'required_system');
    assert.equal(classifySeeder('0016', '0016_phase16_1_seo_permissions_and_defaults.sql').category, 'required_system');
    assert.equal(classifySeeder('9001', '9001_demo_products.sql').category, 'demo_dev');
    assert.equal(classifySeeder('9002', '9002_optional_templates.sql').category, 'optional_business');
  });

  it('blocks demo_dev seeders in production without explicit opt-in', () => {
    const demo = { version: '9001', filename: '9001_demo_catalog.sql' };
    assert.equal(shouldRunSeederInEnvironment(demo, { nodeEnv: 'production' }).allowed, false);
    assert.equal(
      shouldRunSeederInEnvironment(demo, { nodeEnv: 'production', allowDemoInProduction: true }).allowed,
      true,
    );
    assert.equal(shouldRunSeederInEnvironment(demo, { nodeEnv: 'development' }).allowed, true);
  });

  it('validates seeder dependencies and catches missing or out-of-order versions', () => {
    const base: SeedFile[] = [
      { version: '0001', filename: '0001_roles.sql', checksum: 'a', sql: '', dependsOn: [] },
      { version: '0005', filename: '0005_perms.sql', checksum: 'b', sql: '', dependsOn: ['0001'] },
    ];
    assert.equal(validateSeedDependencies(base).valid, true);

    const outOfOrder: SeedFile[] = [
      { version: '0005', filename: '0005_perms.sql', checksum: 'b', sql: '', dependsOn: ['0001'] },
      { version: '0001', filename: '0001_roles.sql', checksum: 'a', sql: '', dependsOn: [] },
    ];
    assert.equal(validateSeedDependencies(outOfOrder).valid, false);
  });

  it('detects implicit-commit DDL inside seeder SQL while ignoring string literals', () => {
    assert.equal(detectImplicitCommitDdl("INSERT INTO settings VALUES ('note', 'CREATE TABLE foo');"), false);
    assert.equal(detectImplicitCommitDdl('ALTER TABLE users ADD COLUMN temp INT;'), true);
    assert.equal(detectImplicitCommitDdl('DROP TABLE old_cache;'), true);
  });
});

describe('Phase 16 — Database Error Code Mapping', () => {
  it('maps schema, auth, connection, and data truncation errors without leaking SQL', () => {
    assert.equal(mapDatabaseError({ code: 'ER_BAD_FIELD_ERROR' }).code, 'SCHEMA_COLUMN_MISSING');
    assert.equal(mapDatabaseError({ code: 'ER_NO_SUCH_TABLE' }).code, 'SCHEMA_TABLE_MISSING');
    assert.equal(mapDatabaseError({ code: 'ER_PARSE_ERROR' }).code, 'SQL_SYNTAX_ERROR');
    assert.equal(mapDatabaseError({ code: 'ER_ACCESS_DENIED_ERROR' }).code, 'DATABASE_AUTH_FAILED');
    assert.equal(mapDatabaseError({ code: 'ER_BAD_DB_ERROR' }).code, 'DATABASE_NOT_FOUND');
    assert.equal(mapDatabaseError({ code: 'ER_DATA_TOO_LONG' }).code, 'INVALID_DATA_VALUE');
    assert.equal(mapDatabaseError({ code: 'ER_CON_COUNT_ERROR' }).code, 'DATABASE_TOO_MANY_CONNECTIONS');
    assert.equal(mapDatabaseError({ code: 'ECONNRESET' }).code, 'DATABASE_UNAVAILABLE');
    assert.equal(mapDatabaseError({ code: 'ER_DUP_ENTRY' }).statusCode, 409);
  });
});

describe('Phase 16 — Database Health Evaluator & Safe Repair Planner', () => {
  it('reports healthy status with zero actions for clean snapshot', () => {
    const report = evaluateDbHealth(makeHealthySnapshot(), '2026-12-26T00:00:00.000Z');
    const plan = buildSafeRepairPlan(report, '2026-12-26T00:00:00.000Z');
    assert.equal(report.overallStatus, 'healthy');
    assert.equal(report.findings.length, 0);
    assert.equal(plan.healthy, true);
    assert.equal(plan.totalActions, 0);
  });

  it('reports unavailable when MySQL is unreachable or unconfigured', () => {
    const snap = { ...makeHealthySnapshot(), connected: false };
    assert.equal(evaluateDbHealth(snap).overallStatus, 'unavailable');
    const uncfg = { ...makeHealthySnapshot(), databaseConfigured: false, connected: false };
    assert.equal(evaluateDbHealth(uncfg).overallStatus, 'unavailable');
  });

  it('produces strictly non-destructive repair plan and keeps orphan/failed migrations manual', () => {
    const snap: DbHealthSnapshot = {
      ...makeHealthySnapshot(),
      pendingMigrations: ['0030_future.sql'],
      pendingSeeds: ['0014_phase13_delivery_permissions.sql'],
      missingCoreRoles: ['delivery_staff'],
      orphanedOrderItemCount: 3,
      invalidRolePermissionCount: 2,
      checksumMismatchMigrations: ['0002_authentication_and_rbac.sql'],
    };
    const report = evaluateDbHealth(snap);
    const plan = buildSafeRepairPlan(report);

    assert.equal(report.overallStatus, 'unhealthy');
    assert.equal(plan.dryRun, true);
    assert.equal(plan.actions.every((a) => a.destructive === false), true);
    assert.equal(plan.actions.some((a) => a.id === 'apply_pending_migrations'), true);
    assert.equal(plan.actions.some((a) => a.id === 'apply_missing_seeds'), true);
    assert.equal(plan.manualOnlyFindings.some((f) => f.code === 'ORPHANED_ORDER_ITEMS'), true);
    assert.equal(plan.manualOnlyFindings.some((f) => f.code === 'INVALID_ROLE_PERMISSION_MAPPINGS'), true);
    assert.equal(plan.manualOnlyFindings.some((f) => f.code === 'MIGRATION_CHECKSUM_MISMATCH'), true);
  });
});

describe('Phase 16 — Static Seeder & Repository Integrity Regression Guards', () => {
  const seedsDir = path.resolve(process.cwd(), 'backend/database/seeds');
  const seedFiles = fs.readdirSync(seedsDir).filter((f) => f.endsWith('.sql')).sort();

  it('verifies zero seeders reference non-existent role_permissions or wrong accounting columns', () => {
    for (const file of seedFiles) {
      const content = fs.readFileSync(path.join(seedsDir, file), 'utf8');
      assert.equal(
        /\bINSERT\s+(?:IGNORE\s+)?INTO\s+role_permissions\b/i.test(content),
        false,
        `${file} must use permission_role, not role_permissions`,
      );
      if (content.includes('accounting_event_mappings')) {
        for (const badCol of ['source_module', 'event_name_en', 'secondary_account_id', 'valuation_policy_required']) {
          assert.equal(content.includes(badCol), false, `${file} must not use invalid column ${badCol}`);
        }
      }
    }
  });

  it('verifies zero seeders overwrite admin-customized setting_value or is_active flags', () => {
    for (const file of seedFiles) {
      const content = fs.readFileSync(path.join(seedsDir, file), 'utf8');
      assert.equal(
        /setting_value\s*=\s*VALUES\s*\(\s*setting_value\s*\)/i.test(content),
        false,
        `${file} must not overwrite setting_value on duplicate key`,
      );
      assert.equal(
        /is_active\s*=\s*VALUES\s*\(\s*is_active\s*\)/i.test(content),
        false,
        `${file} must not overwrite is_active on duplicate key`,
      );
    }
  });

  it('verifies fixed repositories no longer query non-existent category_translations or user_roles tables', () => {
    const repoChecks = [
      { file: 'backend/src/modules/customer-groups/customer-groups.repository.ts', forbidden: 'category_translations' },
      { file: 'backend/src/modules/customers/customers.repository.ts', forbidden: 'category_translations' },
      { file: 'backend/src/modules/crm/crm.repository.ts', forbidden: 'category_translations' },
      { file: 'backend/src/modules/delivery/delivery.service.ts', forbidden: 'user_roles' },
    ];
    for (const check of repoChecks) {
      const content = fs.readFileSync(path.resolve(process.cwd(), check.file), 'utf8');
      assert.equal(content.includes(check.forbidden), false, `${check.file} still references ${check.forbidden}`);
    }
  });

  it('verifies Phase 16 production upgrade SQL is non-destructive', () => {
    const upgradePath = path.resolve(process.cwd(), 'deployment/sql/colorlab_printers_phase16_upgrade.sql');
    assert.equal(fs.existsSync(upgradePath), true);
    const sql = fs.readFileSync(upgradePath, 'utf8');
    assert.equal(/\b(DROP\s+TABLE|TRUNCATE\s+TABLE|DELETE\s+FROM)\b/i.test(sql), false);
    assert.equal(sql.includes('permission_role'), true);
  });
});
