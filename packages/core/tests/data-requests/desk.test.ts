import { randomUUID } from 'node:crypto';
import type { DataRequest } from '@rodnapamet/contracts';
import { VISITOR } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import { listActs } from '../../src/console/index.ts';
import {
  closeRequest,
  confirmRequest,
  copyForHeirs,
  extendRequest,
  listRequests,
  readRequest,
  receiveRequest,
  reportDeath,
} from '../../src/data-requests/index.ts';
import { askToConfirm } from '../../src/data-requests/letters.ts';
import { DAY } from '../accounts/tools.ts';
import { office, request, VERA } from './tools.ts';

const STOYAN = 'stoyan@example.org';
const DONE = { outcome: 'done', text: 'Копието е приложено.' } as const;

/** Our team at its desk, with the request of Vera, which she has confirmed. */
async function desk(asked = request()) {
  const all = await office(asked);
  const { tools, id, clock, database } = all;
  await all.confirm();
  const staff = await all.admin();

  return {
    ...all,
    staff,
    /** Somebody else asks, and confirms it or leaves it. */
    ask: async (changes: Partial<DataRequest> = {}, isConfirmed = true) => {
      const other = request({ email: 'petar@example.org', name: 'Петър Примеров', ...changes });
      await receiveRequest(VISITOR, other, tools);
      if (!isConfirmed) return other.id;
      await askToConfirm(other.id, all.desk);
      const text = all.post.letters.at(-1)?.text ?? '';
      await confirmRequest(text.split(/[#\n]/u).find((part) => part.length === 64) ?? '', tools);
      return other.id;
    },
    list: async (wish: Parameters<typeof listRequests>[1] = {}) =>
      listRequests(await staff(), wish, tools),
    read: async (request = id) => readRequest(await staff(), request, tools),
    extend: async (request = id) => extendRequest(await staff(), request, 'Чакаме архива.', tools),
    close: async (request = id) => closeRequest(await staff(), request, DONE, tools),
    /** The one who has died, and has an account. */
    stoyan: async () => (await all.signedIn(await all.join(STOYAN))).member.id,
    report: async (member: string, request = id) =>
      reportDeath(await staff(), request, member, tools),
    copy: async (member: string, request = id) =>
      copyForHeirs(await staff(), request, member, tools),
    acts: async () => {
      clock.advance(1);
      const { rows } = await database.admin.query<{ action: string; request: string | null }>(
        `SELECT action, request_id AS request FROM audit_log
         WHERE member_id IS NOT NULL AND action LIKE '%request%' ORDER BY created_at`,
      );
      return rows;
    },
  };
}

const ids = ({ requests }: Awaited<ReturnType<typeof listRequests>>) =>
  requests.map(({ id }) => id);

describe('the list of requests', () => {
  it('has what waits, the most urgent first, and nothing of who asks', async () => {
    const { list, ask, clock, id } = await desk();
    clock.advance(3 * DAY);
    const later = await ask({ subject: 'self', personName: undefined, wish: 'deletion' });
    await ask({}, false);

    const { requests, next } = await list();
    expect(requests).toEqual([
      {
        id,
        number: expect.stringMatching(/^[\dA-F]{4}-[\dA-F]{4}$/u) as string,
        askedAt: '2027-03-01T08:00:00.000Z',
        language: 'bg',
        subject: 'deceased',
        wish: 'copy',
        answerBy: '2027-04-01',
        isExtended: false,
        closedAt: null,
        outcome: null,
      },
      expect.objectContaining({ id: later, subject: 'self', wish: 'deletion' }),
    ]);
    expect(next).toBeNull();
  });

  it('keeps what is answered apart, the latest first', async () => {
    const { list, ask, close, clock, id } = await desk();
    const second = await ask();
    await close(second);
    clock.advance(DAY);
    expect(ids(await list())).toEqual([id]);
    await close();
    expect(ids(await list())).toEqual([]);

    const { requests } = await list({ answered: 'yes' });
    expect(requests.map((request) => request.id)).toEqual([id, second]);
    expect(requests[0]).toMatchObject({ outcome: 'done', closedAt: '2027-03-02T08:00:30.000Z' });
  });

  it('comes in parts', async () => {
    const { list, database, id } = await desk();
    await database.admin.query(
      `INSERT INTO data_request
         (id, created_at, name, email, language, subject, wish, details, confirmed_at, answer_by)
       SELECT gen_random_uuid(), created_at, name, email, language, 'self', wish, details,
              confirmed_at, answer_by + 1
       FROM data_request, generate_series(1, 50)`,
    );
    const first = await list();
    expect(first.requests).toHaveLength(50);
    expect(ids(first)[0]).toBe(id);
    expect(first.next).toBe(ids(first).at(-1));

    const rest = await list({ after: first.next ?? '' });
    expect(rest.requests).toHaveLength(1);
    expect(ids(first)).not.toContain(ids(rest)[0]);
    expect(rest.next).toBeNull();
  });
});

describe('a request that our team opens', () => {
  it('shows what was asked, and stands in the record', async () => {
    const { read, acts, staff, tools, id } = await desk();
    const opened = await read();
    expect(opened).toMatchObject({
      name: 'Вера Примерова',
      email: VERA,
      personName: 'Стоян Примеров',
      details: 'Той ми беше дядо.\n\nРоден е в {number}.',
      canExtend: true,
      extendedBecause: null,
      answer: null,
      deceased: [],
      others: [],
    });
    expect(await acts()).toEqual([{ action: 'request_opened', request: id }]);

    const [act] = (await listActs(await staff(), {}, tools)).acts;
    expect(act).toMatchObject({
      action: 'request_opened',
      to: null,
      request: { id, number: opened.number },
      reason: null,
    });
  });

  it('stays closed if that cannot be written down', async () => {
    const { staff, tools, id, database } = await desk();
    const broken = {
      ...tools,
      database: {
        withSystem: database.withSystem.bind(database),
        withViewer: () => Promise.reject(new Error('No connection.')),
      },
    };
    await expect(readRequest(await staff(), id, broken)).rejects.toThrow('No connection.');
  });

  it('says how we took more time and what we answered', async () => {
    const { read, extend, close, acts, id } = await desk();
    await extend();
    expect(await read()).toMatchObject({
      canExtend: false,
      isExtended: true,
      extendedBecause: 'Чакаме архива.',
      answerBy: '2027-06-01',
    });
    await close();
    expect(await read()).toMatchObject({
      canExtend: false,
      outcome: 'done',
      answer: 'Копието е приложено.',
    });
    expect(await acts()).toEqual(
      ['request_extended', 'request_opened', 'request_answered', 'request_opened'].map(
        (action) => ({
          action,
          request: id,
        }),
      ),
    );
  });

  it('gets no more time once its month is over', async () => {
    const { read, clock, database } = await desk();
    await database.admin.query("UPDATE data_request SET answer_by = '2027-03-02'");
    expect(await read()).toMatchObject({ canExtend: true });
    clock.advance(2 * DAY);
    await database.admin.query('UPDATE session SET expires_at = ends_at');
    expect(await read()).toMatchObject({ canExtend: false });
  });

  it('says how far we are with the account of somebody who has died', async () => {
    const { read, stoyan, report, copy, close, clock } = await desk();
    const member = await stoyan();
    await report(member);
    const [reported] = (await read()).deceased;
    expect(reported).toMatchObject({ member, canCopy: false, copiedAt: null });
    expect(Date.parse(reported?.leavesAt ?? '')).toBe(clock.now().getTime() + 14 * DAY);

    clock.advance(14 * DAY);
    expect((await read()).deceased).toMatchObject([{ member, canCopy: true, copiedAt: null }]);
    await copy(member);
    const [copied] = (await read()).deceased;
    expect(copied).toMatchObject({ canCopy: true });
    expect(copied?.copiedAt).not.toBeNull();
    await close();
    expect((await read()).deceased).toMatchObject([{ member, canCopy: false }]);
  });

  it('gives no copy to who has not asked for one, nor of who is alive', async () => {
    const { read, stoyan, report, clock, database } = await desk(request({ wish: 'deletion' }));
    const member = await stoyan();
    await report(member);
    clock.advance(14 * DAY);
    expect((await read()).deceased).toMatchObject([{ member, canCopy: false }]);
    await database.admin.query('DELETE FROM departure');
    expect((await read()).deceased).toEqual([
      { member, leavesAt: null, canCopy: false, copiedAt: null },
    ]);
  });

  it('names the others who ask about the same person', async () => {
    const { read, ask, stoyan, report, close, id } = await desk();
    const sameName = await ask({ personName: 'ПРИМЕРОВ, Стоян' });
    const sameAccount = await ask({ personName: 'дядо Стоян' });
    await ask({ personName: 'Иван Примеров' });
    await ask({ subject: 'represented' });
    await ask({}, false);
    expect((await read()).others.map((other) => other.id)).toEqual([sameName]);

    const member = await stoyan();
    await report(member);
    await report(member, sameAccount);
    expect(new Set((await read()).others.map((other) => other.id))).toEqual(
      new Set([sameName, sameAccount]),
    );
    expect((await read(sameAccount)).others).toMatchObject([{ id }]);

    await close(sameName);
    expect((await read()).others.map((other) => other.id)).toEqual([sameAccount]);
  });

  it('has no others if it is about whoever asks', async () => {
    const { read, ask } = await desk(request({ subject: 'self', personName: undefined }));
    await ask({ subject: 'self', personName: undefined });
    expect(await read()).toMatchObject({ personName: null, others: [], deceased: [] });
  });
});

describe('requests about data', () => {
  it('are for those of our team who answer them', async () => {
    const { signedIn, enter, join, tools, id } = await desk();
    await join('boyan@example.org');
    const boyan = await signedIn(await enter(undefined, undefined, 'boyan@example.org'));
    const refused = { code: 'forbidden' };
    await expect(listRequests(boyan, {}, tools)).rejects.toMatchObject(refused);
    await expect(readRequest(boyan, id, tools)).rejects.toMatchObject(refused);
  });

  it('do not exist for our team until they are confirmed', async () => {
    const { read, ask } = await desk();
    const other = await ask({}, false);
    await expect(read(other)).rejects.toMatchObject({ code: 'not_found' });
    await expect(read(randomUUID())).rejects.toMatchObject({ code: 'not_found' });
  });
});
