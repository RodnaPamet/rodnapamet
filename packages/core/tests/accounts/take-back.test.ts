import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  changeContact,
  openAccount,
  removeContact,
  replacePassword,
  signIn,
} from '../../src/accounts/index.ts';
import { holdOwner, takeBack as goBack } from '../../src/accounts/former-contact.ts';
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

const THIEF = 'thief@example.org';
const THIEVES_NUMBER = '+359887654321';

/** Ana's account, on whose telephone somebody else has just found an open session. */
async function stolen() {
  const all = await accounts();
  await all.join();
  return { ...all, session: await all.enter(PHONE) };
}

describe('an account that somebody else has changed', () => {
  it('comes back with a new password from the old mailbox', async () => {
    const { session, change, whoHas, contacts, enter, takeBack, tools } = await stolen();
    await change(session, { email: THIEF });
    expect(await takeBack()).toEqual({ email: EMAIL });

    expect(await whoHas(session)).toBeUndefined();
    expect(await contacts(await enter(BROWSER, OTHER_PASSWORD))).toEqual({
      email: EMAIL,
      phone: null,
    });
    await expect(
      signIn({ email: THIEF, password: OTHER_PASSWORD }, PHONE, tools),
    ).rejects.toMatchObject({ code: 'unauthenticated' });
  });

  it('comes back after several changes too, and only to its first member', async () => {
    const { session, change, wishPassword, contacts, enter, takeBack } = await stolen();
    await change(session, { email: THIEF });
    await change(session, { email: 'another@example.org' });
    await change(session, { phone: THIEVES_NUMBER });
    const thievesLink = await wishPassword(THIEF);
    await takeBack();

    expect(thievesLink).not.toBe('');
    expect(await wishPassword(THIEF)).toBe('');
    expect(await wishPassword('another@example.org')).toBe('');
    expect(await contacts(await enter(BROWSER, OTHER_PASSWORD))).toEqual({
      email: EMAIL,
      phone: null,
    });
  });

  it('does not go back to the thief with a link from before', async () => {
    const { session, change, wishPassword, takeBack, enter, tools } = await stolen();
    await change(session, { email: THIEF });
    const token = await wishPassword(THIEF);
    await takeBack();

    await expect(replacePassword({ token, password: PASSWORD }, tools)).rejects.toMatchObject({
      code: 'not_found',
    });
    await expect(enter(BROWSER, OTHER_PASSWORD)).resolves.toBeDefined();
  });

  it('gets its telephone back as well', async () => {
    const all = await accounts();
    const { join, change, signedIn, contacts, enterByPhone, takeBack, tools } = all;
    const session = await join();
    await change(session, { phone: NUMBER });
    await all.database.admin.query('DELETE FROM former_contact');
    await removeContact(await signedIn(session), 'phone', tools);
    await takeBack();

    expect(await contacts(await enterByPhone())).toEqual({ email: EMAIL, phone: NUMBER });
  });

  it('loses the telephone that the thief has added', async () => {
    const { session, change, takeBack, contacts, enter, enterByPhone } = await stolen();
    await change(session, { phone: THIEVES_NUMBER });
    await takeBack();

    const mine = await contacts(await enter(BROWSER, OTHER_PASSWORD));
    expect(mine).toEqual({ email: EMAIL, phone: null });
    expect(await contacts(await enterByPhone(THIEVES_NUMBER))).toEqual({
      email: null,
      phone: THIEVES_NUMBER,
    });
  });

  it('loses the profile at Google that the thief has added, and keeps its own', async () => {
    const { join, change, enterWith, takeBack, clock, contacts, whoHas } = await accounts();
    const there = { email_verified: true };
    const own = { ...there, sub: 'ana', email: 'ana@gmail.com' };
    const thieves = { ...there, sub: 'thief', email: 'thief@gmail.com' };
    const session = await join(own.email);
    const enterAt = async (said: typeof own) => (await enterWith(said)).session ?? { token: '' };
    await enterAt(own);
    clock.advance(HOUR / 60);
    await change(session, { email: thieves.email });
    const back = await enterAt(thieves);
    expect((await whoHas(back))?.member).toEqual((await whoHas(session))?.member);
    await takeBack(own.email);

    expect(await whoHas(back)).toBeUndefined();
    expect(await contacts(await enterAt(own))).toEqual({ email: own.email, phone: null });
    expect(await contacts(await enterAt(thieves))).toEqual({ email: thieves.email, phone: null });
  });

  it('does not take a code that the thief still waits to type', async () => {
    const { session, change, codeAt, signedIn, takeBack, contacts, enter, tools } = await stolen();
    const thief = await signedIn(session);
    const code = await codeAt(session, { email: 'another@example.org' });
    await change(session, { email: THIEF });
    await takeBack();

    await expect(changeContact(thief, code, tools)).rejects.toMatchObject({ code: 'not_found' });
    expect(await contacts(await enter(BROWSER, OTHER_PASSWORD))).toMatchObject({ email: EMAIL });
  });

  it('comes back for a week, and a link from the last hour needs that week too', async () => {
    const { session, change, wishPassword, clock, tools } = await stolen();
    await change(session, { email: THIEF });
    clock.advance(7 * DAY - HOUR / 2);
    const token = await wishPassword();
    expect(token).not.toBe('');

    clock.advance(HOUR / 2);
    expect(await wishPassword()).toBe('');
    await expect(replacePassword({ token, password: PASSWORD }, tools)).rejects.toMatchObject({
      code: 'not_found',
    });
  });
});

describe('members who change their own account', () => {
  it('keep it when they put their old address back', async () => {
    const { join, change, wishPassword, contacts } = await accounts();
    const session = await join();
    const between = 'ana.nova@example.org';
    await change(session, { email: between });
    await change(session, { email: EMAIL });

    expect(await wishPassword(between)).toBe('');
    expect(await contacts(session)).toEqual({ email: EMAIL, phone: null });
  });

  it('undo the change with a new password from the new address too, if it was the telephone', async () => {
    const { join, change, takeBack, contacts, enter } = await accounts();
    await change(await join(), { phone: NUMBER });
    await takeBack();
    expect(await contacts(await enter(BROWSER, OTHER_PASSWORD))).toEqual({
      email: EMAIL,
      phone: null,
    });
  });

  it('keep the change with a new password from the new address', async () => {
    const { join, change, takeBack, contacts, enter, clock, tools } = await accounts();
    await change(await join(), { email: 'ana.nova@example.org' });
    await takeBack('ana.nova@example.org');
    const mine = { email: 'ana.nova@example.org', password: OTHER_PASSWORD };
    const session = await signIn(mine, BROWSER, tools);
    expect(await contacts(session)).toEqual({ email: 'ana.nova@example.org', phone: null });

    // Whoever has the old mailbox can still undo it.
    clock.advance(DAY);
    await takeBack(EMAIL, PASSWORD);
    expect(await contacts(await enter())).toEqual({ email: EMAIL, phone: null });
  });
});

describe('an address that somebody has just given up', () => {
  it('opens no new account for a week', async () => {
    const { join, change, wishAccount, clock } = await accounts();
    await change(await join(), { email: 'ana.nova@example.org' });
    expect(await wishAccount()).toBe('');

    clock.advance(7 * DAY);
    expect(await wishAccount()).not.toBe('');
  });

  it('opens none with a link from before either', async () => {
    const { join, change, wishAccount, database, tools } = await accounts();
    const session = await join('ana.nova@example.org');
    const token = await wishAccount();
    await change(session, { email: EMAIL });
    await change(session, { email: 'third@example.org' });

    await expect(openAccount({ token, password: PASSWORD }, BROWSER, tools)).rejects.toMatchObject({
      code: 'conflict',
    });
    expect(await count(database, 'member')).toBe(1);
  });
});

describe('somebody who changes an account while another wants it', () => {
  it('leaves nobody with a telephone or a link', async () => {
    const { database, join, whoHas, clock } = await accounts();
    const id = (await whoHas(await join()))?.member.id ?? '';
    await database.withSystem('Test', async (tx) => {
      const now = clock.now();
      await expect(holdOwner(tx, { phone: NUMBER }, now)).rejects.toMatchObject({
        code: 'conflict',
      });
      const changed = { id, email: THIEF, phone: null, phoneProvedAt: now };
      await expect(goBack(tx, changed, EMAIL, now)).rejects.toMatchObject({ code: 'not_found' });
    });
  });

  it('comes before or after them, and then the first member has the account', async () => {
    const { session, codeAt, signedIn, wishPassword, contacts, enter, tools } = await stolen();
    const thief = await signedIn(session);
    const code = await codeAt(session, { email: THIEF });
    const token = await wishPassword();
    await Promise.allSettled([
      changeContact(thief, code, tools),
      replacePassword({ token, password: OTHER_PASSWORD }, tools),
    ]);

    expect(await contacts(await enter(BROWSER, OTHER_PASSWORD))).toEqual({
      email: EMAIL,
      phone: null,
    });
  });
});

it('knows nobody by an id that never was', async () => {
  const { tools } = await accounts();
  const token = Buffer.from(randomUUID().replaceAll('-', '').repeat(3), 'hex').toString(
    'base64url',
  );
  await expect(replacePassword({ token, password: PASSWORD }, tools)).rejects.toMatchObject({
    code: 'not_found',
  });
});
