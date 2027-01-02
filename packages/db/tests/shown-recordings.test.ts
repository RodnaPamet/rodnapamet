// Asks as a visitor for recordings in every state, and looks at what the database lets out.

import { randomUUID } from 'node:crypto';
import { ITEM_STATES, pagesOfSound, VISITOR, type Viewer } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import {
  chaptersToShow,
  countPages,
  filesToRead,
  fileWithPage,
  interviewToShow,
  isWrittenDown,
  mentionsToJudge,
  pagesWithWords,
  soundsToShow,
  soundWithNumber,
  speakersToJudge,
} from '../src/index.ts';
import { plantAreas, PLANTERS } from './planters.ts';
import { newMember, testDatabase } from './setup/database.ts';

const [TRYAVNA, OHRID] = ['11', '10000'];

interface Told {
  readonly position?: number;
  readonly age?: number;
  readonly home?: string;
  readonly shownAs?: string;
  /** Their consent to be heard, and the one to their name. */
  readonly named?: readonly [string, string];
}

async function world() {
  const database = await testDatabase();
  const member = newMember();
  await PLANTERS['member']?.(database, member);
  await plantAreas(database);
  const run = (sql: string, ...values: unknown[]) => database.admin.query(sql, values);

  const plantItem = async (state = 'published', form: string | null = 'talk') => {
    const id = randomUUID();
    // Our own rules ask for the consent of everybody first, which the tests of interviews.test.ts look at.
    await run(
      `INSERT INTO archive_item (id, member_id, kind, state, title, holder, rights, shows_living, language,
         interview, story, begun_at, changed_at, sent_at, published_at)
       VALUES ($1, $2, 'audio', $3, 'Разказва баба Гана', 'contributor', 'own_work', true, 'bg', $4, $5,
         now(), now(), now(), now())`,
      ...[id, member.id, state, form, form === 'story' ? 'tale' : null],
    );
    return id;
  };
  const plantSound = async (item: string, position = 1, muted: readonly number[] = []) => {
    const id = randomUUID();
    await run(
      `INSERT INTO archive_file (id, item_id, member_id, position, type, size, fingerprint, state, begun_at,
         touched_at, arrived_at, checked_at, seconds, wave, muted)
       VALUES ($1, $2, $3, $4, 'audio/mp4', 1000, sha256(uuid_send($1)), 'ready', now(), now(), now(), now(),
         $5, '\\x0509', $6)`,
      ...[id, item, member.id, position, 60 * position, muted],
    );
    return id;
  };
  const plantChapter = (
    item: string,
    file: string,
    chapter: { second: number; question?: number; title?: string },
  ) =>
    run(
      `INSERT INTO recording_chapter (file_id, second, item_id, member_id, question, title)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      ...[file, chapter.second, item, member.id, chapter.question ?? null, chapter.title ?? null],
    );
  const plantSpeaker = async (item: string, told: Told = {}) => {
    const { position = 1, age = null, home = null, shownAs = 'initials', named } = told;
    const id = randomUUID();
    await run(
      `INSERT INTO person_mention (id, item_id, member_id, role, name, declared, declared_by)
       VALUES ($1, $2, $3, 'speaks', 'баба Гана', 'living', $3)`,
      ...[id, item, member.id],
    );
    await run(
      `INSERT INTO speaker (id, item_id, member_id, position, age, relation, home, shown_as, consent_id, named_id)
       VALUES ($1, $2, $3, $4, $5, 'grandparent', $6, $7, $8, $9)`,
      ...[id, item, member.id, position, age, home, shownAs, named?.[0], named?.[1]],
    );
    return id;
  };
  const plantConsent = async (item: string, purpose: string) => {
    const [id, slip] = [randomUUID(), randomUUID()];
    await run(
      `INSERT INTO consent_slip (id, created_at, code_hash, language) VALUES ($1, now(), sha256(uuid_send($1)), 'bg')`,
      slip,
    );
    await run(
      `INSERT INTO consent (id, slip_id, purpose, thing_id, text_version, language, way, given_at, taken_by)
       VALUES ($1, $2, $3, $4, 1, 'bg', 'spoken', now(), $5)`,
      ...[id, slip, purpose, item, member.id],
    );
    return id;
  };
  /** Somebody agrees to be heard, and that everybody reads their name. */
  const plantConsents = async (item: string) =>
    [await plantConsent(item, 'recording'), await plantConsent(item, 'named')] as const;
  const read = <Result>(
    ask: (tx: Parameters<typeof soundsToShow>[0]) => Promise<Result>,
    viewer: Viewer = VISITOR,
  ) => database.withViewer(viewer, ask);
  const plant = { plantItem, plantSound, plantChapter, plantSpeaker, plantConsents };
  return { database, member, run, read, ...plant };
}

describe('a recording that everybody can hear', () => {
  it('is one that is published, and nobody learns why another is not there', async () => {
    const { member, read, plantItem, plantSound, plantChapter, plantSpeaker } = await world();
    // Nothing is left of a removed one.
    for (const state of ITEM_STATES.filter((each) => each !== 'removed')) {
      const item = await plantItem(state);
      const file = await plantSound(item);
      await plantChapter(item, file, { second: 0, question: 1 });
      const speaker = await plantSpeaker(item);
      const seen = async (viewer?: Viewer) => [
        await read((tx) => interviewToShow(tx, item), viewer),
        (await read((tx) => soundsToShow(tx, item, 9), viewer))[0]?.file,
        (await read((tx) => soundWithNumber(tx, item, 1), viewer))?.file,
        (await read((tx) => chaptersToShow(tx, item, 9), viewer))[0]?.question,
        (await read((tx) => speakersToJudge(tx, [item], 9), viewer))[0]?.mention,
      ];
      const expected =
        state === 'published'
          ? [{ form: 'talk', story: null }, file, file, 1, speaker]
          : [undefined, undefined, undefined, undefined, undefined];
      expect(await seen(), state).toEqual(expected);
      expect(await seen(member), `${state}, for the contributor`).toEqual(expected);
    }
    expect(await read((tx) => interviewToShow(tx, randomUUID()))).toBeUndefined();
  });

  it('has its parts in the order of the contributor, counted from 1, with what is muted in each', async () => {
    const { read, run, plantItem, plantSound } = await world();
    const item = await plantItem();
    const third = await plantSound(item, 5);
    const first = await plantSound(item, 1, [3, 8]);
    const waiting = await plantSound(item, 2);
    await run(
      `UPDATE archive_file SET state = 'refused', fault = 'film', seconds = NULL, wave = NULL WHERE id = $1`,
      waiting,
    );
    const wave = new Uint8Array([5, 9]);
    const parts = [
      { file: first, part: 1, seconds: 60, wave, muted: [3, 8] },
      { file: third, part: 2, seconds: 300, wave, muted: [] },
    ];
    expect(await read((tx) => soundsToShow(tx, item, 9))).toEqual(parts);
    expect(await read((tx) => soundsToShow(tx, item, 1))).toEqual(parts.slice(0, 1));
    expect(await read((tx) => soundWithNumber(tx, item, 2))).toEqual(parts[1]);
    for (const part of [0, 3]) {
      expect(await read((tx) => soundWithNumber(tx, item, part))).toBeUndefined();
    }
  });

  it('tells the kind of a story, and where each question begins', async () => {
    const { read, plantItem, plantSound, plantChapter } = await world();
    const item = await plantItem('published', 'story');
    const [second, first] = [await plantSound(item, 2), await plantSound(item, 1)];
    await plantChapter(item, second, { second: 4, title: 'За чешмата' });
    await plantChapter(item, first, { second: 30, question: 2 });
    await plantChapter(item, first, { second: 0, question: 1, title: 'За здравето' });

    expect(await read((tx) => interviewToShow(tx, item))).toEqual({ form: 'story', story: 'tale' });
    const chapters = [
      { part: 1, second: 0, question: 1, title: 'За здравето' },
      { part: 1, second: 30, question: 2, title: null },
      { part: 2, second: 4, question: null, title: 'За чешмата' },
    ];
    expect(await read((tx) => chaptersToShow(tx, item, 9))).toEqual(chapters);
    expect(await read((tx) => chaptersToShow(tx, item, 2))).toEqual(chapters.slice(0, 2));
  });
});

describe('what is said in it', () => {
  it('has a page for each ten minutes, counted through all its parts', async () => {
    const { read, run, plantItem, plantSound } = await world();
    const item = await plantItem();
    const [third, first, second] = [
      await plantSound(item, 3),
      await plantSound(item, 1),
      await plantSound(item, 2),
    ];
    const lasts = (file: string, seconds: number) =>
      run('UPDATE archive_file SET seconds = $2 WHERE id = $1', file, seconds);
    await lasts(first, 1201);
    await lasts(second, 0);
    await lasts(third, 600);

    const sound = { width: null, height: null, reading: null };
    const files = [
      { ...sound, file: first, part: 1, first: 1, pages: 3, seconds: 1201 },
      { ...sound, file: second, part: 2, first: 4, pages: 1, seconds: 0 },
      { ...sound, file: third, part: 3, first: 5, pages: 1, seconds: 600 },
    ];
    expect(await read((tx) => filesToRead(tx, item, 9))).toEqual(files);
    expect(await read((tx) => countPages(tx, item))).toBe(5);
    for (const [page, file] of [[0], [1, first], [3, first], [4, second], [5, third], [6]] as const)
      expect((await read((tx) => fileWithPage(tx, item, page)))?.file, `${page}`).toBe(file);
    // Whether a person has written it down, or a program.
    await run('UPDATE archive_file SET heard_until = 600 WHERE id = $1', third);
    expect(await read((tx) => filesToRead(tx, item, 9))).toEqual(
      files.map((file) => (file.file === third ? { ...file, reading: 'done' } : file)),
    );
    // As many as pagesOfSound() says.
    for (const seconds of [1, 599, 600, 601, 1200, 43_200]) {
      await lasts(first, seconds);
      const [told] = await read((tx) => filesToRead(tx, item, 1));
      expect(told?.pages, `${seconds}`).toBe(pagesOfSound(seconds));
    }
  });

  it('is found by its words', async () => {
    const { read, run, plantItem, plantSound } = await world();
    const item = await plantItem();
    const [first, second] = [await plantSound(item, 1), await plantSound(item, 2)];
    await run('UPDATE archive_file SET seconds = 900 WHERE id = $1', first);
    expect(await read((tx) => isWrittenDown(tx, item))).toBe(false);
    for (const [file, page] of [
      ...([
        [first, 2],
        [second, 1],
      ] as const),
    ])
      await run(
        `INSERT INTO archive_text (file_id, page, body, hides_number, words) VALUES ($1, $2, '0:07 Хоро', false, ' хоро ')`,
        ...[file, page],
      );
    const found = await read((tx) =>
      pagesWithWords(tx, { item, words: [[' хор']], after: 0, most: 9 }),
    );
    expect(found).toEqual({
      count: 2,
      pages: [2, 3].map((number) => ({ number, body: '0:07 Хоро' })),
    });
    expect(await read((tx) => isWrittenDown(tx, item))).toBe(true);
  });
});

describe('somebody who speaks in it', () => {
  it('comes with all that decides what is shown of them, in the order of the contributor', async () => {
    const { read, plantItem, plantSound, plantSpeaker, plantConsents } = await world();
    const item = await plantItem();
    await plantSound(item);
    const abroad = await plantSpeaker(item, { position: 3, home: OHRID, shownAs: 'age', age: 81 });
    const named = await plantConsents(item);
    const other = await plantSpeaker(item, { position: 1, home: TRYAVNA, age: 78, named });
    const nowhere = await plantSpeaker(item, { position: 2 });

    const grandparent = { item, relation: 'grandparent', isNamed: false };
    const speakers = [
      {
        ...{ ...grandparent, mention: other, age: 78, home: TRYAVNA },
        ...{ shownAs: 'initials', isNamed: true },
      },
      {
        ...grandparent,
        mention: nowhere,
        age: null,
        home: null,
        shownAs: 'initials',
      },
      { ...grandparent, mention: abroad, age: 81, home: OHRID, shownAs: 'age' },
    ];
    expect(await read((tx) => speakersToJudge(tx, [item], 9))).toEqual(speakers);
    expect(await read((tx) => speakersToJudge(tx, [item], 2))).toEqual(speakers.slice(0, 2));
    expect(await read((tx) => speakersToJudge(tx, [], 9))).toEqual([]);
    // Their names stand where those of everybody else do.
    expect(await read((tx) => mentionsToJudge(tx, [item], 9))).toContainEqual(
      expect.objectContaining({ id: other, role: 'speaks', name: 'баба Гана' }),
    );
  });

  it('is named no longer as soon as they change their mind', async () => {
    const { read, run, plantItem, plantSpeaker, plantConsents } = await world();
    const item = await plantItem();
    const named = await plantConsents(item);
    await plantSpeaker(item, { named });
    const isNamed = async () =>
      (await read((tx) => speakersToJudge(tx, [item], 9))).map((each) => each.isNamed);
    expect(await isNamed()).toEqual([true]);
    await run(
      `INSERT INTO consent_withdrawal (consent_id, withdrawn_at, way) VALUES ($1, now(), 'code')`,
      named[1],
    );
    expect(await isNamed()).toEqual([false]);
  });

  it('opens no other consent to the owner of the tables, as whom the database asks', async () => {
    const { database, run, plantItem, plantConsents } = await world();
    const given = await plantConsents(await plantItem());
    for (const consent of given) {
      await run(
        `INSERT INTO consent_withdrawal (consent_id, withdrawn_at, way) VALUES ($1, now(), 'code')`,
        consent,
      );
    }
    const asOwner = async (sql: string) => {
      const { rows } = await database.as('rodnapamet_owner', undefined, sql);
      return rows as unknown[];
    };
    expect(await asOwner('SELECT id FROM consent')).toEqual([{ id: given[1] }]);
    expect(await asOwner('SELECT consent_id AS id FROM consent_withdrawal')).toEqual([
      { id: given[1] },
    ]);
  });
});
