import { isValidHexColor, validateAndSanitizeCustomCss } from './tokens.js';
import type { ThemeDesignTokens, ThemePartialTokens, ThemeSettingFieldSchema } from './types.js';

export interface ThemeSettingValidationError {
  key: string;
  message: string;
}

export interface StoredThemeSettingsEnvelope {
  published: Record<string, unknown>;
  draft: Record<string, unknown> | null;
  settingsVersion: number;
  hasUnpublishedDraft: boolean;
  updatedAt: string | null;
  publishedAt: string | null;
}

export interface ThemeSettingsViewItem {
  key: string;
  section: ThemeSettingFieldSchema['section'];
  type: ThemeSettingFieldSchema['type'];
  label: ThemeSettingFieldSchema['label'];
  description?: ThemeSettingFieldSchema['description'];
  options?: ThemeSettingFieldSchema['options'];
  defaultValue: unknown;
  publishedValue: unknown;
  effectiveValue: unknown; // draftValue ?? publishedValue ?? defaultValue
  isDraftModified: boolean;
  tokenVar?: string;
}

function isSafeImagePathOrUrl(raw: string): boolean {
  const val = raw.trim();
  if (!val) return true;
  if (val.startsWith('/') && !val.startsWith('//') && !val.includes('..') && !val.includes('\\')) {
    return true;
  }
  try {
    const parsed = new URL(val);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function extractDefaultSettings(schema: readonly ThemeSettingFieldSchema[]): Record<string, unknown> {
  const defaults: Record<string, unknown> = {};
  for (const field of schema) {
    defaults[field.key] = field.defaultValue ?? null;
  }
  return defaults;
}

export function validateThemeSettingsInput(
  schema: readonly ThemeSettingFieldSchema[],
  input: Record<string, unknown>,
): { valid: boolean; normalized: Record<string, unknown>; errors: ThemeSettingValidationError[] } {
  const errors: ThemeSettingValidationError[] = [];
  const normalized: Record<string, unknown> = {};
  const byKey = new Map(schema.map((f) => [f.key, f]));

  for (const [key, rawValue] of Object.entries(input)) {
    const field = byKey.get(key);
    if (!field) {
      errors.push({ key, message: `Unknown theme setting "${key}".` });
      continue;
    }

    if (rawValue === null || rawValue === undefined) {
      if (field.required) {
        errors.push({ key, message: `Setting "${key}" is required.` });
      } else {
        normalized[key] = null;
      }
      continue;
    }

    switch (field.type) {
      case 'boolean': {
        if (typeof rawValue !== 'boolean') {
          errors.push({ key, message: 'Expected a boolean value.' });
        } else {
          normalized[key] = rawValue;
        }
        break;
      }
      case 'number': {
        const num = typeof rawValue === 'number' ? rawValue : Number(rawValue);
        if (!Number.isFinite(num)) {
          errors.push({ key, message: 'Expected a valid finite number.' });
        } else if (field.min !== undefined && num < field.min) {
          errors.push({ key, message: `Value must be at least ${field.min}.` });
        } else if (field.max !== undefined && num > field.max) {
          errors.push({ key, message: `Value must not exceed ${field.max}.` });
        } else {
          normalized[key] = num;
        }
        break;
      }
      case 'color': {
        if (typeof rawValue !== 'string' || !isValidHexColor(rawValue)) {
          errors.push({ key, message: 'Expected a valid hex color (e.g. #142B4A).' });
        } else {
          normalized[key] = rawValue.trim().toUpperCase();
        }
        break;
      }
      case 'select': {
        const str = String(rawValue);
        const allowed = new Set((field.options ?? []).map((o) => o.value));
        if (!allowed.has(str)) {
          errors.push({
            key,
            message: `Invalid choice "${str}". Allowed: ${Array.from(allowed).join(', ')}.`,
          });
        } else {
          normalized[key] = str;
        }
        break;
      }
      case 'image': {
        const str = String(rawValue).trim();
        if (!isSafeImagePathOrUrl(str)) {
          errors.push({ key, message: 'Image must be a safe relative path or http(s) URL.' });
        } else {
          normalized[key] = str;
        }
        break;
      }
      case 'css': {
        if (typeof rawValue !== 'string') {
          errors.push({ key, message: 'Custom CSS must be a string.' });
        } else {
          const cssCheck = validateAndSanitizeCustomCss(rawValue);
          if (!cssCheck.valid) {
            errors.push({ key, message: cssCheck.errors.join(' ') });
          } else {
            normalized[key] = cssCheck.sanitized;
          }
        }
        break;
      }
      case 'json': {
        if (typeof rawValue === 'object') {
          normalized[key] = rawValue;
        } else if (typeof rawValue === 'string') {
          try {
            normalized[key] = JSON.parse(rawValue);
          } catch {
            errors.push({ key, message: 'Expected valid JSON.' });
          }
        } else {
          errors.push({ key, message: 'Expected a JSON object or array.' });
        }
        break;
      }
      case 'string':
      case 'text':
      default: {
        const str = String(rawValue);
        if (field.maxLength !== undefined && str.length > field.maxLength) {
          errors.push({ key, message: `Value exceeds maximum length of ${field.maxLength} characters.` });
        } else if (/<script[\s>]/i.test(str)) {
          errors.push({ key, message: 'Executable <script> tags are forbidden in theme text settings.' });
        } else {
          normalized[key] = str;
        }
        break;
      }
    }
  }

  return { valid: errors.length === 0, normalized, errors };
}

export function readTokenValueByVar(
  tokens: ThemeDesignTokens | undefined,
  tokenVar: string | undefined,
): string | undefined {
  if (!tokens || !tokenVar) return undefined;
  const [group, prop] = tokenVar.split('.');
  if (!prop) return undefined;
  if (
    group === 'colors' ||
    group === 'typography' ||
    group === 'layout' ||
    group === 'components'
  ) {
    const groupObj = tokens[group] as Record<string, string | undefined>;
    return groupObj[prop];
  }
  return undefined;
}

export function buildThemeSettingsView(
  schema: readonly ThemeSettingFieldSchema[],
  envelope: StoredThemeSettingsEnvelope,
  inheritedTokens?: ThemeDesignTokens,
): ThemeSettingsViewItem[] {
  const defaults = extractDefaultSettings(schema);
  return schema.map((field) => {
    const inheritedTokenVal = readTokenValueByVar(inheritedTokens, field.tokenVar);
    const defaultValue = inheritedTokenVal ?? defaults[field.key];
    const publishedValue =
      field.key in envelope.published ? envelope.published[field.key] : defaultValue;
    const hasDraftVal = Boolean(envelope.draft && field.key in envelope.draft);
    const effectiveValue = hasDraftVal ? envelope.draft![field.key] : publishedValue;
    return {
      key: field.key,
      section: field.section,
      type: field.type,
      label: field.label,
      description: field.description,
      options: field.options,
      defaultValue,
      publishedValue,
      effectiveValue,
      isDraftModified: hasDraftVal && JSON.stringify(effectiveValue) !== JSON.stringify(publishedValue),
      tokenVar: field.tokenVar,
    };
  });
}

export function resolveEffectiveSettingsObject(
  schema: readonly ThemeSettingFieldSchema[],
  envelope: StoredThemeSettingsEnvelope,
  useDraft: boolean,
  inheritedTokens?: ThemeDesignTokens,
): Record<string, unknown> {
  const defaults = extractDefaultSettings(schema);
  for (const field of schema) {
    const inheritedTokenVal = readTokenValueByVar(inheritedTokens, field.tokenVar);
    if (inheritedTokenVal !== undefined) {
      defaults[field.key] = inheritedTokenVal;
    }
  }
  const merged: Record<string, unknown> = {
    ...defaults,
    ...envelope.published,
  };
  if (useDraft && envelope.draft) {
    Object.assign(merged, envelope.draft);
  }
  return merged;
}

/**
 * Extracts validated design token overrides from a settings object
 * using `field.tokenVar` dot-notation mappings (e.g., "colors.primary").
 */
export function extractTokenOverridesFromSettings(
  schema: readonly ThemeSettingFieldSchema[],
  settingsSource: Record<string, unknown>,
): ThemePartialTokens {
  const overrides: {
    colors: Record<string, string>;
    typography: Record<string, string>;
    layout: Record<string, string>;
    components: Record<string, string>;
  } = {
    colors: {},
    typography: {},
    layout: {},
    components: {},
  };

  for (const field of schema) {
    if (!field.tokenVar) continue;
    if (!(field.key in settingsSource)) continue;
    const rawVal = settingsSource[field.key];
    if (typeof rawVal !== 'string' || !rawVal.trim()) continue;
    const [group, prop] = field.tokenVar.split('.');
    if (
      (group === 'colors' || group === 'typography' || group === 'layout' || group === 'components') &&
      prop
    ) {
      overrides[group][prop] = rawVal.trim();
    }
  }

  return overrides as ThemePartialTokens;
}

/**
 * Extracts ONLY schema defaultValue mappings to act as low-precedence fallbacks
 * beneath parent/child manifest tokens (never overriding declared manifest tokens).
 */
export function extractSchemaDefaultTokenFallbacks(
  schema: readonly ThemeSettingFieldSchema[],
): ThemePartialTokens {
  return extractTokenOverridesFromSettings(schema, extractDefaultSettings(schema));
}

/**
 * Extracts ONLY explicitly stored admin token customizations (published and,
 * optionally, draft preview keys). Unset keys NEVER fall back to schema defaults,
 * preserving parent/child manifest token inheritance.
 */
export function extractExplicitTokenOverridesFromSettings(
  schema: readonly ThemeSettingFieldSchema[],
  envelope: StoredThemeSettingsEnvelope,
  useDraft: boolean,
): {
  publishedOverrides: ThemePartialTokens;
  draftOverrides: ThemePartialTokens;
} {
  const publishedOverrides = extractTokenOverridesFromSettings(schema, envelope.published ?? {});
  const draftOverrides =
    useDraft && envelope.draft
      ? extractTokenOverridesFromSettings(schema, envelope.draft)
      : {};
  return { publishedOverrides, draftOverrides };
}

/**
 * Resolves theme design tokens enforcing strict 6-layer precedence:
 * 1. Core fallback tokens
 * 2. Schema default fallbacks (only for tokens not declared by parent/child manifests)
 * 3. Ancestor (parent) manifest tokens
 * 4. Target (child) manifest tokens
 * 5. Explicit published admin customizations
 * 6. Explicit draft preview customizations (when useDraft === true)
 */
export function resolveThemeTokensWithPrecedence(params: {
  coreDefaults: ThemeDesignTokens;
  ancestorManifestTokens: ReadonlyArray<ThemePartialTokens | undefined>;
  settingsSchema: readonly ThemeSettingFieldSchema[];
  envelope: StoredThemeSettingsEnvelope;
  useDraft: boolean;
  mergeTokens: (
    base: ThemeDesignTokens,
    ...overrides: ReadonlyArray<ThemePartialTokens | undefined>
  ) => ThemeDesignTokens;
}): ThemeDesignTokens {
  const schemaFallbacks = extractSchemaDefaultTokenFallbacks(params.settingsSchema);
  const { publishedOverrides, draftOverrides } = extractExplicitTokenOverridesFromSettings(
    params.settingsSchema,
    params.envelope,
    params.useDraft,
  );
  return params.mergeTokens(
    params.coreDefaults,
    schemaFallbacks,
    ...params.ancestorManifestTokens,
    publishedOverrides,
    draftOverrides,
  );
}

export function extractCustomCssFromSettings(
  effectiveSettings: Record<string, unknown>,
): string {
  const raw = effectiveSettings.custom_css;
  if (typeof raw !== 'string' || !raw.trim()) return '';
  const check = validateAndSanitizeCustomCss(raw);
  return check.valid ? check.sanitized : '';
}
