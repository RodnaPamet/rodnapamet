import type { Database, DeliveredEvent, EventName } from '@rodnapamet/db';

/** Somebody who wants to know when certain things have happened, and does something about them. */
export interface Consumer {
  /** Never changes, because work that waits in the database is kept under this name. */
  readonly name: string;
  readonly events: readonly EventName[];
  /**
   * May run more than once for one event, for example when a server dies right after the work is done.
   * Twice must leave the same as once: tests/consumers.test.ts tries it for every consumer.
   */
  readonly handle: (event: DeliveredEvent, context: Context) => Promise<void>;
}

export interface Context {
  readonly database: Pick<Database, 'withSystem'>;
  /** Fires when the work has to end: somebody else may have taken over, or the server goes down. */
  readonly signal: AbortSignal;
}

/** Everybody who wants events. A new one also needs an example in tests/consumers.test.ts. */
export const CONSUMERS: readonly Consumer[] = [];
