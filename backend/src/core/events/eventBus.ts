import crypto from 'node:crypto';
import type { DomainEventEnvelope } from '../contracts/index.js';

export type DomainEventHandler<TPayload = unknown> = (
  event: DomainEventEnvelope<TPayload>,
) => void | Promise<void>;

interface RegisteredSubscriber {
  id: string;
  owner: string;
  handler: DomainEventHandler<unknown>;
}

export interface EventDispatchSummary {
  eventName: string;
  eventId: string;
  correlationId: string;
  deliveredCount: number;
  failedSubscribers: Array<{ subscriberId: string; errorMessage: string }>;
}

/**
 * Lightweight typed domain event bus for decoupled cross-module communication.
 * Supports correlation IDs, subscriber error isolation, and transaction-aware
 * deferred dispatch via EventOutboxBuffer.
 */
export class DomainEventBus {
  private readonly subscribers = new Map<string, RegisteredSubscriber[]>();

  subscribe<TPayload = unknown>(
    eventName: string,
    subscriberId: string,
    handler: DomainEventHandler<TPayload>,
    options: { owner?: string } = {},
  ): () => void {
    const list = this.subscribers.get(eventName) ?? [];
    const next = list.filter((s) => s.id !== subscriberId);
    next.push({
      id: subscriberId,
      owner: options.owner ?? 'unknown',
      handler: handler as DomainEventHandler<unknown>,
    });
    this.subscribers.set(eventName, next);
    return () => this.unsubscribe(eventName, subscriberId);
  }

  unsubscribe(eventName: string, subscriberId: string): boolean {
    const list = this.subscribers.get(eventName);
    if (!list) return false;
    const next = list.filter((s) => s.id !== subscriberId);
    if (next.length === list.length) return false;
    if (next.length === 0) this.subscribers.delete(eventName);
    else this.subscribers.set(eventName, next);
    return true;
  }

  createEnvelope<TPayload>(params: {
    eventName: string;
    payload: TPayload;
    sourceModule: string;
    correlationId?: string;
    actorUserId?: number | null;
  }): DomainEventEnvelope<TPayload> {
    return {
      eventId: crypto.randomUUID(),
      eventName: params.eventName,
      occurredAt: new Date().toISOString(),
      correlationId: params.correlationId || crypto.randomUUID(),
      actorUserId: params.actorUserId ?? null,
      sourceModule: params.sourceModule,
      payload: params.payload,
    };
  }

  async publish<TPayload>(params: {
    eventName: string;
    payload: TPayload;
    sourceModule: string;
    correlationId?: string;
    actorUserId?: number | null;
  }): Promise<EventDispatchSummary> {
    const envelope = this.createEnvelope(params);
    return this.dispatchEnvelope(envelope);
  }

  async dispatchEnvelope<TPayload>(
    envelope: DomainEventEnvelope<TPayload>,
  ): Promise<EventDispatchSummary> {
    const list = [...(this.subscribers.get(envelope.eventName) ?? [])];
    const failedSubscribers: Array<{ subscriberId: string; errorMessage: string }> = [];
    let deliveredCount = 0;

    for (const sub of list) {
      deliveredCount += 1;
      try {
        await sub.handler(envelope);
      } catch (err) {
        failedSubscribers.push({
          subscriberId: sub.id,
          errorMessage: err instanceof Error ? err.message : 'Subscriber handler failed.',
        });
      }
    }

    return {
      eventName: envelope.eventName,
      eventId: envelope.eventId,
      correlationId: envelope.correlationId,
      deliveredCount,
      failedSubscribers,
    };
  }

  /**
   * Creates a transaction-scoped deferred buffer so domain events are dispatched
   * only AFTER the surrounding MySQL transaction commits successfully.
   */
  createTransactionBuffer(): TransactionEventBuffer {
    return new TransactionEventBuffer(this);
  }

  listEventNames(): string[] {
    return Array.from(this.subscribers.keys()).sort();
  }

  clearSubscribers(): void {
    this.subscribers.clear();
  }
}

export class TransactionEventBuffer {
  private readonly pending: DomainEventEnvelope<unknown>[] = [];

  constructor(private readonly bus: DomainEventBus) {}

  enqueue<TPayload>(params: {
    eventName: string;
    payload: TPayload;
    sourceModule: string;
    correlationId?: string;
    actorUserId?: number | null;
  }): DomainEventEnvelope<TPayload> {
    const envelope = this.bus.createEnvelope(params);
    this.pending.push(envelope);
    return envelope;
  }

  get pendingCount(): number {
    return this.pending.length;
  }

  async flushAfterCommit(): Promise<EventDispatchSummary[]> {
    const batch = this.pending.splice(0, this.pending.length);
    const results: EventDispatchSummary[] = [];
    for (const env of batch) {
      results.push(await this.bus.dispatchEnvelope(env));
    }
    return results;
  }

  discardOnRollback(): void {
    this.pending.length = 0;
  }
}

export const coreEventBus = new DomainEventBus();
