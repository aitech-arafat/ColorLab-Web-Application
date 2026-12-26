import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import mysql, { type RowDataPacket } from 'mysql2/promise';
import {
  checkDatabaseReadiness,
  closePool,
  getPool,
  withTransaction,
} from '../../config/database.js';
import {
  env,
  isDatabaseConfigured,
  isSettingsEncryptionKeyConfigured,
  isSmtpConfigured,
} from '../../config/env.js';
import {
  getInstallLockPath,
  getPrivateStorageDir,
  inspectInstallState,
} from '../../config/installState.js';
import { AppError } from '../../errors/AppError.js';
import {
  getMigrationStatus,
  loadMigrationFiles,
  runPendingMigrations,
} from '../../utils/migrationRunner.js';
import {
  hashPassword,
  validatePasswordStrength,
} from '../../utils/password.js';
import { loadSeedFiles, runBaselineSeeds } from '../../utils/seedRunner.js';
import type { InstallerSettingsSeederContract } from '../settings/installerContracts.js';
import {
  buildEnvSnippetPreview,
  buildLockPayload,
  canEnterStep,
  classifyMysqlConnectionError,
  createInitialCheckpoint,
  evaluateDualLock,
  evaluateRequirementsOverall,
  type InstallerCheckItem,
  type InstallerStateCheckpoint,
  type InstallerStepKey,
  markStepCompleted,
  maskEmailAddress,
  mergeEnvContent,
  validateBusinessProfileForInstall,
  validateMysqlHost,
  validateMysqlIdentifier,
  verifySetupSecretConstantTime,
} from './installer.pure.js';

const APP_VERSION = '1.0.0-rc.1';
const CHECKPOINT_PATH = path.join(getPrivateStorageDir(), 'installer-state.json');
const MUTEX_LOCK_PATH = path.join(getPrivateStorageDir(), '.installer-mutation.lock');
const MUTEX_STALE_MS = 5 * 60_000;
const ENV_FILE_PATH = path.resolve(process.cwd(), '.env');

let activeInstallMutation = false;

async function withInstallMutex<T>(fn: () => Promise<T>): Promise<T> {
  if (activeInstallMutation) {
    throw new AppError('Another installation operation is currently running. Please retry shortly.', 409, 'INSTALL_BUSY');
  }
  activeInstallMutation = true;
  let acquiredFile = false;
  try {
    await fs.mkdir(getPrivateStorageDir(), { recursive: true });
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const handle = await fs.open(MUTEX_LOCK_PATH, 'wx', 0o600);
        try {
          await handle.writeFile(
            JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() }),
            'utf8',
          );
        } finally {
          await handle.close();
        }
        acquiredFile = true;
        break;
      } catch (err) {
        const code = (err as NodeJS.ErrnoException)?.code;
        if (code !== 'EEXIST') throw err;
        try {
          const stat = await fs.lstat(MUTEX_LOCK_PATH);
          if (stat.isSymbolicLink()) {
            throw new AppError('Refusing to follow symlinked installer mutex.', 409, 'SYMLINK_TARGET_REJECTED');
          }
          if (attempt === 0 && Date.now() - stat.mtimeMs > MUTEX_STALE_MS) {
            await fs.unlink(MUTEX_LOCK_PATH).catch(() => undefined);
            continue;
          }
        } catch (statErr) {
          if (statErr instanceof AppError) throw statErr;
        }
        throw new AppError(
          'Another installation process is currently running. Please retry shortly.',
          409,
          'INSTALL_BUSY',
        );
      }
    }
    return await fn();
  } finally {
    if (acquiredFile) {
      await fs.unlink(MUTEX_LOCK_PATH).catch(() => undefined);
    }
    activeInstallMutation = false;
  }
}

async function atomicWriteFile(filePath: string, content: string, mode = 0o600): Promise<void> {
  const dir = path.dirname(filePath);
  await fs.mkdir(dir, { recursive: true });
  try {
    const existingStat = await fs.lstat(filePath);
    if (existingStat.isSymbolicLink()) {
      throw new AppError(
        'Refusing to write configuration or lock data through a symbolic link.',
        409,
        'SYMLINK_TARGET_REJECTED',
      );
    }
  } catch (err) {
    if (err instanceof AppError) throw err;
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code && code !== 'ENOENT') throw err;
  }
  const tmpPath = `${filePath}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  await fs.writeFile(tmpPath, content, { encoding: 'utf8', mode, flag: 'wx' });
  await fs.rename(tmpPath, filePath);
  await fs.chmod(filePath, mode).catch(() => undefined);
}

async function probeDirWritable(dirPath: string): Promise<{ writable: boolean; detail: string }> {
  try {
    await fs.mkdir(dirPath, { recursive: true });
    const probeFile = path.join(dirPath, `.write-probe-${crypto.randomBytes(4).toString('hex')}`);
    await fs.writeFile(probeFile, 'ok', 'utf8');
    await fs.unlink(probeFile);
    return { writable: true, detail: 'Writable directory verified.' };
  } catch (err) {
    return {
      writable: false,
      detail: err instanceof Error ? err.message.slice(0, 120) : 'Directory is not writable.',
    };
  }
}

export class InstallerService implements InstallerSettingsSeederContract {
  validateBusinessProfile(input: Parameters<InstallerSettingsSeederContract['validateBusinessProfile']>[0]) {
    return validateBusinessProfileForInstall(input);
  }

  async applyInitialSettings(input: Parameters<InstallerSettingsSeederContract['applyInitialSettings']>[0]) {
    const result = await this.saveBusinessConfiguration({
      ...input,
      businessEmail: input.businessEmail ?? '',
      businessWebsite: 'https://colorlabprinters.com',
    });
    return { appliedKeys: result.appliedKeys };
  }

  async getPreflightSummary() {
    const installSnap = inspectInstallState();
    const priv = await probeDirWritable(getPrivateStorageDir());
    return {
      nodeVersion: process.version,
      databaseConfigured: isDatabaseConfigured(),
      smtpConfigured: isSmtpConfigured(),
      encryptionKeyConfigured: isSettingsEncryptionKeyConfigured(),
      storageWritable: priv.writable,
      installedLockPresent: installSnap.lockFileExists,
    };
  }

  private async readCheckpoint(): Promise<InstallerStateCheckpoint> {
    try {
      const raw = await fs.readFile(CHECKPOINT_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<InstallerStateCheckpoint>;
      if (parsed && parsed.schemaVersion === 1 && parsed.installationUuid) {
        return {
          ...createInitialCheckpoint(parsed.installationUuid),
          ...parsed,
          completedSteps: Array.isArray(parsed.completedSteps) ? parsed.completedSteps : [],
        };
      }
    } catch {
      // Fresh state
    }
    return createInitialCheckpoint();
  }

  private async writeCheckpoint(cp: InstallerStateCheckpoint): Promise<void> {
    const safeCheckpoint: InstallerStateCheckpoint = {
      ...cp,
      updatedAt: new Date().toISOString(),
    };
    await atomicWriteFile(CHECKPOINT_PATH, JSON.stringify(safeCheckpoint, null, 2), 0o600);
  }

  private async checkDbInstalledFlag(): Promise<boolean> {
    const pool = getPool();
    if (!pool) return false;
    let conn;
    try {
      conn = await pool.getConnection();
      const [tables] = await conn.query<RowDataPacket[]>("SHOW TABLES LIKE 'installation_metadata'");
      if (tables.length === 0) return false;
      const [rows] = await conn.query<RowDataPacket[]>(
        'SELECT is_installed FROM installation_metadata WHERE is_installed = 1 LIMIT 1',
      );
      return rows.length > 0;
    } catch {
      return false;
    } finally {
      conn?.release();
    }
  }

  async getLockState(skipDbProbe = false): Promise<{
    locked: boolean;
    reason: 'none' | 'lock_file' | 'database_metadata' | 'both';
    lockFileExists: boolean;
    dbInstalledFlag: boolean;
  }> {
    const lockFileExists = inspectInstallState().lockFileExists;
    if (skipDbProbe || lockFileExists) {
      const dbInstalledFlag = false;
      const res = evaluateDualLock({ lockFileExists, dbInstalledFlag });
      return {
        ...res,
        lockFileExists,
        dbInstalledFlag,
      };
    }
    const dbInstalledFlag = await this.checkDbInstalledFlag();
    const res = evaluateDualLock({ lockFileExists, dbInstalledFlag });
    return {
      ...res,
      lockFileExists,
      dbInstalledFlag,
    };
  }

  async assertNotLocked(): Promise<void> {
    const lock = await this.getLockState();
    if (lock.locked) {
      throw new AppError(
        'ColorLab Printers is already installed and the installer is permanently locked.',
        410,
        'INSTALLER_LOCKED',
      );
    }
  }

  /**
   * Public status payload — intentionally reveals NO credentials, hosts, usernames, paths, or emails.
   */
  async getPublicStatus() {
    const [migrations, seeds, checkpoint] = await Promise.all([
      loadMigrationFiles(),
      loadSeedFiles(),
      this.readCheckpoint(),
    ]);

    const lockFileExists = inspectInstallState().lockFileExists;
    const readiness = lockFileExists
      ? { connected: false, status: 'not_configured' as const }
      : await checkDatabaseReadiness(migrations.length);

    // Only probe DB installation_metadata if readiness actually connected
    const dbInstalledFlag =
      !lockFileExists && readiness.connected ? await this.checkDbInstalledFlag() : false;
    const lockEval = evaluateDualLock({ lockFileExists, dbInstalledFlag });

    const setupSecretConfigured = Boolean(
      process.env.INSTALL_SETUP_SECRET && process.env.INSTALL_SETUP_SECRET.trim().length >= 16,
    );

    return {
      installed: lockEval.locked,
      lockReason: lockEval.reason,
      setupSecretConfigured,
      currentStep: lockEval.locked ? ('finalize' as InstallerStepKey) : checkpoint.currentStep,
      completedSteps: checkpoint.completedSteps,
      hasRecoveryState:
        !lockEval.locked &&
        (checkpoint.status === 'in_progress' || checkpoint.completedSteps.length > 0),
      databaseReadiness: readiness.status,
      migrationFilesCount: migrations.length,
      seedFilesCount: seeds.length,
      appVersion: APP_VERSION,
    };
  }

  async authorizeSetup(providedToken: string) {
    await this.assertNotLocked();
    const configured = process.env.INSTALL_SETUP_SECRET ?? '';
    const check = verifySetupSecretConstantTime(providedToken, configured);
    if (check.reason === 'not_configured' || check.reason === 'too_short' || check.reason === 'low_entropy') {
      throw new AppError(
        'INSTALL_SETUP_SECRET must be configured with at least 16 high-entropy characters (8+ unique characters). Generate one with: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"',
        503,
        'SETUP_SECRET_NOT_CONFIGURED',
      );
    }
    if (!check.valid) {
      throw new AppError(
        'Invalid installation authorization key.',
        403,
        'INVALID_SETUP_SECRET',
      );
    }

    const cp = await this.readCheckpoint();
    const next = markStepCompleted(cp, 'authorization', cp.currentStep === 'authorization' ? 'requirements' : cp.currentStep);
    await this.writeCheckpoint(next);
    return {
      authorized: true,
      checkpoint: this.redactCheckpoint(next),
    };
  }

  private redactCheckpoint(cp: InstallerStateCheckpoint) {
    return {
      installationUuid: cp.installationUuid,
      status: cp.status,
      currentStep: cp.currentStep,
      completedSteps: cp.completedSteps,
      database: cp.database
        ? {
            configured: cp.database.configured,
            host: cp.database.host,
            port: cp.database.port,
            name: cp.database.name,
            user: cp.database.user,
            verifiedAt: cp.database.verifiedAt,
            serverVersion: cp.database.serverVersion,
          }
        : null,
      migrations: cp.migrations,
      business: cp.business,
      superAdmin: cp.superAdmin,
      updatedAt: cp.updatedAt,
      lockedAt: cp.lockedAt,
    };
  }

  async getSessionState() {
    await this.assertNotLocked();
    const cp = await this.readCheckpoint();
    return this.redactCheckpoint(cp);
  }

  async runRequirementsCheck() {
    await this.assertNotLocked();
    const cp = await this.readCheckpoint();
    const gate = canEnterStep(cp, 'requirements');
    if (!gate.allowed) {
      throw new AppError('Complete Setup Authorization first.', 403, gate.reason ?? 'STEP_LOCKED');
    }

    const [migrations, seeds] = await Promise.all([loadMigrationFiles(), loadSeedFiles()]);
    const privateProbe = await probeDirWritable(getPrivateStorageDir());
    const mediaProbe = await probeDirWritable(path.resolve(process.cwd(), env.MEDIA_STORAGE_DIR));
    const installSqlExists = await fs
      .access(path.resolve(process.cwd(), 'deployment/sql/colorlab_printers_install.sql'))
      .then(() => true)
      .catch(() => false);

    let envWritable = false;
    try {
      await fs.access(ENV_FILE_PATH, fs.constants.W_OK);
      envWritable = true;
    } catch {
      try {
        await fs.access(path.dirname(ENV_FILE_PATH), fs.constants.W_OK);
        envWritable = true;
      } catch {
        envWritable = false;
      }
    }

    const nodeMajor = Number(process.versions.node.split('.')[0] || 0);
    const checks: InstallerCheckItem[] = [
      {
        key: 'node_version',
        labelEn: 'Node.js Runtime (≥ 20.x)',
        labelBn: 'Node.js রানটাইম (≥ 20.x)',
        status: nodeMajor >= 20 ? 'pass' : 'fail',
        critical: true,
        detail: `Running Node.js ${process.version}`,
      },
      {
        key: 'private_storage',
        labelEn: 'Private Storage Directory Writable',
        labelBn: 'প্রাইভেট স্টোরেজ লেখার অনুমতি',
        status: privateProbe.writable ? 'pass' : 'fail',
        critical: true,
        detail: privateProbe.detail,
      },
      {
        key: 'media_storage',
        labelEn: 'Media Storage Directory Writable',
        labelBn: 'মিডিয়া স্টোরেজ লেখার অনুমতি',
        status: mediaProbe.writable ? 'pass' : 'fail',
        critical: true,
        detail: mediaProbe.detail,
      },
      {
        key: 'migrations_bundle',
        labelEn: 'SQL Migration Files Present',
        labelBn: 'SQL মাইগ্রেশন ফাইলসমূহ উপস্থিত',
        status: migrations.length > 0 ? 'pass' : 'fail',
        critical: true,
        detail: `${migrations.length} versioned migration files detected.`,
      },
      {
        key: 'seeds_bundle',
        labelEn: 'Baseline Seed Files Present',
        labelBn: 'বেসলাইন সিডার ফাইলসমূহ উপস্থিত',
        status: seeds.length > 0 ? 'pass' : 'fail',
        critical: true,
        detail: `${seeds.length} repeat-safe baseline seed files detected.`,
      },
      {
        key: 'install_sql_export',
        labelEn: 'Clean-Install phpMyAdmin SQL Export',
        labelBn: 'phpMyAdmin SQL এক্সপোর্ট ফাইল',
        status: installSqlExists ? 'pass' : 'warn',
        critical: false,
        detail: installSqlExists
          ? 'deployment/sql/colorlab_printers_install.sql ready.'
          : 'Not generated yet (optional for browser wizard).',
      },
      {
        key: 'env_writable',
        labelEn: '.env File Persistence',
        labelBn: '.env ফাইল সংরক্ষণ সক্ষমতা',
        status: envWritable ? 'pass' : 'warn',
        critical: false,
        detail: envWritable
          ? 'Writable — installer can save database credentials atomically (mode 0600).'
          : 'Read-only filesystem — installer will display manual .env values to paste into cPanel.',
      },
      {
        key: 'session_secret',
        labelEn: 'Session Signing Secret',
        labelBn: 'সেশন সাইনিং সিক্রেট',
        status: env.SESSION_SECRET && env.SESSION_SECRET.trim().length >= 32 ? 'pass' : 'warn',
        critical: false,
        detail:
          env.SESSION_SECRET && env.SESSION_SECRET.trim().length >= 32
            ? 'Configured in environment.'
            : 'Will be auto-generated securely when saving .env.',
      },
      {
        key: 'settings_encryption_key',
        labelEn: 'Settings Encryption Key (AES-256-GCM)',
        labelBn: 'সেটিংস এনক্রিপশন কী (AES-256-GCM)',
        status: isSettingsEncryptionKeyConfigured() ? 'pass' : 'warn',
        critical: false,
        detail: isSettingsEncryptionKeyConfigured()
          ? 'Configured in environment.'
          : 'Will be auto-generated securely when saving .env.',
      },
      {
        key: 'smtp_configured',
        labelEn: 'SMTP Email Provider (Optional)',
        labelBn: 'SMTP ইমেইল কনফিগারেশন (ঐচ্ছিক)',
        status: isSmtpConfigured() ? 'pass' : 'warn',
        critical: false,
        detail: isSmtpConfigured()
          ? 'SMTP credentials detected.'
          : 'Unconfigured — can be configured later inside Admin ERP → Notifications.',
      },
    ];

    const summary = evaluateRequirementsOverall(checks);
    return {
      checks,
      ...summary,
      platform: {
        nodeVersion: process.version,
        platform: process.platform,
        arch: process.arch,
      },
    };
  }

  async confirmRequirements() {
    await this.assertNotLocked();
    const result = await this.runRequirementsCheck();
    if (!result.allCriticalPassed) {
      throw new AppError(
        `Cannot proceed: critical server requirement checks failed (${result.failedCriticalKeys.join(', ')}).`,
        409,
        'REQUIREMENTS_FAILED',
      );
    }
    const cp = await this.readCheckpoint();
    const next = markStepCompleted(cp, 'requirements');
    await this.writeCheckpoint(next);
    return { checks: result.checks, allCriticalPassed: true, checkpoint: this.redactCheckpoint(next) };
  }

  async testDatabaseConnection(input: {
    host: string;
    port: number;
    name: string;
    user: string;
    password: string;
  }) {
    await this.assertNotLocked();
    const hostCheck = validateMysqlHost(input.host);
    if (!hostCheck.valid) throw new AppError(hostCheck.error!, 400, 'INVALID_DB_HOST');
    const nameCheck = validateMysqlIdentifier(input.name, 'Database name');
    if (!nameCheck.valid) throw new AppError(nameCheck.error!, 400, 'INVALID_DB_NAME');
    const userCheck = validateMysqlIdentifier(input.user, 'Database user');
    if (!userCheck.valid) throw new AppError(userCheck.error!, 400, 'INVALID_DB_USER');

    const startedAt = Date.now();
    let conn: mysql.Connection | null = null;
    try {
      conn = await mysql.createConnection({
        host: hostCheck.host!,
        port: input.port,
        database: nameCheck.value!,
        user: userCheck.value!,
        password: input.password ?? '',
        connectTimeout: 5000,
        charset: 'utf8mb4',
        multipleStatements: false,
      });

      const [verRows] = await conn.query<RowDataPacket[]>(
        'SELECT VERSION() AS version, DATABASE() AS db_name, @@character_set_database AS charset_name',
      );
      const [engineRows] = await conn.query<RowDataPacket[]>(
        "SHOW ENGINES",
      );
      const hasInnoDb = engineRows.some(
        (r) => String(r.Engine).toUpperCase() === 'INNODB' && ['YES', 'DEFAULT'].includes(String(r.Support).toUpperCase()),
      );
      const [tableRows] = await conn.query<RowDataPacket[]>('SHOW TABLES');
      const tableNames = tableRows.map((r) => String(Object.values(r)[0] ?? ''));

      let alreadyInstalledInDb = false;
      if (tableNames.includes('installation_metadata')) {
        const [metaRows] = await conn.query<RowDataPacket[]>(
          'SELECT is_installed FROM installation_metadata WHERE is_installed = 1 LIMIT 1',
        );
        alreadyInstalledInDb = metaRows.length > 0;
      }

      return {
        connected: true,
        latencyMs: Date.now() - startedAt,
        serverVersion: String(verRows[0]?.version ?? 'unknown'),
        databaseName: String(verRows[0]?.db_name ?? nameCheck.value),
        charset: String(verRows[0]?.charset_name ?? 'unknown'),
        innoDbAvailable: hasInnoDb,
        existingTableCount: tableNames.length,
        hasSchemaMigrations: tableNames.includes('schema_migrations'),
        hasUsersTable: tableNames.includes('users'),
        alreadyInstalledInDb,
      };
    } catch (err) {
      const classified = classifyMysqlConnectionError(err);
      throw new AppError(classified.messageEn, 503, classified.code, {
        messageBn: classified.messageBn,
        hint: classified.hint,
      });
    } finally {
      if (conn) {
        await conn.end().catch(() => undefined);
      }
    }
  }

  async configureDatabase(input: {
    host: string;
    port: number;
    name: string;
    user: string;
    password: string;
    appUrl?: string;
  }) {
    return withInstallMutex(async () => {
    await this.assertNotLocked();
    const cp = await this.readCheckpoint();
    const gate = canEnterStep(cp, 'database');
    if (!gate.allowed) {
      throw new AppError('Complete Server Requirements check first.', 403, gate.reason ?? 'STEP_LOCKED');
    }

    // Always perform a real MySQL connection test before saving anything
    const testResult = await this.testDatabaseConnection(input);
    if (!testResult.innoDbAvailable) {
      throw new AppError(
        'MySQL InnoDB storage engine is required but unavailable on this server.',
        409,
        'INNODB_REQUIRED',
      );
    }
    if (testResult.alreadyInstalledInDb) {
      throw new AppError(
        'This database is already marked as installed. The installer refuses to overwrite an existing production database.',
        409,
        'DATABASE_ALREADY_INSTALLED',
      );
    }

    const appUrl = (input.appUrl || env.APP_URL || 'http://localhost:3000').trim();
    const envUpdates: Record<string, string> = {
      DB_HOST: input.host.trim(),
      DB_PORT: String(input.port),
      DB_NAME: input.name.trim(),
      DB_USER: input.user.trim(),
      DB_PASSWORD: input.password ?? '',
      APP_URL: appUrl,
    };
    if (!env.SESSION_SECRET || env.SESSION_SECRET.trim().length < 32) {
      const generated = crypto.randomBytes(32).toString('hex');
      envUpdates.SESSION_SECRET = generated;
      env.SESSION_SECRET = generated;
      process.env.SESSION_SECRET = generated;
    }
    if (!isSettingsEncryptionKeyConfigured()) {
      const generated = crypto.randomBytes(32).toString('hex');
      envUpdates.SETTINGS_ENCRYPTION_KEY = generated;
      env.SETTINGS_ENCRYPTION_KEY = generated;
      process.env.SETTINGS_ENCRYPTION_KEY = generated;
    }

    let envPersisted = false;
    let manualEnvSnippet: string | null = null;
    try {
      const existing = await fs.readFile(ENV_FILE_PATH, 'utf8').catch(() => '');
      const merged = mergeEnvContent(existing, envUpdates);
      await atomicWriteFile(ENV_FILE_PATH, merged, 0o600);
      envPersisted = true;
    } catch {
      manualEnvSnippet = buildEnvSnippetPreview({
        host: input.host.trim(),
        port: input.port,
        name: input.name.trim(),
        user: input.user.trim(),
        appUrl,
      });
    }

    // Apply verified credentials to live runtime pool
    await closePool();
    env.DB_HOST = input.host.trim();
    env.DB_PORT = input.port;
    env.DB_NAME = input.name.trim();
    env.DB_USER = input.user.trim();
    env.DB_PASSWORD = input.password ?? '';
    env.APP_URL = appUrl;
    process.env.DB_HOST = env.DB_HOST;
    process.env.DB_PORT = String(env.DB_PORT);
    process.env.DB_NAME = env.DB_NAME;
    process.env.DB_USER = env.DB_USER;
    process.env.DB_PASSWORD = env.DB_PASSWORD;

    const updated = markStepCompleted(
      {
        ...cp,
        database: {
          configured: true,
          host: env.DB_HOST,
          port: env.DB_PORT,
          name: env.DB_NAME,
          user: env.DB_USER,
          verifiedAt: new Date().toISOString(),
          serverVersion: testResult.serverVersion,
        },
      },
      'database',
    );
    await this.writeCheckpoint(updated);

    return {
      configured: true,
      envPersisted,
      manualEnvSnippet,
      testResult,
      checkpoint: this.redactCheckpoint(updated),
    };
    });
  }

  async getMigrationsOverview() {
    await this.assertNotLocked();
    const [status, seeds] = await Promise.all([getMigrationStatus(), loadSeedFiles()]);
    return {
      migrations: status,
      seedFilesCount: seeds.length,
    };
  }

  async runMigrationsAndSeeds(options: { forceReapplySeeds?: boolean } = {}) {
    await this.assertNotLocked();
    const cp = await this.readCheckpoint();
    const gate = canEnterStep(cp, 'migrations');
    if (!gate.allowed) {
      throw new AppError('Complete Database Configuration first.', 403, gate.reason ?? 'STEP_LOCKED');
    }

    if (!isDatabaseConfigured()) {
      throw new AppError(
        'MySQL database is not configured. Complete Step 3 first.',
        503,
        'DATABASE_NOT_CONFIGURED',
      );
    }

    try {
      const migResult = await runPendingMigrations();
      const seedResult = await runBaselineSeeds(undefined, Boolean(options.forceReapplySeeds));
      const status = await getMigrationStatus();

      const updated = markStepCompleted(
        {
          ...cp,
          migrations: {
            appliedCount: status.appliedCount,
            pendingCount: status.pendingCount,
            failedCount: status.failedCount,
            lastRunAt: new Date().toISOString(),
            lastError: null,
            seedAppliedCount: seedResult.applied.length,
            seedUpdatedCount: seedResult.updated.length,
            seedSkippedCount: seedResult.skipped.length,
          },
        },
        'migrations',
      );
      await this.writeCheckpoint(updated);

      return {
        migrations: migResult,
        seeds: seedResult,
        status,
        checkpoint: this.redactCheckpoint(updated),
      };
    } catch (err) {
      const safeMsg = err instanceof Error ? err.message.slice(0, 320) : 'Migration/seed step failed.';
      const status = await getMigrationStatus().catch(() => ({
        totalFiles: 0,
        appliedCount: 0,
        pendingCount: 0,
        failedCount: 1,
        pendingFiles: [],
        failedFiles: [],
      }));
      await this.writeCheckpoint({
        ...cp,
        migrations: {
          appliedCount: status.appliedCount,
          pendingCount: status.pendingCount,
          failedCount: status.failedCount,
          lastRunAt: new Date().toISOString(),
          lastError: safeMsg,
          seedAppliedCount: 0,
          seedUpdatedCount: 0,
          seedSkippedCount: 0,
        },
      });
      throw err;
    }
  }

  async saveBusinessConfiguration(input: {
    businessName: string;
    businessNameBn: string;
    businessAddress: string;
    businessPhone: string;
    businessEmail?: string;
    businessWebsite?: string;
    defaultLanguage: 'en' | 'bn';
    defaultTimezone: string;
    defaultCurrency: string;
  }) {
    await this.assertNotLocked();
    const cp = await this.readCheckpoint();
    const gate = canEnterStep(cp, 'business');
    if (!gate.allowed) {
      throw new AppError('Complete Migrations & Seeders first.', 403, gate.reason ?? 'STEP_LOCKED');
    }

    const validation = validateBusinessProfileForInstall(input);
    if (!validation.valid) {
      throw new AppError(validation.errors.join(' '), 400, 'INVALID_BUSINESS_PROFILE');
    }

    const entries: Array<[string, string]> = [
      ['business_name', input.businessName.trim()],
      ['business_name_bn', input.businessNameBn.trim()],
      ['business_address', input.businessAddress.trim()],
      ['business_phone', input.businessPhone.trim()],
      ['business_email', (input.businessEmail ?? '').trim()],
      ['business_website', (input.businessWebsite ?? '').trim()],
      ['default_language', input.defaultLanguage],
      ['default_timezone', input.defaultTimezone.trim()],
      ['default_currency', input.defaultCurrency.trim()],
    ];

    await withTransaction(async (conn) => {
      for (const [key, value] of entries) {
        await conn.execute(
          `INSERT INTO settings (setting_group, setting_key, setting_value, value_type, is_public)
           VALUES ('business', ?, ?, 'string', 1)
           ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_at = CURRENT_TIMESTAMP`,
          [key, value],
        );
      }
      await conn.execute(
        `INSERT INTO system_audit_logs (module_key, action_type, entity_type, entity_id, summary)
         VALUES ('system_settings', 'installer_business_configured', 'settings', 'business', ?)`,
        [`Initial business profile saved for ${input.businessName.trim()}`],
      );
    });

    const updated = markStepCompleted(
      {
        ...cp,
        business: {
          businessName: input.businessName.trim(),
          businessNameBn: input.businessNameBn.trim(),
          businessAddress: input.businessAddress.trim(),
          businessPhone: input.businessPhone.trim(),
          businessEmail: (input.businessEmail ?? '').trim(),
          businessWebsite: (input.businessWebsite ?? '').trim(),
          defaultLanguage: input.defaultLanguage,
          defaultTimezone: input.defaultTimezone.trim(),
          defaultCurrency: input.defaultCurrency.trim(),
          savedAt: new Date().toISOString(),
        },
      },
      'business',
    );
    await this.writeCheckpoint(updated);

    return {
      appliedKeys: entries.map(([k]) => k),
      checkpoint: this.redactCheckpoint(updated),
    };
  }

  async getExistingSuperAdmin() {
    await this.assertNotLocked();
    const pool = getPool();
    if (!pool) return { exists: false, emailMasked: null as string | null };
    let conn;
    try {
      conn = await pool.getConnection();
      const [rows] = await conn.query<RowDataPacket[]>(
        `SELECT u.email
         FROM users u
         INNER JOIN role_user ru ON ru.user_id = u.id
         INNER JOIN roles r ON r.id = ru.role_id
         WHERE r.role_key = 'super_admin' AND u.deleted_at IS NULL
         LIMIT 1`,
      );
      if (rows.length === 0) return { exists: false, emailMasked: null };
      return { exists: true, emailMasked: maskEmailAddress(String(rows[0].email)) };
    } catch {
      return { exists: false, emailMasked: null };
    } finally {
      conn?.release();
    }
  }

  async createSuperAdmin(input: {
    fullName: string;
    email: string;
    phone: string;
    password: string;
    confirmPassword: string;
    preferredLanguage: 'en' | 'bn';
    useExisting?: boolean;
  }) {
    await this.assertNotLocked();
    const cp = await this.readCheckpoint();
    const gate = canEnterStep(cp, 'admin');
    if (!gate.allowed) {
      throw new AppError('Complete Business Configuration first.', 403, gate.reason ?? 'STEP_LOCKED');
    }

    const existing = await this.getExistingSuperAdmin();
    if (existing.exists) {
      if (input.useExisting) {
        const updated = markStepCompleted(
          {
            ...cp,
            superAdmin: {
              created: true,
              emailMasked: existing.emailMasked,
              createdAt: cp.superAdmin?.createdAt ?? new Date().toISOString(),
            },
          },
          'admin',
        );
        await this.writeCheckpoint(updated);
        return {
          reusedExisting: true,
          emailMasked: existing.emailMasked,
          checkpoint: this.redactCheckpoint(updated),
        };
      }
      throw new AppError(
        `A Super Admin account (${existing.emailMasked}) already exists in this database. Confirm reusing it to proceed without creating duplicate admin accounts.`,
        409,
        'SUPER_ADMIN_EXISTS',
      );
    }

    if (input.password !== input.confirmPassword) {
      throw new AppError('Passwords do not match.', 400, 'PASSWORD_MISMATCH');
    }

    const strength = validatePasswordStrength(input.password, {
      email: input.email,
      fullName: input.fullName,
    });
    if (!strength.valid) {
      throw new AppError(strength.errors.join(' '), 400, 'WEAK_PASSWORD');
    }

    const passwordHash = await hashPassword(input.password);
    const uuid = crypto.randomUUID();
    const normalizedEmail = input.email.trim().toLowerCase();

    await withTransaction(async (conn) => {
      const [roleRows] = await conn.execute<RowDataPacket[]>(
        "SELECT id FROM roles WHERE role_key = 'super_admin' LIMIT 1",
      );
      if (roleRows.length === 0) {
        throw new AppError(
          'RBAC role "super_admin" is missing. Re-run baseline seeders in Step 4.',
          409,
          'SUPER_ADMIN_ROLE_MISSING',
        );
      }
      const roleId = Number(roleRows[0].id);

      const [insertRes] = await conn.execute(
        `INSERT INTO users (uuid, full_name, email, phone, password_hash, status, preferred_language, email_verified_at)
         VALUES (?, ?, ?, ?, ?, 'active', ?, UTC_TIMESTAMP())`,
        [
          uuid,
          input.fullName.trim(),
          normalizedEmail,
          input.phone.trim(),
          passwordHash,
          input.preferredLanguage,
        ],
      );
      const userId = Number((insertRes as { insertId: number }).insertId);

      await conn.execute(
        'INSERT INTO role_user (user_id, role_id, assigned_by) VALUES (?, ?, NULL)',
        [userId, roleId],
      );
      await conn.execute(
        `INSERT INTO staff_profiles (user_id, employee_code, department, designation, is_active)
         VALUES (?, 'CLP-ADMIN-001', 'Management', 'Super Administrator', 1)`,
        [userId],
      );
      await conn.execute(
        `INSERT INTO system_audit_logs (actor_user_id, module_key, action_type, entity_type, entity_id, summary)
         VALUES (?, 'user_management', 'installer_super_admin_created', 'user', ?, ?)`,
        [userId, String(userId), `Initial Super Admin created via installation wizard (${maskEmailAddress(normalizedEmail)})`],
      );
    });

    const masked = maskEmailAddress(normalizedEmail);
    const updated = markStepCompleted(
      {
        ...cp,
        superAdmin: {
          created: true,
          emailMasked: masked,
          createdAt: new Date().toISOString(),
        },
      },
      'admin',
    );
    await this.writeCheckpoint(updated);

    return {
      reusedExisting: false,
      emailMasked: masked,
      checkpoint: this.redactCheckpoint(updated),
    };
  }

  async getFinalizeSummary() {
    await this.assertNotLocked();
    const [cp, migrations, seeds, migStatus, existingAdmin, privateProbe] = await Promise.all([
      this.readCheckpoint(),
      loadMigrationFiles(),
      loadSeedFiles(),
      getMigrationStatus().catch(() => ({
        totalFiles: 0,
        appliedCount: 0,
        pendingCount: 1,
        failedCount: 0,
        pendingFiles: [],
        failedFiles: [],
      })),
      this.getExistingSuperAdmin(),
      probeDirWritable(getPrivateStorageDir()),
    ]);

    const readiness = await checkDatabaseReadiness(migrations.length);
    const dbReadyForFinalize =
      readiness.connected &&
      migStatus.pendingCount === 0 &&
      migStatus.failedCount === 0 &&
      migStatus.appliedCount === migrations.length &&
      migrations.length > 0;

    const checks: InstallerCheckItem[] = [
      {
        key: 'mysql_connected',
        labelEn: 'Live MySQL Connection Active',
        labelBn: 'লাইভ MySQL সংযোগ সক্রিয়',
        status: readiness.connected ? 'pass' : 'fail',
        critical: true,
        detail: readiness.connected ? `Connected (${readiness.latencyMs ?? 0}ms)` : `Status: ${readiness.status}`,
      },
      {
        key: 'migrations_applied',
        labelEn: `All Migrations Applied (${migStatus.appliedCount}/${migrations.length})`,
        labelBn: `সকল মাইগ্রেশন সম্পন্ন (${migStatus.appliedCount}/${migrations.length})`,
        status: dbReadyForFinalize ? 'pass' : 'fail',
        critical: true,
        detail: `Applied: ${migStatus.appliedCount}, Pending: ${migStatus.pendingCount}, Failed: ${migStatus.failedCount}`,
      },
      {
        key: 'seeds_present',
        labelEn: `Baseline Seeders Ready (${seeds.length})`,
        labelBn: `বেসলাইন সিডার প্রস্তুত (${seeds.length})`,
        status: seeds.length > 0 && cp.completedSteps.includes('migrations') ? 'pass' : 'fail',
        critical: true,
        detail: `${seeds.length} baseline seed files tracked.`,
      },
      {
        key: 'business_saved',
        labelEn: 'Business Profile Configured',
        labelBn: 'ব্যবসায়িক তথ্য সংরক্ষিত',
        status: cp.business?.savedAt ? 'pass' : 'fail',
        critical: true,
        detail: cp.business ? `${cp.business.businessName} (${cp.business.defaultCurrency})` : 'Not saved yet.',
      },
      {
        key: 'super_admin_exists',
        labelEn: 'Initial Super Admin Created',
        labelBn: 'প্রাথমিক সুপার অ্যাডমিন তৈরি',
        status: existingAdmin.exists ? 'pass' : 'fail',
        critical: true,
        detail: existingAdmin.exists ? `Account: ${existingAdmin.emailMasked}` : 'Not created yet.',
      },
      {
        key: 'lock_dir_writable',
        labelEn: 'Lock File Directory Writable',
        labelBn: 'লক ফাইল ডিরেক্টরি লেখার অনুমতি',
        status: privateProbe.writable ? 'pass' : 'fail',
        critical: true,
        detail: privateProbe.detail,
      },
    ];

    const summary = evaluateRequirementsOverall(checks);
    return {
      checks,
      ...summary,
      checkpoint: this.redactCheckpoint(cp),
    };
  }

  async finalizeAndLock(ipAddress: string, userAgent: string) {
    return withInstallMutex(async () => {
    await this.assertNotLocked();
    const summary = await this.getFinalizeSummary();
    if (!summary.allCriticalPassed) {
      throw new AppError(
        `Cannot finalize installation: unresolved checks (${summary.failedCriticalKeys.join(', ')}).`,
        409,
        'FINALIZE_CHECKS_FAILED',
      );
    }
    const persistentSigningSecret = (env.SESSION_SECRET || env.SETTINGS_ENCRYPTION_KEY || '').trim();
    if (persistentSigningSecret.length < 16) {
      throw new AppError(
        'A persistent SESSION_SECRET or SETTINGS_ENCRYPTION_KEY must be configured before locking the installation.',
        503,
        'SIGNING_SECRET_MISSING',
      );
    }

    const cp = await this.readCheckpoint();
    const [migrations, seeds] = await Promise.all([loadMigrationFiles(), loadSeedFiles()]);

    let adminEmailMasked = cp.superAdmin?.emailMasked ?? 'super_admin';
    await withTransaction(async (conn) => {
      const [adminRows] = await conn.execute<RowDataPacket[]>(
        `SELECT u.id, u.email
         FROM users u
         INNER JOIN role_user ru ON ru.user_id = u.id
         INNER JOIN roles r ON r.id = ru.role_id
         WHERE r.role_key = 'super_admin' AND u.deleted_at IS NULL
         LIMIT 1`,
      );
      if (adminRows.length === 0) {
        throw new AppError('Super Admin account is missing.', 409, 'SUPER_ADMIN_MISSING');
      }
      const adminId = Number(adminRows[0].id);
      const adminEmail = String(adminRows[0].email);
      adminEmailMasked = maskEmailAddress(adminEmail);

      await conn.execute(
        `INSERT INTO installation_metadata (installation_uuid, app_version, is_installed, installed_at, installed_by_email, notes)
         VALUES (?, ?, 1, UTC_TIMESTAMP(), ?, 'Completed via Phase 15 secure browser installation wizard')
         ON DUPLICATE KEY UPDATE is_installed = 1, installed_at = UTC_TIMESTAMP(), installed_by_email = VALUES(installed_by_email)`,
        [cp.installationUuid, APP_VERSION, adminEmail],
      );

      await conn.execute(
        `INSERT INTO system_audit_logs (actor_user_id, module_key, action_type, entity_type, entity_id, summary, ip_address, user_agent)
         VALUES (?, 'system_settings', 'installer_completed_and_locked', 'installation', ?, 'Browser installation wizard completed and permanently locked.', ?, ?)`,
        [adminId, cp.installationUuid, ipAddress, userAgent.slice(0, 500)],
      );
    });

    const lockPayload = buildLockPayload({
      installationUuid: cp.installationUuid,
      appVersion: APP_VERSION,
      migrationCount: migrations.length,
      seedCount: seeds.length,
      installedByEmailMasked: adminEmailMasked,
      signingSecret: persistentSigningSecret,
    });

    await atomicWriteFile(getInstallLockPath(), JSON.stringify(lockPayload, null, 2), 0o600);

    const lockedCheckpoint = markStepCompleted(
      {
        ...cp,
        status: 'locked',
        superAdmin: {
          created: true,
          emailMasked: adminEmailMasked,
          createdAt: cp.superAdmin?.createdAt ?? new Date().toISOString(),
        },
      },
      'finalize',
      'finalize',
    );
    await this.writeCheckpoint(lockedCheckpoint);

    return {
      installed: true,
      locked: true,
      installedAt: lockPayload.installedAt,
      installationUuid: cp.installationUuid,
      migrationCount: migrations.length,
      seedCount: seeds.length,
      superAdminEmailMasked: adminEmailMasked,
    };
    });
  }
}

export const installerService = new InstallerService();
