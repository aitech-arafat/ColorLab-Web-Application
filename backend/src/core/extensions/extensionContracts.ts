import { z } from 'zod';
import type {
  ModuleManifest,
  ThemeManifest,
  UpdatePackageManifest,
} from '../contracts/index.js';
import { CORE_VERSION_INFO, isVersionCompatible } from '../versioning/version.js';

const idRe = /^[a-z0-9][a-z0-9-_]{1,63}$/;
const semverRe = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const sha256Re = /^[a-f0-9]{64}$/i;

export const extensionCompatibilitySchema = z.object({
  minCoreVersion: z.string().regex(semverRe),
  maxCoreVersion: z.string().regex(semverRe).optional(),
  extensionApiVersion: z.string().regex(semverRe),
  minNodeVersion: z.string().regex(semverRe).optional(),
  schemaVersion: z.string().min(1).max(32).optional(),
});

export const moduleManifestSchema = z.object({
  id: z.string().regex(idRe),
  name: z.string().min(2).max(100),
  displayName: z.object({ en: z.string().min(1), bn: z.string().min(1) }),
  version: z.string().regex(semverRe),
  type: z.literal('module'),
  description: z.string().min(5).max(500),
  author: z.string().min(2).max(100),
  essential: z.boolean(),
  uninstallable: z.boolean(),
  dependencies: z.array(z.string().regex(idRe)),
  routePrefixes: z.array(z.string().min(1)),
  permissions: z.array(z.string().min(1)),
  settingsNamespace: z.string().regex(idRe).optional(),
  hooksProvided: z.array(z.string().min(1)).optional(),
  compatibility: extensionCompatibilitySchema,
});

export const themeManifestSchema = z.object({
  id: z.string().regex(idRe),
  name: z.string().min(2).max(100),
  displayName: z.object({ en: z.string().min(1), bn: z.string().min(1) }),
  version: z.string().regex(semverRe),
  type: z.literal('theme'),
  description: z.string().min(5).max(500),
  author: z.string().min(2).max(100),
  surface: z.literal('storefront'),
  bundled: z.boolean(),
  supportsLanguages: z.array(z.enum(['en', 'bn'])).min(1),
  supportsRtl: z.boolean(),
  assetsNamespace: z.string().regex(idRe),
  settingsNamespace: z.string().regex(idRe).optional(),
  layoutSlots: z.array(z.string().min(1)),
  compatibility: extensionCompatibilitySchema,
});

export const updatePackageManifestSchema = z.object({
  packageId: z.string().regex(idRe),
  targetType: z.enum(['core', 'module', 'theme']),
  targetId: z.string().regex(idRe),
  currentVersion: z.string().regex(semverRe),
  nextVersion: z.string().regex(semverRe),
  releaseChannel: z.enum(['prerelease', 'alpha', 'beta', 'rc', 'stable']),
  minCoreVersion: z.string().regex(semverRe),
  requiresMigration: z.boolean(),
  checksumSha256: z.string().regex(sha256Re),
  signatureAlgorithm: z.enum(['ed25519', 'none']),
  releaseNotesSummary: z.string().min(1).max(1000),
  rollbackSupported: z.boolean(),
});

export interface ManifestValidationResult<T> {
  valid: boolean;
  manifest?: T;
  errors: string[];
  compatibleWithCore: boolean;
}

export function validateModuleManifest(
  input: unknown,
  coreVersion = CORE_VERSION_INFO.coreVersion,
): ManifestValidationResult<ModuleManifest> {
  const parsed = moduleManifestSchema.safeParse(input);
  if (!parsed.success) {
    return {
      valid: false,
      compatibleWithCore: false,
      errors: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
    };
  }
  const manifest = parsed.data;
  const errors: string[] = [];
  if (manifest.essential && manifest.uninstallable) {
    errors.push('Essential core modules must not be marked uninstallable.');
  }
  const compatibleWithCore = isVersionCompatible(
    coreVersion,
    manifest.compatibility.minCoreVersion,
    manifest.compatibility.maxCoreVersion,
  );
  if (!compatibleWithCore) {
    errors.push(
      `Module "${manifest.id}" requires core version >= ${manifest.compatibility.minCoreVersion}${manifest.compatibility.maxCoreVersion ? ` and <= ${manifest.compatibility.maxCoreVersion}` : ''}.`,
    );
  }
  return {
    valid: errors.length === 0,
    manifest,
    errors,
    compatibleWithCore,
  };
}

export function validateThemeManifest(
  input: unknown,
  coreVersion = CORE_VERSION_INFO.coreVersion,
): ManifestValidationResult<ThemeManifest> {
  const parsed = themeManifestSchema.safeParse(input);
  if (!parsed.success) {
    return {
      valid: false,
      compatibleWithCore: false,
      errors: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
    };
  }
  const manifest = parsed.data;
  const compatibleWithCore = isVersionCompatible(
    coreVersion,
    manifest.compatibility.minCoreVersion,
    manifest.compatibility.maxCoreVersion,
  );
  const errors = compatibleWithCore
    ? []
    : [`Theme "${manifest.id}" is incompatible with core version ${coreVersion}.`];
  return {
    valid: errors.length === 0,
    manifest,
    errors,
    compatibleWithCore,
  };
}

export function validateUpdatePackageManifest(
  input: unknown,
  coreVersion = CORE_VERSION_INFO.coreVersion,
): ManifestValidationResult<UpdatePackageManifest> {
  const parsed = updatePackageManifestSchema.safeParse(input);
  if (!parsed.success) {
    return {
      valid: false,
      compatibleWithCore: false,
      errors: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
    };
  }
  const manifest = parsed.data;
  const compatibleWithCore = isVersionCompatible(coreVersion, manifest.minCoreVersion);
  const errors = compatibleWithCore
    ? []
    : [`Update package "${manifest.packageId}" requires core >= ${manifest.minCoreVersion}.`];
  return {
    valid: errors.length === 0,
    manifest,
    errors,
    compatibleWithCore,
  };
}
