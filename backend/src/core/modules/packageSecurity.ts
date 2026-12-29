import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { validateModuleManifestV2 } from './manifest.js';
import type {
  ModuleManifestV2,
  ModulePackageTrustResult,
  ModulePackageValidationReport,
} from './types.js';

export interface ModuleZipEntry {
  path: string;
  compressedBytes: number;
  uncompressedBytes: number;
  content: Buffer;
}

export interface ParsedZipArchive {
  entries: ModuleZipEntry[];
  totalCompressedBytes: number;
  totalUncompressedBytes: number;
}

export interface ModuleSecurityPolicy {
  maxPackageBytes: number;
  maxUncompressedBytes: number;
  maxFileCount: number;
  maxCompressionRatio: number;
  requireSignature: boolean;
  trustedPublicKeys: ReadonlyMap<string, string>; // keyId -> PEM public key
  existingModuleIds?: ReadonlySet<string>;
}

const DEFAULT_MAX_UNCOMPRESSED_BYTES = 50 * 1024 * 1024;
const DEFAULT_MAX_FILE_COUNT = 250;
const DEFAULT_MAX_COMPRESSION_RATIO = 40;

const FORBIDDEN_EXTENSIONS = new Set([
  '.sh',
  '.bash',
  '.zsh',
  '.exe',
  '.dll',
  '.so',
  '.dylib',
  '.bat',
  '.cmd',
  '.ps1',
  '.vbs',
  '.scr',
  '.com',
  '.msi',
  '.jar',
  '.php',
  '.phtml',
  '.phar',
  '.py',
  '.rb',
  '.pl',
  '.cgi',
  '.htaccess',
]);

const FORBIDDEN_ROOT_PATHS = new Set([
  'package.json',
  'package-lock.json',
  'bun.lock',
  'bun.lockb',
  '.env',
  '.env.example',
  '.env.production',
  'server.ts',
  'server.js',
  'vite.config.ts',
  'tsconfig.json',
  'index.html',
]);

const FORBIDDEN_PATH_PREFIXES = [
  'backend/',
  'frontend/',
  'deployment/',
  'node_modules/',
  '.git/',
  '.github/',
  'storage/',
];

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let j = 0; j < 8; j += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function computeCrc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    crc = CRC32_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function sha256Hex(buf: Buffer | string): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

export function parseTrustedPublicKeysJson(raw: string | undefined): Map<string, string> {
  const map = new Map<string, string>();
  if (!raw || !raw.trim()) return map;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      for (const [keyId, pem] of Object.entries(parsed)) {
        if (typeof pem === 'string' && pem.includes('BEGIN PUBLIC KEY')) {
          map.set(keyId.trim(), pem.trim());
        }
      }
    }
  } catch {
    // Malformed trusted key JSON yields an empty trust store (fail-closed)
  }
  return map;
}

/**
 * Validates that a ZIP archive entry path is strictly relative, free of traversal,
 * symlinks, hidden control bytes, executable extensions, or core-overwrite targets.
 */
export function validateArchiveEntryPath(rawName: string): { safe: boolean; normalized: string; error?: string } {
  if (!rawName || rawName.length > 240) {
    return { safe: false, normalized: '', error: 'Archive entry path is empty or exceeds 240 characters.' };
  }
  if (rawName.includes('\0') || /[\x01-\x1f\x7f]/.test(rawName)) {
    return { safe: false, normalized: '', error: `Archive entry contains control characters: "${rawName}".` };
  }
  if (rawName.includes('\\')) {
    return { safe: false, normalized: '', error: `Backslash path separator blocked: "${rawName}".` };
  }
  if (rawName.startsWith('/') || /^[a-zA-Z]:/.test(rawName)) {
    return { safe: false, normalized: '', error: `Absolute path blocked in archive: "${rawName}".` };
  }
  const normalized = rawName.replace(/^\.\//, '');
  const segments = normalized.split('/');
  if (segments.some((s) => s === '..')) {
    return { safe: false, normalized: '', error: `Directory traversal (ZIP Slip) blocked: "${rawName}".` };
  }
  const cleanSegments = segments.filter((s) => s.length > 0 && s !== '.');
  const clean = cleanSegments.join('/');
  if (!clean) {
    return { safe: false, normalized: '', error: `Invalid empty normalized path: "${rawName}".` };
  }
  const lower = clean.toLowerCase();
  if (FORBIDDEN_ROOT_PATHS.has(lower) || cleanSegments.some((s) => s.toLowerCase() === '.env' || s.toLowerCase().startsWith('.env.'))) {
    return { safe: false, normalized: clean, error: `Core/secret overwrite path blocked: "${clean}".` };
  }
  for (const prefix of FORBIDDEN_PATH_PREFIXES) {
    if (lower.startsWith(prefix)) {
      return { safe: false, normalized: clean, error: `Core application path prefix "${prefix}" blocked: "${clean}".` };
    }
  }
  const lastDot = lower.lastIndexOf('.');
  const ext = lastDot >= 0 ? lower.slice(lastDot) : '';
  const basename = cleanSegments[cleanSegments.length - 1].toLowerCase();
  if (FORBIDDEN_EXTENSIONS.has(ext) || basename === '.htaccess') {
    return { safe: false, normalized: clean, error: `Executable or forbidden file type blocked: "${clean}".` };
  }
  return { safe: true, normalized: clean };
}

/**
 * Minimal zero-dependency ZIP reader enforcing strict structural bounds:
 * - Parses End-Of-Central-Directory & Central Directory headers
 * - Rejects symlinks (Unix mode 0o120000), encrypted entries, unsupported methods
 * - Rejects ZIP Slip, duplicate entries, compression bombs, file count & size caps
 * - Verifies CRC-32 checksum on every extracted entry
 */
export function parseSafeZipArchive(
  zipBuffer: Buffer,
  limits: {
    maxPackageBytes: number;
    maxUncompressedBytes: number;
    maxFileCount: number;
    maxCompressionRatio: number;
  },
): ParsedZipArchive {
  if (!Buffer.isBuffer(zipBuffer) || zipBuffer.length < 22) {
    throw new Error('Archive is not a valid ZIP buffer (too small).');
  }
  if (zipBuffer.length > limits.maxPackageBytes) {
    throw new Error(`Archive size (${zipBuffer.length} bytes) exceeds maximum limit (${limits.maxPackageBytes} bytes).`);
  }

  // Locate EOCD signature 0x06054b50 from end (max comment size 65535)
  const minOffset = Math.max(0, zipBuffer.length - 65557);
  let eocdOffset = -1;
  for (let i = zipBuffer.length - 22; i >= minOffset; i -= 1) {
    if (zipBuffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error('Invalid ZIP archive: End of Central Directory record not found.');
  }

  const diskNumber = zipBuffer.readUInt16LE(eocdOffset + 4);
  const cdDisk = zipBuffer.readUInt16LE(eocdOffset + 6);
  const totalEntries = zipBuffer.readUInt16LE(eocdOffset + 10);
  const cdSize = zipBuffer.readUInt32LE(eocdOffset + 12);
  const cdOffset = zipBuffer.readUInt32LE(eocdOffset + 16);

  if (diskNumber !== 0 || cdDisk !== 0) {
    throw new Error('Multi-disk ZIP archives are not supported.');
  }
  if (totalEntries > limits.maxFileCount) {
    throw new Error(`Archive contains ${totalEntries} entries, exceeding maximum limit (${limits.maxFileCount}).`);
  }
  if (cdOffset + cdSize > zipBuffer.length) {
    throw new Error('Corrupt ZIP archive: Central Directory exceeds archive bounds.');
  }

  const entries: ModuleZipEntry[] = [];
  const seenPaths = new Set<string>();
  let totalCompressed = 0;
  let totalUncompressed = 0;
  let ptr = cdOffset;

  for (let idx = 0; idx < totalEntries; idx += 1) {
    if (ptr + 46 > zipBuffer.length || zipBuffer.readUInt32LE(ptr) !== 0x02014b50) {
      throw new Error(`Corrupt ZIP archive: invalid Central Directory entry #${idx + 1}.`);
    }
    const versionMadeBy = zipBuffer.readUInt16LE(ptr + 4);
    const flags = zipBuffer.readUInt16LE(ptr + 8);
    const method = zipBuffer.readUInt16LE(ptr + 10);
    const expectedCrc = zipBuffer.readUInt32LE(ptr + 16);
    const compressedSize = zipBuffer.readUInt32LE(ptr + 20);
    const uncompressedSize = zipBuffer.readUInt32LE(ptr + 24);
    const nameLen = zipBuffer.readUInt16LE(ptr + 28);
    const extraLen = zipBuffer.readUInt16LE(ptr + 30);
    const commentLen = zipBuffer.readUInt16LE(ptr + 32);
    const externalAttrs = zipBuffer.readUInt32LE(ptr + 38);
    const localHeaderOffset = zipBuffer.readUInt32LE(ptr + 42);

    const nameStart = ptr + 46;
    if (nameStart + nameLen > zipBuffer.length) {
      throw new Error('Corrupt ZIP archive: filename exceeds archive bounds.');
    }
    const rawName = zipBuffer.subarray(nameStart, nameStart + nameLen).toString('utf8');
    ptr = nameStart + nameLen + extraLen + commentLen;

    // Encrypted entry rejected
    if ((flags & 0x0001) !== 0) {
      throw new Error(`Encrypted ZIP entry blocked: "${rawName}".`);
    }

    // Check Unix symlink (creator OS == Unix (3) and file type bits == 0o120000)
    const creatorOs = (versionMadeBy >>> 8) & 0xff;
    const unixMode = (externalAttrs >>> 16) & 0xffff;
    if (creatorOs === 3 && (unixMode & 0o170000) === 0o120000) {
      throw new Error(`Symbolic link entry blocked in ZIP archive: "${rawName}".`);
    }

    // Skip directory placeholder entries safely
    if (rawName.endsWith('/')) {
      continue;
    }

    const pathCheck = validateArchiveEntryPath(rawName);
    if (!pathCheck.safe) {
      throw new Error(pathCheck.error || `Unsafe ZIP entry path: "${rawName}".`);
    }
    if (seenPaths.has(pathCheck.normalized)) {
      throw new Error(`Duplicate archive entry detected: "${pathCheck.normalized}".`);
    }
    seenPaths.add(pathCheck.normalized);

    totalCompressed += compressedSize;
    totalUncompressed += uncompressedSize;
    if (totalUncompressed > limits.maxUncompressedBytes) {
      throw new Error(
        `Archive uncompressed size exceeds limit (${limits.maxUncompressedBytes} bytes). Possible ZIP bomb.`,
      );
    }
    if (compressedSize > 0 && uncompressedSize / compressedSize > limits.maxCompressionRatio) {
      throw new Error(
        `Excessive compression ratio detected on "${pathCheck.normalized}". Possible ZIP bomb.`,
      );
    }
    if (compressedSize === 0 && uncompressedSize > 1024) {
      throw new Error(`Suspicious zero-compressed entry "${pathCheck.normalized}".`);
    }

    if (localHeaderOffset + 30 > zipBuffer.length || zipBuffer.readUInt32LE(localHeaderOffset) !== 0x04034b50) {
      throw new Error(`Corrupt local file header for "${pathCheck.normalized}".`);
    }
    const localNameLen = zipBuffer.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = zipBuffer.readUInt16LE(localHeaderOffset + 28);
    const dataOffset = localHeaderOffset + 30 + localNameLen + localExtraLen;
    if (dataOffset + compressedSize > zipBuffer.length) {
      throw new Error(`Entry data out of bounds for "${pathCheck.normalized}".`);
    }

    const compressedSlice = zipBuffer.subarray(dataOffset, dataOffset + compressedSize);
    let content: Buffer;
    if (method === 0) {
      content = Buffer.from(compressedSlice);
    } else if (method === 8) {
      content = zlib.inflateRawSync(compressedSlice, {
        maxOutputLength: Math.max(limits.maxUncompressedBytes, uncompressedSize + 1024),
      });
    } else {
      throw new Error(`Unsupported ZIP compression method (${method}) for "${pathCheck.normalized}".`);
    }

    if (content.length !== uncompressedSize) {
      throw new Error(`Size mismatch after inflating "${pathCheck.normalized}".`);
    }
    const actualCrc = computeCrc32(content);
    if (actualCrc !== expectedCrc) {
      throw new Error(`CRC-32 integrity check failed for "${pathCheck.normalized}".`);
    }

    entries.push({
      path: pathCheck.normalized,
      compressedBytes: compressedSize,
      uncompressedBytes: content.length,
      content,
    });
  }

  return {
    entries,
    totalCompressedBytes: totalCompressed,
    totalUncompressedBytes: totalUncompressed,
  };
}

/**
 * Verifies SHA-256 checksums.json and Ed25519 signature.json against trusted keys.
 */
export function verifyPackageIntegrityAndSignature(
  entries: readonly ModuleZipEntry[],
  policy: Pick<ModuleSecurityPolicy, 'requireSignature' | 'trustedPublicKeys'>,
): { checksumsValid: boolean; trust: ModulePackageTrustResult; errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const byPath = new Map(entries.map((e) => [e.path, e.content]));

  const checksumsBuf = byPath.get('checksums.json');
  let checksumsValid = false;
  if (!checksumsBuf) {
    if (policy.requireSignature) {
      errors.push('Package is missing required checksums.json manifest.');
    } else {
      warnings.push('Package does not include checksums.json integrity file.');
    }
  } else {
    try {
      const parsed = JSON.parse(checksumsBuf.toString('utf8')) as Record<string, string>;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('checksums.json must be a flat object mapping relative paths to SHA-256 hex hashes.');
      }
      checksumsValid = true;
      for (const [filePath, expectedHash] of Object.entries(parsed)) {
        const entryBuf = byPath.get(filePath);
        if (!entryBuf) {
          errors.push(`checksums.json lists missing file "${filePath}".`);
          checksumsValid = false;
          continue;
        }
        const actualHash = sha256Hex(entryBuf);
        if (actualHash !== String(expectedHash).toLowerCase()) {
          errors.push(`SHA-256 checksum mismatch for "${filePath}".`);
          checksumsValid = false;
        }
      }
      // Every package file except checksums.json and signature.json must be covered
      for (const entry of entries) {
        if (entry.path === 'checksums.json' || entry.path === 'signature.json') continue;
        if (!(entry.path in parsed)) {
          errors.push(`Unverified file not listed in checksums.json: "${entry.path}".`);
          checksumsValid = false;
        }
      }
    } catch (err) {
      errors.push(err instanceof Error ? err.message : 'Invalid checksums.json.');
      checksumsValid = false;
    }
  }

  if (checksumsBuf && !checksumsValid) {
    return {
      checksumsValid: false,
      trust: {
        trusted: false,
        status: 'checksum_mismatch',
        publisherId: null,
        keyId: null,
        reason: 'Package checksum verification failed.',
      },
      errors,
      warnings,
    };
  }

  const sigBuf = byPath.get('signature.json');
  if (!sigBuf) {
    if (policy.requireSignature) {
      errors.push('Unsigned module packages are rejected by security policy.');
      return {
        checksumsValid,
        trust: {
          trusted: false,
          status: 'unsigned_rejected',
          publisherId: null,
          keyId: null,
          reason: 'Missing signature.json while package signature verification is enforced.',
        },
        errors,
        warnings,
      };
    }
    warnings.push('Package is unsigned (no signature.json).');
    return {
      checksumsValid,
      trust: {
        trusted: false,
        status: 'unsigned_rejected',
        publisherId: null,
        keyId: null,
        reason: 'Package is unsigned.',
      },
      errors,
      warnings,
    };
  }

  if (!checksumsBuf) {
    errors.push('signature.json requires checksums.json to bind the signed digest.');
    return {
      checksumsValid: false,
      trust: {
        trusted: false,
        status: 'invalid_signature',
        publisherId: null,
        keyId: null,
        reason: 'Cannot verify signature without checksums.json.',
      },
      errors,
      warnings,
    };
  }

  try {
    const sig = JSON.parse(sigBuf.toString('utf8')) as {
      algorithm?: string;
      keyId?: string;
      publisherId?: string;
      signature?: string;
    };
    if (sig.algorithm !== 'ed25519' || !sig.keyId || !sig.signature) {
      errors.push('signature.json must declare algorithm="ed25519", keyId, and base64 signature.');
      return {
        checksumsValid,
        trust: {
          trusted: false,
          status: 'invalid_signature',
          publisherId: sig.publisherId ?? null,
          keyId: sig.keyId ?? null,
          reason: 'Malformed signature envelope.',
        },
        errors,
        warnings,
      };
    }

    const publicKeyPem = policy.trustedPublicKeys.get(sig.keyId);
    if (!publicKeyPem) {
      errors.push(`Signer key "${sig.keyId}" is not in MODULE_TRUSTED_PUBLIC_KEYS.`);
      return {
        checksumsValid,
        trust: {
          trusted: false,
          status: 'untrusted_signer',
          publisherId: sig.publisherId ?? null,
          keyId: sig.keyId,
          reason: `Unknown/untrusted signer key "${sig.keyId}".`,
        },
        errors,
        warnings,
      };
    }

    const validSig = crypto.verify(
      null,
      checksumsBuf,
      publicKeyPem,
      Buffer.from(sig.signature, 'base64'),
    );
    if (!validSig) {
      errors.push('Ed25519 package signature verification failed.');
      return {
        checksumsValid,
        trust: {
          trusted: false,
          status: 'invalid_signature',
          publisherId: sig.publisherId ?? null,
          keyId: sig.keyId,
          reason: 'Cryptographic signature does not match package checksums.',
        },
        errors,
        warnings,
      };
    }

    return {
      checksumsValid,
      trust: {
        trusted: true,
        status: 'trusted_signed',
        publisherId: sig.publisherId ?? null,
        keyId: sig.keyId,
        reason: `Verified Ed25519 signature by key "${sig.keyId}".`,
      },
      errors,
      warnings,
    };
  } catch (err) {
    errors.push(err instanceof Error ? err.message : 'Failed to parse signature.json.');
    return {
      checksumsValid,
      trust: {
        trusted: false,
        status: 'invalid_signature',
        publisherId: null,
        keyId: null,
        reason: 'Invalid signature JSON.',
      },
      errors,
      warnings,
    };
  }
}

/**
 * Full security + manifest + integrity validation pipeline for an uploaded module ZIP.
 */
export function validateModuleZipPackage(
  zipBuffer: Buffer,
  policy: Partial<ModuleSecurityPolicy> & { trustedPublicKeys: ReadonlyMap<string, string> },
): { report: ModulePackageValidationReport; archive?: ParsedZipArchive; manifest?: ModuleManifestV2 } {
  const effective: ModuleSecurityPolicy = {
    maxPackageBytes: policy.maxPackageBytes ?? 15 * 1024 * 1024,
    maxUncompressedBytes: policy.maxUncompressedBytes ?? DEFAULT_MAX_UNCOMPRESSED_BYTES,
    maxFileCount: policy.maxFileCount ?? DEFAULT_MAX_FILE_COUNT,
    maxCompressionRatio: policy.maxCompressionRatio ?? DEFAULT_MAX_COMPRESSION_RATIO,
    requireSignature: policy.requireSignature ?? true,
    trustedPublicKeys: policy.trustedPublicKeys,
    existingModuleIds: policy.existingModuleIds,
  };

  let archive: ParsedZipArchive;
  try {
    archive = parseSafeZipArchive(zipBuffer, effective);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Invalid ZIP package.';
    return {
      report: {
        valid: false,
        fileCount: 0,
        compressedBytes: zipBuffer.length,
        uncompressedBytes: 0,
        files: [],
        checksumsValid: false,
        trust: {
          trusted: false,
          status: 'unsigned_rejected',
          publisherId: null,
          keyId: null,
          reason: msg,
        },
        compatibility: { compatible: false, errors: [msg], warnings: [] },
        dependencies: { satisfied: false, missing: [], conflicts: [], errors: [] },
        errors: [msg],
        warnings: [],
      },
    };
  }

  const byPath = new Map(archive.entries.map((e) => [e.path, e.content]));
  const manifestBuf = byPath.get('module.json');
  if (!manifestBuf) {
    const msg = 'Package root is missing required module.json manifest.';
    return {
      report: {
        valid: false,
        fileCount: archive.entries.length,
        compressedBytes: archive.totalCompressedBytes,
        uncompressedBytes: archive.totalUncompressedBytes,
        files: archive.entries.map((e) => e.path),
        checksumsValid: false,
        trust: {
          trusted: false,
          status: 'unsigned_rejected',
          publisherId: null,
          keyId: null,
          reason: msg,
        },
        compatibility: { compatible: false, errors: [msg], warnings: [] },
        dependencies: { satisfied: false, missing: [], conflicts: [], errors: [] },
        errors: [msg],
        warnings: [],
      },
      archive,
    };
  }

  let rawManifest: unknown;
  try {
    rawManifest = JSON.parse(manifestBuf.toString('utf8'));
  } catch {
    const msg = 'module.json is not valid JSON.';
    return {
      report: {
        valid: false,
        fileCount: archive.entries.length,
        compressedBytes: archive.totalCompressedBytes,
        uncompressedBytes: archive.totalUncompressedBytes,
        files: archive.entries.map((e) => e.path),
        checksumsValid: false,
        trust: {
          trusted: false,
          status: 'unsigned_rejected',
          publisherId: null,
          keyId: null,
          reason: msg,
        },
        compatibility: { compatible: false, errors: [msg], warnings: [] },
        dependencies: { satisfied: false, missing: [], conflicts: [], errors: [] },
        errors: [msg],
        warnings: [],
      },
      archive,
    };
  }

  const manifestResult = validateModuleManifestV2(rawManifest, {
    existingIds: effective.existingModuleIds,
  });

  const integrity = verifyPackageIntegrityAndSignature(archive.entries, effective);
  const errors = [...manifestResult.errors, ...integrity.errors];
  const warnings = [...manifestResult.warnings, ...integrity.warnings];

  return {
    report: {
      valid: errors.length === 0 && manifestResult.valid && integrity.trust.trusted,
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
      dependencies: {
        satisfied: true,
        missing: [],
        conflicts: [],
        errors: [],
      },
      errors,
      warnings,
    },
    archive,
    manifest: manifestResult.manifest,
  };
}

/**
 * Pure zero-dependency ZIP builder used for packaging & automated security tests.
 * Optionally appends checksums.json and an Ed25519 signature.json.
 */
export function buildModuleZipBuffer(
  files: ReadonlyArray<{ path: string; content: Buffer | string; unixMode?: number; method?: 0 | 8 }>,
  options?: {
    includeChecksums?: boolean;
    signWith?: { keyId: string; publisherId: string; privateKeyPem: string };
  },
): Buffer {
  const normalizedFiles: Array<{ path: string; content: Buffer; unixMode: number; method: 0 | 8 }> =
    files.map((f) => ({
      path: f.path,
      content: Buffer.isBuffer(f.content) ? f.content : Buffer.from(f.content, 'utf8'),
      unixMode: f.unixMode ?? 0o100644,
      method: f.method ?? 8,
    }));

  if (options?.includeChecksums || options?.signWith) {
    const checksums: Record<string, string> = {};
    for (const f of normalizedFiles) {
      checksums[f.path] = sha256Hex(f.content);
    }
    const checksumsBuf = Buffer.from(JSON.stringify(checksums, null, 2), 'utf8');
    normalizedFiles.push({
      path: 'checksums.json',
      content: checksumsBuf,
      unixMode: 0o100644,
      method: 8,
    });
    if (options.signWith) {
      const sigBytes = crypto.sign(null, checksumsBuf, options.signWith.privateKeyPem);
      const sigJson = JSON.stringify(
        {
          algorithm: 'ed25519',
          keyId: options.signWith.keyId,
          publisherId: options.signWith.publisherId,
          signature: sigBytes.toString('base64'),
        },
        null,
        2,
      );
      normalizedFiles.push({
        path: 'signature.json',
        content: Buffer.from(sigJson, 'utf8'),
        unixMode: 0o100644,
        method: 8,
      });
    }
  }

  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const file of normalizedFiles) {
    const nameBuf = Buffer.from(file.path, 'utf8');
    const crc = computeCrc32(file.content);
    const compressed = file.method === 8 ? zlib.deflateRawSync(file.content) : file.content;

    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4); // version needed
    local.writeUInt16LE(0, 6); // flags
    local.writeUInt16LE(file.method, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(file.content.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    nameBuf.copy(local, 30);

    localParts.push(local, compressed);

    const central = Buffer.alloc(46 + nameBuf.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE((3 << 8) | 20, 4); // Unix creator OS
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0, 8);
    central.writeUInt16LE(file.method, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(file.content.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE((file.unixMode << 16) >>> 0, 38);
    central.writeUInt32LE(offset, 42);
    nameBuf.copy(central, 46);

    centralParts.push(central);
    offset += local.length + compressed.length;
  }

  const cdBuffer = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(normalizedFiles.length, 8);
  eocd.writeUInt16LE(normalizedFiles.length, 10);
  eocd.writeUInt32LE(cdBuffer.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, cdBuffer, eocd]);
}
