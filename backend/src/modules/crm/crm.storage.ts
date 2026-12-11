import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { env } from '../../config/env.js';
import { AppError } from '../../errors/AppError.js';

const ALLOWED_DOC_EXTENSIONS = new Set([
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.zip',
  '.docx',
  '.xlsx',
]);

export function getPrivateCustomerDocumentsRoot(): string {
  return path.resolve(process.cwd(), env.CUSTOMER_DOCUMENTS_DIR);
}

export function resolveSafeCustomerDocumentPath(relativePath: string): string {
  const root = getPrivateCustomerDocumentsRoot();
  const normalized = relativePath.replace(/\\/g, '/').replace(/^\/+/, '');
  const resolved = path.resolve(root, normalized);
  if (resolved !== root && !resolved.startsWith(`${root}${path.sep}`)) {
    throw new AppError('Invalid customer document path detected.', 400, 'PATH_TRAVERSAL_BLOCKED');
  }
  return resolved;
}

export function sniffCustomerDocumentMime(buffer: Buffer, originalName: string): string {
  if (buffer.length < 4) {
    throw new AppError('Uploaded document file is empty or corrupted.', 422, 'INVALID_DOCUMENT');
  }
  const ext = path.extname(originalName).toLowerCase();
  if (!ALLOWED_DOC_EXTENSIONS.has(ext)) {
    throw new AppError(
      'Unsupported customer document format. Allowed: PDF, PNG, JPG, WebP, DOCX, XLSX, ZIP.',
      422,
      'UNSUPPORTED_DOCUMENT_EXTENSION',
    );
  }

  const hex4 = buffer.subarray(0, 4).toString('hex').toUpperCase();
  const ascii4 = buffer.subarray(0, 4).toString('ascii');

  if (ext === '.pdf') {
    if (ascii4 !== '%PDF') {
      throw new AppError('PDF signature mismatch.', 422, 'INVALID_FILE_SIGNATURE');
    }
    return 'application/pdf';
  }
  if (ext === '.png') {
    if (hex4 !== '89504E47') {
      throw new AppError('PNG signature mismatch.', 422, 'INVALID_FILE_SIGNATURE');
    }
    return 'image/png';
  }
  if (ext === '.jpg' || ext === '.jpeg') {
    if (!hex4.startsWith('FFD8FF')) {
      throw new AppError('JPEG signature mismatch.', 422, 'INVALID_FILE_SIGNATURE');
    }
    return 'image/jpeg';
  }
  if (ext === '.webp') {
    const webp = buffer.length >= 12 ? buffer.subarray(8, 12).toString('ascii') : '';
    if (ascii4 !== 'RIFF' || webp !== 'WEBP') {
      throw new AppError('WebP signature mismatch.', 422, 'INVALID_FILE_SIGNATURE');
    }
    return 'image/webp';
  }
  if (ext === '.zip' || ext === '.docx' || ext === '.xlsx') {
    if (hex4 !== '504B0304' && hex4 !== '504B0506') {
      throw new AppError('Document archive signature mismatch.', 422, 'INVALID_FILE_SIGNATURE');
    }
    if (ext === '.docx') {
      return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    }
    if (ext === '.xlsx') {
      return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    }
    return 'application/zip';
  }

  throw new AppError('Unsupported customer document format.', 422, 'UNSUPPORTED_DOCUMENT_EXTENSION');
}

export async function savePrivateCustomerDocument(params: {
  customerId: number;
  originalName: string;
  buffer: Buffer;
}): Promise<{
  documentUuid: string;
  storedFilename: string;
  relativePath: string;
  mimeType: string;
  fileSizeBytes: number;
  sha256Hash: string;
}> {
  if (params.buffer.length > env.CUSTOMER_DOC_MAX_BYTES) {
    throw new AppError(
      `Document exceeds maximum allowed size (${Math.round(env.CUSTOMER_DOC_MAX_BYTES / (1024 * 1024))} MB).`,
      413,
      'DOCUMENT_TOO_LARGE',
    );
  }

  const ext = path.extname(params.originalName).toLowerCase();
  const mimeType = sniffCustomerDocumentMime(params.buffer, params.originalName);
  const sha256Hash = crypto.createHash('sha256').update(params.buffer).digest('hex');
  const documentUuid = crypto.randomUUID();
  const storedFilename = `${documentUuid}${ext}`;
  const relativePath = path.posix.join(String(params.customerId), storedFilename);
  const absPath = resolveSafeCustomerDocumentPath(relativePath);

  await fs.mkdir(path.dirname(absPath), { recursive: true });
  await fs.writeFile(absPath, params.buffer);

  return {
    documentUuid,
    storedFilename,
    relativePath,
    mimeType,
    fileSizeBytes: params.buffer.length,
    sha256Hash,
  };
}
