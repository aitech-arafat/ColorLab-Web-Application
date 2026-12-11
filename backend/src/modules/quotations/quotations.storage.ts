import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { env } from '../../config/env.js';
import { AppError } from '../../errors/AppError.js';

const ALLOWED_EXTENSIONS = new Set([
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.zip',
  '.ai',
  '.eps',
]);

export function getPrivateQuotesRoot(): string {
  return path.resolve(process.cwd(), env.PRIVATE_UPLOAD_DIR, 'quotations');
}

export function resolveSafeQuoteFilePath(relativePath: string): string {
  const root = getPrivateQuotesRoot();
  const normalized = relativePath.replace(/\\/g, '/').replace(/^\/+/, '');
  const resolved = path.resolve(root, normalized);
  if (resolved !== root && !resolved.startsWith(`${root}${path.sep}`)) {
    throw new AppError('Invalid attachment file path detected.', 400, 'PATH_TRAVERSAL_BLOCKED');
  }
  return resolved;
}

export function sniffAllowedMagicMime(buffer: Buffer, originalExt: string): string {
  if (buffer.length < 4) {
    throw new AppError('Uploaded attachment is empty or invalid.', 422, 'INVALID_ATTACHMENT');
  }

  const ext = originalExt.toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw new AppError(
      'Unsupported attachment extension. Allowed: PDF, PNG, JPG, WebP, ZIP, AI, EPS.',
      422,
      'UNSUPPORTED_ATTACHMENT_EXTENSION',
    );
  }

  const hex4 = buffer.subarray(0, 4).toString('hex').toUpperCase();
  const ascii4 = buffer.subarray(0, 4).toString('ascii');

  if (ext === '.png') {
    if (hex4 !== '89504E47') {
      throw new AppError('PNG file signature mismatch.', 422, 'INVALID_FILE_SIGNATURE');
    }
    return 'image/png';
  }

  if (ext === '.jpg' || ext === '.jpeg') {
    if (!hex4.startsWith('FFD8FF')) {
      throw new AppError('JPEG file signature mismatch.', 422, 'INVALID_FILE_SIGNATURE');
    }
    return 'image/jpeg';
  }

  if (ext === '.webp') {
    const riff = buffer.subarray(0, 4).toString('ascii');
    const webp = buffer.length >= 12 ? buffer.subarray(8, 12).toString('ascii') : '';
    if (riff !== 'RIFF' || webp !== 'WEBP') {
      throw new AppError('WebP file signature mismatch.', 422, 'INVALID_FILE_SIGNATURE');
    }
    return 'image/webp';
  }

  if (ext === '.pdf' || ext === '.ai') {
    if (ascii4 === '%PDF') {
      return 'application/pdf';
    }
    if (ext === '.ai' && ascii4.startsWith('%!PS')) {
      return 'application/postscript';
    }
    throw new AppError('PDF/AI file signature mismatch.', 422, 'INVALID_FILE_SIGNATURE');
  }

  if (ext === '.eps') {
    if (!ascii4.startsWith('%!PS') && hex4 !== 'C5D0D3C6') {
      throw new AppError('EPS file signature mismatch.', 422, 'INVALID_FILE_SIGNATURE');
    }
    return 'application/postscript';
  }

  if (ext === '.zip') {
    if (hex4 !== '504B0304' && hex4 !== '504B0506') {
      throw new AppError('ZIP archive signature mismatch.', 422, 'INVALID_FILE_SIGNATURE');
    }
    return 'application/zip';
  }

  throw new AppError('Unsupported file format.', 422, 'UNSUPPORTED_ATTACHMENT');
}

export async function savePrivateQuoteAttachment(params: {
  quoteId: number;
  originalName: string;
  buffer: Buffer;
}): Promise<{
  storedFilename: string;
  relativePath: string;
  mimeType: string;
  fileSizeBytes: number;
  sha256Hash: string;
}> {
  if (params.buffer.length > env.MAX_QUOTE_ATTACHMENT_BYTES) {
    throw new AppError(
      `Attachment exceeds maximum allowed size (${Math.round(env.MAX_QUOTE_ATTACHMENT_BYTES / (1024 * 1024))} MB).`,
      413,
      'ATTACHMENT_TOO_LARGE',
    );
  }

  const ext = path.extname(params.originalName).toLowerCase();
  const mimeType = sniffAllowedMagicMime(params.buffer, ext);
  const sha256Hash = crypto.createHash('sha256').update(params.buffer).digest('hex');
  const storedFilename = `${Date.now()}-${crypto.randomBytes(12).toString('hex')}${ext}`;
  const relativePath = path.posix.join(String(params.quoteId), storedFilename);
  const absPath = resolveSafeQuoteFilePath(relativePath);

  await fs.mkdir(path.dirname(absPath), { recursive: true });
  await fs.writeFile(absPath, params.buffer);

  return {
    storedFilename,
    relativePath,
    mimeType,
    fileSizeBytes: params.buffer.length,
    sha256Hash,
  };
}
