import { randomUUID } from 'node:crypto';
import { CODE_MINUTES } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import bg from '../../messages/bg.json' with { type: 'json' };
import en from '../../messages/en.json' with { type: 'json' };
import {
  goToProvider,
  signInWithMailedCode,
  signInWithProvider,
} from '../../src/accounts/index.ts';
import { sendIdentityCode } from '../../src/accounts/letters.ts';
import { MOST_TRIES } from '../../src/accounts/phone-code.ts';
import { accounts, BROWSER, count, DAY, EMAIL, PHONE } from './tools.ts';

const MINUTE = 60_000;
const GONE = { code: 'not_found' };
const WRONG = { code: 'bad_request', details: { fields: ['body.code'] } };
/** Google runs this mailbox, and says so. */
const MAIL_THERE = 'ana@gmail.com';
const THERE = { sub: '1077', email: MAIL_THERE, email_verified: true };
/** Google knows this address, and not whose mailbox it is today. */
const ELSEWHERE = { ...THERE, email: EMAIL };
const otherThan = (code: string) => String((Number(code) + 1) % 1_000_000).padStart(6, '0');

type Accounts = Awaited<ReturnType<typeof accounts>>;

/** Comes back from Google and gets a letter with a code. */
async function letterAfterVisit({ enterWith, mailedCode }: Accounts, said = ELSEWHERE) {
  const { letter, session } = await enterWith(said);
  expect(session).toBeUndefined();
  if (!letter) throw new Error('There is no letter.');
  return { letter, brought: await mailedCode(letter.id) };
}
async function members({ database }: Accounts) {
  const { rows } = await database.admin.query<object>(
    'SELECT email, phone, language FROM member ORDER BY email',
  );
  return rows;
}

describe('whoever comes back from Google or Apple', () => {
  it('has an account at once if the mailbox is there', async () => {
    const world = await accounts();
    const { letter, session } = await world.enterWith(THERE);

    expect(letter).toBeNull();
    expect((await world.whoHas(session ?? { token: '' }))?.member).toBeDefined();
    expect(await members(world)).toEqual([{ email: MAIL_THERE, phone: null, language: 'bg' }]);
    expect(await count(world.database, 'password')).toBe(0);
    expect(world.post.letters).toEqual([]);
  });

  it('comes to the same account the next time, also with another address', async () => {
    const world = await accounts();
    const first = await world.enterWith(THERE);
    const second = await world.enterWith({ ...ELSEWHERE, email_verified: false }, 'google', PHONE);
    const third = await world.enterWith({ sub: THERE.sub });

    const ids = await Promise.all(
      [first, second, third].map(
        async ({ session }) => (await world.whoHas(session ?? { token: '' }))?.member.id,
      ),
    );
    expect(ids[0]).toBeDefined();
    expect(new Set(ids).size).toBe(1);
    expect(await members(world)).toHaveLength(1);
  });

  it('is somebody else at Apple than whoever has the same number at Google', async () => {
    const world = await accounts();
    await world.enterWith(THERE);
    await world.enterWith({ ...THERE, email: 'boris@icloud.com' }, 'apple');

    expect(await members(world)).toHaveLength(2);
  });

  it('comes to the account that already has this address', async () => {
    const world = await accounts();
    const before = await world.whoHas(await world.join(MAIL_THERE));
    const { session } = await world.enterWith({ ...THERE, email: 'Ana@Gmail.com' });

    expect((await world.whoHas(session ?? { token: '' }))?.member).toEqual(before?.member);
    expect(await members(world)).toHaveLength(1);
    expect(await count(world.database, 'password')).toBe(1);
  });

  it('gets one account from two windows at the same moment', async () => {
    const world = await accounts();
    const both = await Promise.all([world.enterWith(THERE), world.enterWith(THERE)]);

    expect(both.map(({ session }) => typeof session)).toEqual(['object', 'object']);
    expect(await count(world.database, 'member')).toBe(1);
    expect(await count(world.database, 'outside_identity')).toBe(1);
  });

  it('needs an address the first time', async () => {
    const { database, enterWith } = await accounts();

    for (const email of [undefined, '', 'nobody', 'ana@']) {
      await expect(enterWith({ ...THERE, email })).rejects.toMatchObject(GONE);
    }
    expect(await count(database, 'member')).toBe(0);
    expect(await count(database, 'identity_code')).toBe(0);
  });
});

describe('a visit', () => {
  it('ends in the browser in which it began', async () => {
    const { database, tools, visit } = await accounts();
    const { ticket, ...brought } = visit(THERE);
    const { ticket: another } = visit(THERE);

    for (const wrong of [undefined, '', another]) {
      await expect(signInWithProvider(brought, wrong, BROWSER, tools)).rejects.toMatchObject(GONE);
    }
    expect(await count(database, 'member')).toBe(0);
    expect(await signInWithProvider(brought, ticket, BROWSER, tools)).toHaveProperty('session');
  });

  it('ends at the provider and in the language with which it began', async () => {
    const { tools, visit } = await accounts();
    const { ticket, code, state } = visit(THERE);

    for (const wrong of [state.replace('google', 'apple'), state.replace('.bg.', '.en.')]) {
      expect(wrong).not.toBe(state);
      await expect(
        signInWithProvider({ code, state: wrong }, ticket, BROWSER, tools),
      ).rejects.toMatchObject(GONE);
    }
  });

  it('has another ticket each time, and does not say it to the provider', async () => {
    const { tools } = await accounts();
    const visits = [1, 2].map(() => goToProvider({ provider: 'google', language: 'bg' }, tools));

    expect(visits[0]?.ticket).not.toBe(visits[1]?.ticket);
    for (const { address, ticket } of visits) expect(address).not.toContain(ticket);
  });
});

describe('the letter with a code', () => {
  it('goes to a mailbox that the provider does not run', async () => {
    const world = await accounts();
    const { letter, brought } = await letterAfterVisit(world);

    expect(letter.email).toBe(EMAIL);
    expect(await members(world)).toEqual([]);
    expect(world.post.letters).toEqual([
      {
        id: `${letter.id}.code`,
        to: EMAIL,
        replyTo: 'team@example.org',
        subject: bg.account.signInCode.subject,
        text: bg.account.signInCode.text
          .replace('{provider}', 'Google')
          .replace('{code}', brought.code)
          .replace('{minutes}', String(CODE_MINUTES)),
      },
    ]);
  });

  it('is in the language of the page and names the provider', async () => {
    const world = await accounts();
    const { tools, agree, post } = world;
    const { address, ticket } = goToProvider({ provider: 'apple', language: 'en' }, tools);
    const { letter } = await signInWithProvider(agree(address, ELSEWHERE), ticket, BROWSER, tools);
    await world.mailedCode(letter?.id ?? '');

    expect(post.letters[0]?.subject).toBe(en.account.signInCode.subject);
    expect(post.letters[0]?.text).toContain('Apple');
  });

  it('leads to an account, and to the same one without a letter after that', async () => {
    const world = await accounts();
    const { brought } = await letterAfterVisit(world);
    const first = await world.whoHas(await signInWithMailedCode(brought, BROWSER, world.tools));
    const { letter, session } = await world.enterWith(ELSEWHERE);

    expect(await members(world)).toEqual([{ email: EMAIL, phone: null, language: 'bg' }]);
    expect(letter).toBeNull();
    expect((await world.whoHas(session ?? { token: '' }))?.member).toEqual(first?.member);
  });

  it('leads to the account that already has this address', async () => {
    const world = await accounts();
    const before = await world.whoHas(await world.join());
    const { brought } = await letterAfterVisit(world);
    const after = await world.whoHas(await signInWithMailedCode(brought, BROWSER, world.tools));

    expect(after?.member).toEqual(before?.member);
  });

  it('keeps a profile with its first account if two addresses wait for a code', async () => {
    const world = await accounts();
    const { brought: first } = await letterAfterVisit(world);
    const { brought: second } = await letterAfterVisit(world, {
      ...ELSEWHERE,
      email: 'ana@example.net',
    });
    const one = await world.whoHas(await signInWithMailedCode(first, BROWSER, world.tools));
    const two = await world.whoHas(await signInWithMailedCode(second, BROWSER, world.tools));

    expect(two?.member).toEqual(one?.member);
    expect(await count(world.database, 'outside_identity')).toBe(1);
  });

  it('is written once, and not when nobody waits for it', async () => {
    const world = await accounts();
    const { letter } = await letterAfterVisit(world);
    await sendIdentityCode(letter.id, world.tools);
    await sendIdentityCode(randomUUID(), world.tools);
    expect(world.post.letters).toHaveLength(1);

    const late = await world.enterWith(ELSEWHERE);
    world.clock.advance(CODE_MINUTES * MINUTE);
    await sendIdentityCode(late.letter?.id ?? '', world.tools);
    expect(world.post.letters).toHaveLength(1);
  });

  it('comes at most ten times a day to one address', async () => {
    const world = await accounts();
    for (let time = 1; time <= 12; time += 1) {
      const { letter } = await world.enterWith(ELSEWHERE);
      await sendIdentityCode(letter?.id ?? '', world.tools);
    }
    expect(world.post.letters).toHaveLength(10);

    await letterAfterVisit(world, { ...ELSEWHERE, email: 'ana@example.net' });
    world.clock.advance(DAY);
    await letterAfterVisit(world);
    expect(world.post.letters).toHaveLength(12);
  });
});

describe('the code from a letter', () => {
  it('works once, also when it is used twice in the same moment', async () => {
    const world = await accounts();
    const { brought } = await letterAfterVisit(world);
    const both = await Promise.allSettled(
      [BROWSER, PHONE].map((device) => signInWithMailedCode(brought, device, world.tools)),
    );

    expect(both.map(({ status }) => status).toSorted()).toEqual(['fulfilled', 'rejected']);
    await expect(signInWithMailedCode(brought, PHONE, world.tools)).rejects.toMatchObject(GONE);
    expect(await count(world.database, 'session')).toBe(1);
  });

  it(`works for ${CODE_MINUTES} minutes`, async () => {
    const world = await accounts();
    const { brought } = await letterAfterVisit(world);
    world.clock.advance(CODE_MINUTES * MINUTE);

    await expect(signInWithMailedCode(brought, PHONE, world.tools)).rejects.toMatchObject(GONE);
  });

  it('may be mistyped a few times, and then is worth nothing', async () => {
    const world = await accounts();
    const { brought } = await letterAfterVisit(world);
    const wrong = { ...brought, code: otherThan(brought.code) };
    for (let time = 1; time <= MOST_TRIES; time += 1) {
      await expect(signInWithMailedCode(wrong, PHONE, world.tools)).rejects.toMatchObject(WRONG);
    }

    await expect(signInWithMailedCode(brought, PHONE, world.tools)).rejects.toMatchObject(GONE);
    expect(await members(world)).toEqual([]);
  });
});
