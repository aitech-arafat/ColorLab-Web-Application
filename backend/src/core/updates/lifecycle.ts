import fs from 'node:fs/promises';
import path from 'node:path';
import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { getPool } from '../../config/database.js';
import { UpdateEngineError, type UpdateLifecycleState } from './types.js';

/**
 * Exhaustive 21-state transition matrix for Central Update Engine operations.
 */
export const ALLOWED_UPDATE_TRANSITIONS: Readonly<
  Record<UpdateLifecycleState, ReadonlyArray<UpdateLifecycleState>>
> = Object.freeze({
  discovered: ['checked', 'validating', 'failed'],
  checked: ['downloading', 'validating', 'awaiting_confirmation', 'failed'],
  downloading: ['downloaded', 'failed'],
  downloaded: ['validating', 'failed'],
  validating: ['validated', 'failed'],
  validated: ['awaiting_confirmation', 'backing_up', 'staging', 'failed'],
  awaiting_confirmation: ['backing_up', 'staging', 'failed'],
  backing_up: ['backup_verified', 'failed'],
  backup_verified: ['maintenance_enabled', 'staging', 'installing', 'failed'],
  maintenance_enabled: ['staging', 'installing', 'rolling_back', 'failed'],
  staging: ['installing', 'verifying', 'rolling_back', 'failed'],
  installing: ['migrating', 'seeding', 'restarting', 'verifying', 'rolling_back', 'failed'],
  migrating: ['seeding', 'restarting', 'verifying', 'rolling_back', 'recovery_required', 'failed'],
  seeding: ['restarting', 'verifying', 'rolling_back', 'recovery_required', 'failed'],
  restarting: ['verifying', 'recovery_required', 'failed'],
  verifying: ['completed', 'rolling_back', 'recovery_required', 'failed'],
  completed: [],
  failed: ['rolling_back', 'recovery_required', 'checked', 'validating'],
  rolling_back: ['rolled_back', 'recovery_required', 'failed'],
  rolled_back: ['checked', 'validating'],
  recovery_required: ['rolled_back', 'completed', 'failed'],
});

export const INTERRUPTED_UPDATE_STATES: ReadonlySet<UpdateLifecycleState> = new Set([
  'downloading',
  'validating',
  'backing_up',
  'maintenance_enabled',
  'staging',
  'installing',
  'migrating',
  'seeding',
  'restarting',
  'verifying',
  'rolling_back',
]);

export function canTransitionUpdateState(
  from: UpdateLifecycleState,
  to: UpdateLifecycleState,
): boolean {
  if (from === to) return true;
  return ALLOWED_UPDATE_TRANSITIONS[from]?.includes(to) ?? false;
}

export function assertValidUpdateTransition(
  from: UpdateLifecycleState,
  to: UpdateLifecycleState,
): void {
  if (!canTransitionUpdateState(from, to)) {
    throw new UpdateEngineError(
      'UPDATE_INVALID_TRANSITION',
      `Invalid update state transition from "${from}" to "${to}".`,
      409,
      { from, to },
    );
  }
}

export function isInterruptedUpdateState(state: UpdateLifecycleState): boolean {
  return INTERRUPTED_UPDATE_STATES.has(state);
}

/**
 * Classifies recovery actions for an operation interrupted by crash/restart/timeout.
 */
export function analyzeInterruptedOperation(state: UpdateLifecycleState): {
  needsRecovery: boolean;
  safeNextState: UpdateLifecycleState;
  requiresManualInspection: boolean;
  guidance: string;
} {
  if (!isInterruptedUpdateState(state)) {
    return {
      needsRecovery: false,
      safeNextState: state,
      requiresManualInspection: false,
      guidance: 'Operation is in a settled state.',
    };
  }
  if (state === 'migrating' || state === 'seeding') {
    return {
      needsRecovery: true,
      safeNextState: 'recovery_required',
      requiresManualInspection: true,
      guidance:
        'Interrupted during database migration or seeding. MySQL DDL commits implicitly; inspect schema_migrations and verify database state before retrying.',
    };
  }
  if (state === 'installing' || state === 'rolling_back') {
    return {
      needsRecovery: true,
      safeNextState: 'recovery_required',
      requiresManualInspection: true,
      guidance:
        'Interrupted while modifying files. Verify staged backup integrity, restore target files if needed, and rerun health checks.',
    };
  }
  if (state === 'restarting' || state === 'verifying') {
    return {
      needsRecovery: true,
      safeNextState: 'verifying',
      requiresManualInspection: false,
      guidance: 'Server restarted or paused during verification; safe to run post-update health verification.',
    };
  }
  return {
    needsRecovery: true,
    safeNextState: 'failed',
    requiresManualInspection: false,
    guidance:
      'Interrupted prior to file replacement or database changes. Safe to mark failed, release locks, and retry after checking prerequisites.',
  };
}

const DB_LOCK_NAME = 'colorlab_printers_update_engine';

/**
 * Durable update lock combining:
 * 1. In-memory mutex (prevents concurrent calls inside same Node process)
 * 2. Filesystem lockfile under stagingDir (coordinates across processes on shared hosting)
 * 3. MySQL advisory lock GET_LOCK when DB pool is active
 */
export class DurableUpdateLock {
  private heldBy: string | null = null;
  private lockFilePath: string | null = null;
  private dbConn: PoolConnection | null = null;

  constructor(private readonly stagingDir: string) {}

  isLocked(): boolean {
    return this.heldBy !== null;
  }

  getOwner(): string | null {
    return this.heldBy;
  }

  async acquire(operationId: string): Promise<void> {
    if (this.heldBy) {
      throw new UpdateEngineError(
        'UPDATE_LOCK_BUSY',
        `Another update operation (${this.heldBy}) is currently running.`,
        409,
        { activeOperationId: this.heldBy },
      );
    }

    // Filesystem lockfile (exclusive O_EXCL creation)
    const lockDir = path.resolve(process.cwd(), this.stagingDir);
    await fs.mkdir(lockDir, { recursive: true });
    const filePath = path.join(lockDir, '.update.lock');
    const payload = JSON.stringify({
      operationId,
      pid: process.pid,
      acquiredAt: new Date().toISOString(),
    });

    try {
      const handle = await fs.open(filePath, 'wx');
      await handle.writeFile(payload, 'utf8');
      await handle.close();
      this.lockFilePath = filePath;
    } catch (err) {
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code === 'EEXIST') {
        throw new UpdateEngineError(
          'UPDATE_LOCK_BUSY',
          'Update lockfile exists from another active or interrupted operation. Inspect Recovery before clearing.',
          409,
          { lockFilePath: filePath },
        );
      }
      throw err;
    }

    // Optional MySQL advisory lock when DB is connected
    const pool = getPool();
    if (pool) {
      try {
        const conn = await pool.getConnection();
        const [rows] = await conn.query<RowDataPacket[]>(
          'SELECT GET_LOCK(?, 2) AS acquired',
          [DB_LOCK_NAME],
        );
        if (Number(rows[0]?.acquired ?? 0) !== 1) {
          conn.release();
          await this.cleanupFileLock();
          throw new UpdateEngineError(
            'UPDATE_LOCK_BUSY',
            'Database update lock is currently held by another process.',
            409,
          );
        }
        this.dbConn = conn;
      } catch (err) {
        if (err instanceof UpdateEngineError) throw err;
        // If DB momentarily unavailable, keep file + memory lock honestly
      }
    }

    this.heldBy = operationId;
  }

  async release(): Promise<void> {
    if (this.dbConn) {
      try {
        await this.dbConn.query('SELECT RELEASE_LOCK(?)', [DB_LOCK_NAME]);
      } catch {
        // Best effort release
      } finally {
        this.dbConn.release();
        this.dbConn = null;
      }
    }
    await this.cleanupFileLock();
    this.heldBy = null;
  }

  async clearStaleFileLock(): Promise<boolean> {
    const filePath = path.join(path.resolve(process.cwd(), this.stagingDir), '.update.lock');
    try {
      await fs.unlink(filePath);
      if (this.lockFilePath === filePath) this.lockFilePath = null;
      this.heldBy = null;
      return true;
    } catch {
      return false;
    }
  }

  private async cleanupFileLock(): Promise<void> {
    if (!this.lockFilePath) return;
    try {
      await fs.unlink(this.lockFilePath);
    } catch {
      // File may already be removed
    } finally {
      this.lockFilePath = null;
    }
  }
}
