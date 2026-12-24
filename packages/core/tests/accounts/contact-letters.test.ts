import { describe, expect, it } from 'vitest';
import bg from '../../messages/bg.json' with { type: 'json' };
import en from '../../messages/en.json' with { type: 'json' };
import { changePassword, removeContact } from '../../src/accounts/index.ts';
import {
  LETTER_PAGES,
  sendContactCode,
  tellOfNewContact,
  tellOfNewPassword,
} from '../../src/accounts/letters.ts';
import { textContactCode, textOfNewContact } from '../../src/accounts/texts.ts';
import { accounts, EMAIL, HOUR, NUMBER, OTHER_PASSWORD, SITE } from './tools.ts';

const NEW_EMAIL = 'ana.nova@example.org';
const { account, phone } = bg;
const TEAM = 'team@example.org';

describe('the code for another address', () => {
  it('goes there in a letter, and nowhere else', async () => {
    const { join, codeAt, post, sms } = await accounts();
    const session = await join();
    const { id, code } = await codeAt(session, { email: NEW_EMAIL });

    expect(code).toMatch(/^\d{6}$/u);
    expect(sms.messages).toEqual([]);
    expect(post.letters.slice(1)).toEqual([
      {
        id: `${id}.code`,
        to: NEW_EMAIL,
        replyTo: TEAM,
        subject: account.contactCode.subject,
        text: account.contactCode.text.replace('{code}', code).replace('{minutes}', '10'),
      },
    ]);
  });

  it('goes to a telephone in a text message', async () => {
    const { join, codeAt, post, sms } = await accounts();
    const { id, code } = await codeAt(await join(), { phone: NUMBER });

    expect(post.letters).toHaveLength(1);
    const text = phone.code
      .replaceAll('{code}', code)
      .replace('{minutes}', '10')
      .replace('{site}', 'site.invalid');
    expect(sms.messages).toEqual([{ id: `${id}.code`, to: NUMBER, text }]);
  });

  it('is sent once, and not at all when it no longer works', async () => {
    const { join, codeAt, post, sms, clock, database, tools } = await accounts();
    const session = await join();
    const sent = [
      await codeAt(session, { email: NEW_EMAIL }),
      await codeAt(session, { phone: NUMBER }),
    ];
    const again = async () => {
      for (const { id } of sent) {
        await sendContactCode(id, tools);
        await textContactCode(id, tools);
      }
      return [post.letters.length, sms.messages.length];
    };
    expect(await again()).toEqual([2, 1]);

    await database.admin.query('UPDATE contact_code SET sent_at = NULL');
    clock.advance(HOUR);
    expect(await again()).toEqual([2, 1]);
  });
});

describe('the news of a change', () => {
  it('goes to the old address, with the way back', async () => {
    const { join, change, notices, post } = await accounts();
    await change(await join(), { email: NEW_EMAIL });

    expect(await notices()).toEqual({
      letters: [{ to: EMAIL, subject: account.emailChanged.subject }],
      messages: [],
    });
    const text = post.letters.at(-1)?.text;
    expect(text).toContain(`до 7 дни`);
    expect(text).toContain(`\n${SITE}/zabravena-tayna-duma\n`);
  });

  it('goes to the address when the telephone changes, and to the old telephone', async () => {
    const { join, change, notices, signedIn, tools } = await accounts();
    const session = await join();
    const letters = [{ to: EMAIL, subject: account.phoneChanged.subject }];
    await change(session, { phone: NUMBER });
    expect(await notices()).toEqual({ letters, messages: [] });

    await removeContact(await signedIn(session), 'phone', tools);
    const text = phone.phoneRemoved.replace('{team}', TEAM);
    expect(await notices()).toEqual({ letters, messages: [{ to: NUMBER, text }] });
  });

  it('goes to the telephone of whoever has had no address', async () => {
    const { enterByPhone, change, notices } = await accounts();
    const session = await enterByPhone();
    await change(session, { email: EMAIL });
    const text = phone.emailAdded.replace('{team}', TEAM);
    expect(await notices()).toEqual({ letters: [], messages: [{ to: NUMBER, text }] });

    // From now on a letter is enough.
    await change(session, { email: NEW_EMAIL });
    expect(await notices()).toEqual({
      letters: [{ to: EMAIL, subject: account.emailChanged.subject }],
      messages: [],
    });
  });

  it('reaches whoever has lost the account again, and offers them no way back', async () => {
    const { join, change, notices, takeBack, post } = await accounts();
    await change(await join(), { email: NEW_EMAIL });
    await notices();
    await takeBack();

    expect(await notices()).toEqual({
      letters: [{ to: NEW_EMAIL, subject: account.addressReturned.subject }],
      messages: [],
    });
    expect(post.letters.at(-1)?.text).not.toContain(SITE);
  });

  it('comes once', async () => {
    const { join, change, notices, signedIn, database, post, sms, tools } = await accounts();
    const session = await join();
    await change(session, { phone: NUMBER });
    await removeContact(await signedIn(session), 'phone', tools);
    await notices();
    const before = [post.letters.length, sms.messages.length];
    const { rows } = await database.admin.query<{ id: string }>('SELECT id FROM former_contact');
    for (const { id } of rows) {
      await tellOfNewContact(id, tools);
      await textOfNewContact(id, tools);
    }
    expect([post.letters.length, sms.messages.length]).toEqual(before);
  });

  it('fits into two parts of a text message in both languages, and into three with a link', () => {
    const site = 'https://www.rodnapamet.bg';
    const longest = [
      { texts: bg, stop: LETTER_PAGES.bg.stop, day: '22 септември 2027 г.' },
      { texts: en, stop: LETTER_PAGES.en.stop, day: '22 September 2027' },
    ];
    for (const { texts, stop, day } of longest) {
      const { news, copy } = texts;
      const roles = Object.values(copy.tables.role_grant.words.role).join(', ');
      const link = `${site}${stop}#${'x'.repeat(64)}`;
      for (const text of Object.values(texts.phone)) {
        const sent = text
          .replace('{team}', 'dom@rodnapamet.bg')
          .replace('{day}', day)
          .replace('{until}', news.suspension.open)
          .replace('{roles}', roles)
          .replace('{home}', `${site}/en`)
          .replace('{stop}', link);
        expect(sent.length).toBeLessThanOrEqual(sent.includes(link) ? 201 : 134);
      }
    }
  });
});

describe('the letters about an account that has changed in the last days', () => {
  it('tell what a new password undoes, also at the new address', async () => {
    const { join, change, wishPassword, post } = await accounts();
    const session = await join();
    await change(session, { phone: NUMBER });
    expect(await wishPassword()).not.toBe('');
    expect(post.letters.at(-1)?.subject).toBe(account.takeBack.subject);
    expect(post.letters.at(-1)?.text).toContain('Важно: през последните 7 дни');

    await change(session, { email: NEW_EMAIL });
    expect(await wishPassword()).not.toBe('');
    expect(post.letters.at(-1)?.text).toContain('Важно: през последните 7 дни');
    expect(await wishPassword(NEW_EMAIL)).not.toBe('');
    expect(post.letters.at(-1)?.text).not.toContain('Важно');
  });

  it('refuse a second account at the old address, and say how to get the first one back', async () => {
    const { join, change, wishAccount, post } = await accounts();
    await change(await join(), { email: NEW_EMAIL });

    expect(await wishAccount()).toBe('');
    expect(post.letters.at(-1)?.subject).toBe(account.formerAddress.subject);
    expect(post.letters.at(-1)?.text).toContain(`\n${SITE}/zabravena-tayna-duma\n`);
    await wishAccount(NEW_EMAIL);
    expect(post.letters.at(-1)?.subject).toBe(account.haveAccount.subject);
  });
});

it('tells of a password that members have changed themselves', async () => {
  const { join, signedIn, post, tools } = await accounts();
  const who = await signedIn(await join());
  await changePassword(who, OTHER_PASSWORD, tools);
  await tellOfNewPassword(who.member.id, tools);
  expect(post.letters.at(-1)).toMatchObject({
    to: EMAIL,
    subject: account.passwordChanged.subject,
  });
});
