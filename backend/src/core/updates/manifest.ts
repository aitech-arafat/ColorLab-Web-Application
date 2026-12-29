import { z } from 'zod';
import { sha256Hex } from '../modules/packageSecurity.js';
import { isValidSemverRange } from '../modules/dependencies.js';
import { isValidSemver, isVersionCompatible } from '../versioning/version.js';
import type { ReleaseManifestV2, RepositoryIndexV2 } from './types.js';

const SLUG_RE = /^[a-z0-9][a-z0-9-_]{1,90}$/;
const SHA256_RE = /^[a-f0-9]{64}$/i;

const dependencySpecSchema = z.object({
  id: z.string().regex(SLUG_RE, 'Dependency id must be lowercase alphanumeric/dash/underscore.'),
  versionRange: z
    .string()
    .refine(isValidSemverRange, 'Dependency versionRange must be a valid SemVer range.'),
  targetType: z.enum(['core', 'module', 'theme']).optional(),
  optional: z.boolean().optional(),
});

const changelogSchema = z.object({
  version: z.string().refine(isValidSemver, 'Changelog version must be valid SemVer.'),
  releasedAt: z.string().min(4).max(64),
  severity: z.enum(['patch', 'minor', 'major', 'security', 'hotfix']).optional(),
  summary: z.string().min(1).max(600),
  summaryBn: z.string().max(600).optional(),
  changes: z.array(z.string().min(1).max(400)).max(200),
  breakingChanges: z.array(z.string().min(1).max(400)).max(100).optional(),
  securityFixes: z.array(z.string().min(1).max(400)).max(100).optional(),
  upgradeNotes: z.array(z.string().min(1).max(400)).max(100).optional(),
});

export const releaseManifestV2Schema = z.object({
  releaseManifestVersion: z.literal('2.0'),
  packageId: z.string().regex(SLUG_RE, 'packageId must be a valid slug.'),
  targetType: z.enum(['core', 'module', 'theme']),
  targetId: z.string().regex(SLUG_RE, 'targetId must be a valid slug.'),
  displayName: z.object({
    en: z.string().min(1).max(160),
    bn: z.string().min(1).max(200),
  }),
  version: z.string().refine(isValidSemver, 'version must be valid SemVer.'),
  minUpgradeFromVersion: z
    .string()
    .refine(isValidSemver, 'minUpgradeFromVersion must be valid SemVer.')
    .optional(),
  releaseChannel: z.enum(['stable', 'beta', 'alpha', 'prerelease', 'development']),
  severity: z.enum(['patch', 'minor', 'major', 'security', 'hotfix']).default('minor'),
  releasedAt: z.string().min(4).max(64),
  expiresAt: z.string().min(4).max(64).optional(),
  publisher: z.object({
    id: z.string().regex(SLUG_RE, 'publisher.id must be a valid slug.'),
    name: z.string().min(1).max(160),
    keyId: z.string().min(1).max(120),
    signatureAlgorithm: z.enum(['ed25519', 'none']),
  }),
  compatibility: z.object({
    minCoreVersion: z.string().refine(isValidSemver, 'minCoreVersion must be valid SemVer.'),
    maxCoreVersion: z
      .string()
      .refine(isValidSemver, 'maxCoreVersion must be valid SemVer.')
      .optional(),
    extensionApiVersion: z
      .string()
      .refine(isValidSemver, 'extensionApiVersion must be valid SemVer.'),
    minNodeVersion: z
      .string()
      .refine(isValidSemver, 'minNodeVersion must be valid SemVer.')
      .optional(),
    requiredSchemaVersion: z.string().max(32).optional(),
    targetSchemaVersion: z.string().max(32).optional(),
  }),
  dependencies: z
    .object({
      required: z.array(dependencySpecSchema).max(60).default([]),
      optional: z.array(dependencySpecSchema).max(60).default([]),
      conflicts: z.array(z.string().regex(SLUG_RE)).max(60).default([]),
    })
    .default({ required: [], optional: [], conflicts: [] }),
  migrations: z
    .object({
      hasMigrations: z.boolean().default(false),
      hasSeeders: z.boolean().default(false),
      migrationFiles: z.array(z.string().max(240)).max(100).default([]),
      seederFiles: z.array(z.string().max(240)).max(100).default([]),
      containsDestructiveDdl: z.boolean().default(false),
    })
    .default({
      hasMigrations: false,
      hasSeeders: false,
      migrationFiles: [],
      seederFiles: [],
      containsDestructiveDdl: false,
    }),
  execution: z.object({
    strategy: z.enum([
      'independent_package',
      'declarative_theme',
      'staged_core_release',
      'assisted_manual_cpanel',
    ]),
    requiresBackup: z.boolean().default(true),
    requiresMaintenanceMode: z.boolean().default(false),
    requiresRebuild: z.boolean().default(false),
    requiresRestart: z.boolean().default(false),
    rollbackSupported: z.boolean().default(true),
    preservesSettings: z.boolean().default(true),
    preservesUserData: z.boolean().default(true),
  }),
  artifact: z.object({
    filename: z
      .string()
      .min(1)
      .max(200)
      .refine(
        (v) => !v.includes('..') && !v.includes('/') && !v.includes('\\') && v.endsWith('.zip'),
        'artifact.filename must be a plain .zip filename.',
      ),
    downloadUrl: z.string().max(500).optional(),
    sizeBytes: z.number().int().positive().max(200 * 1024 * 1024),
    checksumSha256: z.string().regex(SHA256_RE, 'checksumSha256 must be a 64-char hex SHA-256.'),
  }),
  changelog: changelogSchema,
  parentTheme: z
    .object({
      id: z.string().regex(SLUG_RE),
      versionRange: z.string().refine(isValidSemverRange),
    })
    .optional(),
  cpanelManualSteps: z.array(z.string().min(1).max(400)).max(30).optional(),
});

export const repositoryIndexV2Schema = z.object({
  indexVersion: z.literal('2.0'),
  providerId: z.string().regex(SLUG_RE),
  generatedAt: z.string().min(4).max(64),
  expiresAt: z.string().min(4).max(64).optional(),
  publisherId: z.string().regex(SLUG_RE),
  keyId: z.string().min(1).max(120),
  releases: z.array(releaseManifestV2Schema).max(500),
});

export interface ReleaseManifestValidationResult {
  valid: boolean;
  manifest?: ReleaseManifestV2;
  compatibleWithCore: boolean;
  compatibleWithExtensionApi: boolean;
  compatibleWithNode: boolean;
  expired: boolean;
  errors: string[];
  warnings: string[];
}

export function validateReleaseManifestV2(
  raw: unknown,
  context: {
    currentCoreVersion: string;
    currentExtensionApiVersion: string;
    currentNodeVersion?: string;
    now?: Date;
  },
): ReleaseManifestValidationResult {
  const parsed = releaseManifestV2Schema.safeParse(raw);
  if (!parsed.success) {
    return {
      valid: false,
      compatibleWithCore: false,
      compatibleWithExtensionApi: false,
      compatibleWithNode: false,
      expired: false,
      errors: parsed.error.issues.map((i) => `${i.path.join('.') || 'manifest'}: ${i.message}`),
      warnings: [],
    };
  }

  const manifest = parsed.data;
  const errors: string[] = [];
  const warnings: string[] = [];

  if (manifest.changelog.version !== manifest.version) {
    errors.push(
      `changelog.version (${manifest.changelog.version}) must match release version (${manifest.version}).`,
    );
  }

  const now = context.now ?? new Date();
  let expired = false;
  if (manifest.expiresAt) {
    const expiresTime = Date.parse(manifest.expiresAt);
    if (Number.isNaN(expiresTime)) {
      errors.push('expiresAt must be a valid ISO-8601 timestamp.');
    } else if (expiresTime < now.getTime()) {
      expired = true;
      errors.push(`Release manifest expired at ${manifest.expiresAt}.`);
    }
  }

  // Core updates target the new core version; extensions must match current core unless updating core together.
  const compatibleWithCore =
    manifest.targetType === 'core'
      ? true
      : isVersionCompatible(
          context.currentCoreVersion,
          manifest.compatibility.minCoreVersion,
          manifest.compatibility.maxCoreVersion,
        );

  const expectedApiMajor = context.currentExtensionApiVersion.split('.')[0];
  const manifestApiMajor = manifest.compatibility.extensionApiVersion.split('.')[0];
  const compatibleWithExtensionApi =
    manifest.targetType === 'core'
      ? true
      : expectedApiMajor === manifestApiMajor &&
        isVersionCompatible(
          context.currentExtensionApiVersion,
          manifest.compatibility.extensionApiVersion,
        );

  let compatibleWithNode = true;
  if (manifest.compatibility.minNodeVersion && context.currentNodeVersion) {
    const cleanNode = context.currentNodeVersion.replace(/^v/i, '');
    compatibleWithNode = isVersionCompatible(cleanNode, manifest.compatibility.minNodeVersion);
  }

  if (!compatibleWithCore) {
    errors.push(
      `Release requires Core >= ${manifest.compatibility.minCoreVersion}${manifest.compatibility.maxCoreVersion ? ` and <= ${manifest.compatibility.maxCoreVersion}` : ''}, but running Core is ${context.currentCoreVersion}.`,
    );
  }
  if (!compatibleWithExtensionApi) {
    errors.push(
      `Release requires Extension API compatible with ${manifest.compatibility.extensionApiVersion}, but running API is ${context.currentExtensionApiVersion}.`,
    );
  }
  if (!compatibleWithNode) {
    errors.push(
      `Release requires Node.js >= ${manifest.compatibility.minNodeVersion}, but running Node.js is ${context.currentNodeVersion}.`,
    );
  }

  if (manifest.migrations.containsDestructiveDdl) {
    warnings.push(
      'Release declares potentially destructive schema changes. Verified full database backup is mandatory.',
    );
  }

  return {
    valid: errors.length === 0,
    manifest,
    compatibleWithCore,
    compatibleWithExtensionApi,
    compatibleWithNode,
    expired,
    errors,
    warnings,
  };
}

export function validateRepositoryIndexV2(
  raw: unknown,
  now = new Date(),
): { valid: boolean; index?: RepositoryIndexV2; expired: boolean; errors: string[] } {
  const parsed = repositoryIndexV2Schema.safeParse(raw);
  if (!parsed.success) {
    return {
      valid: false,
      expired: false,
      errors: parsed.error.issues.map((i) => `${i.path.join('.') || 'index'}: ${i.message}`),
    };
  }
  const index = parsed.data;
  if (index.expiresAt) {
    const expiresMs = Date.parse(index.expiresAt);
    if (Number.isNaN(expiresMs)) {
      return { valid: false, expired: false, errors: ['Repository index expiresAt is invalid.'] };
    }
    if (expiresMs < now.getTime()) {
      return {
        valid: false,
        expired: true,
        errors: [`Repository index expired at ${index.expiresAt} (replay protection).`],
      };
    }
  }
  return { valid: true, index, expired: false, errors: [] };
}

export function computeReleaseManifestChecksum(manifest: ReleaseManifestV2): string {
  const canonical = JSON.stringify(manifest);
  return sha256Hex(canonical);
}
