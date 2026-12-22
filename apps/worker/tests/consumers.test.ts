import { randomUUID } from 'node:crypto';
import { emit, type DeliveredEvent } from '@rodnapamet/db';
import { testDatabase, type TestDatabase } from '@rodnapamet/db/testing';
import { describe, expect, it } from 'vitest';
import { CONSUMERS, type Consumer } from '../src/consumer.ts';
import { expectTwiceIsOnce } from './twice.ts';

/** For each consumer an event that makes it do something, after preparing the database for it. */
const EXAMPLES: Record<string, (db: TestDatabase) => Promise<DeliveredEvent>> = {};

const example = (about = randomUUID()): DeliveredEvent => ({
  id: randomUUID(),
  name: 'village.renamed',
  about,
  data: {},
  createdAt: new Date(),
});

describe('every consumer', () => {
  it('has an example', () => {
    expect(Object.keys(EXAMPLES).toSorted()).toEqual(CONSUMERS.map(({ name }) => name).toSorted());
  });

  it.each(CONSUMERS)('$name leaves the same after two times as after one', async (consumer) => {
    const db = await testDatabase();
    await expectTwiceIsOnce(db, consumer, (await EXAMPLES[consumer.name]?.(db)) ?? example());
  });
});

describe('the proof', () => {
  const consumer = (handle: Consumer['handle']): Consumer => ({
    name: 'test',
    events: ['village.renamed'],
    handle,
  });
  const emits = consumer((event, { database }) =>
    database.withSystem('Test', (tx) => emit(tx, { name: 'village.seen', about: event.about })),
  );

  it('notices a consumer that does its work twice', async () => {
    const db = await testDatabase();
    await expect(expectTwiceIsOnce(db, emits, example())).rejects.toThrow('to deeply equal');
  });

  it('accepts one that first looks whether it is done', async () => {
    const db = await testDatabase();
    const careful = consumer((event, { database }) =>
      database.withSystem('Test', async (tx) => {
        const seen = { name: 'village.seen', about: event.about } as const;
        const done = await tx.outboxEvent.count({ where: { aggregateId: seen.about } });
        if (done === 0) await emit(tx, seen);
      }),
    );
    await expectTwiceIsOnce(db, careful, example());
  });

  it('does not accept an example in which nothing happens', async () => {
    const db = await testDatabase();
    const idle = consumer(() => Promise.resolve());
    await expect(expectTwiceIsOnce(db, idle, example())).rejects.toThrow('must make the consumer');
  });
});
