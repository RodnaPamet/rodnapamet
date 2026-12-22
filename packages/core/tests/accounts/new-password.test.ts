import { randomUUID } from 'node:crypto';
import type { SystemTransaction } from '@rodnapamet/db';
import { describe, expect, it } from 'vitest';
import { replacePassword, signIn, wishForPassword } from '../../src/accounts/index.ts';
import { accounts, BROWSER, count, EMAIL, HOUR, PASSWORD, PHONE } from './tools.ts';

const NEW = 'бял божур край реката';
const COMMON = 'qwertyuiop';

describe('a new password', () => {
  it('takes the place of the old one', async () => {
    const { join, wishPassword, enter, tools } = await accounts();
    await join();
    await replacePassword({ token: await wishPassword(), password: NEW }, tools);

    await expect(enter(BROWSER, PASSWORD)).rejects.toMatchObject({ code: 'unauthenticated' });
    await expect(enter(BROWSER, NEW)).resolves.toBeDefined();
  });

  it('signs out everywhere, and nobody else', async () => {
    const { join, enter, whoHas, wishPassword, tools } = await accounts();
    const sessions = [await join(), await enter(PHONE)];
    const other = await join('boris@example.org');
    await replacePassword({ token: await wishPassword(), password: NEW }, tools);

    expect(await Promise.all(sessions.map(whoHas))).toEqual([undefined, undefined]);
    expect(await whoHas(other)).toBeDefined();
  });

  it('is news for the worker', async () => {
    const { database, join, whoHas, wishPassword, tools } = await accounts();
    const member = (await whoHas(await join()))?.member;
    await replacePassword({ token: await wishPassword(), password: NEW }, tools);

    const { rows } = await database.admin.query(
      `SELECT aggregate_id FROM outbox WHERE name = 'password.changed'`,
    );
    expect(rows).toEqual([{ aggregate_id: member?.id }]);
  });

  it('is refused when others would soon find it, and the link still works', async () => {
    const { join, wishPassword, tools } = await accounts();
    await join();
    const token = await wishPassword();

    await expect(replacePassword({ token, password: COMMON }, tools)).rejects.toMatchObject({
      code: 'bad_request',
      details: { fields: ['body.password'] },
    });
    await expect(replacePassword({ token, password: NEW }, tools)).resolves.toEqual({
      email: EMAIL,
    });
  });

  it('can be set once with all the links that were sent', async () => {
    const { join, wishPassword, tools } = await accounts();
    await join();
    const [first, second] = [await wishPassword(), await wishPassword()];
    await replacePassword({ token: first, password: NEW }, tools);

    for (const token of [first, second]) {
      await expect(replacePassword({ token, password: NEW }, tools)).rejects.toMatchObject({
        code: 'not_found',
      });
    }
  });

  it('can be set for an hour', async () => {
    const { join, wishPassword, tools, clock } = await accounts();
    await join();
    const token = await wishPassword();
    clock.advance(HOUR);

    await expect(replacePassword({ token, password: NEW }, tools)).rejects.toMatchObject({
      code: 'not_found',
    });
  });

  it('needs a link that we have sent', async () => {
    const { join, tools } = await accounts();
    await join();

    for (const token of [randomUUID(), 'A'.repeat(64)]) {
      await expect(replacePassword({ token, password: NEW }, tools)).rejects.toMatchObject({
        code: 'not_found',
      });
    }
  });

  it('needs the link of this very wish, not of an earlier one with the same id', async () => {
    const { join, letterFor, tools, clock } = await accounts();
    const stranger = 'stranger@example.org';
    await join();
    await join(stranger);
    const id = randomUUID();
    await wishForPassword({ id, email: stranger, language: 'bg' }, tools);
    const token = await letterFor(id);
    await replacePassword({ token, password: NEW }, tools);

    for (const email of [EMAIL, stranger]) {
      clock.advance(1);
      await wishForPassword({ id, email, language: 'bg' }, tools);

      await expect(replacePassword({ token, password: NEW }, tools)).rejects.toMatchObject({
        code: 'not_found',
      });
    }
  });

  it('is of no use once the member is gone', async () => {
    const { database, join, wishPassword, tools } = await accounts();
    await join();
    const token = await wishPassword();
    await database.admin.query('DELETE FROM member');

    await expect(replacePassword({ token, password: NEW }, tools)).rejects.toMatchObject({
      code: 'not_found',
    });
  });

  it('stops whoever signs in with the old one at the same moment', async () => {
    const { database, join, wishPassword, tools } = await accounts();
    await join();
    const token = await wishPassword();
    let isSet = false;
    const slow = {
      withSystem: async <T>(reason: string, work: (tx: SystemTransaction) => Promise<T>) => {
        const result = await database.withSystem(reason, work);
        if (!isSet) await replacePassword({ token, password: NEW }, tools);
        isSet = true;
        return result;
      },
    };

    await expect(
      signIn({ email: EMAIL, password: PASSWORD }, BROWSER, { ...tools, database: slow }),
    ).rejects.toMatchObject({ code: 'unauthenticated' });
    expect(await count(database, 'session')).toBe(0);
  });

  it('leaves nobody signed in with the old one, whoever comes first', async () => {
    const { database, join, enter, wishPassword, tools } = await accounts();
    await join();
    const token = await wishPassword();
    await Promise.allSettled([
      enter(),
      replacePassword({ token, password: NEW }, tools),
      enter(),
      enter(),
    ]);
    await expect(enter()).rejects.toMatchObject({ code: 'unauthenticated' });

    expect(await count(database, 'session')).toBe(0);
  });
});
