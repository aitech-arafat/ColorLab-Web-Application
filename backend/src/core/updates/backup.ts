import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { sha256Hex } from '../modules/packageSecurity.js';
import type { UpdateBackupReferenceRecord, UpdateBackupType, UpdateTargetType } from './types.js';

export interface SnapshotInput {
  backupDir: string;
  targetType: UpdateTargetType | 'bulk';
  targetId: string;
  backupType: UpdateBackupType;
  payload: Record<string, unknown>;
  createdBy: number | null;
  notes?: string;
}

/**
 * Ensures `candidatePath` stays strictly confined inside `rootDir` (path-traversal safe).
 */
export function resolveConfinedBackupPath(rootDir: string, relativeOrAbsPath: string): string {
  const resolvedRoot = path.resolve(process.cwd(), rootDir);
  const resolvedTarget = path.isAbsolute(relativeOrAbsPath)
    ? path.resolve(relativeOrAbsPath)
    : path.resolve(resolvedRoot, relativeOrAbsPath);
  const prefix = resolvedRoot.endsWith(path.sep) ? resolvedRoot : `${resolvedRoot}${path.sep}`;
  if (resolvedTarget !== resolvedRoot && !resolvedTarget.startsWith(prefix)) {
    throw new Error('Backup storage path escapes the configured private backup directory.');
  }
  return resolvedTarget;
}

/**
 * Writes an honest pre-update snapshot (manifest/settings/schema ledger) into the
 * private backup directory and verifies non-zero size + SHA-256 checksum on disk.
 *
 * NOTE: A JSON snapshot is NEVER labeled as a full MySQL database backup.
 */
export async function createVerifiedSnapshotBackup(
  input: SnapshotInput,
): Promise<UpdateBackupReferenceRecord> {
  const backupId = `bkp_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
  const rootDir = path.resolve(process.cwd(), input.backupDir);
  await fs.mkdir(rootDir, { recursive: true });

  const safeTarget = input.targetId.replace(/[^a-z0-9-_]/gi, '_');
  const filename = `${backupId}_${input.targetType}_${safeTarget}_${input.backupType}.json`;
  const fullPath = resolveConfinedBackupPath(input.backupDir, filename);

  const body = JSON.stringify(
    {
      backupId,
      targetType: input.targetType,
      targetId: input.targetId,
      backupType: input.backupType,
      createdAt: new Date().toISOString(),
      fullDatabaseBackupVerified: false,
      snapshot: input.payload,
    },
    null,
    2,
  );

  await fs.writeFile(fullPath, body, { encoding: 'utf8', mode: 0o600 });
  const verification = await verifyBackupFileIntegrity(fullPath, sha256Hex(body));

  return {
    backupId,
    targetType: input.targetType,
    targetId: input.targetId,
    backupType: input.backupType,
    storagePath: fullPath,
    sizeBytes: verification.sizeBytes,
    checksumSha256: verification.actualChecksum ?? sha256Hex(body),
    verified: verification.valid,
    fullDatabaseBackupVerified: false, // Honest: snapshot JSON != full MySQL dump
    notes:
      input.notes ??
      'Pre-update configuration/manifest snapshot only. For core or migration updates, verify a full cPanel/phpMyAdmin MySQL backup separately.',
    createdBy: input.createdBy,
    createdAt: new Date().toISOString(),
  };
}

/**
 * Verifies an existing backup artifact actually exists, is non-empty, and matches
 * its recorded SHA-256 checksum. Never assumes a database row proves backup existence.
 */
export async function verifyBackupFileIntegrity(
  filePath: string,
  expectedChecksum?: string | null,
): Promise<{ valid: boolean; exists: boolean; sizeBytes: number; actualChecksum: string | null; reason?: string }> {
  try {
    const stat = await fs.stat(filePath);
    if (!stat.isFile()) {
      return { valid: false, exists: false, sizeBytes: 0, actualChecksum: null, reason: 'Backup path is not a regular file.' };
    }
    if (stat.size <= 0) {
      return { valid: false, exists: true, sizeBytes: 0, actualChecksum: null, reason: 'Backup file is empty (0 bytes).' };
    }
    const content = await fs.readFile(filePath);
    const actualChecksum = sha256Hex(content);
    if (expectedChecksum && actualChecksum.toLowerCase() !== expectedChecksum.toLowerCase()) {
      return {
        valid: false,
        exists: true,
        sizeBytes: stat.size,
        actualChecksum,
        reason: 'Backup SHA-256 checksum does not match expected value.',
      };
    }
    return { valid: true, exists: true, sizeBytes: stat.size, actualChecksum };
  } catch {
    return {
      valid: false,
      exists: false,
      sizeBytes: 0,
      actualChecksum: null,
      reason: 'Backup file does not exist or is unreadable on disk.',
    };
  }
}

/**
 * Evaluates whether backup prerequisites are satisfied before executing an update.
 */
export function evaluateBackupPrerequisites(params: {
  requiresBackup: boolean;
  hasMigrations: boolean;
  isCoreUpdate: boolean;
  backup: UpdateBackupReferenceRecord | null;
  manualBackupConfirmed: boolean;
}): { satisfied: boolean; status: 'verified' | 'manual_backup_required' | 'missing' | 'invalid'; message: string } {
  if (!params.requiresBackup) {
    return {
      satisfied: true,
      status: 'verified',
      message: 'This update does not declare a mandatory backup prerequisite.',
    };
  }

  if (params.backup && !params.backup.verified) {
    return {
      satisfied: false,
      status: 'invalid',
      message: 'Referenced backup artifact failed integrity verification (missing, empty, or checksum mismatch).',
    };
  }

  if (params.isCoreUpdate || params.hasMigrations) {
    const hasFullDb = Boolean(params.backup?.fullDatabaseBackupVerified && params.backup?.verified);
    if (hasFullDb) {
      return {
        satisfied: true,
        status: 'verified',
        message: 'Verified full database backup attached.',
      };
    }
    if (params.manualBackupConfirmed) {
      return {
        satisfied: true,
        status: 'verified',
        message: 'Administrator confirmed an external full database backup (cPanel/phpMyAdmin). Snapshot backup created as supplement.',
      };
    }
    return {
      satisfied: false,
      status: 'manual_backup_required',
      message:
        'Automated mysqldump backup is not available on this hosting runtime. Create a full MySQL backup via cPanel/phpMyAdmin and confirm before proceeding with core or migration updates.',
    };
  }

  if (params.backup?.verified) {
    return {
      satisfied: true,
      status: 'verified',
      message: 'Verified pre-update snapshot backup attached.',
    };
  }

  return {
    satisfied: false,
    status: 'missing',
    message: 'A verified pre-update backup snapshot is required before proceeding.',
  };
}
