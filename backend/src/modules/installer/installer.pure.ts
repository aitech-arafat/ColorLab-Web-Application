import crypto from 'node:crypto';
import { timingSafeEqualString } from '../../utils/password.js';

export const INSTALLER_STEPS = [
  'authorization',
  'requirements',
  'database',
  'migrations',
  'business',
  'admin',
  'finalize',
] as const;

export type InstallerStepKey = (typeof INSTALLER_STEPS)[number];

export interface InstallerCheckItem {
  key: string;
  labelEn: string;
  labelBn: string;
  status: 'pass' | 'warn' | 'fail';
  critical: boolean;
  detail: string;
}

export interface InstallerStateCheckpoint {
  schemaVersion: 1;
  installationUuid: string;
  status: 'not_started' | 'in_progress' | 'completed' | 'locked';
  currentStep: InstallerStepKey;
  completedSteps: InstallerStepKey[];
  database: {
    configured: boolean;
    host: string;
    port: number;
    name: string;
    user: string;
    verifiedAt: string | null;
    serverVersion: string | null;
  } | null;
  migrations: {
    appliedCount: number;
    pendingCount: number;
    failedCount: number;
    lastRunAt: string | null;
    lastError: string | null;
    seedAppliedCount: number;
    seedUpdatedCount: number;
    seedSkippedCount: number;
  } | null;
  business: {
    businessName: string;
    businessNameBn: string;
    businessAddress: string;
    businessPhone: string;
    businessEmail: string;
    businessWebsite: string;
    defaultLanguage: 'en' | 'bn';
    defaultTimezone: string;
    defaultCurrency: string;
    savedAt: string | null;
  } | null;
  superAdmin: {
    created: boolean;
    emailMasked: string | null;
    createdAt: string | null;
  } | null;
  updatedAt: string;
  lockedAt: string | null;
}

export function createInitialCheckpoint(installationUuid: string = crypto.randomUUID()): InstallerStateCheckpoint {
  const now = new Date().toISOString();
  return {
    schemaVersion: 1,
    installationUuid,
    status: 'not_started',
    currentStep: 'authorization',
    completedSteps: [],
    database: null,
    migrations: null,
    business: null,
    superAdmin: null,
    updatedAt: now,
    lockedAt: null,
  };
}

export function markStepCompleted(
  checkpoint: InstallerStateCheckpoint,
  step: InstallerStepKey,
  nextStep?: InstallerStepKey,
): InstallerStateCheckpoint {
  const set = new Set<InstallerStepKey>(checkpoint.completedSteps);
  set.add(step);
  const idx = INSTALLER_STEPS.indexOf(step);
  const fallbackNext =
    idx >= 0 && idx < INSTALLER_STEPS.length - 1 ? INSTALLER_STEPS[idx + 1] : 'finalize';
  return {
    ...checkpoint,
    status: step === 'finalize' ? 'locked' : 'in_progress',
    currentStep: nextStep ?? fallbackNext,
    completedSteps: INSTALLER_STEPS.filter((s) => set.has(s)),
    updatedAt: new Date().toISOString(),
    lockedAt: step === 'finalize' ? new Date().toISOString() : checkpoint.lockedAt,
  };
}

export function canEnterStep(
  checkpoint: InstallerStateCheckpoint,
  targetStep: InstallerStepKey,
): { allowed: boolean; reason?: string } {
  if (checkpoint.status === 'locked' || checkpoint.status === 'completed') {
    return { allowed: false, reason: 'INSTALLER_LOCKED' };
  }
  const targetIdx = INSTALLER_STEPS.indexOf(targetStep);
  if (targetIdx === -1) return { allowed: false, reason: 'INVALID_STEP' };
  if (targetIdx === 0) return { allowed: true };

  // Every preceding step must be completed
  const completedSet = new Set(checkpoint.completedSteps);
  for (let i = 0; i < targetIdx; i += 1) {
    if (!completedSet.has(INSTALLER_STEPS[i])) {
      return { allowed: false, reason: `PREVIOUS_STEP_REQUIRED:${INSTALLER_STEPS[i]}` };
    }
  }
  return { allowed: true };
}

export function evaluateRequirementsOverall(checks: InstallerCheckItem[]): {
  allCriticalPassed: boolean;
  failedCriticalKeys: string[];
  warningKeys: string[];
} {
  const failedCriticalKeys = checks
    .filter((c) => c.critical && c.status === 'fail')
    .map((c) => c.key);
  const warningKeys = checks.filter((c) => c.status === 'warn').map((c) => c.key);
  return {
    allCriticalPassed: failedCriticalKeys.length === 0,
    failedCriticalKeys,
    warningKeys,
  };
}

export function verifySetupSecretConstantTime(
  providedToken: string,
  configuredSecret: string,
): { valid: boolean; reason: 'ok' | 'not_configured' | 'too_short' | 'low_entropy' | 'mismatch' } {
  const secret = (configuredSecret || '').trim();
  if (!secret) return { valid: false, reason: 'not_configured' };
  if (secret.length < 16) return { valid: false, reason: 'too_short' };
  if (new Set(secret).size < 8) return { valid: false, reason: 'low_entropy' };
  const candidate = (providedToken || '').trim();
  if (!candidate) return { valid: false, reason: 'mismatch' };
  return timingSafeEqualString(candidate, secret)
    ? { valid: true, reason: 'ok' }
    : { valid: false, reason: 'mismatch' };
}

export function signInstallSessionCookie(nonce: string, secret: string, expiresAtMs: number): string {
  const payload = `${nonce}.${expiresAtMs}`;
  const sig = crypto.createHmac('sha256', secret).update(payload, 'utf8').digest('hex');
  return `${payload}.${sig}`;
}

export function verifyInstallSessionCookie(
  rawCookie: unknown,
  secret: string,
  nowMs = Date.now(),
): { valid: boolean; nonce?: string; expiresAtMs?: number } {
  if (typeof rawCookie !== 'string' || !secret || secret.length < 16) {
    return { valid: false };
  }
  const parts = rawCookie.split('.');
  if (parts.length !== 3) return { valid: false };
  const [nonce, expStr, sig] = parts;
  if (!nonce || nonce.length < 16 || !/^\d+$/.test(expStr) || !/^[a-f0-9]{64}$/i.test(sig)) {
    return { valid: false };
  }
  const expiresAtMs = Number(expStr);
  if (!Number.isSafeInteger(expiresAtMs) || expiresAtMs <= nowMs) {
    return { valid: false };
  }
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(`${nonce}.${expStr}`, 'utf8')
    .digest('hex');
  if (!timingSafeEqualString(expectedSig, sig)) {
    return { valid: false };
  }
  return { valid: true, nonce, expiresAtMs };
}

export function evaluateDualLock(params: {
  lockFileExists: boolean;
  dbInstalledFlag: boolean;
}): { locked: boolean; reason: 'none' | 'lock_file' | 'database_metadata' | 'both' } {
  if (params.lockFileExists && params.dbInstalledFlag) {
    return { locked: true, reason: 'both' };
  }
  if (params.lockFileExists) {
    return { locked: true, reason: 'lock_file' };
  }
  if (params.dbInstalledFlag) {
    return { locked: true, reason: 'database_metadata' };
  }
  return { locked: false, reason: 'none' };
}

export function validateMysqlHost(rawHost: string): { valid: boolean; host?: string; error?: string } {
  const host = (rawHost || '').trim();
  if (!host || host.length > 253) {
    return { valid: false, error: 'Database host is required.' };
  }
  if (/[\r\n\t\s;'"`\\]/.test(host) || host.includes('://')) {
    return { valid: false, error: 'Database host contains invalid characters.' };
  }
  if (!/^[a-zA-Z0-9._:-]+$/.test(host)) {
    return { valid: false, error: 'Database host must be a valid hostname or IP address.' };
  }
  return { valid: true, host };
}

export function validateMysqlIdentifier(
  rawName: string,
  label: string,
): { valid: boolean; value?: string; error?: string } {
  const value = (rawName || '').trim();
  if (!value || value.length > 128) {
    return { valid: false, error: `${label} is required.` };
  }
  if (/[\r\n\t\0;'"`\\]/.test(value)) {
    return { valid: false, error: `${label} contains forbidden characters.` };
  }
  return { valid: true, value };
}

export function classifyMysqlConnectionError(err: unknown): {
  code: string;
  messageEn: string;
  messageBn: string;
  hint: string;
} {
  const e = err as { code?: string; errno?: number } | null;
  const code = String(e?.code ?? 'DB_CONNECTION_ERROR').toUpperCase();
  switch (code) {
    case 'ECONNREFUSED':
      return {
        code,
        messageEn: 'Could not reach the MySQL server (connection refused).',
        messageBn: 'MySQL সার্ভারে সংযোগ করা যায়নি (কানেকশন প্রত্যাখ্যাত)।',
        hint: 'Verify DB_HOST, DB_PORT (usually 3306), and that MySQL is running on your hosting server.',
      };
    case 'ENOTFOUND':
    case 'EAI_AGAIN':
      return {
        code,
        messageEn: 'Database hostname could not be resolved.',
        messageBn: 'ডাটাবেজ হোস্টনেম খুঁজে পাওয়া যায়নি।',
        hint: 'Check DB_HOST spelling. On cPanel shared hosting this is typically "localhost" or "127.0.0.1".',
      };
    case 'ETIMEDOUT':
      return {
        code,
        messageEn: 'Connection to the MySQL server timed out.',
        messageBn: 'MySQL সার্ভারে সংযোগের সময় শেষ হয়েছে।',
        hint: 'Check firewall rules, remote MySQL access allowlist, and port 3306 reachability.',
      };
    case 'ER_ACCESS_DENIED_ERROR':
      return {
        code,
        messageEn: 'MySQL rejected the username or password.',
        messageBn: 'MySQL ইউজারনেম অথবা পাসওয়ার্ড গ্রহণ করেনি।',
        hint: 'Verify DB_USER and DB_PASSWORD, and confirm the user is assigned to the database in cPanel.',
      };
    case 'ER_BAD_DB_ERROR':
      return {
        code,
        messageEn: 'The specified database does not exist.',
        messageBn: 'উল্লেখিত ডাটাবেজটি সার্ভারে বিদ্যমান নেই।',
        hint: 'Create the empty MySQL database (utf8mb4_unicode_ci) in cPanel/phpMyAdmin first.',
      };
    default:
      return {
        code,
        messageEn: 'MySQL connection test failed. Please verify host, port, database, and credentials.',
        messageBn: 'MySQL সংযোগ পরীক্ষা ব্যর্থ হয়েছে। হোস্ট, পোর্ট, ডাটাবেজ ও তথ্য যাচাই করুন।',
        hint: 'Ensure MySQL 8.x or MariaDB 10.6+ with InnoDB & utf8mb4 support is available.',
      };
  }
}

export function sanitizeEnvValue(rawValue: string): string {
  const cleaned = String(rawValue ?? '').replace(/[\r\n\0]/g, '');
  if (cleaned === '') return '';
  if (!/[\s#'"\\$`]/.test(cleaned)) {
    return cleaned;
  }
  if (!cleaned.includes("'")) {
    return `'${cleaned}'`;
  }
  if (!cleaned.includes('"')) {
    return `"${cleaned}"`;
  }
  if (!cleaned.includes('`')) {
    return `\`${cleaned}\``;
  }
  throw new Error(
    'Value contains single quote, double quote, and backtick simultaneously and cannot be safely serialized into .env; configure via hosting environment variables instead.',
  );
}

/**
 * Merges updated KEY=VALUE pairs into existing .env content safely without losing
 * unrelated variables and preventing CR/LF environment injection.
 */
export function mergeEnvContent(
  existingContent: string,
  updates: Record<string, string>,
): string {
  const safeKeys = Object.keys(updates).filter((k) => /^[A-Z][A-Z0-9_]*$/.test(k));
  const pending = new Map<string, string>(
    safeKeys.map((k) => [k, `${k}=${sanitizeEnvValue(updates[k])}`]),
  );

  const lines = existingContent ? existingContent.split(/\r?\n/) : [];
  const output: string[] = [];

  for (const line of lines) {
    const match = line.match(/^\s*([A-Z][A-Z0-9_]*)\s*=/);
    if (match && pending.has(match[1])) {
      output.push(pending.get(match[1])!);
      pending.delete(match[1]);
    } else {
      output.push(line);
    }
  }

  if (pending.size > 0) {
    if (output.length > 0 && output[output.length - 1].trim() !== '') {
      output.push('');
    }
    for (const entry of pending.values()) {
      output.push(entry);
    }
  }

  return `${output.join('\n').replace(/\n+$/, '')}\n`;
}

export function maskEmailAddress(email: string): string {
  const clean = (email || '').trim();
  const atIdx = clean.indexOf('@');
  if (atIdx <= 0) return '••••';
  const local = clean.slice(0, atIdx);
  const domain = clean.slice(atIdx + 1);
  const visible = local.length <= 2 ? local[0] : `${local.slice(0, 2)}`;
  return `${visible}•••@${domain}`;
}

export function buildLockPayload(params: {
  installationUuid: string;
  appVersion: string;
  migrationCount: number;
  seedCount: number;
  installedByEmailMasked: string;
  signingSecret: string;
}): Record<string, unknown> {
  const secret = (params.signingSecret || '').trim();
  if (secret.length < 16) {
    throw new Error('Lock file signing secret must be at least 16 characters.');
  }
  const installedAt = new Date().toISOString();
  const core = {
    installationUuid: params.installationUuid,
    appVersion: params.appVersion,
    installedAt,
    migrationCount: params.migrationCount,
    seedCount: params.seedCount,
    installedByEmailMasked: params.installedByEmailMasked,
  };
  const signature = crypto
    .createHmac('sha256', secret)
    .update(JSON.stringify(core), 'utf8')
    .digest('hex');

  return {
    ...core,
    locked: true,
    signature,
  };
}

export function verifyLockPayload(
  payload: unknown,
  signingSecret: string,
): { valid: boolean; reason: 'ok' | 'invalid_format' | 'missing_secret' | 'signature_mismatch' } {
  const secret = (signingSecret || '').trim();
  if (secret.length < 16) return { valid: false, reason: 'missing_secret' };
  if (!payload || typeof payload !== 'object') return { valid: false, reason: 'invalid_format' };
  const rec = payload as Record<string, unknown>;
  if (
    rec.locked !== true ||
    typeof rec.installationUuid !== 'string' ||
    typeof rec.appVersion !== 'string' ||
    typeof rec.installedAt !== 'string' ||
    typeof rec.migrationCount !== 'number' ||
    typeof rec.seedCount !== 'number' ||
    typeof rec.installedByEmailMasked !== 'string' ||
    typeof rec.signature !== 'string' ||
    !/^[a-f0-9]{64}$/i.test(rec.signature)
  ) {
    return { valid: false, reason: 'invalid_format' };
  }
  const core = {
    installationUuid: rec.installationUuid,
    appVersion: rec.appVersion,
    installedAt: rec.installedAt,
    migrationCount: rec.migrationCount,
    seedCount: rec.seedCount,
    installedByEmailMasked: rec.installedByEmailMasked,
  };
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(JSON.stringify(core), 'utf8')
    .digest('hex');
  return timingSafeEqualString(expectedSig, rec.signature)
    ? { valid: true, reason: 'ok' }
    : { valid: false, reason: 'signature_mismatch' };
}

export function validateBusinessProfileForInstall(input: {
  businessName: string;
  businessNameBn: string;
  businessAddress: string;
  businessPhone: string;
  businessEmail?: string;
  businessWebsite?: string;
  defaultLanguage: 'en' | 'bn';
  defaultTimezone: string;
  defaultCurrency: string;
}): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!input.businessName || input.businessName.trim().length < 2) {
    errors.push('Business name (English) must be at least 2 characters.');
  }
  if (!input.businessNameBn || input.businessNameBn.trim().length < 2) {
    errors.push('Business name (Bengali) must be at least 2 characters.');
  }
  if (!input.businessAddress || input.businessAddress.trim().length < 5) {
    errors.push('Business address is required.');
  }
  if (!input.businessPhone || input.businessPhone.trim().length < 6) {
    errors.push('Business phone number is required.');
  }
  if (input.businessEmail && input.businessEmail.trim() !== '') {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.businessEmail.trim())) {
      errors.push('Business email address is invalid.');
    }
  }
  if (input.businessWebsite && input.businessWebsite.trim() !== '') {
    try {
      const parsed = new URL(input.businessWebsite.trim());
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        errors.push('Business website must use http:// or https://.');
      }
    } catch {
      errors.push('Business website URL is invalid.');
    }
  }
  if (!['en', 'bn'].includes(input.defaultLanguage)) {
    errors.push('Default language must be "en" or "bn".');
  }
  if (!input.defaultTimezone || input.defaultTimezone.trim().length < 3) {
    errors.push('Default timezone is required.');
  }
  if (!/^[A-Z]{3}$/.test((input.defaultCurrency || '').trim())) {
    errors.push('Default currency must be a 3-letter ISO code (e.g. BDT).');
  }
  return { valid: errors.length === 0, errors };
}

export function buildEnvSnippetPreview(params: {
  host: string;
  port: number;
  name: string;
  user: string;
  appUrl: string;
}): string {
  return [
    `APP_URL=${sanitizeEnvValue(params.appUrl)}`,
    `DB_HOST=${sanitizeEnvValue(params.host)}`,
    `DB_PORT=${params.port}`,
    `DB_NAME=${sanitizeEnvValue(params.name)}`,
    `DB_USER=${sanitizeEnvValue(params.user)}`,
    'DB_PASSWORD=<your-mysql-password>',
    'SESSION_SECRET=<generate-64-hex-chars>',
    'SETTINGS_ENCRYPTION_KEY=<generate-64-hex-chars>',
  ].join('\n');
}
