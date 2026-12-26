import crypto from 'node:crypto';
import net from 'node:net';

export type SettingPrecedenceSource = 'environment' | 'installer' | 'database' | 'default' | 'user_preference';

export interface PrecedenceInput {
  envValue?: string | null;
  installerValue?: string | null;
  dbValue?: string | null;
  defaultValue?: string | null;
  userPreference?: string | null;
}

export function resolveSettingWithPrecedence(input: PrecedenceInput): {
  value: string | null;
  source: SettingPrecedenceSource;
} {
  if (input.envValue !== undefined && input.envValue !== null && String(input.envValue).trim() !== '') {
    return { value: String(input.envValue), source: 'environment' };
  }
  if (
    input.installerValue !== undefined &&
    input.installerValue !== null &&
    String(input.installerValue).trim() !== ''
  ) {
    return { value: String(input.installerValue), source: 'installer' };
  }
  if (input.dbValue !== undefined && input.dbValue !== null) {
    return { value: String(input.dbValue), source: 'database' };
  }
  if (input.defaultValue !== undefined && input.defaultValue !== null) {
    return { value: String(input.defaultValue), source: 'default' };
  }
  if (input.userPreference !== undefined && input.userPreference !== null) {
    return { value: String(input.userPreference), source: 'user_preference' };
  }
  return { value: null, source: 'default' };
}

export const PUBLIC_SETTINGS_ALLOWLIST = new Set<string>([
  'business_name',
  'business_name_bn',
  'business_tagline_en',
  'business_tagline_bn',
  'business_address',
  'business_address_bn',
  'business_phone',
  'business_email',
  'business_website',
  'business_hours_en',
  'business_hours_bn',
  'brand_primary_color',
  'brand_accent_color',
  'brand_bg_color',
  'brand_surface_color',
  'brand_logo_url',
  'brand_favicon_url',
  'website_title',
  'seo_meta_description_en',
  'seo_meta_description_bn',
  'social_facebook_url',
  'social_whatsapp_number',
  'social_instagram_url',
  'social_youtube_url',
  'default_language',
  'default_timezone',
  'default_currency',
  'currency_symbol',
  'tax_enabled',
  'delivery_cod_enabled',
  'delivery_pickup_location',
  'maintenance_mode_enabled',
  'maintenance_message_en',
  'maintenance_message_bn',
]);

export function filterPublicSettings(
  allSettings: Record<string, string | number | boolean | null>,
): Record<string, string | number | boolean | null> {
  const safe: Record<string, string | number | boolean | null> = {};
  for (const [key, value] of Object.entries(allSettings)) {
    if (!PUBLIC_SETTINGS_ALLOWLIST.has(key)) continue;
    // Validate URLs on public social/website fields
    if (
      (key.endsWith('_url') || key === 'business_website') &&
      typeof value === 'string' &&
      value.trim() !== ''
    ) {
      const safeUrl = validateSafePublicUrl(value);
      safe[key] = safeUrl ?? '';
      continue;
    }
    safe[key] = value;
  }
  return safe;
}

export function validateSafePublicUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/')) {
    return trimmed.startsWith('//') ? null : trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function maskSecretValue(raw: string | null | undefined): string {
  if (!raw) return '';
  const trimmed = String(raw);
  if (trimmed.length <= 4) return '••••';
  return `••••${trimmed.slice(-4)}`;
}

export interface EncryptedSecretEnvelope {
  alg: 'aes-256-gcm';
  iv: string;
  tag: string;
  data: string;
}

function deriveAesKey(rawKey: string): Buffer {
  if (!rawKey || rawKey.trim().length < 32) {
    throw new Error('SETTINGS_ENCRYPTION_KEY must be at least 32 characters.');
  }
  return crypto.createHash('sha256').update(rawKey.trim()).digest();
}

export function encryptSecretValue(plaintext: string, masterKey: string): EncryptedSecretEnvelope {
  const key = deriveAesKey(masterKey);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    alg: 'aes-256-gcm',
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    data: encrypted.toString('base64'),
  };
}

export function decryptSecretValue(envelope: EncryptedSecretEnvelope, masterKey: string): string {
  const key = deriveAesKey(masterKey);
  if (envelope.alg !== 'aes-256-gcm') {
    throw new Error('Unsupported encryption algorithm.');
  }
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    key,
    Buffer.from(envelope.iv, 'base64'),
  );
  decipher.setAuthTag(Buffer.from(envelope.tag, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(envelope.data, 'base64')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export function isPrivateOrLoopbackIp(address: string): boolean {
  const clean = address.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (clean === 'localhost' || clean === '::1' || clean === '0.0.0.0' || clean === '::') {
    return true;
  }
  const v4Mapped = clean.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  const ip = v4Mapped ? v4Mapped[1] : clean;

  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts[0] === 127) return true;
    if (parts[0] === 10) return true;
    if (parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    if (ip.startsWith('fc') || ip.startsWith('fd') || ip.startsWith('fe80:')) {
      return true;
    }
  }
  return false;
}

export function validateExternalHostForProbe(host: string): { allowed: boolean; reason?: string } {
  const trimmed = host.trim().toLowerCase();
  if (!trimmed || trimmed.length > 253) {
    return { allowed: false, reason: 'Invalid host.' };
  }
  if (trimmed === 'localhost' || trimmed.endsWith('.local') || trimmed.endsWith('.internal')) {
    return { allowed: false, reason: 'Local and internal hostnames are blocked.' };
  }
  if (net.isIP(trimmed) && isPrivateOrLoopbackIp(trimmed)) {
    return { allowed: false, reason: 'Loopback, link-local, and private IP addresses are blocked.' };
  }
  if (!/^[a-z0-9.-]+$/i.test(trimmed) && !net.isIPv6(trimmed)) {
    return { allowed: false, reason: 'Host contains invalid characters.' };
  }
  return { allowed: true };
}

export function enforceSecurityMinimums(
  settingKey: string,
  rawValue: string,
): { valid: boolean; error?: string; normalizedValue?: string } {
  const asNum = Number(rawValue);
  switch (settingKey) {
    case 'security_password_min_length':
      if (!Number.isInteger(asNum) || asNum < 8 || asNum > 64) {
        return { valid: false, error: 'Minimum password length must be between 8 and 64.' };
      }
      return { valid: true, normalizedValue: String(asNum) };
    case 'security_session_idle_minutes':
      if (!Number.isInteger(asNum) || asNum < 5 || asNum > 1440) {
        return { valid: false, error: 'Session idle timeout must be between 5 and 1440 minutes.' };
      }
      return { valid: true, normalizedValue: String(asNum) };
    case 'security_max_failed_logins':
      if (!Number.isInteger(asNum) || asNum < 3 || asNum > 20) {
        return { valid: false, error: 'Max failed login attempts must be between 3 and 20.' };
      }
      return { valid: true, normalizedValue: String(asNum) };
    case 'security_account_lock_minutes':
      if (!Number.isInteger(asNum) || asNum < 1 || asNum > 1440) {
        return { valid: false, error: 'Account lock duration must be between 1 and 1440 minutes.' };
      }
      return { valid: true, normalizedValue: String(asNum) };
    default:
      return { valid: true, normalizedValue: rawValue };
  }
}

export function validateDocumentPrefix(
  prefix: string,
  existingPrefixes: string[],
  currentKeyPrefix?: string,
): { valid: boolean; error?: string; normalized?: string } {
  const trimmed = prefix.trim().toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9_-]{1,18}-?$/.test(trimmed)) {
    return {
      valid: false,
      error: 'Prefix must be 2–19 uppercase alphanumeric/hyphen/underscore characters.',
    };
  }
  const normalized = trimmed.endsWith('-') ? trimmed : `${trimmed}-`;
  const conflict = existingPrefixes.some(
    (p) => p.toUpperCase() === normalized && p.toUpperCase() !== (currentKeyPrefix ?? '').toUpperCase(),
  );
  if (conflict) {
    return {
      valid: false,
      error: `Prefix "${normalized}" collides with another active document sequence.`,
    };
  }
  return { valid: true, normalized };
}

export function validateBrandingAssetBuffer(
  buffer: Buffer,
  declaredMime: string,
): { valid: boolean; ext?: 'png' | 'jpg' | 'webp' | 'ico' | 'svg'; safeMime?: string; error?: string } {
  if (!buffer || buffer.length === 0) {
    return { valid: false, error: 'Uploaded file is empty.' };
  }
  // PNG
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return { valid: true, ext: 'png', safeMime: 'image/png' };
  }
  // JPEG
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { valid: true, ext: 'jpg', safeMime: 'image/jpeg' };
  }
  // WebP
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { valid: true, ext: 'webp', safeMime: 'image/webp' };
  }
  // ICO
  if (buffer.length >= 4 && buffer[0] === 0 && buffer[1] === 0 && buffer[2] === 1 && buffer[3] === 0) {
    return { valid: true, ext: 'ico', safeMime: 'image/x-icon' };
  }
  // Safe SVG check (strictly blocks scripts, foreignObject, event handlers, javascript: URIs)
  if (declaredMime === 'image/svg+xml' || buffer.subarray(0, 200).toString('utf8').includes('<svg')) {
    const text = buffer.toString('utf8');
    if (/<script[\s>]/i.test(text) || /<foreignObject[\s>]/i.test(text)) {
      return { valid: false, error: 'SVG contains forbidden executable elements.' };
    }
    if (/\son[a-z]+\s*=/i.test(text)) {
      return { valid: false, error: 'SVG contains forbidden inline event handlers.' };
    }
    if (/javascript:|data:text\/html/i.test(text)) {
      return { valid: false, error: 'SVG contains forbidden URI schemes.' };
    }
    if (!/<svg[\s>]/i.test(text) || !/<\/svg>/i.test(text)) {
      return { valid: false, error: 'File is not a valid SVG document.' };
    }
    return { valid: true, ext: 'svg', safeMime: 'image/svg+xml' };
  }
  return { valid: false, error: 'Unsupported branding image format. Allowed: PNG, JPEG, WebP, ICO, safe SVG.' };
}

export function sanitizePlainHtmlSnippet(input: string): string {
  return input
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '')
    .replace(/data:text\/html/gi, '');
}

export function evaluateMaintenanceAccess(params: {
  maintenanceEnabled: boolean;
  envOverride: 'auto' | 'true' | 'false';
  requestPath: string;
  userRoles: readonly string[];
}): { blocked: boolean; reason: string } {
  const effectiveEnabled =
    params.envOverride === 'true'
      ? true
      : params.envOverride === 'false'
        ? false
        : params.maintenanceEnabled;

  if (!effectiveEnabled) {
    return { blocked: false, reason: 'normal' };
  }
  // Safe recovery routes always stay accessible
  if (
    params.requestPath.startsWith('/api/v1/health') ||
    params.requestPath.startsWith('/api/v1/ready') ||
    params.requestPath.startsWith('/api/v1/auth') ||
    params.requestPath.startsWith('/api/v1/public/settings') ||
    params.requestPath.startsWith('/api/v1/admin/settings')
  ) {
    return { blocked: false, reason: 'recovery_allowlist' };
  }
  if (params.userRoles.includes('super_admin') || params.userRoles.includes('admin')) {
    return { blocked: false, reason: 'privileged_role' };
  }
  return { blocked: true, reason: 'maintenance_active' };
}
