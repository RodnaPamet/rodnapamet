// Asks as a visitor for items in every state, and looks at what the database lets out.

import { randomUUID } from 'node:crypto';
import { FILE_STATES, ITEM_STATES, VISITOR, type Viewer } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import {
  filesToRead,
  fileWithPage,
  isForLibraries,
  isWrittenDown,
  itemToShow,
  mentionsToJudge,
  pagesToShow,
  pagesWithWords,
  picturesToShow,
  countPages,
  pictureWithPage,
  textToShow,
} from '../src/index.ts';
import { PLANTERS, plantSettlements } from './planters.ts';
import { newMember, testDatabase } from './setup/database.ts';

async function world() {
  const database = await testDatabase();
  const member = newMember();
  await PLANTERS['member']?.(database, member);
  await plantSettlements(database, '1', '2');

  const plantItem = async (state = 'published', more: Readonly<Record<string, string>> = {}) => {
    const id = randomUUID();
    const columns = {
      ...{ kind: `'photo'`, title: `'Жътва'`, holder: `'relative'`, rights: `'own_work'` },
      ...{ shows_living: 'false', begun_at: 'now()', changed_at: 'now()', sent_at: 'now()' },
      ...{ published_at: 'now()', ...more },
    };
    const known = state === 'removed' ? ['kind', 'begun_at', 'changed_at'] : Object.keys(columns);
    const kept = Object.entries(columns).filter(([name]) => known.includes(name));
    await database.admin.query(
      `INSERT INTO archive_item (id, member_id, state, ${kept.map(([name]) => name).join()})
       VALUES ('${id}', '${member.id}', '${state}', ${kept.map(([, value]) => value).join()})`,
    );
    return id;
  };
  const plantFile = async (
    item: string,
    { position = 1, pages, state = 'ready' }: Planted = {},
  ): Promise<string> => {
    const id = randomUUID();
    const isReady = state === 'ready';
    await database.admin.query(
      `INSERT INTO archive_file (id, item_id, member_id, position, type, size, fingerprint, state, begun_at,
         touched_at, arrived_at, checked_at, fault, width, height, pages)
       VALUES ('${id}', '${item}', '${member.id}', ${position}, 'image/jpeg', 1000,
         sha256(uuid_send('${id}')), '${state}', now(), now(),
         ${state === 'awaited' ? 'NULL' : 'now()'},
         ${isReady || state === 'refused' ? 'now()' : 'NULL'}, ${state === 'refused' ? `'film'` : 'NULL'},
         ${isReady ? '900, 600' : 'NULL, NULL'}, ${pages ?? 'NULL'})`,
    );
    return id;
  };
  const read = <Result>(
    run: (tx: Parameters<typeof itemToShow>[0]) => Promise<Result>,
    viewer: Viewer = VISITOR,
  ) => database.withViewer(viewer, run);
  return { database, member, plantItem, plantFile, read };
}

interface Planted {
  readonly position?: number;
  readonly pages?: number;
  readonly state?: string;
}

describe('an item that everybody can see', () => {
  it('is one that is published, and nobody learns why another is not there', async () => {
    const { member, plantItem, plantFile, read } = await world();
    for (const state of ITEM_STATES) {
      const item = await plantItem(state);
      const file = await plantFile(item);
      const seen = async (viewer?: Viewer) => [
        await read((tx) => itemToShow(tx, item), viewer),
        (await read((tx) => picturesToShow(tx, item, 9), viewer))[0]?.file,
        (await read((tx) => pictureWithPage(tx, item, 1), viewer))?.file,
        (await read((tx) => pagesToShow(tx, item, 9), viewer))[0]?.width,
        await read((tx) => isForLibraries(tx, item), viewer),
        (await read((tx) => filesToRead(tx, item, 9), viewer))[0]?.file,
        (await read((tx) => fileWithPage(tx, item, 1), viewer))?.file,
      ];
      const expected =
        state === 'published'
          ? [expect.objectContaining({ title: 'Жътва' }), file, file, 900, true, file, file]
          : [undefined, undefined, undefined, undefined, false, undefined, undefined];
      expect(await seen(), state).toEqual(expected);
      expect(await seen(member), `${state}, for the contributor`).toEqual(expected);
    }
    expect(await read((tx) => itemToShow(tx, randomUUID()))).toBeUndefined();
  });

  it('says nothing of who has it, who allowed it and who is on it', async () => {
    const { database, member, plantItem, read } = await world();
    const item = await plantItem('published', {
      ...{ rights: `'expired'`, rights_note: `'Фотограф Иван'`, source: `'От албума на дядо'` },
      ...{ description: `'Край реката'`, dated: `'лятото на 1935'`, date_edtf: `'1935-21'` },
      ...{ calendar: `'julian'`, calendar_by: `'${member.id}'`, language: `'bg'` },
      ...{ earliest: `'1935-06-01'`, latest: `'1935-08-31'` },
    });
    for (const place of ['2', '1'])
      await database.admin.query(
        `INSERT INTO archive_item_settlement (item_id, member_id, settlement) VALUES ($1, $2, $3)`,
        [item, member.id, place],
      );

    expect(await read((tx) => itemToShow(tx, item))).toEqual({
      ...{ kind: 'photo', title: 'Жътва', description: 'Край реката', dated: 'лятото на 1935' },
      ...{ edtf: '1935-21', calendar: 'julian', institution: null, source: 'От албума на дядо' },
      ...{ rights: 'expired', language: 'bg', settlements: ['1', '2'] },
    });

    const library = await plantItem('published', {
      ...{ holder: `'institution'`, institution: `'Читалището'` },
    });
    expect(await read((tx) => itemToShow(tx, library))).toMatchObject({
      ...{ institution: 'Читалището', settlements: [] },
    });
  });

  it('gives the people in it to be judged, and only while it is published', async () => {
    const { database, member, plantItem, read } = await world();
    const item = await plantItem();
    const id = randomUUID();
    await database.admin.query(
      `INSERT INTO person_mention (id, item_id, member_id, role, name, declared, declared_by, born_in, x, y)
       VALUES ($1, $2, $3, 'shown', 'баба Гана', 'deceased', $3, 1901, 500, 300)`,
      [id, item, member.id],
    );
    const judged = () => read((tx) => mentionsToJudge(tx, [item], 9));

    expect(await judged()).toEqual([
      {
        ...{
          item,
          id,
          role: 'shown',
          name: 'баба Гана',
          declared: 'deceased',
          declaredBy: member.id,
        },
        ...{ confirmedBy: null, bornIn: 1901, diedIn: null, x: 500, y: 300, second: null },
      },
    ]);
    expect(await read((tx) => mentionsToJudge(tx, [item], 0))).toEqual([]);
    expect(await read((tx) => mentionsToJudge(tx, [], 9))).toEqual([]);
    await database.admin.query(`UPDATE archive_item SET state = 'hidden'`);
    expect(await judged()).toEqual([]);
  });
});

describe('the pages of an item', () => {
  it('are counted through all its files', async () => {
    const { plantItem, plantFile, read } = await world();
    const item = await plantItem();
    const last = await plantFile(item, { position: 3 });
    const book = await plantFile(item, { position: 2, pages: 40 });
    const cover = await plantFile(item);
    for (const state of FILE_STATES.filter((one) => one !== 'ready'))
      await plantFile(item, { state });

    const pictures = await read((tx) => picturesToShow(tx, item, 9));
    expect(pictures).toEqual([
      { file: cover, first: 1, pages: null, width: 900, height: 600, reading: null },
      { file: book, first: 2, pages: 40, width: 900, height: 600, reading: null },
      { file: last, first: 42, pages: null, width: 900, height: 600, reading: null },
    ]);
    expect(await read((tx) => picturesToShow(tx, item, 1))).toEqual(pictures.slice(0, 1));
    expect(await read((tx) => countPages(tx, item))).toBe(42);
    expect(await read((tx) => countPages(tx, randomUUID()))).toBe(0);
    const files = pictures.map((picture, before) => ({
      ...{ ...picture, pages: picture.pages ?? 1, part: before + 1, seconds: null },
    }));
    expect(await read((tx) => filesToRead(tx, item, 9))).toEqual(files);
    expect(await read((tx) => filesToRead(tx, item, 2))).toEqual(files.slice(0, 2));

    const fileOf = async (page: number) => {
      const file = (await read((tx) => pictureWithPage(tx, item, page)))?.file;
      expect((await read((tx) => fileWithPage(tx, item, page)))?.file, `${page}`).toBe(file);
      return file;
    };
    for (const [page, file] of [
      ...([[0], [1, cover], [2, book], [41, book], [42, last], [43]] as const),
    ])
      expect(await fileOf(page), `${page}`).toBe(file);
  });

  it('each have a size of their own', async () => {
    const { database, plantItem, plantFile, read } = await world();
    const item = await plantItem();
    await plantFile(item);
    const book = await plantFile(item, { position: 2, pages: 2 });
    await database.admin.query(
      `INSERT INTO archive_page (file_id, number, width, height) VALUES ($1, 2, 2400, 1700), ($1, 1, 1700, 2400)`,
      [book],
    );

    const pages = await read((tx) => pagesToShow(tx, item, 9));
    expect(pages).toEqual([
      { number: 1, width: 900, height: 600 },
      { number: 2, width: 1700, height: 2400 },
      { number: 3, width: 2400, height: 1700 },
    ]);
    expect(await read((tx) => pagesToShow(tx, item, 2))).toEqual(pages.slice(0, 2));
  });

  it('are not for other libraries when there are living people on them', async () => {
    const { plantItem, plantFile, read } = await world();
    const item = await plantItem('published', { shows_living: 'true' });
    const file = await plantFile(item);

    expect((await read((tx) => pictureWithPage(tx, item, 1)))?.file).toBe(file);
    expect(await read((tx) => isForLibraries(tx, item))).toBe(false);
    expect(await read((tx) => pagesToShow(tx, item, 9))).toEqual([]);
  });

  it('have the text that a program has read and people have corrected, while everybody can see them', async () => {
    const { database, plantItem, plantFile, read } = await world();
    const item = await plantItem();
    const book = await plantFile(item, { pages: 2 });
    await database.admin.query(
      `INSERT INTO archive_text (file_id, page, body, hides_number) VALUES ($1, 2, 'Мила мамо', false)`,
      [book],
    );
    const text = (page: number, file = book) => read((tx) => textToShow(tx, file, page));

    expect([await text(1), await text(2), await text(2, randomUUID())]).toEqual([
      ...[undefined, { body: 'Мила мамо', isChecked: false }, undefined],
    ]);
    await database.admin.query(
      `INSERT INTO text_version (file_id, page, number, body, is_checked, made_at)
       VALUES ($1, 2, 2, 'Мила мамо!', false, now()), ($1, 2, 3, '', true, now())`,
      [book],
    );
    expect(await text(2)).toEqual({ body: '', isChecked: true });
    await database.admin.query(`UPDATE archive_item SET state = 'hidden'`);
    expect(await text(2)).toBeUndefined();
  });

  it('tell whether there is anything to read, as it is now and while everybody can see it', async () => {
    const { database, plantItem, plantFile, read } = await world();
    const item = await plantItem();
    const book = await plantFile(item, { pages: 2 });
    const isWritten = () => read((tx) => isWrittenDown(tx, item));
    expect(await isWritten(), 'before a program has read it').toBe(false);

    await database.admin.query(
      `INSERT INTO archive_text (file_id, page, body, hides_number) VALUES ($1, 1, '', false), ($1, 2, 'Мамо', false)`,
      [book],
    );
    expect(await isWritten()).toBe(true);
    const correct = (number: number, body: string) =>
      database.admin.query(
        `INSERT INTO text_version (file_id, page, number, body, is_checked, made_at) VALUES ($1, 2, $2, $3, true, now())`,
        [book, number, body],
      );
    await correct(2, '');
    expect(await isWritten()).toBe(false);
    await correct(3, 'Мамо!');
    expect(await isWritten()).toBe(true);

    await database.admin.query(`UPDATE archive_item SET state = 'hidden'`);
    expect(await isWritten()).toBe(false);
  });

  it('are found by the words of the text as it is now, through all its files', async () => {
    const { database, plantItem, plantFile, read } = await world();
    const item = await plantItem();
    await plantFile(item);
    const book = await plantFile(item, { position: 2, pages: 3 });
    const letter = await plantFile(item, { position: 3 });
    const other = await plantFile(await plantItem());
    const waiting = await plantFile(item, { position: 4, state: 'refused' });
    const write = (file: string, page: number, body: string, words: string) =>
      database.admin.query(
        `INSERT INTO archive_text (file_id, page, body, hides_number, words) VALUES ($1, $2, $3, false, $4)`,
        [file, page, body, words],
      );
    await write(book, 1, 'Бѣлъ конь', ' бял бел кон ');
    await write(book, 2, 'Вранъ конь', ' вран кон ');
    await write(book, 3, '', '');
    await write(letter, 1, 'Конь!', ' кон ');
    await write(other, 1, 'Конь', ' кон ');
    await write(waiting, 1, 'Конь', ' кон ');
    const find = (words: readonly (readonly string[])[], after = 0, most = 10) =>
      read((tx) => pagesWithWords(tx, { item, words, after, most }));

    const [white, black, last] = [
      { number: 2, body: 'Бѣлъ конь' },
      { number: 3, body: 'Вранъ конь' },
      { number: 5, body: 'Конь!' },
    ];
    expect(await find([[' кон']])).toEqual({ count: 3, pages: [white, black, last] });
    expect(await find([[' кон']], 0, 2)).toEqual({ count: 3, pages: [white, black] });
    expect(await find([[' кон']], 3)).toEqual({ count: 3, pages: [last] });
    expect(await find([[' кон']], 5)).toEqual({ count: 3, pages: [] });
    // In one of its ways each, and all of them.
    expect(await find([[' бял', ' бял '], [' кон ']])).toEqual({ count: 1, pages: [white] });
    expect(await find([[' бял', ' вран']])).toEqual({ count: 2, pages: [white, black] });
    expect(await find([[' бял'], [' вран']])).toEqual({ count: 0, pages: [] });
    expect(await find([['%']])).toEqual({ count: 0, pages: [] });

    // What a correction took away is not found any more.
    await database.admin.query(
      `INSERT INTO text_version (file_id, page, number, body, is_checked, made_at, words)
       VALUES ($1, 2, 2, 'Вранъ', true, now(), ' вран '), ($1, 3, 2, 'Конь', true, now(), ' кон '),
         ($1, 3, 3, 'Конникъ', true, now(), ' конник ')`,
      [book],
    );
    expect(await find([[' кон ']])).toEqual({ count: 2, pages: [white, last] });
    expect((await find([[' кон']])).pages.map(({ number }) => number)).toEqual([2, 4, 5]);

    await database.admin.query(`UPDATE archive_item SET state = 'hidden'`);
    expect(await find([[' кон']])).toEqual({ count: 0, pages: [] });
  });
});
