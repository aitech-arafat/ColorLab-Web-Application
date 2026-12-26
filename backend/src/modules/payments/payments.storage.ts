import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { env } from '../../config/env.js';
import { AppError } from '../../errors/AppError.js';
import { resolveSafePaymentPath, sniffPaymentEvidenceMime } from './payments.pure.js';

export function getPrivatePaymentEvidenceRoot(): string {
  return path.resolve(process.cwd(), env.PAYMENT_EVIDENCE_DIR);
}

export function resolveSafeEvidenceFilePath(relativePath: string): string {
  try {
    return resolveSafePaymentPath(getPrivatePaymentEvidenceRoot(), relativePath);
  } catch {
    throw new AppError('Invalid payment evidence path detected.', 400, 'PATH_TRAVERSAL_BLOCKED');
  }
}

export async function savePrivatePaymentEvidence(params: {
  scopeFolder: string;
  originalName: string;
  buffer: Buffer;
}): Promise<{
  evidenceUuid: string;
  storedFilename: string;
  relativePath: string;
  mimeType: string;
  fileSizeBytes: number;
  sha256Hash: string;
}> {
  if (params.buffer.length > env.PAYMENT_EVIDENCE_MAX_BYTES) {
    throw new AppError(
      `Payment evidence exceeds maximum allowed size (${Math.round(env.PAYMENT_EVIDENCE_MAX_BYTES / (1024 * 1024))} MB).`,
      413,
      'EVIDENCE_TOO_LARGE',
    );
  }

  const ext = path.extname(params.originalName).toLowerCase();
  let mimeType: string;
  try {
    mimeType = sniffPaymentEvidenceMime(params.buffer, params.originalName);
  } catch (err) {
    const code = err instanceof Error ? err.message : 'INVALID_EVIDENCE_FILE';
    throw new AppError(
      'Invalid or unsupported payment evidence file. Allowed: PDF, PNG, JPG, WebP with matching signature.',
      422,
      code,
    );
  }

  const sha256Hash = crypto.createHash('sha256').update(params.buffer).digest('hex');
  const evidenceUuid = crypto.randomUUID();
  const storedFilename = `${evidenceUuid}${ext}`;
  const cleanScope = params.scopeFolder.replace(/[^a-zA-Z0-9_-]/g, '_');
  const relativePath = path.posix.join(cleanScope, storedFilename);
  const absPath = resolveSafeEvidenceFilePath(relativePath);

  await fs.mkdir(path.dirname(absPath), { recursive: true });
  await fs.writeFile(absPath, params.buffer);

  return {
    evidenceUuid,
    storedFilename,
    relativePath,
    mimeType,
    fileSizeBytes: params.buffer.length,
    sha256Hash,
  };
}
