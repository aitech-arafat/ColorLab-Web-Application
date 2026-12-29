import type { ModuleLifecycleState } from './types.js';

/**
 * Authoritative allowed transitions for the Module Lifecycle State Machine.
 */
export const ALLOWED_MODULE_TRANSITIONS: Readonly<
  Record<ModuleLifecycleState, readonly ModuleLifecycleState[]>
> = Object.freeze({
  discovered: ['installing', 'incompatible', 'failed'],
  installing: ['installed', 'inactive', 'failed', 'recovery_required'],
  installed: ['inactive', 'activating', 'uninstalling', 'updating', 'incompatible', 'failed'],
  inactive: ['activating', 'uninstalling', 'updating', 'incompatible', 'failed'],
  activating: ['active', 'inactive', 'failed', 'recovery_required'],
  active: ['deactivating', 'updating', 'failed', 'recovery_required', 'incompatible'],
  deactivating: ['inactive', 'active', 'failed', 'recovery_required'],
  updating: ['active', 'inactive', 'failed', 'recovery_required', 'incompatible'],
  uninstalling: ['discovered', 'inactive', 'failed', 'recovery_required'],
  incompatible: ['updating', 'uninstalling', 'inactive', 'recovery_required'],
  failed: ['inactive', 'activating', 'deactivating', 'uninstalling', 'recovery_required', 'incompatible'],
  recovery_required: ['inactive', 'active', 'uninstalling', 'failed'],
});

export function canTransitionModuleState(
  from: ModuleLifecycleState,
  to: ModuleLifecycleState,
): boolean {
  if (from === to) return true;
  return ALLOWED_MODULE_TRANSITIONS[from]?.includes(to) ?? false;
}

export class ModuleLifecycleError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly httpStatus = 409,
  ) {
    super(message);
    this.name = 'ModuleLifecycleError';
  }
}

export function assertValidModuleTransition(
  moduleId: string,
  from: ModuleLifecycleState,
  to: ModuleLifecycleState,
): void {
  if (!canTransitionModuleState(from, to)) {
    throw new ModuleLifecycleError(
      'MODULE_INVALID_TRANSITION',
      `Invalid lifecycle transition for module "${moduleId}": ${from} -> ${to}.`,
      409,
    );
  }
}

/**
 * In-process lock preventing concurrent lifecycle mutations on the same module
 * or conflicting dependency group. (DB-level uniqueness & operation records
 * complement this for multi-step recovery across restarts.)
 */
export class ModuleOperationLock {
  private readonly locks = new Map<string, { operationId: string; operation: string; acquiredAt: number }>();

  acquire(moduleIds: readonly string[], operationId: string, operation: string): void {
    const acquired: string[] = [];
    for (const id of moduleIds) {
      const existing = this.locks.get(id);
      if (existing) {
        for (const rollbackId of acquired) {
          this.locks.delete(rollbackId);
        }
        throw new ModuleLifecycleError(
          'MODULE_OPERATION_IN_PROGRESS',
          `Another lifecycle operation ("${existing.operation}") is already running for module "${id}".`,
          409,
        );
      }
      this.locks.set(id, { operationId, operation, acquiredAt: Date.now() });
      acquired.push(id);
    }
  }

  release(moduleIds: readonly string[], operationId: string): void {
    for (const id of moduleIds) {
      const existing = this.locks.get(id);
      if (existing && existing.operationId === operationId) {
        this.locks.delete(id);
      }
    }
  }

  isLocked(moduleId: string): boolean {
    return this.locks.has(moduleId);
  }

  listLocked(): Array<{ moduleId: string; operationId: string; operation: string; acquiredAt: number }> {
    return Array.from(this.locks.entries()).map(([moduleId, meta]) => ({
      moduleId,
      ...meta,
    }));
  }
}

export function isInterruptedState(state: ModuleLifecycleState): boolean {
  return (
    state === 'installing' ||
    state === 'activating' ||
    state === 'deactivating' ||
    state === 'updating' ||
    state === 'uninstalling'
  );
}

export function computeRecoveryTargetState(
  state: ModuleLifecycleState,
  previouslyActive: boolean,
): ModuleLifecycleState {
  if (!isInterruptedState(state)) return state;
  if (state === 'activating') return 'inactive';
  if (state === 'deactivating') return previouslyActive ? 'active' : 'inactive';
  if (state === 'installing') return 'failed';
  return 'recovery_required';
}
