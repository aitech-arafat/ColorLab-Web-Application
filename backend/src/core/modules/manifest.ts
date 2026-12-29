import crypto from 'node:crypto';
import { z } from 'zod';
import { CORE_VERSION_INFO, isValidSemver } from '../versioning/version.js';
import { satisfiesSemverRange, isValidSemverRange } from './dependencies.js';
import type { ModuleClassification, ModuleManifestV2 } from './types.js';

const MODULE_ID_RE = /^[a-z][a-z0-9_]{1,62}$/;
const MODULE_SLUG_RE = /^[a-z0-9][a-z0-9-]{1,62}$/;
const SEMVER_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const SHA256_RE = /^[a-f0-9]{64}$/i;
const PERM_RE = /^[a-z][a-z0-9_]*\.[a-z0-9_]+$/;

function isSafeRelativeModulePath(value: string): boolean {
  if (!value || value.length > 240) return false;
  if (value.startsWith('/') || value.startsWith('\\') || /^[a-zA-Z]:/.test(value)) return false;
  if (value.includes('..') || value.includes('\\') || value.includes('\0')) return false;
  return true;
}

const localizationSchema = z.object({
  en: z.string().min(1).max(160),
  bn: z.string().min(1).max(160),
});

const safePathSchema = z.string().refine(isSafeRelativeModulePath, {
  message: 'Path must be a safe relative module path without traversal or absolute prefixes.',
});

const dependencySpecSchema = z.object({
  id: z.string().regex(MODULE_ID_RE),
  versionRange: z.string().min(1).max(64).refine(isValidSemverRange, {
    message: 'Invalid semantic version range.',
  }),
  optional: z.boolean().optional(),
  reason: localizationSchema.optional(),
});

const settingOptionSchema = z.object({
  value: z.string().min(1).max(100),
  label: localizationSchema,
});

const settingFieldSchema = z.object({
  key: z.string().regex(/^[a-z][a-z0-9_]{1,63}$/),
  type: z.enum(['boolean', 'number', 'string', 'text', 'select', 'json', 'secret']),
  label: localizationSchema,
  description: localizationSchema.optional(),
  required: z.boolean().optional(),
  defaultValue: z.unknown().optional(),
  min: z.number().optional(),
  max: z.number().optional(),
  maxLength: z.number().int().positive().max(10000).optional(),
  pattern: z.string().max(240).optional(),
  options: z.array(settingOptionSchema).optional(),
  sensitive: z.boolean().optional(),
});

const navigationDeclSchema = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9-_]{1,63}$/),
  groupId: z.string().min(2).max(48),
  sectionKey: z.string().min(2).max(48),
  relativePath: z.string().min(1).max(160).refine((v) => v.startsWith('/') && !v.includes('..'), {
    message: 'Navigation relativePath must start with "/" and contain no "..".',
  }),
  iconKey: z.string().min(2).max(48),
  label: localizationSchema,
  order: z.number().int().min(0).max(10000),
  requiredAnyPermissions: z.array(z.string().regex(PERM_RE)),
});

export const moduleManifestV2Schema = z.object({
  manifestVersion: z.literal('2.0'),
  id: z.string().regex(MODULE_ID_RE),
  slug: z.string().regex(MODULE_SLUG_RE),
  name: z.string().min(2).max(120),
  displayName: localizationSchema,
  description: z.string().min(5).max(500),
  descriptionBn: z.string().max(500).optional(),
  author: z.string().min(2).max(120),
  version: z.string().regex(SEMVER_RE),
  classification: z.enum([
    'protected_core',
    'required_business',
    'optional_business',
    'external_extension',
  ]),
  iconKey: z.string().max(48).optional(),
  essential: z.boolean(),
  uninstallable: z.boolean(),
  compatibility: z.object({
    extensionApiVersion: z.string().regex(SEMVER_RE),
    minCoreVersion: z.string().regex(SEMVER_RE),
    maxCoreVersion: z.string().regex(SEMVER_RE).optional(),
    minNodeVersion: z.string().regex(SEMVER_RE).optional(),
    schemaVersion: z.string().min(1).max(32).optional(),
  }),
  dependencies: z.object({
    required: z.array(dependencySpecSchema),
    optional: z.array(dependencySpecSchema),
    conflicts: z.array(z.string().regex(MODULE_ID_RE)),
  }),
  capabilities: z.array(z.string().min(2).max(64)),
  permissions: z.array(
    z.object({
      key: z.string().regex(PERM_RE),
      name: localizationSchema,
      description: z.string().max(300).optional(),
    }),
  ),
  routePrefixes: z.array(z.string().min(1).max(160)),
  entryPoints: z.object({
    backend: safePathSchema.optional(),
    frontend: safePathSchema.optional(),
  }),
  navigation: z.array(navigationDeclSchema),
  settingsSchema: z.array(settingFieldSchema),
  settingsNamespace: z.string().regex(/^[a-z][a-z0-9_]{1,63}$/).optional(),
  migrations: z.array(
    z.object({
      version: z.string().regex(/^[a-z0-9_]{2,32}$/i),
      file: safePathSchema,
      description: z.string().max(240).optional(),
    }),
  ),
  seeders: z.array(
    z.object({
      version: z.string().regex(/^[a-z0-9_]{2,32}$/i),
      file: safePathSchema,
      category: z.enum(['required_system', 'optional_business', 'demo_dev']),
      dependsOn: z.array(z.string().min(1).max(32)).optional(),
      description: z.string().max(240).optional(),
    }),
  ),
  locales: z.object({
    en: safePathSchema.optional(),
    bn: safePathSchema.optional(),
  }),
  assets: z.array(safePathSchema),
  hooksProvided: z.array(z.string().min(2).max(80)),
  lifecycle: z.object({
    requiresRestartOnInstall: z.boolean().optional(),
    requiresRestartOnUpdate: z.boolean().optional(),
    supportsHotToggle: z.boolean().optional(),
  }),
  integrity: z
    .object({
      checksumSha256: z.string().regex(SHA256_RE).optional(),
      signatureAlgorithm: z.enum(['ed25519', 'none']).optional(),
      publisherId: z.string().min(2).max(80).optional(),
      keyId: z.string().min(2).max(80).optional(),
    })
    .optional(),
  update: z.object({
    providerId: z.string().min(2).max(64),
    channel: z.enum(['prerelease', 'alpha', 'beta', 'rc', 'stable']),
    endpointKey: z.string().max(64).optional(),
    rollbackSupported: z.boolean(),
    requiresBackup: z.boolean(),
  }),
  dataRetentionPolicy: z.enum(['retain_all', 'retain_business_records', 'config_only']),
  changelogSummary: z.string().max(1000).optional(),
});

export interface ManifestV2ValidationResult {
  valid: boolean;
  manifest?: ModuleManifestV2;
  checksum?: string;
  errors: string[];
  warnings: string[];
  compatibleWithCore: boolean;
  compatibleWithExtensionApi: boolean;
}

export function computeManifestChecksum(manifest: ModuleManifestV2): string {
  const canonical = JSON.stringify(manifest, Object.keys(manifest).sort());
  return crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
}

export function isClassificationProtected(classification: ModuleClassification): boolean {
  return classification === 'protected_core';
}

export function isClassificationUninstallable(
  manifest: Pick<ModuleManifestV2, 'classification' | 'essential' | 'uninstallable'>,
): boolean {
  if (manifest.classification === 'protected_core') return false;
  if (manifest.classification === 'required_business') return false;
  if (manifest.essential) return false;
  return manifest.uninstallable;
}

export function validateModuleManifestV2(
  raw: unknown,
  options: {
    coreVersion?: string;
    extensionApiVersion?: string;
    existingIds?: ReadonlySet<string>;
  } = {},
): ManifestV2ValidationResult {
  const coreVersion = options.coreVersion ?? CORE_VERSION_INFO.coreVersion;
  const extensionApiVersion = options.extensionApiVersion ?? CORE_VERSION_INFO.extensionApiVersion;

  const parsed = moduleManifestV2Schema.safeParse(raw);
  if (!parsed.success) {
    return {
      valid: false,
      errors: parsed.error.issues.map((i) => `${i.path.join('.') || 'manifest'}: ${i.message}`),
      warnings: [],
      compatibleWithCore: false,
      compatibleWithExtensionApi: false,
    };
  }

  const manifest = parsed.data;
  const errors: string[] = [];
  const warnings: string[] = [];

  if (options.existingIds?.has(manifest.id)) {
    errors.push(`Duplicate module identifier "${manifest.id}".`);
  }

  if (manifest.classification === 'protected_core' && (!manifest.essential || manifest.uninstallable)) {
    errors.push('Protected core modules must set essential=true and uninstallable=false.');
  }

  if (manifest.classification === 'required_business' && manifest.uninstallable) {
    errors.push('Required business modules cannot be marked uninstallable.');
  }

  if (manifest.dependencies.required.some((d) => d.id === manifest.id)) {
    errors.push(`Module "${manifest.id}" cannot depend on itself.`);
  }

  if (manifest.dependencies.conflicts.includes(manifest.id)) {
    errors.push(`Module "${manifest.id}" cannot conflict with itself.`);
  }

  for (const field of manifest.settingsSchema) {
    if (field.type === 'select' && (!field.options || field.options.length === 0)) {
      errors.push(`Setting "${field.key}" of type "select" must declare options.`);
    }
    if (field.type === 'secret' && field.defaultValue !== undefined && field.defaultValue !== '') {
      errors.push(`Secret setting "${field.key}" must not embed a hardcoded default value.`);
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
      `Module "${manifest.id}" requires core version ${coreRange}, current core is ${coreVersion}.`,
    );
  }

  // Extension API major compatibility
  const apiMajor = manifest.compatibility.extensionApiVersion.split('.')[0];
  const coreApiMajor = extensionApiVersion.split('.')[0];
  const compatibleWithExtensionApi = apiMajor === coreApiMajor;
  if (!compatibleWithExtensionApi) {
    errors.push(
      `Module "${manifest.id}" targets Extension API v${manifest.compatibility.extensionApiVersion}, incompatible with v${extensionApiVersion}.`,
    );
  }

  if (manifest.classification === 'external_extension' && !manifest.integrity?.signatureAlgorithm) {
    warnings.push('External extension manifest does not declare signature metadata.');
  }

  return {
    valid: errors.length === 0,
    manifest,
    checksum: computeManifestChecksum(manifest),
    errors,
    warnings,
    compatibleWithCore,
    compatibleWithExtensionApi,
  };
}
