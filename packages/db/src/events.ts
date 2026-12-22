import type { SystemTransaction, ViewerTransaction } from './database.ts';

/** What changed and how, for example "person.renamed". The first word names the aggregate. */
export type EventName = `${string}.${string}`;

/** Ids by name. The database refuses anything else, so an event never tells who somebody is. */
export type EventData = Readonly<Record<string, string>>;

export interface NewEvent {
  readonly name: EventName;
  /** The id of what changed. Events about the same thing arrive in the order they happened. */
  readonly about: string;
  readonly data?: EventData;
}

/**
 * Tells the rest of the system that something has happened. The event is part of the transaction: it
 * goes out if the change is kept, and never otherwise. Call it last, because others who change the
 * same thing wait from here to the end of the transaction.
 */
export async function emit(
  tx: ViewerTransaction | SystemTransaction,
  ...events: readonly NewEvent[]
): Promise<void> {
  await tx.outboxEvent.createMany({
    data: events
      // Always in the same order, so that two transactions never wait for each other.
      .toSorted((a, b) => (a.about < b.about ? -1 : Number(a.about > b.about)))
      .map(({ name, about, data = {} }) => ({
        name,
        data,
        aggregateId: about,
        aggregateType: name.slice(0, name.indexOf('.')),
      })),
  });
}
