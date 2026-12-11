import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import multer from 'multer';
import { env } from '../../config/env.js';
import { AppError } from '../../errors/AppError.js';
import { sanitizePlainText } from '../../utils/sanitizeText.js';

const ALLOWED_QC_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.pdf']);

export function getQcEvidenceStorageRoot(): string {
  return path.resolve(process.cwd(), env.QC_EVIDENCE_DIR);
}

export function getQcEvidenceTempDir(): string {
  return path.join(getQcEvidenceStorageRoot(), '_tmp');
}

export function resolveSafeQcEvidencePath(relativePath: string): string {
  const root = getQcEvidenceStorageRoot();
  const normalized = String(relativePath || '')
    .replace(/\\/g, '/')
    .replace(/^\/+/, '');
  if (!normalized || normalized.includes('..')) {
    throw new AppError('Invalid private QC evidence storage path.', 400, 'PATH_TRAVERSAL_BLOCKED');
  }
  const resolved = path.resolve(root, normalized);
  if (resolved !== root && !resolved.startsWith(`${root}${path.sep}`)) {
    throw new AppError('Forbidden QC evidence storage path traversal attempt.', 403, 'PATH_TRAVERSAL_BLOCKED');
  }
  return resolved;
}

export async function ensureQcEvidenceDirs(): Promise<void> {
  await fsp.mkdir(getQcEvidenceTempDir(), { recursive: true });
}

export function sanitizeQcFilename(originalName: string): { safeOriginalName: string; extension: string } {
  const base = path.basename(String(originalName || 'evidence')).replace(/[^\w.\-() ]+/g, '_');
  const ext = path.extname(base).toLowerCase();
  if (!ALLOWED_QC_EXTENSIONS.has(ext)) {
    throw new AppError(
      'Only PNG, JPEG, WEBP images or PDF reports are permitted as QC evidence.',
      422,
      'UNSUPPORTED_QC_EVIDENCE_TYPE',
    );
  }
  return {
    safeOriginalName: sanitizePlainText(base, 200) || `qc-evidence${ext}`,
    extension: ext,
  };
}

function detectMimeFromMagicBytes(buf: Buffer, ext: string): string | null {
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return ext === '.png' ? 'image/png' : null;
  }
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : null;
  }
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return ext === '.webp' ? 'image/webp' : null;
  }
  if (buf.length >= 5 && buf.subarray(0, 5).toString('ascii') === '%PDF-') {
    return ext === '.pdf' ? 'application/pdf' : null;
  }
  return null;
}

export const qcEvidenceStreamUpload = multer({
  storage: multer.diskStorage({
    destination(_req, _file, cb) {
      const dir = getQcEvidenceTempDir();
      fsp
        .mkdir(dir, { recursive: true })
        .then(() => cb(null, dir))
        .catch((err) => cb(err as Error, dir));
    },
    filename(_req, file, cb) {
      try {
        const { extension } = sanitizeQcFilename(file.originalname);
        cb(null, `qc-stage-${Date.now()}-${crypto.randomUUID()}${extension}`);
      } catch (err) {
        cb(err as Error, '');
      }
    },
  }),
  limits: {
    fileSize: env.QC_EVIDENCE_MAX_BYTES,
    files: 5,
  },
});

async function computeSha256Stream(absPath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(absPath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', reject);
  });
}

export async function safeDeleteQcFile(absPath: string | null | undefined): Promise<void> {
  if (!absPath) return;
  try {
    await fsp.unlink(absPath);
  } catch {
    // ignore missing
  }
}

export async function validateAndPromoteQcEvidenceFile(params: {
  stagedPath: string;
  originalName: string;
  fileSizeBytes: number;
  jobCardId: number;
}): Promise<{
  evidenceUuid: string;
  safeOriginalName: string;
  storedFilename: string;
  relativePath: string;
  absolutePath: string;
  mimeType: string;
  sha256Hash: string;
}> {
  const { safeOriginalName, extension } = sanitizeQcFilename(params.originalName);
  if (params.fileSizeBytes <= 0) {
    await safeDeleteQcFile(params.stagedPath);
    throw new AppError('QC evidence file is empty.', 422, 'EMPTY_QC_EVIDENCE');
  }
  if (params.fileSizeBytes > env.QC_EVIDENCE_MAX_BYTES) {
    await safeDeleteQcFile(params.stagedPath);
    throw new AppError('QC evidence exceeds maximum allowed file size.', 413, 'QC_EVIDENCE_TOO_LARGE');
  }

  const handle = await fsp.open(params.stagedPath, 'r');
  let head: Buffer;
  try {
    const len = Math.min(params.fileSizeBytes, 64);
    head = Buffer.alloc(len);
    await handle.read(head, 0, len, 0);
  } finally {
    await handle.close();
  }

  const mimeType = detectMimeFromMagicBytes(head, extension);
  if (!mimeType) {
    await safeDeleteQcFile(params.stagedPath);
    throw new AppError(
      'Uploaded QC evidence signature does not match file extension.',
      422,
      'INVALID_QC_EVIDENCE_SIGNATURE',
    );
  }

  const sha256Hash = await computeSha256Stream(params.stagedPath);
  const evidenceUuid = crypto.randomUUID();
  const storedFilename = `${evidenceUuid}${extension}`;
  const relativePath = path.posix.join(`jc-${params.jobCardId}`, storedFilename);
  const absPath = resolveSafeQcEvidencePath(relativePath);
  await fsp.mkdir(path.dirname(absPath), { recursive: true });
  try {
    await fsp.rename(params.stagedPath, absPath);
  } catch {
    await fsp.copyFile(params.stagedPath, absPath);
    await safeDeleteQcFile(params.stagedPath);
  }

  return {
    evidenceUuid,
    safeOriginalName,
    storedFilename,
    relativePath,
    absolutePath: absPath,
    mimeType,
    sha256Hash,
  };
}
