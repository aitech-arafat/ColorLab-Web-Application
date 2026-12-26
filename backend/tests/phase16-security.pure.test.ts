import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import dotenv from 'dotenv';
import {
  buildLockPayload,
  sanitizeEnvValue,
  verifyLockPayload,
  verifySetupSecretConstantTime,
} from '../src/modules/installer/installer.pure.js';
import { hashPassword, validatePasswordStrength } from '../src/utils/password.js';

describe('Phase 16 — Security Hardening Regression Suite', () => {
  it('round-trips special-character MySQL passwords identically through dotenv.parse', () => {
    const samples = [
      'simple123',
      'has space here',
      'p@ss#word!123',
      'with=equals=signs',
      "with'single'quotes",
      'with"double"quotes',
      'with\\backslash\\end',
      'with$dollar$VAR',
      'with`backtick`',
      `combo #1 "q" 's' \\ $x = !;end`,
    ];

    for (const password of samples) {
      const serialized = `DB_PASSWORD=${sanitizeEnvValue(password)}`;
      const parsed = dotenv.parse(serialized);
      assert.equal(parsed.DB_PASSWORD, password, `Round-trip failed for: ${password}`);
    }

    assert.throws(() => sanitizeEnvValue(`all'three"quotes\`here`));
  });

  it('rejects low-entropy setup secrets and verifies HMAC lock integrity strictly', () => {
    assert.equal(
      verifySetupSecretConstantTime('aaaaaaaaaaaaaaaaaaaa', 'aaaaaaaaaaaaaaaaaaaa').reason,
      'low_entropy',
    );
    assert.equal(
      verifySetupSecretConstantTime('a1b2c3d4e5f6g7h8i9j0', 'a1b2c3d4e5f6g7h8i9j0').valid,
      true,
    );

    assert.throws(() =>
      buildLockPayload({
        installationUuid: 'uuid-test',
        appVersion: '1.0.0',
        migrationCount: 28,
        seedCount: 15,
        installedByEmailMasked: 'ow•••@colorlabprinters.com',
        signingSecret: '',
      }),
    );

    const secret = 'phase16-strong-lock-signing-secret-2026';
    const payload = buildLockPayload({
      installationUuid: 'uuid-test',
      appVersion: '1.0.0',
      migrationCount: 28,
      seedCount: 15,
      installedByEmailMasked: 'ow•••@colorlabprinters.com',
      signingSecret: secret,
    });
    assert.equal(verifyLockPayload(payload, secret).valid, true);
    assert.equal(verifyLockPayload(payload, 'different-strong-lock-signing-secret').reason, 'signature_mismatch');
    assert.equal(
      verifyLockPayload({ ...payload, migrationCount: 99 }, secret).reason,
      'signature_mismatch',
    );
    assert.equal(verifyLockPayload({ locked: true }, secret).reason, 'invalid_format');
  });

  it('prevents silent bcrypt 72-byte password truncation across ASCII and multi-byte UTF-8', async () => {
    const valid = validatePasswordStrength('ColorLab#2026Valid');
    assert.equal(valid.valid, true);

    const tooLongAscii = `${'A'.repeat(68)}b1!cd`;
    assert.ok(Buffer.byteLength(tooLongAscii, 'utf8') > 72);
    assert.equal(validatePasswordStrength(tooLongAscii).valid, false);
    await assert.rejects(() => hashPassword(tooLongAscii));

    // 25 Bengali characters = 75 UTF-8 bytes even though .length is 25
    const tooLongUtf8 = `${'ক'.repeat(24)}Ab1!`;
    assert.ok(Buffer.byteLength(tooLongUtf8, 'utf8') > 72);
    assert.equal(validatePasswordStrength(tooLongUtf8).valid, false);
    await assert.rejects(() => hashPassword(tooLongUtf8));
  });
});
