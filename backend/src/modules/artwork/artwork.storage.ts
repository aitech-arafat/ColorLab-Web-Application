import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import multer from 'multer';
import { env } from '../../config/env.js';
import { AppError } from '../../errors/AppError.js';
import type {
  ArtworkRequirementsSnapshot,
  AutomatedFileInspectionResult,
} from './artwork.types.js';
import {
  inspectArtworkBufferAndRunPrepress,
  sanitizeAndValidateOriginalFilename,
} from './artwork.validation.js';

export function getArtworkStorageRoot(): string {
  return path.resolve(process.cwd(), env.ARTWORK_STORAGE_DIR);
}

export function getArtworkTempStagingDir(): string {
  return path.join(getArtworkStorageRoot(), '_tmp');
}

export function resolveSafeArtworkFilePath(relativePath: string): string {
  const root = getArtworkStorageRoot();
  const normalized = String(relativePath || '')
    .replace(/\\/g, '/')
    .replace(/^\/+/, '');
  if (!normalized || normalized.includes('..')) {
    throw new AppError('Invalid private artwork storage path.', 400, 'PATH_TRAVERSAL_BLOCKED');
  }
  const resolved = path.resolve(root, normalized);
  if (resolved !== root && !resolved.startsWith(`${root}${path.sep}`)) {
    throw new AppError('Forbidden artwork storage path traversal attempt.', 403, 'PATH_TRAVERSAL_BLOCKED');
  }
  return resolved;
}

export async function ensureArtworkStorageDirs(): Promise<void> {
  await fsp.mkdir(getArtworkTempStagingDir(), { recursive: true });
  await fsp.mkdir(path.join(getArtworkStorageRoot(), 'orders'), { recursive: true });
  await fsp.mkdir(path.join(getArtworkStorageRoot(), 'temp'), { recursive: true });
}

/**
 * Streaming Multer diskStorage avoids buffering large multi-megabyte print masters in memory.
 */
export const artworkStreamUpload = multer({
  storage: multer.diskStorage({
    destination(_req, _file, cb) {
      const stagingDir = getArtworkTempStagingDir();
      fsp
        .mkdir(stagingDir, { recursive: true })
        .then(() => cb(null, stagingDir))
        .catch((err) => cb(err as Error, stagingDir));
    },
    filename(_req, file, cb) {
      try {
        const { extension } = sanitizeAndValidateOriginalFilename(file.originalname);
        const safeTemp = `stage-${Date.now()}-${crypto.randomUUID()}${extension}`;
        cb(null, safeTemp);
      } catch (err) {
        cb(new AppError((err as Error).message, 422, 'INVALID_ARTWORK_FILENAME'), '');
      }
    },
  }),
  limits: {
    fileSize: env.ARTWORK_MAX_FILE_BYTES,
    files: env.ARTWORK_MAX_FILES_PER_UPLOAD,
  },
});

export async function computeFileSha256Stream(absPath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(absPath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', reject);
  });
}

async function readHeadForInspection(absPath: string, sizeBytes: number, ext: string): Promise<Buffer> {
  // For SVG and small raster/PDF files up to 4MB, read complete file so active script scan or JPEG SOF/PNG IHDR checks cover full headers.
  // For huge PSD/PDF/AI/ZIP files, read initial 256KB header slice without loading 25MB+ into RAM.
  const limit = ext === '.svg' ? Math.min(sizeBytes, 2 * 1024 * 1024) : Math.min(sizeBytes, 262144);
  const handle = await fsp.open(absPath, 'r');
  try {
    const buf = Buffer.alloc(limit);
    const { bytesRead } = await handle.read(buf, 0, limit, 0);
    return buf.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
}

export async function validateAndPromoteStagedArtworkFile(params: {
  stagedFilePath: string;
  originalName: string;
  fileSizeBytes: number;
  targetBucket: 'orders' | 'temp';
  scopeFolder: string;
  requirements?: Partial<ArtworkRequirementsSnapshot> | null;
}): Promise<{
  fileUuid: string;
  safeOriginalName: string;
  storedFilename: string;
  relativePath: string;
  absolutePath: string;
  sha256Hash: string;
  inspection: AutomatedFileInspectionResult;
}> {
  const { safeOriginalName, extension } = sanitizeAndValidateOriginalFilename(params.originalName);

  if (params.fileSizeBytes <= 0) {
    await safeDeleteUnlinkedFile(params.stagedFilePath);
    throw new AppError('Uploaded artwork file is empty.', 422, 'EMPTY_ARTWORK_FILE');
  }

  if (params.fileSizeBytes > env.ARTWORK_MAX_FILE_BYTES) {
    await safeDeleteUnlinkedFile(params.stagedFilePath);
    throw new AppError(
      `File exceeds configured per-file limit (${Math.round(env.ARTWORK_MAX_FILE_BYTES / (1024 * 1024))} MB).`,
      413,
      'ARTWORK_FILE_TOO_LARGE',
    );
  }

  let inspection: AutomatedFileInspectionResult;
  try {
    const headBuf = await readHeadForInspection(params.stagedFilePath, params.fileSizeBytes, extension);
    inspection = inspectArtworkBufferAndRunPrepress({
      originalFilename: safeOriginalName,
      buffer: headBuf,
      requirements: params.requirements,
    });
  } catch (err) {
    await safeDeleteUnlinkedFile(params.stagedFilePath);
    const msg = err instanceof Error ? err.message : 'Artwork signature validation failed.';
    throw new AppError(msg, 422, 'INVALID_ARTWORK_FILE');
  }

  const sha256Hash = await computeFileSha256Stream(params.stagedFilePath);
  const fileUuid = crypto.randomUUID();
  const storedFilename = `${fileUuid}${extension}`;
  const cleanScope = String(params.scopeFolder).replace(/[^a-zA-Z0-9_-]/g, '');
  const relativePath = path.posix.join(params.targetBucket, cleanScope || 'general', storedFilename);
  const finalAbsPath = resolveSafeArtworkFilePath(relativePath);

  await fsp.mkdir(path.dirname(finalAbsPath), { recursive: true });
  try {
    await fsp.rename(params.stagedFilePath, finalAbsPath);
  } catch {
    // Fallback copy+unlink across filesystems if /tmp differs
    await fsp.copyFile(params.stagedFilePath, finalAbsPath);
    await safeDeleteUnlinkedFile(params.stagedFilePath);
  }

  return {
    fileUuid,
    safeOriginalName,
    storedFilename,
    relativePath,
    absolutePath: finalAbsPath,
    sha256Hash,
    inspection,
  };
}

export async function safeDeleteUnlinkedFile(absPath: string | null | undefined): Promise<void> {
  if (!absPath) return;
  try {
    await fsp.unlink(absPath);
  } catch {
    // Ignore missing cleanup files
  }
}

export async function cleanupStagedFiles(files: { path?: string }[] | undefined): Promise<void> {
  if (!files || files.length === 0) return;
  await Promise.all(files.map((f) => safeDeleteUnlinkedFile(f.path)));
}

export async function copyArtworkFileToOrderScope(params: {
  sourceRelativePath: string;
  targetOrderId: number;
  extension: string;
}): Promise<{
  fileUuid: string;
  storedFilename: string;
  relativePath: string;
  absolutePath: string;
}> {
  const srcAbs = resolveSafeArtworkFilePath(params.sourceRelativePath);
  const fileUuid = crypto.randomUUID();
  const storedFilename = `${fileUuid}${params.extension}`;
  const relativePath = path.posix.join('orders', String(params.targetOrderId), storedFilename);
  const dstAbs = resolveSafeArtworkFilePath(relativePath);
  await fsp.mkdir(path.dirname(dstAbs), { recursive: true });
  await fsp.copyFile(srcAbs, dstAbs);
  return { fileUuid, storedFilename, relativePath, absolutePath: dstAbs };
}
