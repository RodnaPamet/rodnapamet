import { randomUUID } from 'node:crypto';
import { CODE_MINUTES } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import { signInWithCode, wishForCode } from '../../src/accounts/index.ts';
import { MOST_TRIES } from '../../src/accounts/phone-code.ts';
import { accounts, BROWSER, count, NUMBER, PHONE } from './tools.ts';

const MINUTE = 60_000;
const GONE = { code: 'not_found' };
const WRONG = { code: 'bad_request', details: { fields: ['body.code'] } };
/** Another code, whatever the right one is. */
const otherThan = (code: string) => String((Number(code) + 1) % 1_000_000).padStart(6, '0');

describe('a code by phone', () => {
  it('opens an account for a new number, without an address or a password', async () => {
    const { database, enterByPhone, whoHas } = await accounts();
    const session = await enterByPhone();

    const { rows } = await database.admin.query('SELECT id, email, phone, language FROM member');
    expect(rows).toEqual([
      { id: expect.any(String) as string, email: null, phone: NUMBER, language: 'bg' },
    ]);
    expect((await whoHas(session))?.member.id).toBe((rows[0] as { id: string }).id);
    expect(await count(database, 'password')).toBe(0);
  });

  it('leads to the same account the next time', async () => {
    const { database, enterByPhone, whoHas } = await accounts();
    const first = await whoHas(await enterByPhone());
    const second = await whoHas(await enterByPhone(NUMBER, BROWSER));

    expect(second?.member).toEqual(first?.member);
    expect(second?.session).not.toBe(first?.session);
    expect(await count(database, 'member')).toBe(1);
  });

  it('opens one account when somebody uses two codes at the same moment', async () => {
    const { database, tools, wishCode } = await accounts();
    const codes = [await wishCode(), await wishCode()];
    await Promise.all(codes.map((code) => signInWithCode(code, PHONE, tools)));

    expect(await count(database, 'member')).toBe(1);
    expect(await count(database, 'session')).toBe(2);
  });

  it('is good for its own number only', async () => {
    const { database, tools, wishCode } = await accounts();
    const [mine, theirs] = [await wishCode(), await wishCode('+359887654321')];

    await expect(
      signInWithCode({ id: theirs.id, code: otherThan(theirs.code) }, PHONE, tools),
    ).rejects.toMatchObject(WRONG);
    await signInWithCode(mine, PHONE, tools);
    const { rows } = await database.admin.query('SELECT phone FROM member');
    expect(rows).toEqual([{ phone: NUMBER }]);
  });

  it('works once, also when it is used twice in the same moment', async () => {
    const { database, tools, wishCode } = await accounts();
    const code = await wishCode();
    const both = await Promise.allSettled(
      [BROWSER, PHONE].map((device) => signInWithCode(code, device, tools)),
    );

    expect(both.map(({ status }) => status).toSorted()).toEqual(['fulfilled', 'rejected']);
    await expect(signInWithCode(code, PHONE, tools)).rejects.toMatchObject(GONE);
    expect(await count(database, 'session')).toBe(1);
  });

  it(`works for ${CODE_MINUTES} minutes`, async () => {
    const { clock, tools, wishCode } = await accounts();
    const [inTime, tooLate] = [await wishCode(), await wishCode()];

    clock.advance(CODE_MINUTES * MINUTE - 1);
    await signInWithCode(inTime, PHONE, tools);
    clock.advance(1);
    await expect(signInWithCode(tooLate, PHONE, tools)).rejects.toMatchObject(GONE);
  });

  it('is asked for once, if the request comes twice', async () => {
    const { database, tools } = await accounts();
    const wish = { id: randomUUID(), phone: NUMBER, language: 'bg' } as const;
    await wishForCode(wish, tools);
    await wishForCode({ ...wish, phone: '+359887654321' }, tools);

    const { rows } = await database.admin.query('SELECT phone FROM phone_code');
    expect(rows).toEqual([{ phone: NUMBER }]);
    expect((await database.admin.query('SELECT 1 FROM outbox')).rowCount).toBe(1);
  });
});

describe('whoever guesses a code', () => {
  it('may be wrong a few times', async () => {
    const { tools, wishCode } = await accounts();
    const { id, code } = await wishCode();
    for (let time = 1; time < MOST_TRIES; time += 1) {
      await expect(
        signInWithCode({ id, code: otherThan(code) }, PHONE, tools),
      ).rejects.toMatchObject(WRONG);
    }

    expect(await signInWithCode({ id, code }, PHONE, tools)).toMatchObject({ phone: NUMBER });
  });

  it('gets nothing after that, not even with the right one', async () => {
    const { database, tools, wishCode } = await accounts();
    const { id, code } = await wishCode();
    // All at once, because that is how a program would do it.
    const tries = await Promise.allSettled(
      Array.from({ length: 3 * MOST_TRIES }, () =>
        signInWithCode({ id, code: otherThan(code) }, PHONE, tools),
      ),
    );
    const codes = tries.map((each) =>
      each.status === 'rejected' ? (each.reason as { code: string }).code : 'signed in',
    );

    expect(codes.filter((each) => each === WRONG.code)).toHaveLength(MOST_TRIES);
    expect(codes.filter((each) => each === GONE.code)).toHaveLength(2 * MOST_TRIES);
    await expect(signInWithCode({ id, code }, PHONE, tools)).rejects.toMatchObject(GONE);
    expect(await count(database, 'member')).toBe(0);
  });

  it('learns nothing about a wish that does not exist', async () => {
    const { tools } = await accounts();

    await expect(
      signInWithCode({ id: randomUUID(), code: '123456' }, PHONE, tools),
    ).rejects.toMatchObject(GONE);
  });
});
