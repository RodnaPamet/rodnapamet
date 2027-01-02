import { describe, expect, it } from 'vitest';
import {
  accountOf,
  eraseDue,
  leave,
  profileOf,
  stay,
  type DepartureTools,
} from '../../src/accounts/index.ts';
import { tellOfNotice } from '../../src/accounts/letters.ts';
import { accounts, BROWSER, count, DAY, HOUR, NUMBER, OTHER_PASSWORD, SITE } from './tools.ts';

const TWO_WEEKS = 14 * DAY;

/** Ana, who wants to go. */
async function leaving() {
  const all = await accounts();
  const { join, enter, signedIn, tools, clock, database } = all;
  const session = await join();
  const { member } = await signedIn(session);
  await leave(await signedIn(session), { itemsStay: false }, tools);
  return {
    ...all,
    session,
    memberId: member.id,
    /** When the account goes, as its member reads it after signing in. */
    leavesAt: async () => (await accountOf(await signedIn(await enter()), tools)).leavesAt,
    members: () => count(database, 'member'),
    /** What the worker does each hour. */
    round: () => eraseDue(tools),
    inTwoWeeks: () => {
      clock.advance(TWO_WEEKS);
    },
  };
}

describe('leaving', () => {
  it('takes two weeks, and then nothing is left', async () => {
    const { members, round, clock, inTwoWeeks, leavesAt, enter } = await leaving();
    const dueAt = new Date(clock.now().getTime() + TWO_WEEKS);
    expect(await leavesAt()).toBe(dueAt.toISOString());

    inTwoWeeks();
    expect(await round()).toBe(false);
    expect(await members()).toBe(0);
    await expect(enter()).rejects.toMatchObject({ code: 'unauthenticated' });
  });

  it('is not over a moment before that', async () => {
    const { members, round, clock } = await leaving();
    clock.advance(TWO_WEEKS - 1);
    await round();
    expect(await members()).toBe(1);
  });

  it('does not begin anew when somebody asks again', async () => {
    const { signedIn, enter, tools, clock, leavesAt, notices } = await leaving();
    const first = await leavesAt();
    clock.advance(DAY);
    await leave(await signedIn(await enter()), { itemsStay: false }, tools);
    expect(await leavesAt()).toBe(first);
    expect((await notices()).letters).toHaveLength(1);
  });

  it('needs somebody who has just signed in', async () => {
    const { join, signedIn, tools, clock } = await accounts();
    const session = await join();
    clock.advance(HOUR);
    const asked = leave(await signedIn(session), { itemsStay: false }, tools);
    await expect(asked).rejects.toMatchObject({ code: 'sign_in_again' });
    expect(await accountOf(await signedIn(session), tools)).toMatchObject({ leavesAt: null });
  });

  it('stands on the page of the profile as well', async () => {
    const { signedIn, session, tools, leavesAt } = await leaving();
    const { leavesAt: shown } = await profileOf(await signedIn(session), tools);
    expect(shown).toBe(await leavesAt());
  });

  it('leaves others alone', async () => {
    const { enterByPhone, signedIn, members, round, inTwoWeeks, tools } = await leaving();
    const other = await enterByPhone();
    inTwoWeeks();
    await round();
    expect(await members()).toBe(1);
    expect(await accountOf(await signedIn(other), tools)).toMatchObject({ phone: NUMBER });
  });
});

describe('thinking again', () => {
  it('keeps the account, also when the two weeks are over but the account is still there', async () => {
    const { enter, signedIn, tools, leavesAt, members, round, inTwoWeeks } = await leaving();
    inTwoWeeks();
    await stay(await signedIn(await enter()), tools);
    await round();
    expect(await members()).toBe(1);
    expect(await leavesAt()).toBeNull();
  });

  it('changes nothing for whoever stays anyway', async () => {
    const { join, signedIn, notices, tools } = await accounts();
    await stay(await signedIn(await join()), tools);
    expect(await notices()).toEqual({ letters: [], messages: [] });
  });

  it('is what a new password means, because somebody else may have asked', async () => {
    const { takeBack, enter, signedIn, tools, notices } = await leaving();
    await notices();
    await takeBack();
    const session = await enter(BROWSER, OTHER_PASSWORD);
    expect(await accountOf(await signedIn(session), tools)).toMatchObject({ leavesAt: null });
    const subjects = (await notices()).letters.map(({ subject }) => subject);
    expect(subjects).toContain('Профилът ти остава');
  });
});

describe('the news of it', () => {
  it('says until when there is time, and where to stay', async () => {
    const { notices, post } = await leaving();
    await notices();
    const [letter] = post.letters.slice(-1);
    expect(letter).toMatchObject({ subject: 'Профилът ти ще бъде изтрит' });
    expect(letter?.text).toContain('На 15 март 2027 г. ще изтрием профила ти');
    expect(letter?.text).toContain(`${SITE}/moyat-profil/danni\n`);
    expect(letter?.text).toContain(`${SITE}/zabravena`);
  });

  it('goes to the telephone where there is no address', async () => {
    const { enterByPhone, signedIn, notices, tools } = await accounts();
    const session = await enterByPhone();
    await leave(await signedIn(session), { itemsStay: false }, tools);
    const { letters, messages } = await notices();
    expect(letters).toEqual([]);
    expect(messages.map(({ text }) => text)).toEqual([
      expect.stringContaining('На 15 март 2027 г. ще изтрием профила ти'),
    ]);
  });

  it('is left out when the member stays before it goes out', async () => {
    const { signedIn, session, tools, database, post, notices } = await leaving();
    const { rows } = await database.admin.query<{ id: string }>('SELECT id FROM account_notice');
    await stay(await signedIn(session), tools);
    for (const { id } of rows) await tellOfNotice(id, tools);
    expect(post.letters.map(({ subject }) => subject)).not.toContain('Профилът ти ще бъде изтрит');
    expect((await notices()).letters.map(({ subject }) => subject)).toEqual(['Профилът ти остава']);
  });
});

describe('an account that cannot be deleted', () => {
  it('does not keep the others, and is tried again', async () => {
    const { enterByPhone, signedIn, tools, inTwoWeeks, members, round } = await leaving();
    await leave(await signedIn(await enterByPhone()), { itemsStay: false }, tools);
    inTwoWeeks();

    let mistakes = 1;
    const database: DepartureTools['database'] = {
      withSystem: (reason, work) =>
        reason.startsWith('Delete') && mistakes-- > 0
          ? Promise.reject(new Error('Out of order'))
          : tools.database.withSystem(reason, work),
    };
    await expect(eraseDue({ ...tools, database })).rejects.toThrow('Not every account');
    expect(await members()).toBe(1);
    await round();
    expect(await members()).toBe(0);
  });
});
