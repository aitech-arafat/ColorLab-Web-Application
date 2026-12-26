import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildEnvSnippetPreview,
  buildLockPayload,
  canEnterStep,
  classifyMysqlConnectionError,
  createInitialCheckpoint,
  evaluateDualLock,
  evaluateRequirementsOverall,
  INSTALLER_STEPS,
  markStepCompleted,
  maskEmailAddress,
  mergeEnvContent,
  sanitizeEnvValue,
  signInstallSessionCookie,
  validateBusinessProfileForInstall,
  validateMysqlHost,
  validateMysqlIdentifier,
  verifyInstallSessionCookie,
  verifySetupSecretConstantTime,
} from '../src/modules/installer/installer.pure.js';

describe('Phase 15 — Secure Browser Installation Wizard Pure Engine', () => {
  it('defines all 7 ordered installation steps and enforces sequential progression', () => {
    assert.deepEqual(INSTALLER_STEPS, [
      'authorization',
      'requirements',
      'database',
      'migrations',
      'business',
      'admin',
      'finalize',
    ]);

    let cp = createInitialCheckpoint('11111111-1111-4111-8111-111111111111');
    assert.equal(canEnterStep(cp, 'authorization').allowed, true);
    assert.equal(canEnterStep(cp, 'database').allowed, false);

    cp = markStepCompleted(cp, 'authorization');
    assert.equal(cp.currentStep, 'requirements');
    assert.equal(canEnterStep(cp, 'requirements').allowed, true);
    assert.equal(canEnterStep(cp, 'database').allowed, false);

    cp = markStepCompleted(cp, 'finalize');
    assert.equal(cp.status, 'locked');
    assert.equal(canEnterStep(cp, 'authorization').allowed, false);
    assert.equal(canEnterStep(cp, 'authorization').reason, 'INSTALLER_LOCKED');
  });

  it('verifies setup authorization secret in constant time and fails closed when unconfigured', () => {
    assert.equal(verifySetupSecretConstantTime('anything', '').reason, 'not_configured');
    assert.equal(verifySetupSecretConstantTime('short', 'short').reason, 'too_short');
    const secret = 'colorlab-setup-secret-key-2026-secure';
    assert.equal(verifySetupSecretConstantTime('wrong-secret-value-123456', secret).valid, false);
    assert.equal(verifySetupSecretConstantTime(secret, secret).valid, true);
  });

  it('signs, validates, rejects tampered, and expires install session cookies', () => {
    const secret = 'hmac-signing-secret-with-adequate-length';
    const future = Date.now() + 60_000;
    const cookie = signInstallSessionCookie('a1b2c3d4e5f6a1b2c3d4', secret, future);
    assert.equal(verifyInstallSessionCookie(cookie, secret).valid, true);
    assert.equal(verifyInstallSessionCookie(`${cookie}x`, secret).valid, false);
    assert.equal(verifyInstallSessionCookie(cookie, secret, future + 1000).valid, false);
  });

  it('enforces dual-source permanent lock across lock file and database metadata', () => {
    assert.equal(evaluateDualLock({ lockFileExists: false, dbInstalledFlag: false }).locked, false);
    assert.equal(evaluateDualLock({ lockFileExists: true, dbInstalledFlag: false }).reason, 'lock_file');
    assert.equal(evaluateDualLock({ lockFileExists: false, dbInstalledFlag: true }).reason, 'database_metadata');
    assert.equal(evaluateDualLock({ lockFileExists: true, dbInstalledFlag: true }).reason, 'both');
  });

  it('validates server requirement gates honestly', () => {
    const failing = evaluateRequirementsOverall([
      { key: 'node', labelEn: 'Node', labelBn: 'Node', status: 'fail', critical: true, detail: 'old' },
      { key: 'smtp', labelEn: 'SMTP', labelBn: 'SMTP', status: 'warn', critical: false, detail: 'unset' },
    ]);
    assert.equal(failing.allCriticalPassed, false);
    assert.deepEqual(failing.failedCriticalKeys, ['node']);
    assert.deepEqual(failing.warningKeys, ['smtp']);

    const passing = evaluateRequirementsOverall([
      { key: 'node', labelEn: 'Node', labelBn: 'Node', status: 'pass', critical: true, detail: 'ok' },
      { key: 'smtp', labelEn: 'SMTP', labelBn: 'SMTP', status: 'warn', critical: false, detail: 'unset' },
    ]);
    assert.equal(passing.allCriticalPassed, true);
  });

  it('validates MySQL host/identifiers and classifies real connection errors', () => {
    assert.equal(validateMysqlHost('localhost').valid, true);
    assert.equal(validateMysqlHost('127.0.0.1').valid, true);
    assert.equal(validateMysqlHost('mysql://evil').valid, false);
    assert.equal(validateMysqlHost('db.host; DROP TABLE users').valid, false);
    assert.equal(validateMysqlIdentifier('colorlab_db', 'DB_NAME').valid, true);
    assert.equal(validateMysqlIdentifier('bad\nname', 'DB_NAME').valid, false);

    assert.equal(classifyMysqlConnectionError({ code: 'ECONNREFUSED' }).code, 'ECONNREFUSED');
    assert.equal(classifyMysqlConnectionError({ code: 'ER_ACCESS_DENIED_ERROR' }).code, 'ER_ACCESS_DENIED_ERROR');
    assert.equal(classifyMysqlConnectionError({ code: 'ER_BAD_DB_ERROR' }).code, 'ER_BAD_DB_ERROR');
  });

  it('merges .env safely, prevents CR/LF injection, masks emails, and builds signed lock payload', () => {
    assert.equal(sanitizeEnvValue('abc\nEVIL=1'), 'abcEVIL=1');
    assert.equal(sanitizeEnvValue('p@ss word#1'), "'p@ss word#1'");

    const merged = mergeEnvContent(
      'NODE_ENV=production\nDB_HOST=oldhost\nUNRELATED_KEY=keep_me\n',
      { DB_HOST: 'localhost', DB_PASSWORD: 'p@ss #1', INVALID_KEY_BAD: 'x' },
    );
    assert.equal(merged.includes('NODE_ENV=production'), true);
    assert.equal(merged.includes('UNRELATED_KEY=keep_me'), true);
    assert.equal(merged.includes('DB_HOST=localhost'), true);
    assert.equal(merged.includes("DB_PASSWORD='p@ss #1'"), true);

    assert.equal(maskEmailAddress('owner@colorlabprinters.com'), 'ow•••@colorlabprinters.com');

    const lock = buildLockPayload({
      installationUuid: 'uuid-123',
      appVersion: '1.0.0',
      migrationCount: 28,
      seedCount: 15,
      installedByEmailMasked: 'ow•••@colorlabprinters.com',
      signingSecret: 'lock-signing-secret-key-length-ok',
    });
    assert.equal(lock.locked, true);
    assert.equal(typeof lock.signature, 'string');
    assert.equal((lock.signature as string).length, 64);

    const snippet = buildEnvSnippetPreview({
      host: 'localhost',
      port: 3306,
      name: 'colorlab',
      user: 'cl_user',
      appUrl: 'https://colorlabprinters.com',
    });
    assert.equal(snippet.includes('DB_PASSWORD=<your-mysql-password>'), true);
  });

  it('validates business profile input strictly', () => {
    const ok = validateBusinessProfileForInstall({
      businessName: 'ColorLab Printers',
      businessNameBn: 'কালারল্যাব প্রিন্টার্স',
      businessAddress: 'Laksam Bypass, Cumilla, Bangladesh',
      businessPhone: '01575820538',
      businessEmail: 'info@colorlabprinters.com',
      businessWebsite: 'https://colorlabprinters.com',
      defaultLanguage: 'en',
      defaultTimezone: 'Asia/Dhaka',
      defaultCurrency: 'BDT',
    });
    assert.equal(ok.valid, true);

    const bad = validateBusinessProfileForInstall({
      businessName: 'A',
      businessNameBn: 'ক',
      businessAddress: 'x',
      businessPhone: '12',
      businessEmail: 'not-email',
      businessWebsite: 'javascript:alert(1)',
      defaultLanguage: 'en',
      defaultTimezone: 'Asia/Dhaka',
      defaultCurrency: 'taka',
    });
    assert.equal(bad.valid, false);
    assert.ok(bad.errors.length >= 5);
  });
});
