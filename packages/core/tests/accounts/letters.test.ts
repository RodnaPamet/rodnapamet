import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import bg from '../../messages/bg.json' with { type: 'json' };
import en from '../../messages/en.json' with { type: 'json' };
import {
  LINK_HOURS,
  replacePassword,
  wishForAccount,
  wishForPassword,
} from '../../src/accounts/index.ts';
import { answerProof, tellOfNewPassword } from '../../src/accounts/letters.ts';
import { accounts, count, DAY, EMAIL, NUMBER, PASSWORD, SITE } from './tools.ts';

const NEW = 'бял божур край реката';
const subjects = ({ letters }: { readonly letters: readonly { readonly subject: string }[] }) =>
  letters.map(({ subject }) => subject);

describe('the letter to an address', () => {
  it('leads to the page that opens the account', async () => {
    const { post, wishAccount } = await accounts();
    const token = await wishAccount();

    expect(post.letters).toEqual([
      {
        id: expect.stringMatching(/^[\w-]{36}\.letter$/u) as string,
        to: EMAIL,
        replyTo: 'team@example.org',
        subject: bg.account.newAccount.subject,
        text: bg.account.newAccount.text.replace('{link}', `${SITE}/potvardi-adresa#${token}`),
      },
    ]);
  });

  it('tells members that they have an account, and opens nothing', async () => {
    const { post, join, wishAccount } = await accounts();
    await join();

    expect(await wishAccount()).toBe('');
    expect(post.letters[1]?.subject).toBe(bg.account.haveAccount.subject);
    expect(post.letters[1]?.text).toContain(`\n${SITE}/\n`);
    expect(post.letters[1]?.text).toContain(`\n${SITE}/zabravena-tayna-duma\n`);
  });

  it('leads members to a new password, and strangers to none', async () => {
    const { post, join, wishPassword } = await accounts();
    await join();

    expect(await wishPassword()).not.toBe('');
    expect(await wishPassword('stranger@example.org')).toBe('');
    expect(subjects(post).slice(1)).toEqual([
      bg.account.newPassword.subject,
      bg.account.noAccount.subject,
    ]);
    expect(post.letters[1]?.text).toContain(`\n${SITE}/nova-tayna-duma#`);
  });

  it('is in the language of the page on which it was asked for', async () => {
    const { post, tools } = await accounts();
    const id = randomUUID();
    await wishForAccount({ id, email: EMAIL, password: PASSWORD, language: 'en' }, tools);
    await answerProof(id, tools);

    expect(post.letters[0]?.subject).toBe(en.account.newAccount.subject);
    expect(post.letters[0]?.text).toContain(`${SITE}/en/confirm-address#`);
  });

  it('is written once', async () => {
    const { post, tools } = await accounts();
    const id = randomUUID();
    await wishForPassword({ id, email: EMAIL, language: 'bg' }, tools);
    await answerProof(id, tools);
    await answerProof(id, tools);
    await answerProof(randomUUID(), tools);

    expect(post.letters).toHaveLength(1);
  });

  it('comes ten times a day at most, whoever asks', async () => {
    const { post, clock, wishPassword } = await accounts();
    for (let time = 0; time < 12; time += 1) await wishPassword();
    expect(post.letters).toHaveLength(10);

    await wishPassword('boris@example.org');
    expect(post.letters).toHaveLength(11);

    clock.advance(DAY);
    await wishPassword();
    expect(post.letters).toHaveLength(12);
  });

  it('is no longer tried when the address does not exist', async () => {
    const { database, post, wishAccount } = await accounts([EMAIL]);
    await wishAccount();

    expect(post.letters).toEqual([]);
    const { rows } = await database.admin.query(
      'SELECT FROM address_proof WHERE answered_at IS NOT NULL',
    );
    expect(rows).toHaveLength(1);
  });
});

describe('after a new password', () => {
  it('the member hears of it once', async () => {
    const { post, join, whoHas, wishPassword, tools } = await accounts();
    const { member } = (await whoHas(await join())) ?? {};
    const id = member?.id ?? '';
    await tellOfNewPassword(id, tools);
    expect(post.letters).toHaveLength(1);

    await replacePassword({ token: await wishPassword(), password: NEW }, tools);
    await tellOfNewPassword(id, tools);
    await tellOfNewPassword(id, tools);

    expect(subjects(post).slice(2)).toEqual([bg.account.passwordChanged.subject]);
    expect(post.letters[2]?.to).toBe(EMAIL);
  });

  it('nobody hears of it who has no address by now', async () => {
    const { database, post, join, whoHas, wishPassword, tools } = await accounts();
    const { member } = (await whoHas(await join())) ?? {};
    await replacePassword({ token: await wishPassword(), password: NEW }, tools);
    await database.admin.query(`UPDATE member SET email = NULL, phone = '${NUMBER}'`);
    await tellOfNewPassword(member?.id ?? '', tools);

    expect(post.letters).toHaveLength(2);
    expect(await count(database, 'password')).toBe(1);
  });
});

describe('the texts', () => {
  it('say how long a link works', () => {
    expect(LINK_HOURS).toEqual({ new_account: 24, new_password: 1, news: 24 });
    expect(bg.account.newAccount.text).toContain('важи 24 часа');
    expect(bg.account.news.text).toContain('важи 24 часа');
    expect(bg.account.newPassword.text).toContain('важи един час');
    expect(en.account.newAccount.text).toContain('for 24 hours');
    expect(en.account.news.text).toContain('for 24 hours');
    expect(en.account.newPassword.text).toContain('for one hour');
  });
});
