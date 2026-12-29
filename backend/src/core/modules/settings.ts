import {
  decryptSecretValue,
  encryptSecretValue,
  maskSecretValue,
  type EncryptedSecretEnvelope,
} from '../../modules/settings/settings.pure.js';
import type { ModuleSettingFieldSchema } from './types.js';

export interface StoredModuleSettingRow {
  settingKey: string;
  settingValue: string | null;
  valueType: ModuleSettingFieldSchema['type'];
  isSecret: boolean;
  isEncrypted: boolean;
}

export interface ModuleSettingView {
  key: string;
  type: ModuleSettingFieldSchema['type'];
  label: { en: string; bn: string };
  description?: { en: string; bn: string };
  required: boolean;
  options?: ModuleSettingFieldSchema['options'];
  min?: number;
  max?: number;
  maxLength?: number;
  isSecret: boolean;
  hasValue: boolean;
  value: unknown;
  source: 'database' | 'default' | 'unset';
}

export interface NormalizedSettingWrite {
  key: string;
  valueType: ModuleSettingFieldSchema['type'];
  storedValue: string | null;
  isSecret: boolean;
  isEncrypted: boolean;
}

export interface SettingsValidationResult {
  valid: boolean;
  errors: Array<{ key: string; message: string }>;
  writes: NormalizedSettingWrite[];
}

function serializeValue(type: ModuleSettingFieldSchema['type'], value: unknown): string {
  if (type === 'json') return JSON.stringify(value);
  if (type === 'boolean') return value ? 'true' : 'false';
  return String(value);
}

function parseStoredValue(type: ModuleSettingFieldSchema['type'], raw: string | null): unknown {
  if (raw === null) return null;
  switch (type) {
    case 'boolean':
      return raw === 'true' || raw === '1';
    case 'number': {
      const n = Number(raw);
      return Number.isFinite(n) ? n : null;
    }
    case 'json':
      try {
        return JSON.parse(raw);
      } catch {
        return null;
      }
    default:
      return raw;
  }
}

export function validateModuleSettingsInput(
  schema: readonly ModuleSettingFieldSchema[],
  input: Record<string, unknown>,
  options: { encryptionKey?: string } = {},
): SettingsValidationResult {
  const errors: Array<{ key: string; message: string }> = [];
  const writes: NormalizedSettingWrite[] = [];
  const schemaByKey = new Map(schema.map((f) => [f.key, f]));

  for (const key of Object.keys(input)) {
    if (!schemaByKey.has(key)) {
      errors.push({ key, message: `Unknown module setting "${key}".` });
    }
  }

  for (const field of schema) {
    if (!(field.key in input)) continue;
    const rawValue = input[field.key];
    const isSecret = field.type === 'secret' || Boolean(field.sensitive);

    if (rawValue === null || rawValue === undefined || rawValue === '') {
      // Preserve empty secret inputs when admin leaves masked field blank
      if (isSecret && rawValue === '') {
        continue;
      }
      if (field.required) {
        errors.push({ key: field.key, message: `Setting "${field.key}" is required.` });
        continue;
      }
      writes.push({
        key: field.key,
        valueType: field.type,
        storedValue: null,
        isSecret,
        isEncrypted: false,
      });
      continue;
    }

    switch (field.type) {
      case 'boolean': {
        if (typeof rawValue !== 'boolean') {
          errors.push({ key: field.key, message: `Setting "${field.key}" must be a boolean.` });
          continue;
        }
        writes.push({
          key: field.key,
          valueType: field.type,
          storedValue: serializeValue('boolean', rawValue),
          isSecret,
          isEncrypted: false,
        });
        break;
      }
      case 'number': {
        const num = typeof rawValue === 'number' ? rawValue : Number(rawValue);
        if (!Number.isFinite(num)) {
          errors.push({ key: field.key, message: `Setting "${field.key}" must be a valid number.` });
          continue;
        }
        if (field.min !== undefined && num < field.min) {
          errors.push({ key: field.key, message: `Setting "${field.key}" must be >= ${field.min}.` });
          continue;
        }
        if (field.max !== undefined && num > field.max) {
          errors.push({ key: field.key, message: `Setting "${field.key}" must be <= ${field.max}.` });
          continue;
        }
        writes.push({
          key: field.key,
          valueType: field.type,
          storedValue: String(num),
          isSecret,
          isEncrypted: false,
        });
        break;
      }
      case 'select': {
        const str = String(rawValue);
        const allowed = new Set((field.options ?? []).map((o) => o.value));
        if (!allowed.has(str)) {
          errors.push({ key: field.key, message: `Invalid option "${str}" for "${field.key}".` });
          continue;
        }
        writes.push({
          key: field.key,
          valueType: field.type,
          storedValue: str,
          isSecret,
          isEncrypted: false,
        });
        break;
      }
      case 'json': {
        if (typeof rawValue !== 'object') {
          errors.push({ key: field.key, message: `Setting "${field.key}" must be valid JSON object or array.` });
          continue;
        }
        writes.push({
          key: field.key,
          valueType: field.type,
          storedValue: serializeValue('json', rawValue),
          isSecret,
          isEncrypted: false,
        });
        break;
      }
      case 'secret': {
        const str = String(rawValue);
        if (field.maxLength && str.length > field.maxLength) {
          errors.push({ key: field.key, message: `Setting "${field.key}" exceeds max length ${field.maxLength}.` });
          continue;
        }
        const key = options.encryptionKey?.trim() ?? '';
        if (key.length < 32) {
          errors.push({
            key: field.key,
            message: 'SETTINGS_ENCRYPTION_KEY (>= 32 chars) must be configured before storing secret settings.',
          });
          continue;
        }
        const envelope = encryptSecretValue(str, key);
        writes.push({
          key: field.key,
          valueType: 'secret',
          storedValue: JSON.stringify(envelope),
          isSecret: true,
          isEncrypted: true,
        });
        break;
      }
      case 'string':
      case 'text':
      default: {
        const str = String(rawValue);
        if (field.maxLength && str.length > field.maxLength) {
          errors.push({ key: field.key, message: `Setting "${field.key}" exceeds max length ${field.maxLength}.` });
          continue;
        }
        if (field.pattern) {
          try {
            const re = new RegExp(field.pattern);
            if (!re.test(str)) {
              errors.push({ key: field.key, message: `Setting "${field.key}" does not match required format.` });
              continue;
            }
          } catch {
            errors.push({ key: field.key, message: `Invalid validation pattern defined for "${field.key}".` });
            continue;
          }
        }
        if (isSecret) {
          const key = options.encryptionKey?.trim() ?? '';
          if (key.length < 32) {
            errors.push({
              key: field.key,
              message: 'SETTINGS_ENCRYPTION_KEY (>= 32 chars) must be configured before storing sensitive settings.',
            });
            continue;
          }
          const envelope = encryptSecretValue(str, key);
          writes.push({
            key: field.key,
            valueType: field.type,
            storedValue: JSON.stringify(envelope),
            isSecret: true,
            isEncrypted: true,
          });
        } else {
          writes.push({
            key: field.key,
            valueType: field.type,
            storedValue: str,
            isSecret: false,
            isEncrypted: false,
          });
        }
        break;
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    writes,
  };
}

/**
 * Merges persisted module settings with manifest defaults WITHOUT overwriting
 * administrator-customized values. Secret values are ALWAYS masked in responses.
 */
export function mergeSettingDefaults(
  schema: readonly ModuleSettingFieldSchema[],
  storedRows: readonly StoredModuleSettingRow[],
  options: { encryptionKey?: string } = {},
): ModuleSettingView[] {
  const byKey = new Map(storedRows.map((r) => [r.settingKey, r]));
  return schema.map((field) => {
    const isSecret = field.type === 'secret' || Boolean(field.sensitive);
    const stored = byKey.get(field.key);
    if (stored && stored.settingValue !== null) {
      if (isSecret || stored.isSecret) {
        let masked = '••••';
        if (stored.isEncrypted && options.encryptionKey && options.encryptionKey.trim().length >= 32) {
          try {
            const envelope = JSON.parse(stored.settingValue) as EncryptedSecretEnvelope;
            masked = maskSecretValue(decryptSecretValue(envelope, options.encryptionKey));
          } catch {
            masked = '••••';
          }
        } else if (!stored.isEncrypted) {
          masked = maskSecretValue(stored.settingValue);
        }
        return {
          key: field.key,
          type: field.type,
          label: field.label,
          description: field.description,
          required: Boolean(field.required),
          options: field.options,
          min: field.min,
          max: field.max,
          maxLength: field.maxLength,
          isSecret: true,
          hasValue: true,
          value: masked,
          source: 'database',
        };
      }
      return {
        key: field.key,
        type: field.type,
        label: field.label,
        description: field.description,
        required: Boolean(field.required),
        options: field.options,
        min: field.min,
        max: field.max,
        maxLength: field.maxLength,
        isSecret: false,
        hasValue: true,
        value: parseStoredValue(field.type, stored.settingValue),
        source: 'database',
      };
    }

    if (field.defaultValue !== undefined) {
      return {
        key: field.key,
        type: field.type,
        label: field.label,
        description: field.description,
        required: Boolean(field.required),
        options: field.options,
        min: field.min,
        max: field.max,
        maxLength: field.maxLength,
        isSecret,
        hasValue: true,
        value: isSecret ? maskSecretValue(String(field.defaultValue)) : field.defaultValue,
        source: 'default',
      };
    }

    return {
      key: field.key,
      type: field.type,
      label: field.label,
      description: field.description,
      required: Boolean(field.required),
      options: field.options,
      min: field.min,
      max: field.max,
      maxLength: field.maxLength,
      isSecret,
      hasValue: false,
      value: null,
      source: 'unset',
    };
  });
}
