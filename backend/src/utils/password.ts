import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';

const COMMON_WEAK_PASSWORDS = new Set([
  'password',
  'password123',
  '12345678',
  '123456789',
  'qwerty123',
  'admin123',
  'colorlab123',
  'welcome123',
  'letmein123',
  '11111111',
]);

export interface PasswordValidationResult {
  valid: boolean;
  errors: string[];
}

const MAX_BCRYPT_BYTES = 72;

/**
 * Hashes a user password using bcryptjs (pure JS, configurable cost factor).
 * Chosen for guaranteed cPanel Node.js shared-hosting compatibility without native C++ build tools.
 * Rejects passwords exceeding bcrypt's 72-byte UTF-8 input ceiling to prevent silent truncation.
 */
export async function hashPassword(plainPassword: string): Promise<string> {
  if (typeof plainPassword !== 'string' || Buffer.byteLength(plainPassword, 'utf8') > MAX_BCRYPT_BYTES) {
    throw new Error(`Password must not exceed ${MAX_BCRYPT_BYTES} UTF-8 bytes.`);
  }
  return bcrypt.hash(plainPassword, env.BCRYPT_ROUNDS);
}

export async function verifyPassword(plainPassword: string, passwordHash: string): Promise<boolean> {
  if (!plainPassword || !passwordHash) {
    return false;
  }
  return bcrypt.compare(plainPassword, passwordHash);
}

export function validatePasswordStrength(
  password: string,
  context?: { email?: string; fullName?: string },
): PasswordValidationResult {
  const errors: string[] = [];
  const minLength = env.PASSWORD_MIN_LENGTH;
  if (typeof password !== 'string' || password.length < minLength) {
    errors.push(`Password must be at least ${minLength} characters long.`);
  }
  if (typeof password === 'string' && Buffer.byteLength(password, 'utf8') > MAX_BCRYPT_BYTES) {
    errors.push(`Password must not exceed ${MAX_BCRYPT_BYTES} bytes to avoid silent truncation.`);
  }
  if (!/[a-z]/.test(password)) {
    errors.push('Password must include at least one lowercase letter.');
  }
  if (!/[A-Z]/.test(password)) {
    errors.push('Password must include at least one uppercase letter.');
  }
  if (!/[0-9]/.test(password)) {
    errors.push('Password must include at least one number.');
  }
  if (!/[^A-Za-z0-9]/.test(password)) {
    errors.push('Password must include at least one special character.');
  }

  const lower = password.toLowerCase();
  if (COMMON_WEAK_PASSWORDS.has(lower)) {
    errors.push('Password is too common and easy to guess.');
  }

  if (context?.email) {
    const localPart = context.email.split('@')[0]?.trim().toLowerCase();
    if (localPart && localPart.length >= 3 && lower.includes(localPart)) {
      errors.push('Password must not contain your email address.');
    }
  }

  if (context?.fullName) {
    const nameTokens = context.fullName
      .toLowerCase()
      .split(/\s+/)
      .filter((token) => token.length >= 3);
    if (nameTokens.some((token) => lower.includes(token))) {
      errors.push('Password must not contain your name.');
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

export function generateOpaqueToken(byteLength = 32): string {
  return crypto.randomBytes(byteLength).toString('hex');
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken, 'utf8').digest('hex');
}

export function timingSafeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

const SENSITIVE_KEY_PATTERN =
  /password|passcode|secret|token|hash|authorization|cookie|smtp_pass|db_pass|csrf|session_id|relative_path|storage_relative_path|absolute_path|file_path|storage_path|api_key|private_key/i;

export function redactSensitiveData(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitiveData(item));
  }
  if (value && typeof value === 'object') {
    const output: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        output[key] = '[REDACTED]';
      } else {
        output[key] = redactSensitiveData(val);
      }
    }
    return output;
  }
  return value;
}
