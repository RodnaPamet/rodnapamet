import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { openAccount, wishForAccount } from '../../src/accounts/index.ts';
import { accounts, BROWSER, count, DAY, EMAIL, PASSWORD } from './tools.ts';

const refusedPassword = { code: 'bad_request', details: { fields: ['body.password'] } };

describe('a wish for an account', () => {
  const wish = { id: randomUUID(), email: EMAIL, password: PASSWORD, language: 'bg' } as const;

  it('is kept with the hash of the password only, and opens nothing yet', async () => {
    const { database, tools } = await accounts();
    await wishForAccount(wish, tools);

    const { rows } = await database.admin.query('SELECT * FROM address_proof');
    expect(rows).toEqual([
      expect.objectContaining({
        id: wish.id,
        purpose: 'new_account',
        email: EMAIL,
        language: 'bg',
        password_hash: expect.stringMatching(/^\$argon2id\$/u) as string,
        answered_at: null,
      }),
    ]);
    expect(await count(database, 'member')).toBe(0);
  });

  it('counts once when it is sent again', async () => {
    const { database, tools } = await accounts();
    await wishForAccount(wish, tools);
    await wishForAccount(wish, tools);

    const { rows } = await database.admin.query('SELECT name, aggregate_id FROM outbox');
    expect(rows).toEqual([{ name: 'address_proof.asked', aggregate_id: wish.id }]);
  });

  it.each([
    ['that everybody tries first', 'Football123'],
    ['that is the address', 'ana.ana.ana.example'],
  ])('is refused with a password %s', async (_, password) => {
    const { database, tools } = await accounts();

    await expect(wishForAccount({ ...wish, password }, tools)).rejects.toMatchObject(
      refusedPassword,
    );
    expect(await count(database, 'address_proof')).toBe(0);
  });
});

describe('the link in the letter', () => {
  it('opens the account and signs in', async () => {
    const { database, join, whoHas, clock } = await accounts();
    const session = await join();

    expect(session.endsAt).toEqual(new Date(clock.now().getTime() + 180 * DAY));
    const signedIn = await whoHas(session);
    const { rows } = await database.admin.query('SELECT id, email, language FROM member');
    expect(rows).toEqual([{ id: signedIn?.member.id, email: EMAIL, language: 'bg' }]);
  });

  it('works once', async () => {
    const { wishAccount, tools } = await accounts();
    const link = { token: await wishAccount(), password: PASSWORD };
    expect(await openAccount(link, BROWSER, tools)).toMatchObject({ email: EMAIL });

    await expect(openAccount(link, BROWSER, tools)).rejects.toMatchObject({ code: 'not_found' });
  });

  it('works once also when it is used twice in the same moment', async () => {
    const { database, wishAccount, tools } = await accounts();
    const link = { token: await wishAccount(), password: PASSWORD };
    const results = await Promise.allSettled([
      openAccount(link, BROWSER, tools),
      openAccount(link, BROWSER, tools),
    ]);

    expect(results.map(({ status }) => status).toSorted()).toEqual(['fulfilled', 'rejected']);
    expect(await count(database, 'session')).toBe(1);
  });

  it('works for a day', async () => {
    const { wishAccount, tools, clock } = await accounts();
    const link = { token: await wishAccount(), password: PASSWORD };
    clock.advance(DAY - 1);
    const late = { token: await wishAccount('boris@example.org'), password: PASSWORD };

    await expect(openAccount(link, BROWSER, tools)).resolves.toBeDefined();
    clock.advance(DAY);
    await expect(openAccount(late, BROWSER, tools)).rejects.toMatchObject({ code: 'not_found' });
  });

  it('opens nothing without the password that was chosen, and still works afterwards', async () => {
    const { database, wishAccount, tools } = await accounts();
    const token = await wishAccount();

    await expect(
      openAccount({ token, password: 'something else' }, BROWSER, tools),
    ).rejects.toMatchObject(refusedPassword);
    expect(await count(database, 'member')).toBe(0);
    await expect(openAccount({ token, password: PASSWORD }, BROWSER, tools)).resolves.toBeDefined();
  });

  it('is of no use if it is for a new password', async () => {
    const { join, wishPassword, tools } = await accounts();
    await join();
    const token = await wishPassword();

    await expect(openAccount({ token, password: PASSWORD }, BROWSER, tools)).rejects.toMatchObject({
      code: 'not_found',
    });
  });

  it('belongs to one wish, even if a later one has the same id', async () => {
    const { letterFor, tools } = await accounts();
    const id = randomUUID();
    const wish = { id, password: PASSWORD, language: 'bg' as const };
    await wishForAccount({ ...wish, email: 'stranger@example.org' }, tools);
    const token = await letterFor(id);
    await openAccount({ token, password: PASSWORD }, BROWSER, tools);
    await wishForAccount({ ...wish, email: EMAIL }, tools);

    await expect(openAccount({ token, password: PASSWORD }, BROWSER, tools)).rejects.toMatchObject({
      code: 'not_found',
    });
  });

  it('of the second letter does not open the account again', async () => {
    const { database, wishAccount, tools } = await accounts();
    const first = await wishAccount();
    const second = await wishAccount(EMAIL, 'гора зелена над село');
    await openAccount({ token: first, password: PASSWORD }, BROWSER, tools);

    await expect(
      openAccount({ token: second, password: 'гора зелена над село' }, BROWSER, tools),
    ).rejects.toMatchObject({ code: 'not_found' });
    expect(await count(database, 'member')).toBe(1);
    expect(await count(database, 'password')).toBe(1);
  });
});
