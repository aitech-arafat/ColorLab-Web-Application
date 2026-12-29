import crypto from 'node:crypto';
import {
  parseSafeZipArchive,
  sha256Hex,
  type ParsedZipArchive,
} from '../modules/packageSecurity.js';
import { validateReleaseManifestV2 } from './manifest.js';
import { evaluateVersionTransition } from './semver.js';
import type {
  ReleaseManifestV2,
  TrustedPublisherRecord,
  UpdateTargetType,
} from './types.js';

export interface UpdatePackageSecurityPolicy {
  maxPackageBytes: number;
  maxUncompressedBytes: number;
  maxFileCount: number;
  maxCompressionRatio: number;
  requireSignature: boolean;
  allowDevUnsigned: boolean;
  isProduction: boolean;
  currentCoreVersion: string;
  currentExtensionApiVersion: string;
  currentNodeVersion?: string;
  expectedTargetType?: UpdateTargetType;
  expectedTargetId?: string;
  installedVersion?: string | null;
  installedChecksum?: string | null;
  trustedPublishers: ReadonlyArray<TrustedPublisherRecord>;
  now?: Date;
}

export interface UpdatePackageTrustResult {
  trusted: boolean;
  status:
    | 'trusted_signed'
    | 'dev_unsigned_allowed'
    | 'unsigned_rejected'
    | 'unknown_key'
    | 'key_revoked'
    | 'key_expired'
    | 'publisher_scope_mismatch'
    | 'invalid_signature'
    | 'checksum_mismatch';
  publisherId: string | null;
  keyId: string | null;
  reason: string;
}

export interface UpdatePackageValidationReport {
  valid: boolean;
  manifest?: ReleaseManifestV2;
  packageChecksumSha256: string;
  fileCount: number;
  compressedBytes: number;
  uncompressedBytes: number;
  files: string[];
  hasPayload: boolean;
  hasMigrations: boolean;
  hasSeeders: boolean;
  checksumsValid: boolean;
  trust: UpdatePackageTrustResult;
  errors: string[];
  warnings: string[];
}

const FORBIDDEN_UPDATE_PATHS = [
  '.env',
  '.env.local',
  '.env.production',
  '.env.development',
  '.env.example',
  'storage/private/',
  'storage/media/',
  'uploads/',
  '.git/',
  'node_modules/',
];

const CORE_PROTECTED_PREFIXES = ['backend/', 'frontend/', 'deployment/', 'server.ts', 'server.js', 'package.json'];

function verifyEntryPathPolicy(
  entryPath: string,
  targetType: UpdateTargetType,
): string | null {
  const lower = entryPath.toLowerCase();
  for (const forbidden of FORBIDDEN_UPDATE_PATHS) {
    if (lower === forbidden || lower.startsWith(forbidden) || lower.includes(`/${forbidden}`)) {
      return `Update package attempts to touch protected path "${entryPath}".`;
    }
  }
  // Module and theme updates may NEVER ship files attempting to overwrite core code paths.
  if (targetType !== 'core') {
    for (const prefix of CORE_PROTECTED_PREFIXES) {
      if (lower === prefix || lower.startsWith(prefix)) {
        return `Extension update (${targetType}) cannot modify core path "${entryPath}".`;
      }
    }
  }
  return null;
}

/**
 * Verifies Ed25519 signature against trusted publisher registry with:
 * - Target-type scoping (`core`, `module`, `theme`)
 * - Target-ID scoping (specific ID or `*` / empty)
 * - Key rotation / revocation (`active` vs `rotated` vs `revoked`)
 * - Expiry window checks (`validFrom` / `validUntil`)
 */
export function verifyPublisherSignatureForUpdate(params: {
  entries: ReadonlyArray<{ path: string; content: Buffer }>;
  manifest: ReleaseManifestV2;
  trustedPublishers: ReadonlyArray<TrustedPublisherRecord>;
  requireSignature: boolean;
  allowDevUnsigned: boolean;
  isProduction: boolean;
  now?: Date;
}): { checksumsValid: boolean; trust: UpdatePackageTrustResult; errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const now = params.now ?? new Date();
  const byPath = new Map(params.entries.map((e) => [e.path, e.content]));

  const checksumsBuf = byPath.get('checksums.json');
  const signatureBuf = byPath.get('signature.json');

  let checksumsValid = false;
  if (!checksumsBuf) {
    errors.push('Update package is missing required checksums.json.');
  } else {
    try {
      const checksums = JSON.parse(checksumsBuf.toString('utf8')) as Record<string, string>;
      let ok = true;
      for (const entry of params.entries) {
        if (entry.path === 'checksums.json' || entry.path === 'signature.json') continue;
        const expected = checksums[entry.path];
        if (!expected || typeof expected !== 'string') {
          errors.push(`checksums.json is missing entry for "${entry.path}".`);
          ok = false;
          continue;
        }
        const actual = sha256Hex(entry.content);
        if (actual.toLowerCase() !== expected.toLowerCase()) {
          errors.push(`Checksum mismatch for file "${entry.path}".`);
          ok = false;
        }
      }
      checksumsValid = ok;
    } catch {
      errors.push('checksums.json is malformed JSON.');
    }
  }

  if (!checksumsValid) {
    return {
      checksumsValid: false,
      trust: {
        trusted: false,
        status: 'checksum_mismatch',
        publisherId: params.manifest.publisher.id,
        keyId: params.manifest.publisher.keyId,
        reason: 'Package checksum verification failed.',
      },
      errors,
      warnings,
    };
  }

  const effectiveRequireSig = params.isProduction ? true : params.requireSignature;

  if (!signatureBuf) {
    if (!effectiveRequireSig && params.allowDevUnsigned && !params.isProduction) {
      warnings.push(
        'Unsigned update package accepted ONLY because NODE_ENV is non-production and UPDATE_ALLOW_DEV_UNSIGNED is enabled.',
      );
      return {
        checksumsValid: true,
        trust: {
          trusted: true,
          status: 'dev_unsigned_allowed',
          publisherId: params.manifest.publisher.id,
          keyId: params.manifest.publisher.keyId,
          reason: 'Development unsigned package override active (blocked in production).',
        },
        errors,
        warnings,
      };
    }
    const reason = params.isProduction
      ? 'Signed package required: unsigned updates are strictly forbidden in production.'
      : 'Update package is missing required Ed25519 signature.json.';
    errors.push(reason);
    return {
      checksumsValid: true,
      trust: {
        trusted: false,
        status: 'unsigned_rejected',
        publisherId: params.manifest.publisher.id,
        keyId: params.manifest.publisher.keyId,
        reason,
      },
      errors,
      warnings,
    };
  }

  let sigMeta: { algorithm?: string; keyId?: string; publisherId?: string; signature?: string };
  try {
    sigMeta = JSON.parse(signatureBuf.toString('utf8')) as typeof sigMeta;
  } catch {
    errors.push('signature.json is malformed JSON.');
    return {
      checksumsValid: true,
      trust: {
        trusted: false,
        status: 'invalid_signature',
        publisherId: params.manifest.publisher.id,
        keyId: params.manifest.publisher.keyId,
        reason: 'Malformed signature metadata.',
      },
      errors,
      warnings,
    };
  }

  if (
    sigMeta.algorithm !== 'ed25519' ||
    !sigMeta.keyId ||
    !sigMeta.publisherId ||
    !sigMeta.signature
  ) {
    errors.push('signature.json must declare algorithm="ed25519", publisherId, keyId, and signature.');
    return {
      checksumsValid: true,
      trust: {
        trusted: false,
        status: 'invalid_signature',
        publisherId: sigMeta.publisherId ?? null,
        keyId: sigMeta.keyId ?? null,
        reason: 'Incomplete Ed25519 signature metadata.',
      },
      errors,
      warnings,
    };
  }

  if (
    sigMeta.publisherId !== params.manifest.publisher.id ||
    sigMeta.keyId !== params.manifest.publisher.keyId
  ) {
    errors.push('signature.json publisherId/keyId do not match release.json publisher metadata.');
    return {
      checksumsValid: true,
      trust: {
        trusted: false,
        status: 'publisher_scope_mismatch',
        publisherId: sigMeta.publisherId,
        keyId: sigMeta.keyId,
        reason: 'Signature metadata does not match release manifest publisher.',
      },
      errors,
      warnings,
    };
  }

  const publisherKey = params.trustedPublishers.find(
    (p) => p.publisherId === sigMeta.publisherId && p.keyId === sigMeta.keyId,
  );

  if (!publisherKey) {
    errors.push(
      `Untrusted publisher key "${sigMeta.publisherId}:${sigMeta.keyId}". Add the publisher public key to Trusted Publishers before applying.`,
    );
    return {
      checksumsValid: true,
      trust: {
        trusted: false,
        status: 'unknown_key',
        publisherId: sigMeta.publisherId,
        keyId: sigMeta.keyId,
        reason: 'Signing key is not present in the trusted publisher store.',
      },
      errors,
      warnings,
    };
  }

  if (publisherKey.status === 'revoked' || publisherKey.revokedAt) {
    errors.push(`Publisher key "${publisherKey.publisherId}:${publisherKey.keyId}" has been revoked.`);
    return {
      checksumsValid: true,
      trust: {
        trusted: false,
        status: 'key_revoked',
        publisherId: publisherKey.publisherId,
        keyId: publisherKey.keyId,
        reason: 'Signing key is revoked and rejected.',
      },
      errors,
      warnings,
    };
  }

  const validFromMs = Date.parse(publisherKey.validFrom);
  if (!Number.isNaN(validFromMs) && now.getTime() < validFromMs) {
    errors.push(`Publisher key "${publisherKey.keyId}" is not yet valid.`);
    return {
      checksumsValid: true,
      trust: {
        trusted: false,
        status: 'key_expired',
        publisherId: publisherKey.publisherId,
        keyId: publisherKey.keyId,
        reason: 'Signing key validity window has not started.',
      },
      errors,
      warnings,
    };
  }

  if (publisherKey.validUntil) {
    const validUntilMs = Date.parse(publisherKey.validUntil);
    if (!Number.isNaN(validUntilMs) && now.getTime() > validUntilMs) {
      errors.push(`Publisher key "${publisherKey.keyId}" expired at ${publisherKey.validUntil}.`);
      return {
        checksumsValid: true,
        trust: {
          trusted: false,
          status: 'key_expired',
          publisherId: publisherKey.publisherId,
          keyId: publisherKey.keyId,
          reason: 'Signing key has expired.',
        },
        errors,
        warnings,
      };
    }
  }

  if (publisherKey.status === 'rotated') {
    warnings.push(
      `Key "${publisherKey.keyId}" is marked rotated; verify that a newer release signed with the successor key is available.`,
    );
  }

  // Enforce target-type and target-id scoping
  if (!publisherKey.allowedTargetTypes.includes(params.manifest.targetType)) {
    errors.push(
      `Publisher "${publisherKey.publisherId}" is not authorized to sign "${params.manifest.targetType}" updates.`,
    );
    return {
      checksumsValid: true,
      trust: {
        trusted: false,
        status: 'publisher_scope_mismatch',
        publisherId: publisherKey.publisherId,
        keyId: publisherKey.keyId,
        reason: `Publisher is not scoped for targetType="${params.manifest.targetType}".`,
      },
      errors,
      warnings,
    };
  }

  const allowedIds = publisherKey.allowedTargetIds;
  if (
    allowedIds.length > 0 &&
    !allowedIds.includes('*') &&
    !allowedIds.includes(params.manifest.targetId)
  ) {
    errors.push(
      `Publisher "${publisherKey.publisherId}" is not authorized to sign updates for "${params.manifest.targetId}".`,
    );
    return {
      checksumsValid: true,
      trust: {
        trusted: false,
        status: 'publisher_scope_mismatch',
        publisherId: publisherKey.publisherId,
        keyId: publisherKey.keyId,
        reason: `Publisher is not scoped for targetId="${params.manifest.targetId}".`,
      },
      errors,
      warnings,
    };
  }

  try {
    const signatureBytes = Buffer.from(sigMeta.signature, 'base64');
    const verified = crypto.verify(null, checksumsBuf!, publisherKey.publicKeyPem, signatureBytes);
    if (!verified) {
      errors.push('Ed25519 signature verification failed (package may be tampered).');
      return {
        checksumsValid: true,
        trust: {
          trusted: false,
          status: 'invalid_signature',
          publisherId: publisherKey.publisherId,
          keyId: publisherKey.keyId,
          reason: 'Cryptographic Ed25519 verification failed.',
        },
        errors,
        warnings,
      };
    }
  } catch {
    errors.push('Ed25519 signature verification threw an error (invalid key or signature bytes).');
    return {
      checksumsValid: true,
      trust: {
        trusted: false,
        status: 'invalid_signature',
        publisherId: publisherKey.publisherId,
        keyId: publisherKey.keyId,
        reason: 'Signature verification error.',
      },
      errors,
      warnings,
    };
  }

  return {
    checksumsValid: true,
    trust: {
      trusted: true,
      status: 'trusted_signed',
      publisherId: publisherKey.publisherId,
      keyId: publisherKey.keyId,
      reason: `Verified Ed25519 signature from trusted publisher "${publisherKey.displayName}".`,
    },
    errors,
    warnings,
  };
}

/**
 * Validates a raw update ZIP buffer using the hardened Phase 18 ZIP parser
 * plus Phase 20 Release Manifest v2, path confinement, version downgrade/conflict
 * guards, and target-scoped trusted publisher Ed25519 verification.
 */
export function validateUpdateZipPackage(
  zipBuffer: Buffer,
  policy: UpdatePackageSecurityPolicy,
): { report: UpdatePackageValidationReport; archive?: ParsedZipArchive; manifest?: ReleaseManifestV2 } {
  const packageChecksumSha256 = sha256Hex(zipBuffer);

  let archive: ParsedZipArchive;
  try {
    archive = parseSafeZipArchive(zipBuffer, {
      maxPackageBytes: policy.maxPackageBytes,
      maxUncompressedBytes: policy.maxUncompressedBytes,
      maxFileCount: policy.maxFileCount,
      maxCompressionRatio: policy.maxCompressionRatio,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Invalid ZIP package.';
    return {
      report: {
        valid: false,
        packageChecksumSha256,
        fileCount: 0,
        compressedBytes: zipBuffer.length,
        uncompressedBytes: 0,
        files: [],
        hasPayload: false,
        hasMigrations: false,
        hasSeeders: false,
        checksumsValid: false,
        trust: {
          trusted: false,
          status: 'checksum_mismatch',
          publisherId: null,
          keyId: null,
          reason: msg,
        },
        errors: [msg],
        warnings: [],
      },
    };
  }

  const byPath = new Map(archive.entries.map((e) => [e.path, e.content]));
  const files = archive.entries.map((e) => e.path);
  const hasPayload = files.some((p) => p.startsWith('payload/'));
  const hasMigrations = files.some((p) => p.startsWith('migrations/'));
  const hasSeeders = files.some((p) => p.startsWith('seeders/'));

  const releaseBuf = byPath.get('release.json');
  if (!releaseBuf) {
    const msg = 'Update package is missing required release.json.';
    return {
      archive,
      report: {
        valid: false,
        packageChecksumSha256,
        fileCount: archive.entries.length,
        compressedBytes: archive.totalCompressedBytes,
        uncompressedBytes: archive.totalUncompressedBytes,
        files,
        hasPayload,
        hasMigrations,
        hasSeeders,
        checksumsValid: false,
        trust: {
          trusted: false,
          status: 'unsigned_rejected',
          publisherId: null,
          keyId: null,
          reason: msg,
        },
        errors: [msg],
        warnings: [],
      },
    };
  }

  let rawManifest: unknown;
  try {
    rawManifest = JSON.parse(releaseBuf.toString('utf8'));
  } catch {
    const msg = 'release.json is not valid JSON.';
    return {
      archive,
      report: {
        valid: false,
        packageChecksumSha256,
        fileCount: archive.entries.length,
        compressedBytes: archive.totalCompressedBytes,
        uncompressedBytes: archive.totalUncompressedBytes,
        files,
        hasPayload,
        hasMigrations,
        hasSeeders,
        checksumsValid: false,
        trust: {
          trusted: false,
          status: 'unsigned_rejected',
          publisherId: null,
          keyId: null,
          reason: msg,
        },
        errors: [msg],
        warnings: [],
      },
    };
  }

  const manifestCheck = validateReleaseManifestV2(rawManifest, {
    currentCoreVersion: policy.currentCoreVersion,
    currentExtensionApiVersion: policy.currentExtensionApiVersion,
    currentNodeVersion: policy.currentNodeVersion,
    now: policy.now,
  });

  if (!manifestCheck.valid || !manifestCheck.manifest) {
    return {
      archive,
      report: {
        valid: false,
        packageChecksumSha256,
        fileCount: archive.entries.length,
        compressedBytes: archive.totalCompressedBytes,
        uncompressedBytes: archive.totalUncompressedBytes,
        files,
        hasPayload,
        hasMigrations,
        hasSeeders,
        checksumsValid: false,
        trust: {
          trusted: false,
          status: 'unsigned_rejected',
          publisherId: null,
          keyId: null,
          reason: manifestCheck.errors.join(' '),
        },
        errors: manifestCheck.errors,
        warnings: manifestCheck.warnings,
      },
    };
  }

  const manifest = manifestCheck.manifest;
  const errors: string[] = [...manifestCheck.errors];
  const warnings: string[] = [...manifestCheck.warnings];

  if (!hasPayload) {
    errors.push('Update package must contain a payload/ directory with deliverable files.');
  }

  for (const entryPath of files) {
    const pathErr = verifyEntryPathPolicy(entryPath, manifest.targetType);
    if (pathErr) errors.push(pathErr);
  }

  if (policy.expectedTargetType && manifest.targetType !== policy.expectedTargetType) {
    errors.push(
      `Expected a "${policy.expectedTargetType}" update package, received "${manifest.targetType}".`,
    );
  }
  if (policy.expectedTargetId && manifest.targetId !== policy.expectedTargetId) {
    errors.push(
      `Expected update for "${policy.expectedTargetId}", received "${manifest.targetId}".`,
    );
  }

  if (policy.installedVersion) {
    const verCheck = evaluateVersionTransition({
      currentVersion: policy.installedVersion,
      candidateVersion: manifest.version,
      currentChecksum: policy.installedChecksum,
      candidateChecksum: packageChecksumSha256,
      allowSameVersionReinstall: false,
    });
    if (!verCheck.allowed && verCheck.reason) {
      errors.push(verCheck.reason);
    }
  }

  const trustResult = verifyPublisherSignatureForUpdate({
    entries: archive.entries,
    manifest,
    trustedPublishers: policy.trustedPublishers,
    requireSignature: policy.requireSignature,
    allowDevUnsigned: policy.allowDevUnsigned,
    isProduction: policy.isProduction,
    now: policy.now,
  });

  errors.push(...trustResult.errors);
  warnings.push(...trustResult.warnings);

  return {
    archive,
    manifest,
    report: {
      valid: errors.length === 0 && trustResult.trust.trusted && trustResult.checksumsValid,
      manifest,
      packageChecksumSha256,
      fileCount: archive.entries.length,
      compressedBytes: archive.totalCompressedBytes,
      uncompressedBytes: archive.totalUncompressedBytes,
      files,
      hasPayload,
      hasMigrations,
      hasSeeders,
      checksumsValid: trustResult.checksumsValid,
      trust: trustResult.trust,
      errors,
      warnings,
    },
  };
}
