import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  accountOf,
  changeContact,
  changePassword,
  removeContact,
  signIn,
  wishForContact,
} from '../../src/accounts/index.ts';
import {
  accounts,
  BROWSER,
  count,
  DAY,
  EMAIL,
  HOUR,
  NUMBER,
  OTHER_PASSWORD,
  PASSWORD,
  PHONE,
} from './tools.ts';

const NEW_EMAIL = 'ana.nova@example.org';
const NEW_NUMBER = '+359887654321';
const OTHER = 'boris@example.org';
const MINUTE = HOUR / 60;

describe('an own account', () => {
  it('shows with what its member signs in, and for how long that can be changed', async () => {
    const { join, signedIn, tools, clock } = await accounts();
    const session = await join();
    const canChangeUntil = new Date(clock.now().getTime() + 15 * MINUTE).toISOString();

    const account = {
      email: EMAIL,
      phone: null,
      hasPassword: true,
      secondStep: null,
      passkeys: [],
      leavesAt: null,
      itemsStay: false,
      itemsThatMayStay: 0,
    };
    expect(await accountOf(await signedIn(session), tools)).toEqual({ ...account, canChangeUntil });

    clock.advance(15 * MINUTE);
    expect(await accountOf(await signedIn(session), tools)).toEqual({
      ...account,
      canChangeUntil: null,
    });
  });

  it('has no password when it began with a telephone', async () => {
    const { enterByPhone, signedIn, tools } = await accounts();
    expect(await accountOf(await signedIn(await enterByPhone()), tools)).toMatchObject({
      email: null,
      phone: NUMBER,
      hasPassword: false,
    });
  });

  it('cannot be changed by a session that has ended meanwhile', async () => {
    const { join, signedIn, tools } = await accounts();
    const { member } = await signedIn(await join());
    const ended = { member, session: randomUUID() };

    expect(await accountOf(ended, tools)).toMatchObject({ canChangeUntil: null });
    await expect(changePassword(ended, OTHER_PASSWORD, tools)).rejects.toMatchObject({
      code: 'sign_in_again',
    });
  });

  it('cannot be changed after it is gone', async () => {
    const { tools } = await accounts();
    const gone = { member: { kind: 'member', id: randomUUID() }, session: randomUUID() } as const;
    await expect(removeContact(gone, 'phone', tools)).rejects.toMatchObject({ code: 'not_found' });
  });
});

describe('another address', () => {
  it('takes the place of the old one after the code from it', async () => {
    const { join, change, contacts, enter, tools } = await accounts();
    const session = await join();
    await change(session, { email: NEW_EMAIL });

    expect(await contacts(session)).toEqual({ email: NEW_EMAIL, phone: null });
    await expect(enter()).rejects.toMatchObject({ code: 'unauthenticated' });
    await expect(
      signIn({ email: NEW_EMAIL, password: PASSWORD }, BROWSER, tools),
    ).resolves.toBeDefined();
  });

  it('can be added to a telephone, and then a password', async () => {
    const { enterByPhone, change, contacts, signedIn, enter, tools } = await accounts();
    const session = await enterByPhone();
    await change(session, { email: EMAIL });
    await changePassword(await signedIn(session), PASSWORD, tools);

    expect(await contacts(await enter())).toEqual({ email: EMAIL, phone: NUMBER });
  });

  it('changes nothing when it is the same as before', async () => {
    const { join, change, contacts, notices } = await accounts();
    const session = await join();
    await change(session, { email: EMAIL });

    expect(await contacts(session)).toEqual({ email: EMAIL, phone: null });
    expect(await notices()).toEqual({ letters: [], messages: [] });
  });

  it('is refused when another member has it', async () => {
    const { join, change, contacts } = await accounts();
    const session = await join();
    await join(OTHER);

    await expect(change(session, { email: OTHER })).rejects.toMatchObject({ code: 'conflict' });
    expect(await contacts(session)).toEqual({ email: EMAIL, phone: null });
  });

  it('is refused when another member had it a few days ago', async () => {
    const { join, change, contacts, enter, clock } = await accounts();
    await change(await join(OTHER), { email: NEW_EMAIL });
    const session = await join();
    await expect(change(session, { email: OTHER })).rejects.toMatchObject({ code: 'conflict' });

    clock.advance(7 * DAY);
    const later = await enter();
    await change(later, { email: OTHER });
    expect(await contacts(later)).toEqual({ email: OTHER, phone: null });
  });

  it('goes to one of two members who want it at the same moment', async () => {
    const { join, change, contacts } = await accounts();
    const sessions = [await join(), await join(OTHER)];
    const results = await Promise.allSettled(
      sessions.map((session) => change(session, { email: NEW_EMAIL })),
    );

    expect(results.filter(({ status }) => status === 'fulfilled')).toHaveLength(1);
    const addresses = await Promise.all(sessions.map(contacts));
    expect(addresses.filter(({ email }) => email === NEW_EMAIL)).toHaveLength(1);
  });
});

describe('a telephone', () => {
  it('signs in to the account to which it was added', async () => {
    const { join, change, contacts, enterByPhone } = await accounts();
    await change(await join(), { phone: NUMBER });

    expect(await contacts(await enterByPhone())).toEqual({ email: EMAIL, phone: NUMBER });
  });

  it('no longer does after another took its place, and opens no new account for a week', async () => {
    const { join, change, contacts, enterByPhone, clock } = await accounts();
    const session = await join();
    await change(session, { phone: NUMBER });
    await change(session, { phone: NEW_NUMBER });

    expect(await contacts(await enterByPhone(NEW_NUMBER))).toEqual({
      email: EMAIL,
      phone: NEW_NUMBER,
    });
    await expect(enterByPhone()).rejects.toMatchObject({ code: 'conflict' });
    clock.advance(7 * DAY);
    expect(await contacts(await enterByPhone())).toEqual({ email: null, phone: NUMBER });
  });
});

describe('the code for another address or telephone', () => {
  it('is asked for by a new session only', async () => {
    const { join, codeAt, clock, database } = await accounts();
    const session = await join();
    clock.advance(15 * MINUTE);

    await expect(codeAt(session, { email: NEW_EMAIL })).rejects.toMatchObject({
      code: 'sign_in_again',
    });
    expect(await count(database, 'contact_code')).toBe(0);
  });

  it('still works when the session has grown old in between', async () => {
    const { join, codeAt, signedIn, contacts, clock, tools } = await accounts();
    const session = await join();
    clock.advance(14 * MINUTE);
    const code = await codeAt(session, { email: NEW_EMAIL });
    clock.advance(5 * MINUTE);

    await changeContact(await signedIn(session), code, tools);
    expect(await contacts(session)).toMatchObject({ email: NEW_EMAIL });
  });

  it('works for ten minutes, once, and for nobody else', async () => {
    const { join, codeAt, signedIn, clock, tools } = await accounts();
    const session = await join();
    const code = await codeAt(session, { phone: NUMBER });
    const [her, him] = [await signedIn(session), await signedIn(await join(OTHER))];
    const gone = { code: 'not_found' };

    await expect(changeContact(him, code, tools)).rejects.toMatchObject(gone);
    await changeContact(her, code, tools);
    await expect(changeContact(her, code, tools)).rejects.toMatchObject(gone);

    const late = await codeAt(session, { phone: NEW_NUMBER });
    clock.advance(10 * MINUTE);
    await expect(changeContact(her, late, tools)).rejects.toMatchObject(gone);
  });

  it('works once in the same moment too', async () => {
    const { join, codeAt, signedIn, database, tools } = await accounts();
    const session = await join();
    const code = await codeAt(session, { phone: NUMBER });
    const who = await signedIn(session);
    const results = await Promise.allSettled([1, 2, 3].map(() => changeContact(who, code, tools)));

    expect(results.filter(({ status }) => status === 'fulfilled')).toHaveLength(1);
    expect(await count(database, 'former_contact')).toBe(1);
  });

  it('can be typed five times', async () => {
    const { join, codeAt, signedIn, contacts, tools } = await accounts();
    const session = await join();
    const { id, code } = await codeAt(session, { phone: NUMBER });
    const who = await signedIn(session);
    const wrong = { id, code: code === '000000' ? '000001' : '000000' };

    for (let tries = 0; tries < 5; tries += 1) {
      await expect(changeContact(who, wrong, tools)).rejects.toMatchObject({
        code: 'bad_request',
        details: { fields: ['body.code'] },
      });
    }
    await expect(changeContact(who, { id, code }, tools)).rejects.toMatchObject({
      code: 'not_found',
    });
    expect(await contacts(session)).toEqual({ email: EMAIL, phone: null });
  });

  it('is asked for once when the same wish comes twice', async () => {
    const { join, signedIn, database, tools } = await accounts();
    const who = await signedIn(await join());
    const wish = { id: randomUUID(), kind: 'phone', phone: NUMBER } as const;
    await wishForContact(who, wish, tools);
    await wishForContact(who, wish, tools);

    const { rows } = await database.admin.query(
      `SELECT aggregate_id FROM outbox WHERE name = 'contact_code.asked'`,
    );
    expect(rows).toEqual([{ aggregate_id: wish.id }]);
  });
});

describe('removing', () => {
  it('the telephone leaves the address and the password', async () => {
    const { join, change, contacts, signedIn, enter, enterByPhone, tools } = await accounts();
    const session = await join();
    await change(session, { phone: NUMBER });
    await removeContact(await signedIn(session), 'phone', tools);

    expect(await contacts(await enter())).toEqual({ email: EMAIL, phone: null });
    await expect(enterByPhone()).rejects.toMatchObject({ code: 'conflict' });
  });

  it('the address takes the password with it', async () => {
    const { join, change, signedIn, enter, database, tools } = await accounts();
    const session = await join();
    await change(session, { phone: NUMBER });
    await removeContact(await signedIn(session), 'email', tools);

    expect(await accountOf(await signedIn(session), tools)).toMatchObject({
      email: null,
      phone: NUMBER,
      hasPassword: false,
    });
    expect(await count(database, 'password')).toBe(0);
    await expect(enter()).rejects.toMatchObject({ code: 'unauthenticated' });
  });

  it('the last way in is refused', async () => {
    const { join, enterByPhone, enter, signedIn, tools } = await accounts();
    const withAddress = await signedIn(await join());
    const withPhone = await signedIn(await enterByPhone());
    const refused = { code: 'conflict' };

    await expect(removeContact(withAddress, 'email', tools)).rejects.toMatchObject(refused);
    await expect(removeContact(withPhone, 'phone', tools)).rejects.toMatchObject(refused);
    await expect(enter()).resolves.toBeDefined();
  });

  it('what is not there changes nothing', async () => {
    const { join, signedIn, database, tools } = await accounts();
    await removeContact(await signedIn(await join()), 'phone', tools);
    expect(await count(database, 'former_contact')).toBe(0);
  });

  it('needs a new session', async () => {
    const { join, change, contacts, signedIn, clock, tools } = await accounts();
    const session = await join();
    await change(session, { phone: NUMBER });
    clock.advance(15 * MINUTE);

    await expect(removeContact(await signedIn(session), 'phone', tools)).rejects.toMatchObject({
      code: 'sign_in_again',
    });
    expect(await contacts(session)).toEqual({ email: EMAIL, phone: NUMBER });
  });
});

describe('an own new password', () => {
  it('signs out all devices but this one, and is told in a letter', async () => {
    const { join, enter, whoHas, signedIn, database, tools } = await accounts();
    const other = await join();
    const session = await enter(PHONE);
    const who = await signedIn(session);
    await changePassword(who, OTHER_PASSWORD, tools);

    expect(await whoHas(other)).toBeUndefined();
    expect(await whoHas(session)).toBeDefined();
    await expect(enter()).rejects.toMatchObject({ code: 'unauthenticated' });
    await expect(enter(BROWSER, OTHER_PASSWORD)).resolves.toBeDefined();
    const { rows } = await database.admin.query(
      `SELECT aggregate_id FROM outbox WHERE name = 'password.changed'`,
    );
    expect(rows).toEqual([{ aggregate_id: who.member.id }]);
  });

  it('can be the first one after signing in with Google', async () => {
    const { enterWith, contacts, signedIn, tools } = await accounts();
    const email = 'ana@gmail.com';
    const { session } = await enterWith({ sub: '1', email, email_verified: true });
    await changePassword(await signedIn(session ?? { token: '' }), PASSWORD, tools);

    const again = await signIn({ email, password: PASSWORD }, BROWSER, tools);
    expect(await contacts(again)).toEqual({ email, phone: null });
  });

  it('is refused when others would soon find it', async () => {
    const { join, enter, signedIn, tools } = await accounts();
    const who = await signedIn(await join());
    await expect(changePassword(who, 'qwertyuiop', tools)).rejects.toMatchObject({
      code: 'bad_request',
      details: { fields: ['body.password'] },
    });
    await expect(enter()).resolves.toBeDefined();
  });

  it('is of no use without an address', async () => {
    const { enterByPhone, signedIn, database, tools } = await accounts();
    const who = await signedIn(await enterByPhone());
    await expect(changePassword(who, PASSWORD, tools)).rejects.toMatchObject({ code: 'conflict' });
    expect(await count(database, 'password')).toBe(0);
  });

  it('needs a new session', async () => {
    const { join, enter, signedIn, clock, tools } = await accounts();
    const session = await join();
    clock.advance(15 * MINUTE);
    await expect(
      changePassword(await signedIn(session), OTHER_PASSWORD, tools),
    ).rejects.toMatchObject({ code: 'sign_in_again' });
    await expect(enter()).resolves.toBeDefined();
  });
});
