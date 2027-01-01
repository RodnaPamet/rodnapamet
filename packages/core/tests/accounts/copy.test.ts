import { randomUUID } from 'node:crypto';
import { DATA_HANDLING } from '@rodnapamet/db';
import { describe, expect, it } from 'vitest';
import bg from '../../messages/bg.json' with { type: 'json' };
import en from '../../messages/en.json' with { type: 'json' };
import { copyOwn, type CopyTexts } from '../../src/accounts/copy.ts';
import { textToAsk } from '../../src/consent/texts.ts';
import { agree } from '../../src/consent/index.ts';
import { accounts, EMAIL, HALF_MINUTE, HOUR } from './tools.ts';

const LANGUAGES: Readonly<Record<'bg' | 'en', CopyTexts>> = { bg: bg.copy, en: en.copy };

async function ana() {
  const all = await accounts();
  const session = await all.join();
  const signedIn = await all.signedIn(session);
  const copy = (language: 'bg' | 'en' = 'bg') => copyOwn(signedIn, language, all.tools);
  return { ...all, session, signedIn, copy, memberId: signedIn.member.id };
}

describe('the copy of what we keep about a member', () => {
  it('says it in the words of the page, and as we keep it', async () => {
    const { copy, memberId, database } = await ana();
    await database.admin.query(
      `INSERT INTO profile (member_id, name, grown_up_on) VALUES ($1, 'Ана', '2031-05-06')`,
      [memberId],
    );

    const { madeAt, sections } = await copy();

    expect(madeAt).toBe('2027-03-01T08:00:00.000Z');
    expect(sections.map(({ title }) => title)).toEqual(['Профил', 'За теб', 'Влизания']);
    expect(sections[0]?.entries[0]).toEqual(
      expect.arrayContaining([
        { name: 'member.email', title: 'Имейл', value: EMAIL, text: EMAIL },
        { name: 'member.language', title: 'Език на писмата', value: 'bg', text: 'български' },
        {
          name: 'member.created_at',
          title: 'Създаден на',
          value: '2027-03-01T08:00:00+00:00',
          text: '1 март 2027 г. в 10:00',
        },
      ]),
    );
    expect(sections[1]?.entries).toEqual([
      [
        { name: 'profile.name', title: 'Име', value: 'Ана', text: 'Ана' },
        {
          name: 'profile.grown_up_on',
          title: 'Пълнолетие на',
          value: '2031-05-06',
          text: '6 май 2031 г.',
        },
      ],
    ]);
    expect(sections[2]?.entries[0]).toContainEqual({
      name: 'session.both_steps',
      title: 'С втора стъпка',
      value: false,
      text: 'не',
    });
  });

  it('speaks English to who reads the site in English', async () => {
    const { copy } = await ana();
    const { sections } = await copy('en');
    expect(sections.map(({ title }) => title)).toEqual(['Profile', 'Where you signed in']);
    expect(sections[0]?.entries[0]?.map(({ text }) => text)).toContain('1 March 2027 at 10:00');
  });

  it('has the words to which the member agreed, in the language in which they read them', async () => {
    const { copy, signedIn, tools, memberId, database } = await ana();
    await database.admin.query(
      `INSERT INTO profile (member_id, name, grown_up_on) VALUES ($1, 'Ана', NULL)`,
      [memberId],
    );
    const asked = textToAsk('news', 'bg');
    await agree(
      signedIn.member,
      { id: randomUUID(), purpose: 'news', textVersion: asked.version, language: 'bg' },
      tools,
    );

    const { sections } = await copy('en');

    const consent = sections.find(({ name }) => name === 'consent');
    expect(consent?.entries).toHaveLength(1);
    expect(consent?.entries[0]?.map(({ title, text }) => [title, text])).toEqual(
      expect.arrayContaining([
        ['For what', 'news by e-mail'],
        ['Text', asked.text],
      ]),
    );
  });

  it('is written down, so that a member can see when somebody took one', async () => {
    const { copy, clock } = await ana();
    await copy();
    clock.advance(HALF_MINUTE);

    const { sections } = await copy();

    expect(sections.find(({ name }) => name === 'audit_log')?.entries).toEqual([
      [
        // By the clock of the database, which nobody can set.
        expect.objectContaining({ name: 'audit_log.created_at', title: 'Кога' }),
        { name: 'audit_log.action', title: 'Действие', value: 'copy', text: 'копие на данните' },
      ],
    ]);
  });

  it('names each of several reasons', async () => {
    const { copy, memberId, database } = await ana();
    await database.admin.query(
      `INSERT INTO archive_item (id, member_id, kind, begun_at, changed_at)
       VALUES ($1, $1, 'photo', now(), now())`,
      [memberId],
    );
    await database.admin.query(
      `INSERT INTO item_decision (id, item_id, member_id, decided_at, decided_by, outcome, reasons, words)
       VALUES ($1, $2, $2, now(), $1, 'sent_back', '{facts_unclear,other}', 'Напиши кой е снимал.')`,
      [randomUUID(), memberId],
    );

    const { sections } = await copy();

    const [decision] = sections.find(({ name }) => name === 'item_decision')?.entries ?? [];
    expect(decision).toContainEqual({
      name: 'item_decision.reasons',
      title: 'Причини',
      value: '["facts_unclear","other"]',
      text: 'описанието не е ясно, друга причина',
    });
  });

  it('needs a fresh sign-in', async () => {
    const { copy, clock } = await ana();
    clock.advance(HOUR);
    await expect(copy()).rejects.toMatchObject({ code: 'sign_in_again' });
  });
});

describe('the texts of the copy', () => {
  const EXPORTED = Object.entries(DATA_HANDLING).flatMap(([table, handling]) =>
    handling.personal && handling.exported !== false
      ? [{ table, columns: handling.exported.columns }]
      : [],
  );

  it.each(['bg', 'en'] as const)('name every column that is in it (%s)', (language) => {
    const { tables } = LANGUAGES[language];
    const named = Object.entries(tables).map(([table, { columns }]) => [
      table,
      Object.keys(columns).toSorted(),
    ]);
    expect(Object.fromEntries(named)).toEqual(
      Object.fromEntries(
        EXPORTED.map(({ table, columns }) => [table, Object.keys(columns).toSorted()]),
      ),
    );
  });

  it.each(['bg', 'en'] as const)(
    'have a word for whatever can stand there (%s)',
    async (language) => {
      const { database } = await accounts();
      const { rows } = await database.admin.query<{ table: string; column: string; word: string }>(
        `SELECT table_name AS "table", column_name AS "column", enumlabel AS word
       FROM information_schema.columns
       JOIN pg_type ON typname = ltrim(udt_name, '_') JOIN pg_enum ON enumtypid = pg_type.oid
       WHERE table_schema = 'public' AND table_name = ANY($1)`,
        [EXPORTED.map(({ table }) => table)],
      );
      const shown = rows.filter(({ table, column }) =>
        EXPORTED.some((each) => each.table === table && column in each.columns),
      );
      expect(shown.length).toBeGreaterThan(20);
      const { tables } = LANGUAGES[language];
      expect(
        shown.filter(({ table, column, word }) => !tables[table]?.words?.[column]?.[word]),
      ).toEqual([]);
    },
  );
});
