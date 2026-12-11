import crypto from 'node:crypto';
import path from 'node:path';
import { env } from '../../config/env.js';
import { AppError } from '../../errors/AppError.js';
import type {
  AllowedImageExt,
  AllowedImageMime,
  MediaScope,
  ValidatedImageInfo,
} from './media.types.js';

const ALLOWED_SCOPES = new Set<MediaScope>(['products', 'categories', 'thumbnails']);
const SAFE_MEDIA_FILENAME_RE = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.(jpg|png|webp)$/i;

const FORBIDDEN_HEADER_PATTERNS = [
  /<\?php/i,
  /<svg\b/i,
  /<script\b/i,
  /<!doctype\s+html/i,
  /<html\b/i,
  /^MZ/, // Windows PE executable
  /^\x7fELF/, // Linux ELF executable
  /^%PDF-/i,
];

function parseJpegDimensions(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) {
    return null;
  }

  let offset = 2;
  while (offset + 3 < buf.length) {
    if (buf[offset] !== 0xff) {
      return null;
    }
    while (offset < buf.length && buf[offset] === 0xff) {
      offset += 1;
    }
    if (offset >= buf.length) break;

    const marker = buf[offset];
    offset += 1;

    // Standalone markers without length field (SOI, EOI, RST0-RST7, TEM)
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) {
      continue;
    }

    if (offset + 1 >= buf.length) break;
    const segmentLength = buf.readUInt16BE(offset);
    if (segmentLength < 2 || offset + segmentLength > buf.length) {
      return null;
    }

    // Start of Frame markers (Baseline, Extended, Progressive, Lossless) excluding DHT/DAC/JPG
    const isSof =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);

    if (isSof) {
      if (segmentLength < 7 || offset + 6 >= buf.length) {
        return null;
      }
      const height = buf.readUInt16BE(offset + 3);
      const width = buf.readUInt16BE(offset + 5);
      return width > 0 && height > 0 ? { width, height } : null;
    }

    offset += segmentLength;
  }

  return null;
}

function parsePngDimensions(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 24) return null;
  const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (!buf.subarray(0, 8).equals(pngSig)) {
    return null;
  }
  const chunkType = buf.subarray(12, 16).toString('ascii');
  if (chunkType !== 'IHDR') {
    return null;
  }
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  return width > 0 && height > 0 ? { width, height } : null;
}

function parseWebpDimensions(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 30) return null;
  if (buf.subarray(0, 4).toString('ascii') !== 'RIFF') return null;
  if (buf.subarray(8, 12).toString('ascii') !== 'WEBP') return null;

  const chunkType = buf.subarray(12, 16).toString('ascii');

  if (chunkType === 'VP8X') {
    const width = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
    const height = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
    return width > 0 && height > 0 ? { width, height } : null;
  }

  if (chunkType === 'VP8L') {
    if (buf[20] !== 0x2f) return null;
    const b1 = buf[21];
    const b2 = buf[22];
    const b3 = buf[23];
    const b4 = buf[24];
    const width = 1 + (((b2 & 0x3f) << 8) | b1);
    const height = 1 + (((b4 & 0x0f) << 10) | (b3 << 2) | ((b2 & 0xc0) >> 6));
    return width > 0 && height > 0 ? { width, height } : null;
  }

  if (chunkType === 'VP8 ') {
    // Keyframe start code 0x9D 0x01 0x2A at chunk payload + 3 (offset 23..25)
    if (buf[23] !== 0x9d || buf[24] !== 0x01 || buf[25] !== 0x2a) {
      return null;
    }
    const width = buf.readUInt16LE(26) & 0x3fff;
    const height = buf.readUInt16LE(28) & 0x3fff;
    return width > 0 && height > 0 ? { width, height } : null;
  }

  return null;
}

export function validateImageBuffer(
  buffer: Buffer,
  options?: {
    maxBytes?: number;
    minWidth?: number;
    minHeight?: number;
    maxWidth?: number;
    maxHeight?: number;
  },
): ValidatedImageInfo {
  const maxBytes = options?.maxBytes ?? env.MEDIA_MAX_UPLOAD_BYTES;
  const minWidth = options?.minWidth ?? 16;
  const minHeight = options?.minHeight ?? 16;
  const maxWidth = options?.maxWidth ?? 8000;
  const maxHeight = options?.maxHeight ?? 8000;

  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new AppError('Uploaded image file is empty.', 400, 'EMPTY_IMAGE_FILE');
  }

  if (buffer.length > maxBytes) {
    throw new AppError(
      `Image file exceeds the maximum allowed size of ${Math.round(maxBytes / (1024 * 1024))} MB.`,
      400,
      'IMAGE_TOO_LARGE',
    );
  }

  const headSnippet = buffer.subarray(0, Math.min(512, buffer.length)).toString('utf8');
  for (const pattern of FORBIDDEN_HEADER_PATTERNS) {
    if (pattern.test(headSnippet)) {
      throw new AppError(
        'Uploaded file signature is not a permitted raster image format.',
        400,
        'UNSUPPORTED_IMAGE_SIGNATURE',
      );
    }
  }

  let mimeType: AllowedImageMime | null = null;
  let ext: AllowedImageExt | null = null;
  let dims: { width: number; height: number } | null = null;

  const pngDims = parsePngDimensions(buffer);
  if (pngDims) {
    mimeType = 'image/png';
    ext = 'png';
    dims = pngDims;
  }

  if (!dims) {
    const jpegDims = parseJpegDimensions(buffer);
    if (jpegDims) {
      mimeType = 'image/jpeg';
      ext = 'jpg';
      dims = jpegDims;
    }
  }

  if (!dims) {
    const webpDims = parseWebpDimensions(buffer);
    if (webpDims) {
      mimeType = 'image/webp';
      ext = 'webp';
      dims = webpDims;
    }
  }

  if (!mimeType || !ext || !dims) {
    throw new AppError(
      'Invalid or corrupted image file. Only verified JPG, PNG, and WebP images are permitted.',
      400,
      'INVALID_IMAGE_FILE',
    );
  }

  if (
    dims.width < minWidth ||
    dims.height < minHeight ||
    dims.width > maxWidth ||
    dims.height > maxHeight
  ) {
    throw new AppError(
      `Image dimensions (${dims.width}x${dims.height}px) must be between ${minWidth}x${minHeight}px and ${maxWidth}x${maxHeight}px.`,
      400,
      'INVALID_IMAGE_DIMENSIONS',
    );
  }

  const sha256Hash = crypto.createHash('sha256').update(buffer).digest('hex');

  return {
    mimeType,
    ext,
    width: dims.width,
    height: dims.height,
    sizeBytes: buffer.length,
    sha256Hash,
  };
}

export function sanitizeMediaScope(scope: string): MediaScope {
  const normalized = String(scope || '').trim().toLowerCase() as MediaScope;
  if (!ALLOWED_SCOPES.has(normalized)) {
    throw new AppError('Invalid media storage scope.', 400, 'INVALID_MEDIA_SCOPE');
  }
  return normalized;
}

export function sanitizeMediaFilename(filename: string): string {
  const clean = String(filename || '').trim();
  if (!SAFE_MEDIA_FILENAME_RE.test(clean)) {
    throw new AppError('Invalid media filename.', 400, 'INVALID_MEDIA_FILENAME');
  }
  return clean.toLowerCase();
}

export function getMediaBaseDir(): string {
  return path.resolve(process.cwd(), env.MEDIA_STORAGE_DIR);
}

export function resolveSafeMediaFilePath(scope: string, filename: string): {
  scope: MediaScope;
  fileName: string;
  baseDir: string;
  scopeDir: string;
  fullPath: string;
  relativePath: string;
  publicUrl: string;
  mimeType: AllowedImageMime;
} {
  const safeScope = sanitizeMediaScope(scope);
  const safeFile = sanitizeMediaFilename(filename);
  const baseDir = getMediaBaseDir();
  const scopeDir = path.resolve(baseDir, safeScope);
  const fullPath = path.resolve(scopeDir, safeFile);

  if (
    !scopeDir.startsWith(baseDir + path.sep) ||
    !fullPath.startsWith(scopeDir + path.sep)
  ) {
    throw new AppError('Forbidden media storage path.', 403, 'MEDIA_PATH_TRAVERSAL');
  }

  const ext = path.extname(safeFile).slice(1).toLowerCase();
  const mimeType: AllowedImageMime =
    ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';

  return {
    scope: safeScope,
    fileName: safeFile,
    baseDir,
    scopeDir,
    fullPath,
    relativePath: `${safeScope}/${safeFile}`,
    publicUrl: `/api/v1/media/public/${safeScope}/${safeFile}`,
    mimeType,
  };
}
