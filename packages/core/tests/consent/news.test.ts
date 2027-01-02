import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import bg from '../../messages/bg.json' with { type: 'json' };
import en from '../../messages/en.json' with { type: 'json' };
import { answerProof } from '../../src/accounts/letters.ts';
import {
  agree,
  consentsOf,
  joinNews,
  openSlip,
  takeBackByCode,
  takeBackOwn,
  wishForNews,
} from '../../src/consent/index.ts';
import { accounts, count, DAY, EMAIL, SITE } from '../accounts/tools.ts';

const TEXT = { textVersion: 1, language: 'bg' } as const;

/** Somebody without an account who asks for our news, and reads the letter. */
async function reader() {
  const all = await accounts();
  const { post, database } = all;
  /** The letter, and what its links carry behind the "#". */
  const ask = async (email = EMAIL, language: 'bg' | 'en' = 'bg', tools = all.tools) => {
    const id = randomUUID();
    await wishForNews({ id, email, language }, tools);
    await answerProof(id, tools);
    const letter = post.letters.findLast((each) => each.id === `${id}.letter`);
    const text = letter?.text ?? '';
    const behind = (page: string) =>
      new RegExp(`${page}#(?<token>[\\w-]+)`, 'u').exec(text)?.groups?.['token'] ?? '';
    return {
      subject: letter?.subject,
      text,
      token: behind('/potvardi-novini'),
      code: behind('/ottegli-saglasie'),
    };
  };
  /** Asks and confirms. */
  const reads = async () => {
    const letter = await ask();
    await joinNews({ token: letter.token, ...TEXT }, all.tools);
    return letter;
  };
  const addresses = async () => {
    const { rows } = await database.admin.query<{ email: string | null }>(
      'SELECT email FROM news_reader ORDER BY email',
    );
    return rows.map(({ email }) => email);
  };
  const newMember = async () => (await all.signedIn(await all.join())).member;
  return { ...all, ask, reads, addresses, newMember };
}

describe('somebody without an account who wants our news', () => {
  it('gets a letter first, with the way in and the way out', async () => {
    const { ask, addresses } = await reader();
    const { subject, text, token, code } = await ask();

    expect(subject).toBe(bg.account.news.subject);
    expect(text).toBe(
      bg.account.news.text
        .replace('{link}', `${SITE}/potvardi-novini#${token}`)
        .replace('{leave}', `${SITE}/ottegli-saglasie#${code}`),
    );
    expect(token).toHaveLength(64);
    expect(code).toMatch(/^\d{12}$/u);
    expect(await addresses()).toEqual([]);
  });

  it('reads the letter in the language of the page', async () => {
    const { ask } = await reader();
    const { subject, text } = await ask(EMAIL, 'en');
    expect(subject).toBe(en.account.news.subject);
    expect(text).toContain(`${SITE}/en/confirm-news#`);
    expect(text).toContain(`${SITE}/en/withdraw-consent#`);
  });

  it('gets our news once they confirm, and sees with the code to what they have agreed', async () => {
    const { reads, addresses, tools, clock } = await reader();
    const { code } = await reads();

    expect(await addresses()).toEqual([EMAIL]);
    expect(await openSlip(code, tools)).toEqual({
      language: 'bg',
      consents: [
        {
          id: expect.any(String) as string,
          purpose: 'news',
          text: bg.consent.news[0],
          language: 'bg',
          way: 'tap',
          givenAt: clock.now().toISOString(),
          item: null,
        },
      ],
    });
  });

  it('confirms once, within a day, and with the words that we ask today', async () => {
    const { ask, addresses, tools, clock } = await reader();
    const { token } = await ask();
    await expect(joinNews({ token, ...TEXT, textVersion: 2 }, tools)).rejects.toMatchObject({
      code: 'bad_request',
      details: { fields: ['body.textVersion'] },
    });
    await joinNews({ token, ...TEXT }, tools);
    await expect(joinNews({ token, ...TEXT }, tools)).rejects.toMatchObject({ code: 'not_found' });

    const late = await ask('boris@example.org');
    clock.advance(DAY);
    const tooLate = joinNews({ token: late.token, ...TEXT }, tools);
    await expect(tooLate).rejects.toMatchObject({ code: 'not_found' });
    expect(await addresses()).toEqual([EMAIL]);
  });

  it('cannot do it with the link of a letter about something else', async () => {
    const { wishAccount, addresses, tools } = await reader();
    const token = await wishAccount();
    await expect(joinNews({ token, ...TEXT }, tools)).rejects.toMatchObject({ code: 'not_found' });
    expect(await addresses()).toEqual([]);
  });

  it('may ask twice: every letter has the code that works', async () => {
    const { ask, addresses, database, tools } = await reader();
    const letters = [await ask(), await ask()];
    for (const { token } of letters) await joinNews({ token, ...TEXT }, tools);

    expect(await addresses()).toEqual([EMAIL]);
    expect(await count(database, 'consent')).toBe(1);
    expect(letters[0]?.code).toBe(letters[1]?.code);
  });

  it('hears that they have our news already, and how to stop it, also without the first letter', async () => {
    const { reads, ask } = await reader();
    const { code } = await reads();
    const again = await ask();

    expect(again.subject).toBe(bg.account.haveNews.subject);
    expect(again.token).toBe('');
    expect(again.code).toBe(code);
  });

  it('stops our news with the code, and we forget the address', async () => {
    const { reads, addresses, tools } = await reader();
    const { code } = await reads();
    const { consents } = await openSlip(code, tools);
    await takeBackByCode({ code, consent: consents[0]?.id ?? '' }, tools);

    expect(await addresses()).toEqual([]);
    expect((await openSlip(code, tools)).consents).toEqual([]);
  });

  it('can come back later, with the same code', async () => {
    const { reads, addresses, tools } = await reader();
    const { code } = await reads();
    const { consents } = await openSlip(code, tools);
    await takeBackByCode({ code, consent: consents[0]?.id ?? '' }, tools);

    expect((await reads()).code).toBe(code);
    expect(await addresses()).toEqual([EMAIL]);
    expect((await openSlip(code, tools)).consents).toHaveLength(1);
  });

  it('gets a new code when our secret has changed, and with either of them all of it ends', async () => {
    const { reads, ask, addresses, database, tools } = await reader();
    const old = await reads();
    const changed = { ...tools, linkSecret: 'x'.repeat(40) };
    const { subject, token, code } = await ask(EMAIL, 'bg', changed);
    expect(subject).toBe(bg.account.news.subject);
    expect(code).not.toBe(old.code);

    await joinNews({ token, ...TEXT }, changed);
    const { consents } = await openSlip(old.code, changed);
    await takeBackByCode({ code: old.code, consent: consents[0]?.id ?? '' }, changed);

    expect(await addresses()).toEqual([]);
    expect(await count(database, 'consent_withdrawal')).toBe(2);
  });
});

describe('a member', () => {
  it('is sent to their account, where they choose', async () => {
    const { newMember, ask } = await reader();
    await newMember();
    const { subject, text, token } = await ask();

    expect(subject).toBe(bg.account.newsInProfile.subject);
    expect(text).toContain(`\n${SITE}/moyat-profil\n`);
    expect(token).toBe('');
  });

  it('sees there what they agreed to before they had the account, and can take it back', async () => {
    const { reads, newMember, addresses, tools } = await reader();
    const { code } = await reads();
    const ana = await newMember();
    const [consent] = await consentsOf(ana, tools);

    expect(consent).toMatchObject({ purpose: 'news', way: 'tap' });
    // They read already, so there is nothing to write down.
    await agree(ana, { id: randomUUID(), purpose: 'news', ...TEXT }, tools);
    expect(await consentsOf(ana, tools)).toHaveLength(1);

    await takeBackOwn(ana, consent?.id ?? '', tools);
    expect(await addresses()).toEqual([]);
    expect(await consentsOf(ana, tools)).toEqual([]);
    expect((await openSlip(code, tools)).consents).toEqual([]);
  });

  it('sees nothing of what somebody with another address has agreed to', async () => {
    const { ask, newMember, addresses, tools } = await reader();
    const { token, code } = await ask('boris@example.org');
    await joinNews({ token, ...TEXT }, tools);
    const ana = await newMember();
    const { consents } = await openSlip(code, tools);

    expect(await consentsOf(ana, tools)).toEqual([]);
    const taken = takeBackOwn(ana, consents[0]?.id ?? '', tools);
    await expect(taken).rejects.toMatchObject({ code: 'not_found' });
    expect(await addresses()).toEqual(['boris@example.org']);
  });
});
