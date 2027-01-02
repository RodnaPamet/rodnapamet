import { randomUUID } from 'node:crypto';
import type { AccountCopy } from '@rodnapamet/contracts';
import { VISITOR } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import { copyOwn, eraseDue, leave, openRecovery, stay } from '../../src/accounts/index.ts';
import {
  closeRequest,
  confirmRequest,
  copyForHeirs,
  receiveRequest,
  reportDeath,
} from '../../src/data-requests/index.ts';
import { askToConfirm } from '../../src/data-requests/letters.ts';
import { DAY } from '../accounts/tools.ts';
import { office, request } from './tools.ts';

const STOYAN = 'stoyan@example.org';
const TWO_WEEKS = 14 * DAY;
const DONE = { outcome: 'done', text: 'Копието е приложено.' } as const;
const NOT_NOW = { code: 'conflict' };

/** Vera has asked for the data of her grandfather, who has an account, and our team has seen her proof. */
async function family(asked = request()) {
  const all = await office(asked);
  const { tools, database, clock, join, enter, signedIn, id, confirm } = all;
  await confirm();
  const session = await join(STOYAN);
  const memberId = (await signedIn(session)).member.id;
  await database.admin.query(
    "INSERT INTO profile (member_id, name) VALUES ($1, 'Стоян Примеров')",
    [memberId],
  );
  const staff = await all.admin();

  /** Another of the family asks the same. */
  const another = async (changes: Parameters<typeof request>[0] = {}) => {
    const second = request({ email: 'petar@example.org', ...changes });
    await receiveRequest(VISITOR, second, tools);
    await askToConfirm(second.id, all.desk);
    const token = all.post.letters
      .at(-1)
      ?.text.split(/[#\n]/u)
      .find((part) => part.length === 64);
    await confirmRequest(token ?? '', tools);
    return second.id;
  };
  return {
    ...all,
    memberId,
    another,
    staff,
    /** He turns out to be alive, and signs in. */
    himself: async () => signedIn(await enter(undefined, undefined, STOYAN)),
    report: async (requestId = id) => reportDeath(await staff(), requestId, memberId, tools),
    copy: async (requestId = id) => copyForHeirs(await staff(), requestId, memberId, tools),
    close: async (answer: Parameters<typeof closeRequest>[2] = DONE, requestId = id) =>
      closeRequest(await staff(), requestId, answer, tools),
    inTwoWeeks: () => {
      clock.advance(TWO_WEEKS);
    },
    /** What the worker does each hour. Answers whether he still has an account. */
    round: async () => {
      await eraseDue(tools);
      const { rowCount } = await database.admin.query('SELECT 1 FROM member WHERE id = $1', [
        memberId,
      ]);
      return rowCount === 1;
    },
    /** What he reads in the meantime. */
    hears: async () => (await all.notices()).letters.filter(({ to }) => to === STOYAN),
    acts: async () => {
      const { rows } = await database.admin.query<Record<string, unknown>>(
        `SELECT member_id AS by, action, request_id AS request, subject_type AS kind, subject_id AS whom
         FROM audit_log WHERE member_id IS NOT NULL ORDER BY created_at`,
      );
      return rows;
    },
  };
}

const wordsIn = ({ sections }: AccountCopy) => JSON.stringify(sections);

describe('the account of somebody who has died', () => {
  it('goes after two weeks, once the family has its copy and our answer', async () => {
    const { report, copy, close, inTwoWeeks, round, memberId, id, acts, staff } = await family();
    await report();
    inTwoWeeks();
    expect(await round()).toBe(true);

    expect(wordsIn(await copy())).toContain('Стоян Примеров');
    expect(await round()).toBe(true);

    await close();
    expect(await round()).toBe(false);
    const by = (await staff()).member.id;
    const act = { by, request: id, kind: 'member', whom: memberId };
    expect(await acts()).toEqual([
      { ...act, action: 'death_reported' },
      { ...act, action: 'copy_for_heirs' },
      { ...act, action: 'request_answered', kind: null, whom: null },
    ]);
  });

  it('gives nothing to anybody before that', async () => {
    const { report, copy, close, clock, round } = await family();
    await expect(copy()).rejects.toMatchObject(NOT_NOW);
    await report();
    clock.advance(TWO_WEEKS - 1);
    await expect(copy()).rejects.toMatchObject(NOT_NOW);
    await close();
    expect(await round()).toBe(true);
  });

  it('stays if its member says that they are alive', async () => {
    const { report, copy, close, clock, inTwoWeeks, himself, tools, hears, round } = await family();
    await report();
    const [letter] = await hears();
    expect(letter?.subject).toBe('Важно: съобщиха ни, че човекът с този профил е починал');

    clock.advance(13 * DAY);
    await stay(await himself(), tools);
    inTwoWeeks();
    await expect(copy()).rejects.toMatchObject(NOT_NOW);
    await close({ outcome: 'refused', text: 'Не можем да дадем нищо.' });
    expect(await round()).toBe(true);
  });

  it('is not for the family if its member wants to go themselves', async () => {
    const { report, copy, clock, inTwoWeeks, himself, tools, round } = await family();
    await report();
    clock.advance(DAY);
    await leave(await himself(), { itemsStay: false }, tools);

    clock.advance(TWO_WEEKS - 1);
    await expect(copy()).rejects.toMatchObject(NOT_NOW);
    expect(await round()).toBe(true);
    inTwoWeeks();
    expect(await round()).toBe(false);
  });

  it('waits for the family even if its member had asked to go', async () => {
    const { report, copy, clock, inTwoWeeks, himself, tools, round } = await family();
    await leave(await himself(), { itemsStay: false }, tools);
    clock.advance(13 * DAY);
    await report();
    clock.advance(2 * DAY);
    expect(await round()).toBe(true);
    clock.advance(12 * DAY);
    expect(await copy()).toBeDefined();
    inTwoWeeks();
    expect(await round()).toBe(true);
  });

  it('stays if the proof turns out to be false', async () => {
    const { report, close, inTwoWeeks, hears, round, database } = await family();
    await report();
    await close({ outcome: 'refused', text: 'Документът не е истински.' });
    expect(await hears()).toHaveLength(1);
    inTwoWeeks();
    expect(await round()).toBe(true);
    const { rowCount } = await database.admin.query('SELECT 1 FROM departure');
    expect(rowCount).toBe(0);
  });

  it('stays as long as somebody tries to get back into it', async () => {
    const { report, copy, close, inTwoWeeks, clock, memberId, database, round } = await family();
    await report();
    clock.advance(13 * DAY);
    const contact = { email: 'stoyan.new@example.org' };
    const lost = { memberId, contact, check: 'old_contact', by: randomUUID() } as const;
    await database.withSystem('Prepare a test', (tx) => openRecovery(tx, lost, clock.now()));
    clock.advance(2 * DAY);
    await expect(copy()).rejects.toMatchObject(NOT_NOW);
    await close();
    expect(await round()).toBe(true);
    inTwoWeeks();
  });
});

describe('a second request about the same member', () => {
  it('does not begin the two weeks anew, and gets its copy as well', async () => {
    const { report, copy, another, clock, hears } = await family();
    const leavesAt = await report();
    expect(leavesAt).toEqual(new Date(clock.now().getTime() + 14 * DAY));
    const second = await another();
    clock.advance(13 * DAY);
    expect(await report(second)).toEqual(leavesAt);
    expect(await hears()).toHaveLength(1);
    clock.advance(DAY);
    expect(wordsIn(await copy(second))).toBe(wordsIn(await copy()));
  });

  it('changes nothing for the first when we refuse it', async () => {
    const { report, copy, another, close, inTwoWeeks } = await family();
    await report();
    const second = await another();
    await close({ outcome: 'refused', text: 'Не успяхме да разберем кой пита.' }, second);
    inTwoWeeks();
    expect(await copy()).toBeDefined();
  });
});

describe('what the family gets', () => {
  it('is less than the member would: nothing of messages and ways to sign in', async () => {
    const { report, copy, inTwoWeeks, himself, tools } = await family();
    const own = await copyOwn(await himself(), 'bg', tools);
    await report();
    inTwoWeeks();
    const heirs = await copy();
    const titles = ({ sections }: AccountCopy) => sections.map(({ title }) => title);
    expect(titles(own)).toEqual(expect.arrayContaining(titles(heirs)));
    expect(titles(heirs).length).toBeLessThan(titles(own).length);
    expect(wordsIn(heirs)).toContain(STOYAN);
    expect(wordsIn(heirs)).not.toContain('Firefox');
  });

  it('is in the language in which they asked', async () => {
    const { report, copy, inTwoWeeks } = await family(request({ language: 'en' }));
    await report();
    inTwoWeeks();
    expect(wordsIn(await copy())).not.toMatch(/\p{Script=Cyrillic}{4,} на/u);
  });

  it('is nothing if they asked for something else', async () => {
    const { report, copy, inTwoWeeks } = await family(request({ wish: 'correction' }));
    await report();
    inTwoWeeks();
    await expect(copy()).rejects.toMatchObject(NOT_NOW);
  });
});

describe('a death', () => {
  it('is reported only with a request about somebody who has died', async () => {
    const { report, copy } = await family(request({ subject: 'represented' }));
    await expect(report()).rejects.toMatchObject(NOT_NOW);
    await expect(copy()).rejects.toMatchObject(NOT_NOW);
  });

  it('is not reported with a request that is answered', async () => {
    const { report, copy, close, acts } = await family();
    await close();
    await expect(report()).rejects.toMatchObject(NOT_NOW);
    await expect(copy()).rejects.toMatchObject(NOT_NOW);
    expect(await acts()).toMatchObject([{ action: 'request_answered' }]);
  });

  it('is not reported of somebody whom we do not have', async () => {
    const { staff, id, tools } = await family();
    for (const act of [reportDeath, copyForHeirs]) {
      const asked = act(await staff(), id, randomUUID(), tools);
      await expect(asked).rejects.toMatchObject({ code: 'not_found' });
    }
  });

  it('is reported by our team alone', async () => {
    const { himself, id, memberId, tools, hears } = await family();
    for (const act of [reportDeath, copyForHeirs]) {
      const asked = act(await himself(), id, memberId, tools);
      await expect(asked).rejects.toMatchObject({ code: 'forbidden' });
    }
    expect(await hears()).toEqual([]);
  });
});
