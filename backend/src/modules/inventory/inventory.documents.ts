import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { env } from '../../config/env.js';
import { AppError } from '../../errors/AppError.js';

export interface ValidatedInventoryDocUpload {
  documentUuid: string;
  originalFilename: string;
  storedFilename: string;
  relativePath: string;
  mimeType: string;
  fileSizeBytes: number;
  sha256Hash: string;
}

function getStorageRoot(): string {
  return path.resolve(process.cwd(), env.INVENTORY_DOCUMENTS_DIR);
}

export function detectAllowedInventoryDocType(
  buffer: Buffer,
  declaredMime: string,
  originalName: string,
): { valid: boolean; detectedMime: string; extension: string } {
  if (buffer.length >= 4 && buffer.subarray(0, 4).toString('ascii') === '%PDF') {
    return { valid: true, detectedMime: 'application/pdf', extension: 'pdf' };
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return { valid: true, detectedMime: 'image/png', extension: 'png' };
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { valid: true, detectedMime: 'image/jpeg', extension: 'jpg' };
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { valid: true, detectedMime: 'image/webp', extension: 'webp' };
  }
  const ext = path.extname(originalName).toLowerCase();
  if (
    (declaredMime === 'text/csv' || ext === '.csv') &&
    buffer.length > 0 &&
    !buffer.subarray(0, 4).equals(Buffer.from([0x7f, 0x45, 0x4c, 0x46]))
  ) {
    return { valid: true, detectedMime: 'text/csv', extension: 'csv' };
  }
  return { valid: false, detectedMime: '', extension: '' };
}

export async function savePrivateInventoryDocument(params: {
  entityType: string;
  entityId: number;
  buffer: Buffer;
  declaredMime: string;
  originalFilename: string;
}): Promise<ValidatedInventoryDocUpload> {
  if (params.buffer.length === 0) {
    throw new AppError('Uploaded document is empty.', 400, 'EMPTY_UPLOAD');
  }
  if (params.buffer.length > env.INVENTORY_DOC_MAX_BYTES) {
    throw new AppError(
      `Document exceeds max allowed size (${Math.round(env.INVENTORY_DOC_MAX_BYTES / (1024 * 1024))} MB).`,
      413,
      'FILE_TOO_LARGE',
    );
  }

  const check = detectAllowedInventoryDocType(
    params.buffer,
    params.declaredMime,
    params.originalFilename,
  );
  if (!check.valid) {
    throw new AppError(
      'Unsupported or disguised document file. Only verified PDF, PNG, JPEG, WEBP, or CSV files are accepted.',
      422,
      'UNSUPPORTED_DOCUMENT_TYPE',
    );
  }

  const documentUuid = crypto.randomUUID();
  const sha256Hash = crypto.createHash('sha256').update(params.buffer).digest('hex');
  const storedFilename = `${documentUuid}.${check.extension}`;
  const subDir = `${params.entityType.replace(/[^a-z0-9_-]/gi, '')}/${params.entityId}`;
  const relativePath = `${subDir}/${storedFilename}`;

  const root = getStorageRoot();
  const targetDir = path.resolve(root, subDir);
  if (!targetDir.startsWith(root)) {
    throw new AppError('Invalid storage path.', 400, 'INVALID_PATH');
  }
  await fs.mkdir(targetDir, { recursive: true });
  await fs.writeFile(path.join(targetDir, storedFilename), params.buffer);

  return {
    documentUuid,
    originalFilename: path.basename(params.originalFilename).slice(0, 240),
    storedFilename,
    relativePath,
    mimeType: check.detectedMime,
    fileSizeBytes: params.buffer.length,
    sha256Hash,
  };
}

export async function readPrivateInventoryDocument(relativePath: string): Promise<Buffer> {
  const root = getStorageRoot();
  const resolved = path.resolve(root, relativePath);
  if (!resolved.startsWith(root + path.sep)) {
    throw new AppError('Blocked unsafe document path traversal.', 403, 'PATH_TRAVERSAL_BLOCKED');
  }
  try {
    return await fs.readFile(resolved);
  } catch {
    throw new AppError('Document binary file not found on disk.', 404, 'FILE_MISSING');
  }
}
