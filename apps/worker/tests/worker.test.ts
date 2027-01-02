import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import path from 'node:path';
import { memoryPost } from '@rodnapamet/core/testing';
import { emit } from '@rodnapamet/db';
import { newMember, testDatabase, type TestDatabase } from '@rodnapamet/db/testing';
import { EXAMPLES, plantExamples } from '@rodnapamet/db/testing/examples';
import { plantAreas } from '@rodnapamet/db/testing/planters';
import { VISITOR } from '@rodnapamet/domain';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import type { LogRecord } from '@rodnapamet/core/log';
import { CONSUMERS, type Consumer } from '../src/consumer.ts';
import { testTools } from './tools.ts';
import { secondsAfter, startWorker, type WorkerOptions } from '../src/worker.ts';

const rename = (db: TestDatabase, about: string, data = {}) =>
  db.withViewer(newMember(), (tx) => emit(tx, { name: 'village.renamed', about, data }));

/** Starts a worker that hardly ever pauses, and stops it when the test ends. */
function start(
  database: TestDatabase,
  handle: Consumer['handle'],
  options: Partial<WorkerOptions> = {},
) {
  const records: LogRecord[] = [];
  const consumer: Consumer = {
    name: 'search',
    events: ['village.renamed'],
    duty: 'rest',
    handle,
  };
  const worker = startWorker({
    database,
    tools: testTools(),
    consumers: [consumer],
    // The watch has tests of its own.
    log: (record) => {
      if (record.task !== 'watch') records.push(record);
    },
    pauseMs: 10,
    ...options,
  });
  onTestFinished(() => worker.stop(0));
  const outcomes = () =>
    records.map((record) => ('outcome' in record ? record.outcome : record.task));
  return { worker, records, outcomes };
}

/** Lets time pass for everything that waits. */
const later = ({ admin }: TestDatabase) =>
  admin.query("UPDATE delivery SET due_at = due_at - interval '1 day'");

describe('a worker', () => {
  it('hands each event to its consumer and writes one line about it', async () => {
    const db = await testDatabase();
    const about = randomUUID();
    await rename(db, about);
    const handle = vi.fn<Consumer['handle']>().mockResolvedValue();
    const { records } = start(db, handle);
    await vi.waitFor(() => {
      expect(records).toHaveLength(1);
    });
    expect(handle).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ name: 'village.renamed', about }),
      expect.objectContaining({ signal: expect.any(AbortSignal) as AbortSignal }),
    );
    expect(records[0]).toEqual({
      consumer: 'search',
      event: 'village.renamed',
      position: expect.any(Number) as number,
      attempt: 1,
      outcome: 'done',
      milliseconds: expect.any(Number) as number,
    });
  });

  it('always has a hand for what is quick, however many books wait', async () => {
    const db = await testDatabase();
    const books = Array.from({ length: 6 }, () => randomUUID());
    for (const book of books) await rename(db, book);
    const { promise: read, resolve: finish } = Promise.withResolvers<undefined>();
    const slow = vi.fn(() => read);
    const quick = vi.fn<Consumer['handle']>().mockResolvedValue();
    const { outcomes } = start(db, slow, {
      hands: 3,
      consumers: [
        { name: 'books', events: ['village.renamed'], duty: 'rest', isSlow: true, handle: slow },
        { name: 'letters', events: ['archive_file.arrived'], duty: 'rest', handle: quick },
      ],
    });
    await vi.waitFor(() => {
      expect(slow).toHaveBeenCalledTimes(2);
    });
    await db.withViewer(newMember(), (tx) =>
      emit(tx, { name: 'archive_file.arrived', about: randomUUID() }),
    );
    await vi.waitFor(() => {
      expect(quick).toHaveBeenCalledOnce();
    });
    expect(slow, 'the third hand never takes one').toHaveBeenCalledTimes(2);

    finish(undefined);
    await vi.waitFor(() => {
      expect(outcomes()).toHaveLength(7);
    });
  });

  it('does one heavy thing at a time, and other slow ones beside it', async () => {
    const db = await testDatabase();
    for (let count = 0; count < 3; count += 1) await rename(db, randomUUID());
    const { promise: heard, resolve: finish } = Promise.withResolvers<undefined>();
    const heavy = vi.fn(() => heard);
    const slow = vi.fn<Consumer['handle']>().mockResolvedValue();
    const events = ['village.renamed'] as const;
    const { outcomes } = start(db, heavy, {
      hands: 3,
      consumers: [
        { name: 'recordings', events, duty: 'rest', isSlow: true, isHeavy: true, handle: heavy },
        { name: 'books', events, duty: 'rest', isSlow: true, handle: slow },
      ],
    });
    await vi.waitFor(() => {
      expect(slow).toHaveBeenCalledTimes(3);
      expect(heavy).toHaveBeenCalledOnce();
    });

    finish(undefined);
    await vi.waitFor(() => {
      expect(outcomes()).toHaveLength(6);
    });
    expect(heavy).toHaveBeenCalledTimes(3);
  });

  it('does everything with its only hand', async () => {
    const db = await testDatabase();
    await rename(db, randomUUID());
    const handle = vi.fn<Consumer['handle']>().mockResolvedValue();
    const consumers = [
      { name: 'books', events: ['village.renamed'], duty: 'rest', isSlow: true, handle } as const,
    ];
    start(db, handle, { hands: 1, consumers });
    await vi.waitFor(() => {
      expect(handle).toHaveBeenCalledOnce();
    });
  });

  it('keeps the order for one thing with many hands and several workers', async () => {
    const db = await testDatabase({ maxConnections: 10 });
    const things = [randomUUID(), randomUUID(), randomUUID()];
    const steps = Array.from({ length: 6 }, () => randomUUID());
    for (const to of steps) for (const about of things) await rename(db, about, { to });
    const seen: string[] = [];
    const busy = new Set<string>();
    const handle: Consumer['handle'] = async ({ about, data }) => {
      expect(busy).not.toContain(about);
      busy.add(about);
      await new Promise((resolve) => setTimeout(resolve, 3));
      seen.push(`${about} ${data['to'] ?? ''}`);
      busy.delete(about);
    };
    start(db, handle);
    start(db, handle);
    await vi.waitFor(() => {
      expect(seen).toHaveLength(18);
    }, 5000);
    for (const about of things) {
      const order = seen.filter((line) => line.startsWith(about));
      expect(order).toEqual(steps.map((to) => `${about} ${to}`));
    }
  });

  it('deletes whoever has left us, and keeps in mind who it was', async () => {
    const db = await testDatabase();
    const { id } = newMember();
    const tools = testTools();
    const now = tools.clock.now();
    await db.withSystem('Prepare a test', async (tx) => {
      const email = 'ana@example.org';
      await tx.member.createMany({ data: { id, email, language: 'bg', createdAt: now } });
      await tx.departure.createMany({ data: { memberId: id, dueAt: now } });
    });
    start(db, vi.fn(), { tools, consumers: CONSUMERS });
    await vi.waitFor(async () => {
      expect(await tools.files.read(`gone/members/${id}`)).toBeDefined();
    });
    expect((await db.admin.query('SELECT FROM member')).rowCount).toBe(0);
  });

  it('writes an item into the search anew when its entry is old', async () => {
    const db = await testDatabase();
    await plantAreas(db);
    await plantExamples(db.admin, '12');
    await db.admin.query(
      `INSERT INTO archive_entry (item_id, published_at, facets, words, asked_at)
       VALUES ($1, now(), '{kind:photo}', '', '2026-01-01')`,
      [EXAMPLES.photo],
    );
    start(db, vi.fn(), { consumers: CONSUMERS });
    await vi.waitFor(async () => {
      const { rows } = await db.admin.query('SELECT facets FROM archive_entry');
      expect(rows).toEqual([{ facets: expect.arrayContaining(['place:12', 'decade:1910']) as [] }]);
    });
  });

  it('reminds the team of requests that have waited for long', async () => {
    const db = await testDatabase();
    const post = memoryPost();
    const tools = { ...testTools(), post };
    const now = tools.clock.now();
    await db.withViewer(VISITOR, (tx) => {
      const asked = { name: 'Ана', email: 'ana@example.org', details: 'Здравейте!' };
      const about = { language: 'bg', subject: 'self', wish: 'copy' } as const;
      return tx.dataRequest.createMany({
        data: { id: randomUUID(), ...asked, ...about, createdAt: now },
      });
    });
    await db.withSystem('Prepare a test', (tx) =>
      tx.dataRequest.updateMany({ data: { confirmedAt: now, answerBy: now } }),
    );
    start(db, vi.fn(), { tools });
    await vi.waitFor(() => {
      expect(post.letters.map(({ to }) => to)).toEqual([tools.teamMailbox]);
    });
  });

  it('refuses two consumers with one name', async () => {
    const db = await testDatabase();
    const consumer: Consumer = {
      name: 'a',
      events: [],
      duty: 'rest',
      handle: () => Promise.resolve(),
    };
    expect(() => start(db, consumer.handle, { consumers: [consumer, consumer] })).toThrow(
      'the same name',
    );
  });
});

describe('after a mistake', () => {
  it('tries again later, and in the end leaves it to a person', async () => {
    const db = await testDatabase();
    await rename(db, randomUUID());
    const handle = vi.fn(() => Promise.reject(new RangeError('Иван Примеров')));
    const { records, outcomes } = start(db, handle, { attempts: 3 });
    for (const expected of [1, 2, 3]) {
      await vi.waitFor(() => {
        expect(records).toHaveLength(expected);
      });
      await later(db);
    }
    expect(outcomes()).toEqual(['postponed', 'postponed', 'given up']);
    const [failure] = await db.deliveries.failures();
    expect(failure).toMatchObject({ attempts: 3, broken: { name: 'RangeError' } });
    expect(JSON.stringify([failure, records])).not.toContain('Иван');

    handle.mockResolvedValue(undefined as never);
    await db.deliveries.replay('search', failure?.position ?? 0);
    await vi.waitFor(() => {
      expect(outcomes()).toHaveLength(4);
    });
    expect(outcomes().at(-1)).toBe('done');
  });

  it('waits longer each time, but never much more than an hour', () => {
    const shortest = [5, 20, 80, 320, 1280, 3600, 3600];
    for (const [index, seconds] of shortest.entries()) {
      expect(secondsAfter(index + 1)).toBeGreaterThanOrEqual(seconds);
      expect(secondsAfter(index + 1)).toBeLessThanOrEqual(seconds * 1.2);
    }
  });

  it('goes on when the database was away', async () => {
    const db = await testDatabase();
    const { deliveries } = db;
    const spread = vi.fn(deliveries.spread).mockRejectedValueOnce(new Error('away'));
    const database = { ...db, deliveries: { ...deliveries, spread } };
    await rename(db, randomUUID());
    const { outcomes } = start(database, () => Promise.resolve());
    await vi.waitFor(() => {
      expect(outcomes()).toEqual(['spread', 'done']);
    });
  });
});

describe('when a worker dies', () => {
  it('between taking and finishing, another one does the work', { timeout: 20_000 }, async () => {
    const db = await testDatabase();
    const about = randomUUID();
    await rename(db, about);
    const program = path.join(import.meta.dirname, 'dying-worker.ts');
    const dying = spawn(process.execPath, [program, db.urls.app, db.urls.system], {
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    onTestFinished(() => {
      dying.kill('SIGKILL');
    });
    await once(dying.stdout, 'data');
    dying.kill('SIGKILL');
    await once(dying, 'exit');

    const handle = vi.fn<Consumer['handle']>().mockResolvedValue();
    const { records } = start(db, handle);
    await vi.waitFor(() => {
      expect(records).toHaveLength(1);
    }, 5000);
    expect(records[0]).toMatchObject({ attempt: 2, outcome: 'done' });
    expect(handle.mock.calls[0]?.[0].about).toBe(about);
  });

  it('each time at the same event, that event is set aside', async () => {
    const db = await testDatabase();
    await rename(db, randomUUID());
    await db.deliveries.spread([{ consumer: 'search', event: 'village.renamed' }]);
    await db.admin.query('UPDATE delivery SET attempts = 3');
    const handle = vi.fn<Consumer['handle']>();
    const { outcomes } = start(db, handle, { attempts: 3 });
    await vi.waitFor(() => {
      expect(outcomes()).toEqual(['given up']);
    });
    expect(handle).not.toHaveBeenCalled();
    expect((await db.deliveries.failures())[0]?.broken.name).toBe('WorkersDied');
  });
});

describe('a long piece of work', () => {
  it('keeps its event for as long as the worker lives', async () => {
    const db = await testDatabase();
    await rename(db, randomUUID());
    const handle = vi.fn(() => new Promise<void>((resolve) => setTimeout(resolve, 700)));
    const { outcomes } = start(db, handle, { leaseSeconds: 0.3 });
    await vi.waitFor(() => {
      expect(outcomes()).toEqual(['done']);
    }, 3000);
    expect(handle).toHaveBeenCalledOnce();
  });

  it.each(['answers that somebody else has it', 'does not answer'])(
    'is told to end when the database %s',
    async (what) => {
      const db = await testDatabase();
      const renew = vi.fn(() =>
        what === 'does not answer' ? Promise.reject(new Error('away')) : Promise.resolve(false),
      );
      const deliveries = { ...db.deliveries, renew, finish: () => Promise.resolve(false) };
      await rename(db, randomUUID());
      const handle: Consumer['handle'] = (_event, { signal }) =>
        new Promise((resolve) => {
          signal.addEventListener('abort', () => {
            resolve();
          });
        });
      const { outcomes } = start({ ...db, deliveries }, handle, { hands: 1, leaseSeconds: 0.3 });
      await vi.waitFor(() => {
        expect(outcomes()[0]).toBe('lost');
      }, 3000);
    },
  );
});

describe('stopping', () => {
  it('waits for the work, and takes nothing new', async () => {
    const db = await testDatabase();
    await rename(db, randomUUID());
    const { promise: work, resolve: finish } = Promise.withResolvers<undefined>();
    const handle = vi.fn(async () => {
      await work;
    });
    const { worker, outcomes } = start(db, handle, { hands: 1 });
    await vi.waitFor(() => {
      expect(handle).toHaveBeenCalledOnce();
    });
    await rename(db, randomUUID());
    const stopped = worker.stop();
    finish(undefined);
    await stopped;
    expect(outcomes()).toEqual(['done']);
    expect(handle).toHaveBeenCalledOnce();
  });

  it('asks work that takes too long to end, and does it again next time', async () => {
    const db = await testDatabase();
    await rename(db, randomUUID());
    const handle = vi.fn<Consumer['handle']>(
      (_event, { signal }) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => {
            reject(new Error('Stopped.'));
          });
        }),
    );
    const { worker, outcomes } = start(db, handle);
    await vi.waitFor(() => {
      expect(handle).toHaveBeenCalledOnce();
    });
    await worker.stop(10);
    expect(outcomes()).toEqual(['postponed']);
  });

  it('does not begin what it has taken in the last moment', async () => {
    const db = await testDatabase();
    await rename(db, randomUUID());
    const taken = Promise.withResolvers<undefined>();
    const late = Promise.withResolvers<undefined>();
    const take: TestDatabase['deliveries']['take'] = async (...asked) => {
      const delivery = await db.deliveries.take(...asked);
      if (delivery) {
        taken.resolve(undefined);
        await late.promise;
      }
      return delivery;
    };
    const handle = vi.fn<Consumer['handle']>().mockResolvedValue();
    const deliveries = { ...db.deliveries, take };
    const { worker, outcomes } = start({ ...db, deliveries }, handle, { hands: 1 });
    await taken.promise;
    const stopped = worker.stop(0);
    setTimeout(() => {
      late.resolve(undefined);
    }, 20);
    await stopped;
    expect(handle).not.toHaveBeenCalled();
    expect(outcomes()).toEqual(['postponed']);
  });
});
