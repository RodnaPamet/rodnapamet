import { randomUUID } from 'node:crypto';
import { receiveContactMessage } from '@rodnapamet/core/contact';
import { memoryPost } from '@rodnapamet/core/testing';
import { emit, type DeliveredEvent } from '@rodnapamet/db';
import { testDatabase, type TestDatabase } from '@rodnapamet/db/testing';
import { VISITOR } from '@rodnapamet/domain';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { CONSUMERS, type Consumer } from '../src/consumer.ts';
import { startWorker } from '../src/worker.ts';
import { testTools } from './tools.ts';
import { expectTwiceIsOnce } from './twice.ts';

/** For each consumer an event that makes it do something, after preparing the database for it. */
const EXAMPLES: Record<string, (db: TestDatabase) => Promise<DeliveredEvent>> = {
  'hand-over-contact-message': async (db) => example(await contactMessage(db)),
  'acknowledge-contact-message': async (db) => example(await contactMessage(db)),
};

async function contactMessage(db: TestDatabase) {
  const id = randomUUID();
  await receiveContactMessage(db, VISITOR, {
    id,
    name: 'Ана',
    email: 'ana@example.org',
    text: 'Здравейте!',
    language: 'bg',
  });
  return id;
}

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

describe('a message to us', () => {
  it('reaches the team first, and then whoever wrote it hears so', async () => {
    const database = await testDatabase();
    const post = memoryPost();
    const id = await contactMessage(database);
    const worker = startWorker({
      database,
      tools: { ...testTools(), post },
      consumers: CONSUMERS,
      log: () => undefined,
      pauseMs: 10,
    });
    onTestFinished(() => worker.stop(0));
    await vi.waitFor(() => {
      expect(post.letters).toHaveLength(2);
    });
    expect(post.letters.map(({ to }) => to)).toEqual(['team@example.org', 'ana@example.org']);
    expect(post.letters.map((letter) => letter.id)).toEqual([`${id}.team`, `${id}.sender`]);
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
