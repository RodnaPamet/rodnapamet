import { randomUUID } from 'node:crypto';
import type { Contact, SystemTransaction } from '@rodnapamet/db';
import { describe, expect, it } from 'vitest';
import {
  approveRecovery,
  dropRecovery,
  eraseDue,
  finishRecovery,
  leave,
  objectToRecovery,
  openRecovery,
  signIn,
} from '../../src/accounts/index.ts';
import { tellOfRecovery, textOfRecovery } from '../../src/accounts/recovery-news.ts';
import { accounts, BROWSER, count, DAY, EMAIL, halfOf, NUMBER, OTHER_PASSWORD } from './tools.ts';

const NEW_EMAIL = 'ana.new@example.org';
const NEW_NUMBER = '+359887654321';
const WEEK = 7 * DAY;
const somebody = (): string => randomUUID();
/** Two people of our team, and a third for when it gets difficult. */
const [IVA, PETAR, MARIA] = [somebody(), somebody(), somebody()] as const;

/** Ana's account, and what our team can do about it. */
async function lost(contact: Contact = { email: NEW_EMAIL }) {
  const all = await accounts();
  const { tools, database, post, sms } = all;
  const session = await all.join();
  const memberId = (await all.signedIn(session)).member.id;

  /** What somebody of our team does, once console/recoveries.ts has found that they may. */
  const act = <Done>(step: (tx: SystemTransaction, now: Date) => Promise<Done>) =>
    database.withSystem('Act for our team', (tx) => step(tx, all.clock.now()));
  const open = (by = IVA, asked = contact, whose = memberId) =>
    act((tx, now) =>
      openRecovery(tx, { memberId: whose, contact: asked, check: 'old_contact', by }, now),
    );
  const approve = (id: string, by = PETAR, knowsObjection = false) =>
    act((tx, now) => approveRecovery(tx, { id, check: 'knows_account', by, knowsObjection }, now));
  const finish = (id: string, by = IVA) => act((tx, now) => finishRecovery(tx, { id, by }, now));
  const drop = (id: string, by = IVA) => act((tx, now) => dropRecovery(tx, { id, by }, now));
  /** What the worker does. Answers what each address and telephone reads. */
  const news = async () => {
    const before = { letters: post.letters.length, messages: sms.messages.length };
    const { rows } = await database.admin.query<{ id: string }>(
      'SELECT id FROM recovery_notice WHERE sent_at IS NULL',
    );
    for (const { id } of rows) {
      await tellOfRecovery(id, tools);
      await textOfRecovery(id, tools);
    }
    const letters = post.letters.slice(before.letters);
    const messages = sms.messages.slice(before.messages);
    return new Map([...letters, ...messages].map(({ to, text }) => [to, text]));
  };
  /** Presses the button behind the link in a letter or a text message. */
  const object = async (text = '') => {
    const token = /#(?<token>[\w-]{64})/u.exec(text)?.groups?.['token'] ?? '';
    await objectToRecovery(token, tools);
  };
  return {
    ...all,
    finishSignIn: all.finish,
    session,
    memberId,
    open,
    approve,
    finish,
    drop,
    news,
    object,
  };
}

const NEVER = { code: 'not_found' };
const NOT_NOW = { code: 'conflict' };
const NOT_YOU = { code: 'forbidden' };

describe('a way back into a lost account', () => {
  it('leads to a new address after two people and a week', async () => {
    const all = await lost();
    const id = await all.open();
    await all.approve(id);
    all.clock.advance(WEEK);
    await all.finish(id);

    // Nobody hands the member a key. They ask for a letter there, like everybody else.
    expect(await all.takeBack(NEW_EMAIL)).toEqual({ email: NEW_EMAIL });
    const wish = { email: NEW_EMAIL, password: OTHER_PASSWORD };
    const session = await signIn(wish, BROWSER, all.tools);
    expect((await all.signedIn(session)).member.id).toBe(all.memberId);
    expect(await all.contacts(session)).toEqual({ email: NEW_EMAIL, phone: null });
  });

  it('leads to a new telephone too, for whoever has no address', async () => {
    const all = await lost({ phone: NEW_NUMBER });
    const id = await all.open();
    await all.approve(id);
    all.clock.advance(WEEK);
    await all.database.admin.query('UPDATE member SET wrong_names = 6');
    await all.finish(id);
    // Whoever guessed at the name had the old number.
    const { rows } = await all.database.admin.query('SELECT wrong_names FROM member');
    expect(rows).toEqual([{ wrong_names: 0 }]);

    const session = await all.enterByPhone(NEW_NUMBER);
    expect((await all.signedIn(session)).member.id).toBe(all.memberId);
    expect(await all.contacts(session)).toEqual({ email: null, phone: NEW_NUMBER });
    expect(await all.wishPassword(EMAIL)).toBe('');
  });

  it('keeps the address of whoever has lost only the second step', async () => {
    const all = await lost({ email: EMAIL });
    await all.addApp(all.session);
    const id = await all.open();
    await all.approve(id);
    const letters = await all.news();
    all.clock.advance(WEEK);
    await all.finish(id);

    // They read their own letters, so none of them says that somebody else gets the account.
    expect([...letters.keys()]).toEqual([EMAIL]);
    expect([...(await all.news()).keys()]).toEqual([EMAIL]);
    await all.takeBack(EMAIL);
    expect(await all.whoHas(await all.enter(BROWSER, OTHER_PASSWORD))).toBeDefined();
  });

  it('closes every other way in', async () => {
    const all = await lost();
    await all.enterWith({ sub: '1', email: EMAIL, email_verified: true });
    await all.change(all.session, { phone: NUMBER });
    const passkey = await all.makePasskey(all.session);
    const { app } = await all.addApp(all.session);
    const half = await halfOf(all.enter());
    const { code } = await all.codeAt(all.session, { email: 'third@example.org' });
    const id = await all.open();
    await all.approve(id);
    all.clock.advance(WEEK);
    await all.finish(id);

    expect(code).not.toBe('');
    expect(await all.whoHas(all.session)).toBeUndefined();
    await expect(all.finishSignIn(half, app())).rejects.toThrow();
    await expect(all.enterByPasskey(passkey)).rejects.toThrow();
    const tables = [
      'password',
      'session',
      'half_session',
      'authenticator',
      'recovery_code',
      'passkey',
      'outside_identity',
      'contact_code',
      'former_contact',
    ] as const;
    const left = await Promise.all(tables.map((table) => count(all.database, table)));
    expect(left).toEqual(tables.map(() => 0));
  });
});

describe('somebody of our team', () => {
  it('cannot give an account away alone', async () => {
    const { open, approve, finish, clock } = await lost();
    const id = await open();
    clock.advance(WEEK);

    await expect(approve(id, IVA)).rejects.toMatchObject(NOT_YOU);
    await expect(finish(id)).rejects.toMatchObject(NOT_NOW);
  });

  it('cannot do it for an account of their own', async () => {
    const { open, approve, finish, clock, memberId } = await lost();
    await expect(open(memberId)).rejects.toMatchObject(NOT_YOU);
    const id = await open();
    await expect(approve(id, memberId)).rejects.toMatchObject(NOT_YOU);
    await approve(id);
    clock.advance(WEEK);
    await expect(finish(id, memberId)).rejects.toMatchObject(NOT_YOU);
  });

  it('waits the whole week, and not longer than a month', async () => {
    const { open, approve, finish, clock } = await lost();
    const id = await open();
    await approve(id);
    clock.advance(WEEK - 1);
    await expect(finish(id)).rejects.toMatchObject(NOT_NOW);
    clock.advance(1 + 23 * DAY);
    await expect(finish(id)).rejects.toMatchObject(NOT_NOW);
  });

  it('may take the rest of the month', async () => {
    const { open, approve, finish, clock } = await lost();
    const id = await open();
    await approve(id);
    clock.advance(30 * DAY - 1);
    await expect(finish(id)).resolves.toBeUndefined();
  });

  it('opens one for each account, and approves it once', async () => {
    const { open, approve, drop } = await lost();
    const id = await open();
    await expect(open(MARIA)).rejects.toMatchObject(NOT_NOW);
    await approve(id);
    // Otherwise the week could begin again and again.
    await expect(approve(id, MARIA)).rejects.toMatchObject(NOT_NOW);
    await drop(id);
    await expect(open(MARIA)).resolves.not.toBe(id);
  });

  it('can end it, and nothing changes then', async () => {
    const { open, approve, finish, drop, clock, enter, database } = await lost();
    const id = await open();
    await approve(id);
    await drop(id, MARIA);
    clock.advance(WEEK);

    await expect(finish(id)).rejects.toMatchObject(NEVER);
    await expect(approve(id, MARIA, true)).rejects.toMatchObject(NEVER);
    await expect(drop(id)).rejects.toMatchObject(NEVER);
    await expect(enter()).resolves.toBeDefined();
    const { rows } = await database.admin.query('SELECT dropped_by FROM account_recovery');
    expect(rows).toEqual([{ dropped_by: MARIA }]);
  });

  it('cannot give what another member has, or had a few days ago', async () => {
    const { open, approve, finish, clock, join, change } = await lost();
    const other = await join('other@example.org');
    await expect(open(IVA, { email: 'other@example.org' })).rejects.toMatchObject(NOT_NOW);
    await change(other, { email: 'moved@example.org' });
    await expect(open(IVA, { email: 'other@example.org' })).rejects.toMatchObject(NOT_NOW);

    const id = await open();
    await approve(id);
    clock.advance(WEEK);
    const third = await join('third@example.org');
    await change(third, { email: NEW_EMAIL });
    await expect(finish(id)).rejects.toMatchObject(NOT_NOW);
    await change(third, { email: 'fourth@example.org' });
    await expect(finish(id)).rejects.toMatchObject(NOT_NOW);
  });

  it('finds nothing under an unknown name', async () => {
    const { open, approve } = await lost();
    await expect(open(IVA, { email: NEW_EMAIL }, randomUUID())).rejects.toMatchObject(NEVER);
    await expect(approve(randomUUID())).rejects.toMatchObject(NEVER);
  });
});

describe('a member who has lost nothing', () => {
  it('hears of it and stops it with one button', async () => {
    const { open, approve, finish, news, object, clock, enter } = await lost();
    const id = await open();
    const letters = await news();
    expect([...letters.keys()]).toEqual([EMAIL]);
    await object(letters.get(EMAIL));

    // The second one of the team has to know of it.
    await expect(approve(id)).rejects.toMatchObject(NOT_NOW);
    clock.advance(WEEK);
    await expect(finish(id)).rejects.toMatchObject(NOT_NOW);
    await expect(enter()).resolves.toBeDefined();
  });

  it('can still say no in the week after the approval', async () => {
    const { open, approve, finish, news, object, clock } = await lost();
    const id = await open();
    await approve(id);
    clock.advance(6 * DAY);
    await object((await news()).get(EMAIL));
    clock.advance(DAY);

    await expect(finish(id)).rejects.toMatchObject(NOT_NOW);
  });

  it('says no once, so that a thief cannot do so for ever', async () => {
    const { open, approve, finish, news, object, clock } = await lost();
    const id = await open();
    const text = (await news()).get(EMAIL);
    await object(text);
    clock.advance(DAY);
    await approve(id, PETAR, true);

    await expect(object(text)).rejects.toMatchObject(NOT_NOW);
    // The week begins with the second look.
    clock.advance(WEEK - 1);
    await expect(finish(id)).rejects.toMatchObject(NOT_NOW);
    clock.advance(1);
    await expect(finish(id)).resolves.toBeUndefined();
    await expect(object(text)).rejects.toMatchObject(NEVER);
  });

  it('is heard at every address and telephone of the last days', async () => {
    const all = await lost();
    await all.change(all.session, { phone: NUMBER });
    await all.change(all.session, { email: 'thief@example.org' });
    all.clock.advance(1);
    await all.change(all.session, { phone: NEW_NUMBER });
    const id = await all.open();

    const letters = await all.news();
    expect([...letters.keys()].toSorted()).toEqual(
      [EMAIL, NUMBER, NEW_NUMBER, 'thief@example.org'].toSorted(),
    );
    await all.object(letters.get(NUMBER));
    await expect(all.approve(id)).rejects.toMatchObject(NOT_NOW);
  });

  it('cannot be stopped by a link that somebody has made up', async () => {
    const { open, object, database } = await lost();
    const id = await open();
    const start = Buffer.from(id.replaceAll('-', ''), 'hex').toString('base64url').slice(0, 20);
    const refused = [`#${start.padEnd(64, 'A')}`, `#${'A'.repeat(64)}`, 'no link'];
    const answers = await Promise.allSettled(refused.map((text) => object(text)));

    expect(answers.map((answer) => 'reason' in answer && String(answer.reason))).toHaveLength(3);
    expect(answers.every(({ status }) => status === 'rejected')).toBe(true);
    const { rows } = await database.admin.query('SELECT objected_at FROM account_recovery');
    expect(rows).toEqual([{ objected_at: null }]);
  });
});

describe('an account that is about to be deleted', () => {
  /** Whoever has taken the account wants it gone, and our team looks at whose it is. */
  async function taken() {
    const all = await lost();
    const { signedIn, session, tools, clock, database } = all;
    await leave(await signedIn(session), { itemsStay: false }, tools);
    clock.advance(13 * DAY);
    const id = await all.open();
    return {
      ...all,
      id,
      /** Whether it is still there, some days later. */
      isThereIn: async (days: number) => {
        clock.advance(days * DAY);
        await eraseDue(tools);
        return (await count(database, 'member')) === 1;
      },
    };
  }

  it('waits as long as our team looks at whose it is', async () => {
    const { isThereIn } = await taken();
    expect(await isThereIn(2)).toBe(true);
  });

  it('stays once it is given back', async () => {
    const { id, approve, finish, clock, isThereIn } = await taken();
    await approve(id);
    clock.advance(WEEK);
    await finish(id);
    expect(await isThereIn(60)).toBe(true);
  });

  it('goes when our team gives up', async () => {
    const { id, drop, isThereIn } = await taken();
    await drop(id);
    expect(await isThereIn(1)).toBe(false);
  });

  it('goes when nobody has followed the request up', async () => {
    const { isThereIn } = await taken();
    expect(await isThereIn(30)).toBe(false);
  });
});

describe('what we write about a recovery', () => {
  it('tells the member before and after, and never who asks', async () => {
    const all = await lost();
    await all.change(all.session, { phone: NUMBER });
    const id = await all.open();
    const first = await all.news();
    await all.approve(id);
    const second = await all.news();
    all.clock.advance(WEEK);
    await all.finish(id);
    const third = await all.news();

    expect(first.get(EMAIL)).toContain('двама души от екипа ни');
    expect(first.get(NUMBER)).toMatch(
      /Спри го: https:\/\/site\.invalid\/spri-promyanata#[\w-]{64}$/u,
    );
    expect(second.get(EMAIL)).toMatch(/Най-рано на \d+ \p{Ll}+ \d{4} г\. в него/u);
    expect(third.get(EMAIL)).toContain('отговори веднага на това писмо');
    expect(third.get(NUMBER)).toContain('Пиши ни: team@example.org');
    for (const text of [first, second, third].flatMap((each) => [
      each.get(EMAIL),
      each.get(NUMBER),
    ])) {
      expect(text).toBeDefined();
      expect(text).not.toContain(NEW_EMAIL);
    }
  });

  it('tells whoever asks when it is time, and gives them no way to stop it', async () => {
    const all = await lost();
    const id = await all.open();
    expect((await all.news()).has(NEW_EMAIL)).toBe(false);
    await all.approve(id);
    const waits = (await all.news()).get(NEW_EMAIL);
    all.clock.advance(WEEK);
    await all.finish(id);
    const ready = (await all.news()).get(NEW_EMAIL);

    expect(waits).toMatch(/най-рано на \d+ \p{Ll}+ \d{4} г\. ще можеш/u);
    expect(waits).not.toContain('#');
    expect(ready).toContain('https://site.invalid/zabravena-tayna-duma');
  });

  it('writes to a telephone in the same way, and in the language of the member', async () => {
    const all = await lost({ phone: NEW_NUMBER });
    await all.database.admin.query("UPDATE member SET language = 'en'");
    const id = await all.open();
    await all.approve(id);
    const news = await all.news();
    all.clock.advance(WEEK);
    await all.finish(id);

    expect(news.get(EMAIL)).toContain('https://site.invalid/en/stop-change#');
    expect(news.get(NEW_NUMBER)).toMatch(/before \d+ \p{Lu}\p{Ll}+ \d{4}, your account/u);
    expect((await all.news()).get(NEW_NUMBER)).toContain('https://site.invalid/en');
  });
});
