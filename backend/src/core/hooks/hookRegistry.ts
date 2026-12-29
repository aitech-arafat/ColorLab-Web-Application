import type { HookExecutionFailure, HookMetadata } from '../contracts/index.js';

export type ActionHandler<TPayload = unknown> = (payload: TPayload) => void | Promise<void>;
export type FilterHandler<TValue = unknown, TContext = unknown> = (
  value: TValue,
  context: TContext,
) => TValue | Promise<TValue>;

interface RegisteredListener<TFn> {
  id: string;
  owner: string;
  priority: number;
  handler: TFn;
}

export interface ActionDispatchResult {
  hookName: string;
  executedCount: number;
  failures: HookExecutionFailure[];
}

export interface FilterDispatchResult<TValue> {
  hookName: string;
  value: TValue;
  executedCount: number;
  failures: HookExecutionFailure[];
}

export const CORE_EXTENSION_POINTS: readonly HookMetadata[] = [
  {
    name: 'core.bootstrap.completed',
    kind: 'action',
    description: 'Fired once after ColorLab Core finishes predictable bootstrap initialization.',
    owner: 'core',
  },
  {
    name: 'core.admin_navigation.build',
    kind: 'filter',
    description: 'Allows future modules to contribute validated admin navigation entries.',
    owner: 'core',
  },
  {
    name: 'core.public_settings.filter',
    kind: 'filter',
    description: 'Allows safe filtering of non-sensitive public storefront settings.',
    owner: 'core',
  },
  {
    name: 'auth.admin_login.succeeded',
    kind: 'action',
    description: 'Fired when an administrative session is established on /api/v1/admin/auth/login.',
    owner: 'auth',
  },
  {
    name: 'auth.admin_logout.completed',
    kind: 'action',
    description: 'Fired when an administrative session is revoked cleanly.',
    owner: 'auth',
  },
  {
    name: 'order.created',
    kind: 'action',
    description: 'Extension point fired after a printing order is persisted.',
    owner: 'orders',
  },
  {
    name: 'quotation.approved',
    kind: 'action',
    description: 'Extension point fired after a custom printing quotation is approved.',
    owner: 'quotations',
  },
  {
    name: 'artwork.approved',
    kind: 'action',
    description: 'Extension point fired after a customer approves an artwork proof.',
    owner: 'artwork',
  },
  {
    name: 'payment.verified',
    kind: 'action',
    description: 'Extension point fired after a payment record is verified.',
    owner: 'payments',
  },
  {
    name: 'shipment.status_changed',
    kind: 'action',
    description: 'Extension point fired when a delivery shipment transitions state.',
    owner: 'delivery',
  },
  {
    name: 'pricing.quote.filter',
    kind: 'filter',
    description: 'Controlled filter extension point for future pricing extensions (output validated).',
    owner: 'pricing',
  },
  {
    name: 'theme.installed',
    kind: 'action',
    description: 'Fired after a theme package or discovered theme is installed.',
    owner: 'core.themes',
  },
  {
    name: 'theme.before_switch',
    kind: 'action',
    description: 'Fired immediately before the active storefront theme switches.',
    owner: 'core.themes',
  },
  {
    name: 'theme.after_switch',
    kind: 'action',
    description: 'Fired after the active storefront theme switches atomically.',
    owner: 'core.themes',
  },
  {
    name: 'theme.uninstalled',
    kind: 'action',
    description: 'Fired after a non-protected inactive theme is uninstalled.',
    owner: 'core.themes',
  },
  {
    name: 'theme.settings.published',
    kind: 'action',
    description: 'Fired when draft theme Customizer settings are published live.',
    owner: 'core.themes',
  },
  {
    name: 'update.before_execute',
    kind: 'action',
    description: 'Fired before an update plan begins backup and installation steps.',
    owner: 'core.updates',
  },
  {
    name: 'update.after_execute',
    kind: 'action',
    description: 'Fired after an update plan finishes installation and verification.',
    owner: 'core.updates',
  },
];

/**
 * WordPress-inspired typed Actions & Filters registry.
 * Strictly invokes registered in-process TypeScript callbacks with priority ordering,
 * safe error isolation, and output validation. Never executes arbitrary uploaded JS or eval().
 */
export class HookRegistry {
  private readonly actions = new Map<string, RegisteredListener<ActionHandler<unknown>>[]>();
  private readonly filters = new Map<string, RegisteredListener<FilterHandler<unknown, unknown>>[]>();
  private readonly metadata = new Map<string, HookMetadata>();

  constructor(initialMetadata: readonly HookMetadata[] = CORE_EXTENSION_POINTS) {
    for (const meta of initialMetadata) {
      this.metadata.set(`${meta.kind}:${meta.name}`, meta);
    }
  }

  defineHook(meta: HookMetadata): void {
    this.metadata.set(`${meta.kind}:${meta.name}`, meta);
  }

  addAction<TPayload = unknown>(
    hookName: string,
    listenerId: string,
    handler: ActionHandler<TPayload>,
    options: { priority?: number; owner?: string } = {},
  ): () => void {
    const list = this.actions.get(hookName) ?? [];
    const entry: RegisteredListener<ActionHandler<unknown>> = {
      id: listenerId,
      owner: options.owner ?? 'unknown',
      priority: options.priority ?? 10,
      handler: handler as ActionHandler<unknown>,
    };
    const filtered = list.filter((item) => item.id !== listenerId);
    filtered.push(entry);
    filtered.sort((a, b) => a.priority - b.priority || a.id.localeCompare(b.id));
    this.actions.set(hookName, filtered);

    return () => this.removeAction(hookName, listenerId);
  }

  removeAction(hookName: string, listenerId: string): boolean {
    const list = this.actions.get(hookName);
    if (!list) return false;
    const next = list.filter((item) => item.id !== listenerId);
    if (next.length === list.length) return false;
    if (next.length === 0) this.actions.delete(hookName);
    else this.actions.set(hookName, next);
    return true;
  }

  addFilter<TValue = unknown, TContext = unknown>(
    hookName: string,
    listenerId: string,
    handler: FilterHandler<TValue, TContext>,
    options: { priority?: number; owner?: string } = {},
  ): () => void {
    const list = this.filters.get(hookName) ?? [];
    const entry: RegisteredListener<FilterHandler<unknown, unknown>> = {
      id: listenerId,
      owner: options.owner ?? 'unknown',
      priority: options.priority ?? 10,
      handler: handler as FilterHandler<unknown, unknown>,
    };
    const filtered = list.filter((item) => item.id !== listenerId);
    filtered.push(entry);
    filtered.sort((a, b) => a.priority - b.priority || a.id.localeCompare(b.id));
    this.filters.set(hookName, filtered);

    return () => this.removeFilter(hookName, listenerId);
  }

  removeFilter(hookName: string, listenerId: string): boolean {
    const list = this.filters.get(hookName);
    if (!list) return false;
    const next = list.filter((item) => item.id !== listenerId);
    if (next.length === list.length) return false;
    if (next.length === 0) this.filters.delete(hookName);
    else this.filters.set(hookName, next);
    return true;
  }

  async doAction<TPayload = unknown>(
    hookName: string,
    payload: TPayload,
  ): Promise<ActionDispatchResult> {
    const list = [...(this.actions.get(hookName) ?? [])];
    const failures: HookExecutionFailure[] = [];
    let executedCount = 0;

    for (const listener of list) {
      executedCount += 1;
      try {
        await listener.handler(payload);
      } catch (err) {
        failures.push({
          hookName,
          listenerId: listener.id,
          errorMessage: err instanceof Error ? err.message : 'Hook execution failed.',
        });
      }
    }

    return { hookName, executedCount, failures };
  }

  async applyFilters<TValue, TContext = undefined>(
    hookName: string,
    initialValue: TValue,
    context?: TContext,
    validator?: (candidate: unknown) => candidate is TValue,
  ): Promise<FilterDispatchResult<TValue>> {
    const list = [...(this.filters.get(hookName) ?? [])];
    const failures: HookExecutionFailure[] = [];
    let current: TValue = initialValue;
    let executedCount = 0;

    for (const listener of list) {
      executedCount += 1;
      try {
        const candidate = await listener.handler(current, context);
        if (validator && !validator(candidate)) {
          failures.push({
            hookName,
            listenerId: listener.id,
            errorMessage: 'Filter output rejected by validator; preserving previous safe value.',
          });
          continue;
        }
        current = candidate as TValue;
      } catch (err) {
        failures.push({
          hookName,
          listenerId: listener.id,
          errorMessage: err instanceof Error ? err.message : 'Filter execution failed.',
        });
      }
    }

    return { hookName, value: current, executedCount, failures };
  }

  listDefinedHooks(): HookMetadata[] {
    return Array.from(this.metadata.values());
  }

  getListenerSummary(): {
    actions: Record<string, string[]>;
    filters: Record<string, string[]>;
  } {
    const actions: Record<string, string[]> = {};
    for (const [name, list] of this.actions.entries()) {
      actions[name] = list.map((l) => `${l.id}@${l.priority}`);
    }
    const filters: Record<string, string[]> = {};
    for (const [name, list] of this.filters.entries()) {
      filters[name] = list.map((l) => `${l.id}@${l.priority}`);
    }
    return { actions, filters };
  }

  clearListeners(): void {
    this.actions.clear();
    this.filters.clear();
  }
}

export const coreHookRegistry = new HookRegistry();
