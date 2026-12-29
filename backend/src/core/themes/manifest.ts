import crypto from 'node:crypto';
import { z } from 'zod';
import { isValidSemverRange, satisfiesSemverRange } from '../modules/dependencies.js';
import { CORE_VERSION_INFO, isValidSemver } from '../versioning/version.js';
import type { ThemeClassification, ThemeManifestV2 } from './types.js';

const THEME_ID_RE = /^[a-z0-9][a-z0-9-]{1,62}$/;
const SEMVER_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const SHA256_RE = /^[a-f0-9]{64}$/i;
const MODULE_ID_RE = /^[a-z][a-z0-9_]{1,62}$/;
const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

function isSafeRelativeThemePath(value: string): boolean {
  if (!value || value.length > 240) return false;
  if (value.startsWith('/') || value.startsWith('\\') || /^[a-zA-Z]:/.test(value)) return false;
  if (value.includes('..') || value.includes('\\') || value.includes('\0')) return false;
  return true;
}

const localizationSchema = z.object({
  en: z.string().min(1).max(160),
  bn: z.string().min(1).max(160),
});

const safePathSchema = z.string().refine(isSafeRelativeThemePath, {
  message: 'Path must be a safe relative theme path without traversal or absolute prefixes.',
});

const moduleDepSchema = z.object({
  id: z.string().regex(MODULE_ID_RE),
  versionRange: z.string().min(1).max(64).refine(isValidSemverRange, {
    message: 'Invalid semantic version range.',
  }),
  optional: z.boolean().optional(),
});

const settingOptionSchema = z.object({
  value: z.string().min(1).max(100),
  label: localizationSchema,
});

const settingFieldSchema = z.object({
  key: z.string().regex(/^[a-z][a-z0-9_]{1,63}$/),
  section: z.enum([
    'identity',
    'colors',
    'typography',
    'layout',
    'header',
    'footer',
    'cards',
    'buttons',
    'spacing',
    'custom_css',
  ]),
  type: z.enum(['boolean', 'number', 'string', 'text', 'color', 'select', 'image', 'json', 'css']),
  label: localizationSchema,
  description: localizationSchema.optional(),
  required: z.boolean().optional(),
  defaultValue: z.unknown().optional(),
  min: z.number().optional(),
  max: z.number().optional(),
  maxLength: z.number().int().positive().max(20000).optional(),
  options: z.array(settingOptionSchema).optional(),
  tokenVar: z.string().max(64).optional(),
});

const partialTokensSchema = z.object({
  colors: z
    .object({
      primary: z.string().regex(HEX_COLOR_RE).optional(),
      secondary: z.string().regex(HEX_COLOR_RE).optional(),
      accent: z.string().regex(HEX_COLOR_RE).optional(),
      background: z.string().regex(HEX_COLOR_RE).optional(),
      surface: z.string().regex(HEX_COLOR_RE).optional(),
      text: z.string().regex(HEX_COLOR_RE).optional(),
      textMuted: z.string().regex(HEX_COLOR_RE).optional(),
      border: z.string().regex(HEX_COLOR_RE).optional(),
      success: z.string().regex(HEX_COLOR_RE).optional(),
      warning: z.string().regex(HEX_COLOR_RE).optional(),
      error: z.string().regex(HEX_COLOR_RE).optional(),
    })
    .optional(),
  typography: z
    .object({
      fontEn: z.string().min(2).max(180).optional(),
      fontBn: z.string().min(2).max(180).optional(),
      headingFont: z.string().min(2).max(180).optional(),
      bodyFont: z.string().min(2).max(180).optional(),
      baseFontSize: z.string().max(24).optional(),
      headingWeight: z.string().max(16).optional(),
      bodyWeight: z.string().max(16).optional(),
      lineHeight: z.string().max(16).optional(),
      letterSpacing: z.string().max(16).optional(),
    })
    .optional(),
  layout: z
    .object({
      containerWidth: z.string().max(24).optional(),
      contentWidth: z.string().max(24).optional(),
      gridGap: z.string().max(24).optional(),
      sectionSpacing: z.string().max(24).optional(),
      sidebarWidth: z.string().max(24).optional(),
    })
    .optional(),
  components: z
    .object({
      borderRadius: z.string().max(24).optional(),
      borderWidth: z.string().max(24).optional(),
      shadowLevel: z.enum(['none', 'subtle', 'elevated']).optional(),
      buttonStyle: z.enum(['solid', 'soft', 'outline']).optional(),
      cardStyle: z.enum(['bordered', 'elevated', 'flat']).optional(),
      inputStyle: z.enum(['bordered', 'filled']).optional(),
      transitionDuration: z.string().max(24).optional(),
    })
    .optional(),
});

export const themeManifestV2Schema = z.object({
  manifestVersion: z.literal('2.0'),
  id: z.string().regex(THEME_ID_RE),
  slug: z.string().regex(THEME_ID_RE),
  name: z.string().min(2).max(120),
  displayName: localizationSchema,
  description: z.string().min(5).max(500),
  descriptionBn: z.string().max(500).optional(),
  author: z.string().min(2).max(120),
  version: z.string().regex(SEMVER_RE),
  classification: z.enum([
    'protected_fallback',
    'standard',
    'parent',
    'child',
    'external_package',
  ]),
  surface: z.literal('storefront'),
  bundled: z.boolean(),
  uninstallable: z.boolean(),
  supportsLanguages: z.array(z.enum(['en', 'bn'])).min(1),
  supportsRtl: z.boolean(),
  compatibility: z.object({
    extensionApiVersion: z.string().regex(SEMVER_RE),
    minCoreVersion: z.string().regex(SEMVER_RE),
    maxCoreVersion: z.string().regex(SEMVER_RE).optional(),
    minNodeVersion: z.string().regex(SEMVER_RE).optional(),
    schemaVersion: z.string().min(1).max(32).optional(),
  }),
  parentTheme: z
    .object({
      id: z.string().regex(THEME_ID_RE),
      versionRange: z.string().min(1).max(64).refine(isValidSemverRange, {
        message: 'Invalid parent theme semantic version range.',
      }),
    })
    .optional(),
  moduleDependencies: z.object({
    required: z.array(moduleDepSchema),
    optional: z.array(moduleDepSchema),
  }),
  templates: z.array(z.string().min(1).max(64)),
  layoutSlots: z.array(z.string().min(1).max(64)),
  componentVariants: z.record(z.string(), z.string()),
  tokens: partialTokensSchema,
  settingsSchema: z.array(settingFieldSchema),
  settingsNamespace: z.string().regex(/^[a-z0-9_]{2,64}$/),
  assetsNamespace: z.string().regex(THEME_ID_RE),
  assets: z.array(safePathSchema),
  locales: z.object({
    en: safePathSchema.optional(),
    bn: safePathSchema.optional(),
  }),
  previewImage: safePathSchema.optional(),
  runtime: z.object({
    strategy: z.enum(['declarative_tokens', 'prebuilt_bundle']),
    requiresRebuild: z.boolean().optional(),
    requiresRestart: z.boolean().optional(),
  }),
  integrity: z
    .object({
      checksumSha256: z.string().regex(SHA256_RE).optional(),
      signatureAlgorithm: z.enum(['ed25519', 'none']).optional(),
      publisherId: z.string().max(120).optional(),
      keyId: z.string().max(120).optional(),
    })
    .optional(),
  update: z.object({
    providerId: z.string().min(2).max(120),
    channel: z.enum(['prerelease', 'alpha', 'beta', 'rc', 'stable']),
    rollbackSupported: z.boolean(),
    requiresBackup: z.boolean(),
  }),
  dataRetentionPolicy: z.enum(['retain_all', 'retain_customizations', 'config_only']),
  changelogSummary: z.string().max(500).optional(),
});

export interface ThemeManifestValidationResult {
  valid: boolean;
  manifest?: ThemeManifestV2;
  checksum?: string;
  errors: string[];
  warnings: string[];
  compatibleWithCore: boolean;
  compatibleWithExtensionApi: boolean;
}

export function computeThemeManifestChecksum(manifest: ThemeManifestV2): string {
  const canonical = JSON.stringify(manifest, Object.keys(manifest).sort());
  return crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
}

export function isThemeProtectedFallback(classification: ThemeClassification): boolean {
  return classification === 'protected_fallback';
}

export function validateThemeManifestV2(
  raw: unknown,
  options: {
    coreVersion?: string;
    extensionApiVersion?: string;
    existingIds?: ReadonlySet<string>;
  } = {},
): ThemeManifestValidationResult {
  const coreVersion = options.coreVersion ?? CORE_VERSION_INFO.coreVersion;
  const extensionApiVersion = options.extensionApiVersion ?? CORE_VERSION_INFO.extensionApiVersion;

  const parsed = themeManifestV2Schema.safeParse(raw);
  if (!parsed.success) {
    return {
      valid: false,
      errors: parsed.error.issues.map((i) => `${i.path.join('.') || 'theme'}: ${i.message}`),
      warnings: [],
      compatibleWithCore: false,
      compatibleWithExtensionApi: false,
    };
  }

  const manifest = parsed.data;
  const errors: string[] = [];
  const warnings: string[] = [];

  if (options.existingIds?.has(manifest.id)) {
    errors.push(`Duplicate theme identifier "${manifest.id}".`);
  }

  if (manifest.classification === 'protected_fallback' && manifest.uninstallable) {
    errors.push('Protected fallback theme must set uninstallable=false.');
  }

  if (manifest.classification === 'child' && !manifest.parentTheme) {
    errors.push('Child theme must declare a parentTheme.');
  }

  if (manifest.parentTheme && manifest.parentTheme.id === manifest.id) {
    errors.push(`Theme "${manifest.id}" cannot inherit from itself.`);
  }

  for (const field of manifest.settingsSchema) {
    if (field.type === 'select' && (!field.options || field.options.length === 0)) {
      errors.push(`Theme setting "${field.key}" of type "select" must declare options.`);
    }
  }

  const minRange = `>=${manifest.compatibility.minCoreVersion}`;
  const coreRange = manifest.compatibility.maxCoreVersion
    ? `${minRange} <=${manifest.compatibility.maxCoreVersion}`
    : minRange;
  const compatibleWithCore =
    isValidSemver(coreVersion) && satisfiesSemverRange(coreVersion, coreRange);
  if (!compatibleWithCore) {
    errors.push(
      `Theme "${manifest.id}" requires core version ${coreRange}, current core is ${coreVersion}.`,
    );
  }

  const apiMajor = manifest.compatibility.extensionApiVersion.split('.')[0];
  const coreApiMajor = extensionApiVersion.split('.')[0];
  const compatibleWithExtensionApi = apiMajor === coreApiMajor;
  if (!compatibleWithExtensionApi) {
    errors.push(
      `Theme "${manifest.id}" targets Extension API v${manifest.compatibility.extensionApiVersion}, incompatible with v${extensionApiVersion}.`,
    );
  }

  if (manifest.classification === 'external_package' && !manifest.integrity?.signatureAlgorithm) {
    warnings.push('External theme package manifest does not declare signature metadata.');
  }

  if (manifest.runtime.strategy === 'prebuilt_bundle' && manifest.runtime.requiresRebuild) {
    warnings.push('Theme declares prebuilt_bundle requiring frontend rebuild/restart before serving.');
  }

  return {
    valid: errors.length === 0,
    manifest,
    checksum: computeThemeManifestChecksum(manifest),
    errors,
    warnings,
    compatibleWithCore,
    compatibleWithExtensionApi,
  };
}
