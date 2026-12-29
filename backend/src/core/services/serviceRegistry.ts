import type {
  RegisteredServiceMeta,
  ServiceDescriptor,
  ServiceResolver,
} from '../contracts/index.js';

export class ServiceRegistryError extends Error {
  public readonly code: string;

  constructor(message: string, code: string) {
    super(message);
    this.name = 'ServiceRegistryError';
    this.code = code;
  }
}

/**
 * Lightweight, typed service registry for ColorLab Printers Core.
 * Enforces unique identifiers, dependency validation, topological initialization
 * ordering, required vs. optional resolution, and clean test substitution.
 */
export class ServiceRegistry implements ServiceResolver {
  private readonly descriptors = new Map<string, ServiceDescriptor>();
  private readonly instances = new Map<string, unknown>();
  private readonly overrides = new Map<string, unknown>();
  private initializedOrder: string[] = [];

  register<T>(descriptor: ServiceDescriptor<T>): void {
    const id = descriptor.id.trim();
    if (!id) {
      throw new ServiceRegistryError('Service ID must be a non-empty string.', 'INVALID_SERVICE_ID');
    }
    if (this.descriptors.has(id)) {
      throw new ServiceRegistryError(
        `Duplicate service registration rejected for "${id}".`,
        'DUPLICATE_SERVICE',
      );
    }
    this.descriptors.set(id, {
      ...descriptor,
      id,
      dependencies: descriptor.dependencies ? [...descriptor.dependencies] : [],
      lifetime: descriptor.lifetime ?? 'singleton',
      description: descriptor.description ?? '',
    });
  }

  /**
   * Substitutes a service instance directly (intended for automated tests and diagnostics).
   */
  override<T>(id: string, instance: T): void {
    if (!id.trim()) {
      throw new ServiceRegistryError('Service ID must be a non-empty string.', 'INVALID_SERVICE_ID');
    }
    this.overrides.set(id, instance);
  }

  clearOverrides(): void {
    this.overrides.clear();
  }

  has(id: string): boolean {
    return this.overrides.has(id) || this.instances.has(id) || this.descriptors.has(id);
  }

  get<T>(id: string): T {
    if (this.overrides.has(id)) {
      return this.overrides.get(id) as T;
    }
    if (this.instances.has(id)) {
      return this.instances.get(id) as T;
    }
    const desc = this.descriptors.get(id);
    if (!desc) {
      throw new ServiceRegistryError(`Service "${id}" is not registered.`, 'SERVICE_NOT_FOUND');
    }
    throw new ServiceRegistryError(
      `Service "${id}" is registered but has not been initialized yet.`,
      'SERVICE_NOT_INITIALIZED',
    );
  }

  getOptional<T>(id: string): T | undefined {
    if (this.overrides.has(id)) {
      return this.overrides.get(id) as T;
    }
    if (this.instances.has(id)) {
      return this.instances.get(id) as T;
    }
    return undefined;
  }

  /**
   * Validates all declared dependencies exist and have no cycles, returning
   * a deterministic topological initialization order.
   */
  resolveInitializationOrder(): string[] {
    const visited = new Set<string>();
    const visiting = new Set<string>();
    const order: string[] = [];

    const visit = (id: string, stack: string[]) => {
      if (visited.has(id)) return;
      if (visiting.has(id)) {
        throw new ServiceRegistryError(
          `Circular service dependency detected: ${[...stack, id].join(' -> ')}`,
          'CIRCULAR_DEPENDENCY',
        );
      }
      const desc = this.descriptors.get(id);
      if (!desc) {
        throw new ServiceRegistryError(
          `Missing service dependency "${id}" required by "${stack[stack.length - 1] ?? 'root'}".`,
          'MISSING_DEPENDENCY',
        );
      }
      visiting.add(id);
      for (const dep of desc.dependencies ?? []) {
        if (!this.overrides.has(dep)) {
          visit(dep, [...stack, id]);
        }
      }
      visiting.delete(id);
      visited.add(id);
      order.push(id);
    };

    for (const id of this.descriptors.keys()) {
      visit(id, []);
    }

    return order;
  }

  /**
   * Initializes all registered services in dependency-safe topological order.
   */
  async initializeAll(): Promise<string[]> {
    const order = this.resolveInitializationOrder();
    this.initializedOrder = [];

    for (const id of order) {
      if (this.overrides.has(id)) {
        this.initializedOrder.push(id);
        continue;
      }
      if (this.instances.has(id)) {
        this.initializedOrder.push(id);
        continue;
      }
      const desc = this.descriptors.get(id)!;
      try {
        const instance = await desc.factory(this);
        this.instances.set(id, instance);
        this.initializedOrder.push(id);
      } catch (err) {
        if (desc.required) {
          throw new ServiceRegistryError(
            `Failed to initialize required service "${id}": ${err instanceof Error ? err.message : 'unknown error'}`,
            'SERVICE_INIT_FAILED',
          );
        }
      }
    }

    return [...this.initializedOrder];
  }

  listRegistered(): RegisteredServiceMeta[] {
    return Array.from(this.descriptors.values()).map((d) => ({
      id: d.id,
      name: d.name,
      required: d.required,
      dependencies: [...(d.dependencies ?? [])],
      lifetime: d.lifetime ?? 'singleton',
      initialized: this.overrides.has(d.id) || this.instances.has(d.id),
      description: d.description ?? '',
    }));
  }

  reset(): void {
    this.descriptors.clear();
    this.instances.clear();
    this.overrides.clear();
    this.initializedOrder = [];
  }
}

export const coreServiceRegistry = new ServiceRegistry();
