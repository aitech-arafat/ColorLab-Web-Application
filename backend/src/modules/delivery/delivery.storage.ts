import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { env } from '../../config/env.js';
import { AppError } from '../../errors/AppError.js';
import { resolveSafeDeliveryPath, sniffDeliveryEvidenceMime } from './delivery.pure.js';

export function getPrivateDeliveryEvidenceRoot(): string {
  return path.resolve(process.cwd(), env.DELIVERY_EVIDENCE_DIR);
}

export function resolveSafeDeliveryEvidencePath(relativePath: string): string {
  try {
    return resolveSafeDeliveryPath(getPrivateDeliveryEvidenceRoot(), relativePath);
  } catch {
    throw new AppError('Invalid delivery evidence path detected.', 400, 'PATH_TRAVERSAL_BLOCKED');
  }
}

export async function savePrivateDeliveryEvidence(params: {
  shipmentId: number;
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
  if (params.buffer.length > env.DELIVERY_EVIDENCE_MAX_BYTES) {
    throw new AppError(
      `Delivery evidence exceeds maximum allowed size (${Math.round(env.DELIVERY_EVIDENCE_MAX_BYTES / (1024 * 1024))} MB).`,
      413,
      'EVIDENCE_TOO_LARGE',
    );
  }

  const ext = path.extname(params.originalName).toLowerCase();
  let mimeType: string;
  try {
    mimeType = sniffDeliveryEvidenceMime(params.buffer, params.originalName);
  } catch (err) {
    const code = err instanceof Error ? err.message : 'INVALID_EVIDENCE_FILE';
    throw new AppError(
      'Invalid or unsupported delivery evidence file. Allowed: PDF, PNG, JPG, WebP with matching signature.',
      422,
      code,
    );
  }

  const sha256Hash = crypto.createHash('sha256').update(params.buffer).digest('hex');
  const evidenceUuid = crypto.randomUUID();
  const storedFilename = `${evidenceUuid}${ext}`;
  const relativePath = path.posix.join(`shipment_${params.shipmentId}`, storedFilename);
  const absPath = resolveSafeDeliveryEvidencePath(relativePath);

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
