import type { ConfigCategory, ConfigEntryDescriptor } from '../contracts/index.js';

const SENSITIVE_KEY_PATTERN =
  /(secret|password|passwd|token|api[_-]?key|private[_-]?key|encryption[_-]?key|credential|authorization|cookie|webhook.*secret)/i;

const CORE_CONFIG_CATALOG: readonly ConfigEntryDescriptor[] = [
  {
    key: 'NODE_ENV',
    category: 'deployment',
    sensitive: false,
    source: 'env',
    description: 'Runtime execution mode (development, production, test).',
  },
  {
    key: 'PORT',
    category: 'deployment',
    sensitive: false,
    source: 'env',
    description: 'HTTP server listening port managed by cPanel/Passenger or local dev.',
  },
  {
    key: 'APP_URL',
    category: 'deployment',
    sensitive: false,
    source: 'env',
    description: 'Canonical public origin URL.',
  },
  {
    key: 'ADMIN_BASE_PATH',
    category: 'core',
    sensitive: true,
    source: 'env',
    description:
      'Configurable URL prefix for the isolated administration application. Never exposed in public settings or sitemaps.',
  },
  {
    key: 'DB_HOST',
    category: 'env_secret',
    sensitive: true,
    source: 'env',
    description: 'MySQL hostname (server-side only).',
  },
  {
    key: 'DB_USER',
    category: 'env_secret',
    sensitive: true,
    source: 'env',
    description: 'MySQL username (server-side only).',
  },
  {
    key: 'DB_PASSWORD',
    category: 'env_secret',
    sensitive: true,
    source: 'env',
    description: 'MySQL password (server-side only, always redacted).',
  },
  {
    key: 'SESSION_SECRET',
    category: 'env_secret',
    sensitive: true,
    source: 'env',
    description: 'Server-side cryptographic session signing secret.',
  },
  {
    key: 'SETTINGS_ENCRYPTION_KEY',
    category: 'env_secret',
    sensitive: true,
    source: 'env',
    description: 'AES-256-GCM encryption key for sensitive database settings.',
  },
  {
    key: 'INSTALL_SETUP_SECRET',
    category: 'env_secret',
    sensitive: true,
    source: 'env',
    description: 'One-time installer authorization secret.',
  },
  {
    key: 'SMTP_PASSWORD',
    category: 'env_secret',
    sensitive: true,
    source: 'env',
    description: 'SMTP provider credential.',
  },
  {
    key: 'SMS_API_KEY',
    category: 'env_secret',
    sensitive: true,
    source: 'env',
    description: 'SMS gateway credential.',
  },
  {
    key: 'WHATSAPP_ACCESS_TOKEN',
    category: 'env_secret',
    sensitive: true,
    source: 'env',
    description: 'WhatsApp Business API credential.',
  },
  {
    key: 'business_profile',
    category: 'business',
    sensitive: false,
    source: 'database',
    description: 'Storefront identity, address, phone, currency, and language settings stored in system_settings.',
  },
  {
    key: 'theme_settings',
    category: 'theme',
    sensitive: false,
    source: 'database',
    description: 'Active presentation theme metadata namespace (Phase 19 ready).',
  },
  {
    key: 'module_settings',
    category: 'module',
    sensitive: false,
    source: 'database',
    description: 'Per-module configuration namespace (Phase 18 ready).',
  },
];

export function isSensitiveConfigKey(key: string): boolean {
  return SENSITIVE_KEY_PATTERN.test(key) || key.toUpperCase() === 'ADMIN_BASE_PATH';
}

/**
 * Recursively redacts sensitive values from diagnostic/health/audit payloads.
 */
export function redactSecrets<T>(value: T, depth = 0): T {
  if (depth > 8 || value === null || value === undefined) return value;
  if (typeof value !== 'object') return value;

  if (Array.isArray(value)) {
    return value.map((item) => redactSecrets(item, depth + 1)) as unknown as T;
  }

  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (isSensitiveConfigKey(k)) {
      out[k] = v ? '[REDACTED]' : '';
    } else {
      out[k] = redactSecrets(v, depth + 1);
    }
  }
  return out as T;
}

export class ConfigurationManager {
  private readonly descriptors = new Map<string, ConfigEntryDescriptor>();

  constructor(initial: readonly ConfigEntryDescriptor[] = CORE_CONFIG_CATALOG) {
    for (const entry of initial) {
      this.descriptors.set(entry.key, entry);
    }
  }

  registerDescriptor(descriptor: ConfigEntryDescriptor): void {
    this.descriptors.set(descriptor.key, descriptor);
  }

  listDescriptors(category?: ConfigCategory): ConfigEntryDescriptor[] {
    const all = Array.from(this.descriptors.values());
    if (!category) return all;
    return all.filter((entry) => entry.category === category);
  }

  listSafeSummary(): Array<{
    key: string;
    category: ConfigCategory;
    sensitive: boolean;
    source: 'env' | 'database' | 'default';
    description: string;
  }> {
    return Array.from(this.descriptors.values()).map((entry) => ({
      key: entry.key,
      category: entry.category,
      sensitive: entry.sensitive,
      source: entry.source,
      description: entry.description,
    }));
  }
}

export const configurationManager = new ConfigurationManager();
