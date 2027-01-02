import { randomUUID } from 'node:crypto';
import type { LogRecord } from '@rodnapamet/core/log';
import { testClock, testScanner } from '@rodnapamet/core/testing';
import type { Patience } from '@rodnapamet/db';
import { testDatabase } from '@rodnapamet/db/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CONSUMERS } from '../src/consumer.ts';
import { PATIENCE, startWatch } from '../src/watch.ts';
import { startWorker } from '../src/worker.ts';
import { testTools } from './tools.ts';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const LOOKED = { task: 'watch', outcome: 'done' };
const late = (...duties: string[]) => duties.map((duty) => ({ task: 'watch', late: duty }));

describe('the watch', () => {
  const clock = testClock();
  const lines = vi.fn<(record: LogRecord) => void>();
  const behind = vi.fn<(patience: readonly Patience[]) => Promise<string[]>>();
  const watch = (scanner: typeof testScanner | undefined = testScanner) =>
    startWatch({
      database: { deliveries: { late: behind } },
      tools: { clock, scanner },
      consumers: CONSUMERS,
      log: lines,
    });
  const told = () => lines.mock.calls.map(([record]) => record);

  beforeEach(() => {
    lines.mockReset();
    behind.mockReset().mockResolvedValue([]);
  });

  it('says that it has looked, also when everything is in order', async () => {
    await watch().look();
    expect(told()).toEqual([LOOKED]);
  });

  it('tells each duty that is behind', async () => {
    behind.mockResolvedValue(['failures', 'letters']);
    await watch().look();
    expect(told()).toEqual([...late('failures', 'letters'), LOOKED]);
  });

  it('knows how long everybody may take, and gives an upload ten minutes', async () => {
    await watch().look();
    const asked = behind.mock.calls[0]?.[0] ?? [];
    expect(asked.map(({ consumer }) => consumer)).toEqual(CONSUMERS.map(({ name }) => name));
    expect(asked).toContainEqual({ consumer: 'check-file', duty: 'uploads', seconds: 600 });
    expect(asked).toContainEqual({ consumer: 'send-phone-code', duty: 'letters', seconds: 600 });
    expect(asked).toContainEqual({ consumer: 'hear-file', duty: 'texts', seconds: 86_400 });
  });

  it('writes nothing that the next one could take for a sign of life when it can not look', async () => {
    behind.mockRejectedValue(new Error('The database is away.'));
    await expect(watch().look()).rejects.toThrow('The database is away.');
    expect(told()).toEqual([]);
  });

  it('misses a round that has not ended well for three times its pause', async () => {
    const { look, expect: promise, done } = watch();
    promise('tidy', HOUR);
    clock.advance(3 * HOUR);
    await look();
    expect(told()).toEqual([LOOKED]);

    clock.advance(1);
    await look();
    expect(told()).toEqual([LOOKED, ...late('rounds'), LOOKED]);

    done('tidy');
    await look();
    expect(told().slice(3)).toEqual([LOOKED]);
  });

  it('gives a round with short pauses half an hour', async () => {
    const { look, expect: promise } = watch();
    promise('gather', MINUTE);
    clock.advance(30 * MINUTE);
    await look();
    clock.advance(1);
    await look();
    expect(told()).toEqual([LOOKED, ...late('rounds'), LOOKED]);
  });

  it('misses a scanner that is away or has had no news for three days', async () => {
    const made = (age: number) => () => Promise.resolve(new Date(clock.now().getTime() - age));
    await watch({ ...testScanner, knowsUntil: made(72 * HOUR) }).look();
    expect(told()).toEqual([LOOKED]);

    await watch({ ...testScanner, knowsUntil: made(72 * HOUR + 1) }).look();
    const away = () => Promise.reject(new Error('The scanner has not answered.'));
    await watch({ ...testScanner, knowsUntil: away }).look();
    expect(told().slice(1)).toEqual([...late('scanner'), LOOKED, ...late('scanner'), LOOKED]);
  });

  it('misses no scanner where nobody can send files', async () => {
    await startWatch({
      database: { deliveries: { late: behind } },
      tools: { clock, scanner: undefined },
      consumers: [],
      log: lines,
    }).look();
    expect(told()).toEqual([LOOKED]);
  });
});

it('the worker looks as soon as it starts, and finds what others have left behind', async () => {
  const db = await testDatabase();
  const about = randomUUID();
  await db.withSystem('Prepare a test', async (tx) => {
    const event = { aggregateType: 'report', aggregateId: about, name: 'report.sent' };
    const createdAt = new Date(Date.now() - (PATIENCE.letters + 60) * 1000);
    await tx.outboxEvent.createMany({ data: { ...event, createdAt } });
  });
  await db.deliveries.spread([{ consumer: 'hand-over-report', event: 'report.sent' }]);
  await db.deliveries.take(['hand-over-report'], 0);
  const lines: LogRecord[] = [];
  const worker = startWorker({
    database: db,
    tools: testTools(),
    consumers: CONSUMERS,
    log: (record) => lines.push(record),
    // It has no hands, so it can only look.
    hands: 0,
  });
  await vi.waitFor(() => {
    expect(lines).toContainEqual(LOOKED);
  });
  await worker.stop(0);
  expect(lines).toEqual([...late('letters'), LOOKED]);
});
