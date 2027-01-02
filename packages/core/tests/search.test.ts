import { randomUUID } from 'node:crypto';
import { plantNames } from '@rodnapamet/db/testing/planters';
import { describe, expect, it } from 'vitest';
import {
  sendItem,
  type InterviewWish,
  type ItemDraft,
  type MentionWish,
} from '../src/archive/index.ts';
import {
  anyRecording,
  indexItem,
  renewSearch,
  searchArchive,
  type ArchiveWish,
  type FoundWhere,
} from '../src/search.ts';
import { BELITSA, DONKA, granny, MERGED, recordingArchive, TRYAVNA } from './archive/tools.ts';

const DAY = 24 * 60 * 60 * 1000;
const YEAR = 365 * DAY;
const NOTHING = { items: [], count: 0, isMore: false, next: null };
const FRUIT: Partial<ItemDraft> = {
  ...{ title: 'Бране на ябълки', description: null, date: null, dated: null, rights: 'own_work' },
};
/** Made up, and of a time in which somebody may still be alive whom everybody believes dead. */
const STOYAN: MentionWish = {
  ...{ ...DONKA, name: 'Стоян Измислен', bornIn: 1950, diedIn: 2019 },
  position: null,
};

/** The archive, a worker that does at once what it is asked for, and a visitor who looks for something. */
async function world() {
  const all = await recordingArchive();
  const { database, clock } = all;
  await plantNames(database);
  /** What the worker was asked to write into the search. It does that. */
  const work = async () => {
    const { rows } = await database.admin.query<{ about: string }>(
      `DELETE FROM outbox WHERE name = 'archive_item.to_index' RETURNING aggregate_id AS about`,
    );
    for (const { about } of rows) await indexItem(about, { database, clock });
    return rows.map(({ about }) => about);
  };
  const publish = async (changes: Partial<ItemDraft> = {}) => {
    const id = await all.published(changes);
    await database.admin.query(
      `UPDATE archive_file SET state = 'ready', checked_at = now(), width = 900, height = 600 WHERE item_id = $1`,
      [id],
    );
    await work();
    return id;
  };
  /** The interview of the archive, with one who speaks in it. */
  const talk = async (isNamed: boolean, wish: Partial<InterviewWish> = {}) => {
    const speaker = granny();
    await all.tell({ speakers: [speaker], ...wish });
    await all.agree(speaker.id, {
      named: isNamed ? { id: randomUUID(), textVersion: 1 } : null,
    });
    await sendItem(all.ana, all.item, all.tools);
    for (const [who, state] of [
      ['server', 'processing'],
      ['server', 'in_review'],
    ] as const)
      await all.move(all.item, who, state);
    clock.advance(14 * DAY);
    await all.move(all.item, 'team', 'published');
    await work();
    return all.item;
  };
  const search = (wish: Partial<ArchiveWish> = {}) =>
    searchArchive({ typed: '', family: '', page: 1, ...wish }, { database, clock });
  const ids = async (wish: Partial<ArchiveWish>) =>
    (await search(wish)).items.map(({ id }) => id).toSorted();
  const extract = async (wish: Partial<ArchiveWish>) => {
    const { items } = await search(wish);
    return items.map((item) => item.extract && marked(item.extract));
  };
  return { ...all, database, clock, work, publish, talk, search, ids, extract };
}

/** Where something was found, and the text with brackets round the words that somebody looked for. */
const marked = ({ where, parts }: FoundWhere): string =>
  `${where}: ${parts.map(({ text, isFound }) => (isFound ? `[${text}]` : text)).join('')}`;

describe('somebody who looks for something', () => {
  it('finds an item by everything that they could read on its page', async () => {
    const { publish, ids } = await world();
    const harvest = await publish({ mentions: [DONKA] });
    await publish({ ...FRUIT, settlements: [TRYAVNA] });
    for (const typed of ['жътвата', 'реките', 'куфарът', 'Донка', 'примерова', 'лятото', 'белица'])
      expect(await ids({ typed }), typed).toEqual([harvest]);
    // The village had this name once.
    expect(await ids({ typed: 'тревненци' })).toEqual([harvest]);
    expect(await ids({ typed: 'жътва ябълки' })).toEqual([]);
  });

  it('hears how many there are, and sees what each of them is', async () => {
    const { publish, search } = await world();
    const [harvest, fruit] = [await publish(), await publish({ ...FRUIT, settlements: [] })];
    const { items, ...rest } = await search();
    expect(rest).toEqual({ count: 2, isMore: false, next: null });
    expect(new Set(items.map(({ id }) => id))).toEqual(new Set([harvest, fruit]));
    expect(items.find(({ id }) => id === harvest)).toEqual({
      ...{ id: harvest, kind: 'photo', title: 'Жътва край реката', settlements: [BELITSA] },
      ...{ dated: 'лятото на 1903 г.', date: { edtf: '1903-07', calendar: 'unknown' } },
      ...{ width: 900, height: 600, seconds: null },
      extract: { where: 'about', parts: [{ text: 'Намерена в стар куфар.', isFound: false }] },
    });
    expect(items.find(({ id }) => id === fruit)).toMatchObject({ extract: null, date: null });
    expect(await search({ page: 2 })).toEqual({ ...rest, items: [] });
    expect(await search({ typed: 'самолет' })).toEqual(NOTHING);
  });

  it('hears on which page the list goes on', async () => {
    const { database, search } = await world();
    await database.admin.query(
      'ALTER TABLE archive_entry DROP CONSTRAINT archive_entry_item_id_fkey',
    );
    await database.admin.query(
      `INSERT INTO archive_entry (item_id, published_at, facets, words, asked_at)
       SELECT gen_random_uuid(), now(), '{kind:photo}', '', now() FROM generate_series(1, 40)`,
    );
    expect(await search()).toMatchObject({ count: 40, next: 2 });
    expect(await search({ page: 2 })).toMatchObject({ count: 40, next: null });
  });

  it('can choose a place, a time, a kind and a family', async () => {
    const { publish, ids, database, clock } = await world();
    const harvest = await publish({ mentions: [DONKA] });
    const fruit = await publish({
      ...{ ...FRUIT, settlements: [TRYAVNA], dated: 'между двете войни' },
      date: { edtf: '1919/1939', calendar: null },
    });
    const both = [harvest, fruit].toSorted();
    // Somebody had chosen a village that has become a part of the town since.
    await database.admin.query(
      'UPDATE archive_item_settlement SET settlement = $1 WHERE item_id = $2',
      [MERGED, fruit],
    );
    await indexItem(fruit, { database, clock });
    const cases: [Partial<ArchiveWish>, string[]][] = [
      [{ place: BELITSA }, [harvest]],
      [{ place: TRYAVNA }, [fruit]],
      [{ place: MERGED }, [fruit]],
      [{ area: 'GAB35' }, both],
      [{ area: 'GAB' }, both],
      [{ area: 'GAB29' }, []],
      [{ from: 1900, to: 1909 }, [harvest]],
      [{ from: 1935 }, [fruit]],
      [{ to: 1919 }, both],
      [{ from: 1950, to: 1960 }, []],
      [{ from: 1909, to: 1900 }, [harvest]],
      [{ to: 1200 }, []],
      [{ kind: 'photo' }, both],
      [{ kind: 'book' }, []],
      [{ family: 'Примерови' }, [harvest]],
      // That is in the title, and not the name of anybody.
      [{ family: 'Жътва' }, []],
      [{ area: 'GAB', typed: 'ябълка', from: 1930, to: 1930, kind: 'photo' }, [fruit]],
    ];
    for (const [wish, found] of cases) expect(await ids(wish), JSON.stringify(wish)).toEqual(found);
  });

  it('may type a name in Latin letters', async () => {
    const { publish, ids, extract } = await world();
    const harvest = await publish({ mentions: [DONKA] });
    for (const typed of ['Primerova', 'Donka primerov', 'Belitsa', 'Belica'])
      expect(await ids({ typed }), typed).toEqual([harvest]);
    expect(await ids({ family: 'Primeroff' })).toEqual([harvest]);
    expect(await ids({ typed: 'Ivanova' })).toEqual([]);
    expect(await extract({ typed: 'Primerova' })).toEqual(['people: Донка [Примерова]']);
    expect(await extract({ typed: 'kufar' })).toEqual(['about: Намерена в стар [куфар].']);
  });

  it('reads where the words stand', async () => {
    const { publish, extract, database, work } = await world();
    const item = await publish({ mentions: [DONKA] });
    expect(await extract({ typed: 'куфари' })).toEqual(['about: Намерена в стар [куфар].']);
    expect(await extract({ typed: 'донка' })).toEqual(['people: [Донка] Примерова']);
    expect(await extract({ family: 'примеров' })).toEqual(['people: Донка [Примерова]']);
    expect(await extract({ typed: 'жътва' })).toEqual(['about: Намерена в стар куфар.']);

    const { rows } = await database.admin.query<{ id: string }>(
      'SELECT id FROM archive_file WHERE item_id = $1',
      [item],
    );
    const file = rows[0]?.id;
    await database.admin.query(
      `INSERT INTO archive_text (file_id, page, body, hides_number) VALUES ($1, 1, 'Наздраве, момчета', false)`,
      [file],
    );
    await work();
    // A program has read this, and nobody has looked at it.
    expect(await extract({ typed: 'момче' })).toEqual([]);
    await database.admin.query(
      `INSERT INTO text_version (file_id, page, number, body, is_checked, made_at)
       VALUES ($1, 1, 2, 'Наздраве, момчета!', true, now())`,
      [file],
    );
    expect(await work()).toEqual([item]);
    expect(await extract({ typed: 'момчетата' })).toEqual(['texts: Наздраве, [момчета]!']);
  });
});

describe('the list of what was found', () => {
  it('says nothing of people or texts when all the words stand in the title', async () => {
    const { publish, extract } = await world();
    await publish({ title: 'Донка на жътва', mentions: [DONKA] });
    expect(await extract({ typed: 'донка' })).toEqual(['about: Намерена в стар куфар.']);
    expect(await extract({ typed: 'донка примерова' })).toEqual(['people: [Донка] [Примерова]']);
  });

  it('finds the page also in a long book, and tells each item its own', async () => {
    const { publish, search, database, work } = await world();
    const [long, short] = [
      await publish({ kind: 'book', language: 'bg', title: 'Дневник' }),
      await publish({ kind: 'book', language: 'bg', title: 'Тефтер' }),
    ];
    const write = async (item: string, pages: number) => {
      await database.admin.query(
        `INSERT INTO archive_text (file_id, page, body, hides_number)
         SELECT id, page, '', false
         FROM archive_file CROSS JOIN generate_series(1, $2::int) AS page WHERE item_id = $1`,
        [item, pages],
      );
      await database.admin.query(
        `INSERT INTO text_version (file_id, page, number, body, is_checked, made_at)
         SELECT id, page, 2, 'Страница ' || page || CASE page WHEN $2 THEN ' за овцете' ELSE '' END, true, now()
         FROM archive_file CROSS JOIN generate_series(1, $2::int) AS page WHERE item_id = $1`,
        [item, pages],
      );
    };
    await write(long, 31);
    await write(short, 2);
    await work();
    const { items } = await search({ typed: 'овце' });
    const texts = new Map(items.map(({ id, extract }) => [id, extract && marked(extract)]));
    expect(texts).toEqual(
      new Map([
        [long, 'texts: Страница 31 за [овцете]'],
        [short, 'texts: Страница 2 за [овцете]'],
      ]),
    );
  });
});

describe('what nobody may see', () => {
  it('is not found either: the name of somebody who may be alive', async () => {
    const { publish, ids, work, database } = await world();
    const item = await publish({ mentions: [STOYAN] });
    expect(await ids({ typed: 'Стоян' })).toEqual([]);
    expect(await ids({ family: 'Измислен' })).toEqual([]);

    await database.admin.query('UPDATE person_mention SET confirmed_by = $1', [randomUUID()]);
    await work();
    expect(await ids({ family: 'Измислен' })).toEqual([item]);

    // Somebody tells us that he lives. The item is found by nothing until the worker has looked at it again.
    await database.admin.query(
      `UPDATE person_mention SET declared = 'living', died_in = NULL, confirmed_by = NULL`,
    );
    expect(await ids({ typed: 'жътва' })).toEqual([]);
    await work();
    expect(await ids({ typed: 'Стоян' })).toEqual([]);
    expect(await ids({ typed: 'жътва' })).toEqual([item]);
  });

  it('becomes public with the years, and is found a month later at most', async () => {
    const { publish, ids, work, clock, database } = await world();
    const item = await publish({ mentions: [STOYAN] });
    const renew = () => renewSearch({ database, clock });
    expect([await renew(), await work()]).toEqual([false, []]);
    clock.advance(40 * YEAR);
    expect(await ids({ typed: 'Стоян' })).toEqual([]);
    expect([await renew(), await work()]).toEqual([false, [item]]);
    expect(await ids({ typed: 'Стоян' })).toEqual([item]);
    expect([await renew(), await work()]).toEqual([false, []]);
  });

  it('is gone in the moment in which an item is taken down', async () => {
    const { publish, search, move, work, clock, database } = await world();
    const item = await publish();
    await move(item, 'team', 'hidden');
    expect(await search()).toEqual(NOTHING);
    // Perhaps the worker was just about to write it.
    await indexItem(item, { database, clock });
    expect([await work(), await search()]).toEqual([[], NOTHING]);
  });

  it('is an item that waits for us', async () => {
    const { begin, search, database, clock } = await world();
    await indexItem(await begin(), { database, clock });
    await indexItem(randomUUID(), { database, clock });
    expect(await search()).toEqual(NOTHING);
  });
});

describe('a recording', () => {
  it('is found by its chapters, its form, and the name by which somebody wants to be called', async () => {
    const { talk, ids, search, extract, database, file } = await world();
    const chapter = { file, second: 30, question: null, title: 'Квасът' };
    expect(await anyRecording({ database })).toBeUndefined();
    const item = await talk(true, { form: 'story', story: 'legend', chapters: [chapter] });
    for (const wish of [
      { typed: 'квас' },
      { form: 'story' },
      { kind: 'audio', family: 'Примерова' },
    ] as const)
      expect(await ids(wish), JSON.stringify(wish)).toEqual([item]);
    expect(await extract({ family: 'Примерова' })).toEqual(['people: Донка [Примерова]']);
    expect(await ids({ form: 'talk' })).toEqual([]);
    expect((await search()).items).toMatchObject([{ kind: 'audio', seconds: 600, width: null }]);
    expect(await anyRecording({ database })).toBe(item);
  });

  it('does not tell the name of somebody who wants to be called by two letters', async () => {
    const { talk, ids } = await world();
    const item = await talk(false);
    expect(await ids({ typed: 'хляб' })).toEqual([item]);
    expect(await ids({ typed: 'Донка' })).toEqual([]);
  });
});
