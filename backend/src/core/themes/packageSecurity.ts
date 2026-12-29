import {
  parseSafeZipArchive,
  verifyPackageIntegrityAndSignature,
  type ParsedZipArchive,
} from '../modules/packageSecurity.js';
import { validateBrandingAssetBuffer } from '../../modules/settings/settings.pure.js';
import { validateThemeManifestV2 } from './manifest.js';
import { validateAndSanitizeCustomCss } from './tokens.js';
import type { ThemeManifestV2, ThemePackageValidationReport } from './types.js';

export interface ThemeSecurityPolicy {
  maxPackageBytes: number;
  maxUncompressedBytes: number;
  maxFileCount: number;
  maxCompressionRatio: number;
  requireSignature: boolean;
  trustedPublicKeys: ReadonlyMap<string, string>;
  existingThemeIds?: ReadonlySet<string>;
}

const DEFAULT_MAX_UNCOMPRESSED_BYTES = 40 * 1024 * 1024;
const DEFAULT_MAX_FILE_COUNT = 250;
const DEFAULT_MAX_COMPRESSION_RATIO = 40;

const ALLOWED_THEME_EXTENSIONS = new Set([
  '.json',
  '.css',
  '.svg',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.ico',
  '.woff2',
  '.md',
  '.txt',
]);

const FORBIDDEN_THEME_EXTENSIONS = new Set([
  '.js',
  '.mjs',
  '.cjs',
  '.ts',
  '.tsx',
  '.jsx',
  '.html',
  '.htm',
  '.xhtml',
  '.php',
  '.phtml',
  '.sh',
  '.exe',
  '.dll',
  '.py',
]);

function makeEmptyReport(compressedBytes: number, errorMessage: string): ThemePackageValidationReport {
  return {
    valid: false,
    fileCount: 0,
    compressedBytes,
    uncompressedBytes: 0,
    files: [],
    checksumsValid: false,
    trust: {
      trusted: false,
      status: 'unsigned_rejected',
      publisherId: null,
      keyId: null,
      reason: errorMessage,
    },
    compatibility: { compatible: false, errors: [errorMessage], warnings: [] },
    parentCheck: { satisfied: false, errors: [] },
    moduleCheck: { satisfied: false, missing: [], inactive: [], errors: [] },
    previewDataUrl: null,
    errors: [errorMessage],
    warnings: [],
  };
}

/**
 * Full security validation pipeline for uploaded theme ZIP archives.
 * Reuses Phase 18 safe ZIP parsing (ZIP Slip, symlink, ZIP bomb, CRC-32)
 * and SHA-256 + Ed25519 integrity/signature verification.
 * Additionally enforces theme-specific rules:
 * - Zero executable scripts (.js/.ts/.html/.php)
 * - Scoped CSS sanitization
 * - Safe image / SVG checks
 * - Manifest v2 compliance
 */
export function validateThemeZipPackage(
  zipBuffer: Buffer,
  policy: Partial<ThemeSecurityPolicy> & { trustedPublicKeys: ReadonlyMap<string, string> },
): {
  report: ThemePackageValidationReport;
  archive?: ParsedZipArchive;
  manifest?: ThemeManifestV2;
} {
  const effective: ThemeSecurityPolicy = {
    maxPackageBytes: policy.maxPackageBytes ?? 15 * 1024 * 1024,
    maxUncompressedBytes: policy.maxUncompressedBytes ?? DEFAULT_MAX_UNCOMPRESSED_BYTES,
    maxFileCount: policy.maxFileCount ?? DEFAULT_MAX_FILE_COUNT,
    maxCompressionRatio: policy.maxCompressionRatio ?? DEFAULT_MAX_COMPRESSION_RATIO,
    requireSignature: policy.requireSignature ?? true,
    trustedPublicKeys: policy.trustedPublicKeys,
    existingThemeIds: policy.existingThemeIds,
  };

  let archive: ParsedZipArchive;
  try {
    archive = parseSafeZipArchive(zipBuffer, effective);
  } catch (err) {
    return {
      report: makeEmptyReport(zipBuffer.length, err instanceof Error ? err.message : 'Invalid ZIP package.'),
    };
  }

  const byPath = new Map(archive.entries.map((e) => [e.path, e.content]));
  const manifestBuf = byPath.get('theme.json');
  if (!manifestBuf) {
    return {
      report: {
        ...makeEmptyReport(archive.totalCompressedBytes, 'Package root is missing required theme.json manifest.'),
        fileCount: archive.entries.length,
        uncompressedBytes: archive.totalUncompressedBytes,
        files: archive.entries.map((e) => e.path),
      },
      archive,
    };
  }

  let rawManifest: unknown;
  try {
    rawManifest = JSON.parse(manifestBuf.toString('utf8'));
  } catch {
    return {
      report: {
        ...makeEmptyReport(archive.totalCompressedBytes, 'theme.json is not valid JSON.'),
        fileCount: archive.entries.length,
        uncompressedBytes: archive.totalUncompressedBytes,
        files: archive.entries.map((e) => e.path),
      },
      archive,
    };
  }

  const manifestResult = validateThemeManifestV2(rawManifest, {
    existingIds: effective.existingThemeIds,
  });

  const errors = [...manifestResult.errors];
  const warnings = [...manifestResult.warnings];
  let previewDataUrl: string | null = null;

  // Enforce strict theme asset allowlist & inspect CSS / SVG files
  for (const entry of archive.entries) {
    const lower = entry.path.toLowerCase();
    const lastDot = lower.lastIndexOf('.');
    const ext = lastDot >= 0 ? lower.slice(lastDot) : '';

    if (FORBIDDEN_THEME_EXTENSIONS.has(ext)) {
      errors.push(`Executable or HTML file type blocked in theme package: "${entry.path}".`);
      continue;
    }
    if (!ALLOWED_THEME_EXTENSIONS.has(ext)) {
      errors.push(`Disallowed file extension "${ext || '(none)'}" in theme package: "${entry.path}".`);
      continue;
    }

    if (ext === '.css') {
      const cssCheck = validateAndSanitizeCustomCss(entry.content.toString('utf8'));
      if (!cssCheck.valid) {
        errors.push(`Unsafe CSS in "${entry.path}": ${cssCheck.errors.join(' ')}`);
      }
    }

    if (ext === '.svg' || ext === '.png' || ext === '.jpg' || ext === '.jpeg' || ext === '.webp' || ext === '.ico') {
      const declaredMime =
        ext === '.svg'
          ? 'image/svg+xml'
          : ext === '.png'
            ? 'image/png'
            : ext === '.webp'
              ? 'image/webp'
              : ext === '.ico'
                ? 'image/x-icon'
                : 'image/jpeg';
      const imgCheck = validateBrandingAssetBuffer(entry.content, declaredMime);
      if (!imgCheck.valid) {
        errors.push(`Unsafe or invalid image asset "${entry.path}": ${imgCheck.error}`);
      } else if (
        manifestResult.manifest?.previewImage &&
        entry.path === manifestResult.manifest.previewImage &&
        entry.content.length <= 512 * 1024 &&
        imgCheck.safeMime
      ) {
        previewDataUrl = `data:${imgCheck.safeMime};base64,${entry.content.toString('base64')}`;
      }
    }
  }

  const integrity = verifyPackageIntegrityAndSignature(archive.entries, effective);
  errors.push(...integrity.errors);
  warnings.push(...integrity.warnings);

  const trustSatisfied = effective.requireSignature ? integrity.trust.trusted : integrity.checksumsValid || !byPath.has('checksums.json');

  return {
    report: {
      valid: errors.length === 0 && manifestResult.valid && trustSatisfied,
      manifest: manifestResult.manifest,
      fileCount: archive.entries.length,
      compressedBytes: archive.totalCompressedBytes,
      uncompressedBytes: archive.totalUncompressedBytes,
      files: archive.entries.map((e) => e.path),
      checksumsValid: integrity.checksumsValid,
      trust: integrity.trust,
      compatibility: {
        compatible: manifestResult.compatibleWithCore && manifestResult.compatibleWithExtensionApi,
        errors: manifestResult.errors,
        warnings: manifestResult.warnings,
      },
      parentCheck: {
        satisfied: true,
        errors: [],
      },
      moduleCheck: {
        satisfied: true,
        missing: [],
        inactive: [],
        errors: [],
      },
      previewDataUrl,
      errors,
      warnings,
    },
    archive,
    manifest: manifestResult.manifest,
  };
}
