import { describe, expect, it, vi } from 'vitest';
import { openDatabase } from '../src/index.ts';
import { newMember, testDatabase } from './setup/database.ts';

describe('counting requests', () => {
  it('counts each caller apart, also when many ask at once', async () => {
    const { requests } = await testDatabase();
    const counts = await Promise.all(Array.from({ length: 8 }, () => requests.count('ana', 60)));
    expect(counts.map((count) => count.requests).toSorted()).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect((await requests.count('boris', 60)).requests).toBe(1);
  });

  it('starts again when the period is over', async () => {
    const { requests, admin } = await testDatabase();
    const first = await requests.count('ana', 60);
    const wait = first.startsAgain.getTime() - Date.now();
    expect(wait).toBeGreaterThan(50_000);
    expect(wait).toBeLessThanOrEqual(60_500);
    expect((await requests.count('ana', 60)).startsAgain).toEqual(first.startsAgain);

    await admin.query(`UPDATE rate_limit SET resets_at = now() - interval '1 second'`);
    const next = await requests.count('ana', 60);
    expect(next.requests).toBe(1);
    expect(next.startsAgain.getTime()).toBeGreaterThan(Date.now());
  });

  it('is all the application can do with the counters', async () => {
    const db = await testDatabase();
    await db.requests.count('ana', 60);
    for (const sql of ['SELECT * FROM rate_limit', 'DELETE FROM rate_limit']) {
      await expect(db.as('rodnapamet_app', undefined, sql)).rejects.toThrow('permission denied');
    }
    await expect(
      db.as('rodnapamet_system', undefined, "SELECT count_request('ana', 60)"),
    ).rejects.toThrow('permission denied');
  });

  it('leaves only old counters to the system for cleaning up', async () => {
    const db = await testDatabase();
    await db.requests.count('ana', 60);
    await db.requests.count('boris', 60);
    await db.admin.query(
      `UPDATE rate_limit SET resets_at = now() - interval '1 second' WHERE bucket = 'ana'`,
    );
    const removed = await db.as('rodnapamet_system', undefined, 'DELETE FROM rate_limit');
    expect(removed.rowCount).toBe(1);
  });
});

describe('a request with a key', () => {
  it('happens once, and is answered the same way again', async () => {
    const { requests } = await testDatabase();
    const ana = newMember();
    expect(await requests.begin(ana, 'k', 'hash')).toEqual({ state: 'new' });
    expect(await requests.begin(ana, 'k', 'hash')).toEqual({ state: 'running' });
    await requests.finish(ana, 'k', 201, { id: 7 });
    const again = await requests.begin(ana, 'k', 'hash');
    expect(again).toEqual({ state: 'answered', status: 201, body: { id: 7 } });
  });

  it('lets only one of many through', async () => {
    const { requests } = await testDatabase();
    const ana = newMember();
    const states = await Promise.all(
      Array.from({ length: 6 }, () => requests.begin(ana, 'k', 'hash')),
    );
    expect(states.filter(({ state }) => state === 'new')).toHaveLength(1);
    expect(states.filter(({ state }) => state === 'running')).toHaveLength(5);
  });

  it('is told apart from another request and from another member', async () => {
    const { requests } = await testDatabase();
    const [ana, boris] = [newMember(), newMember()];
    await requests.begin(ana, 'k', 'hash');
    expect(await requests.begin(ana, 'k', 'other')).toEqual({ state: 'different' });
    expect(await requests.begin(boris, 'k', 'other')).toEqual({ state: 'new' });
  });

  it('can be sent again after a failure, but an answer is not taken back', async () => {
    const { requests } = await testDatabase();
    const ana = newMember();
    await requests.begin(ana, 'k', 'hash');
    await requests.abandon(ana, 'k');
    expect(await requests.begin(ana, 'k', 'hash')).toEqual({ state: 'new' });
    await requests.finish(ana, 'k', 200, {});
    await requests.abandon(ana, 'k');
    await requests.finish(ana, 'k', 500, {});
    expect(await requests.begin(ana, 'k', 'hash')).toMatchObject({ status: 200 });
  });

  it.each([
    ['a minute, if the server died', false, 61_000],
    ['a day, if it was answered', true, 86_401_000],
  ])('is forgotten after %s', async (_, answered, later) => {
    const { requests } = await testDatabase();
    const ana = newMember();
    await requests.begin(ana, 'k', 'hash');
    if (answered) await requests.finish(ana, 'k', 200, {});
    const now = Date.now();
    vi.useFakeTimers({ now: now + later, toFake: ['Date'] });
    try {
      expect(await requests.begin(ana, 'k', 'other')).toEqual({ state: 'new' });
    } finally {
      vi.useRealTimers();
    }
  });
});

it('knows whether the database answers', async () => {
  const { requests } = await testDatabase();
  expect(await requests.isReachable()).toBe(true);
  const nowhere = 'postgres://nobody@127.0.0.1:1/nothing';
  const lost = openDatabase({ appUrl: nowhere, systemUrl: nowhere });
  expect(await lost.requests.isReachable()).toBe(false);
  await lost.close();
});
