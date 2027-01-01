import { randomUUID } from 'node:crypto';
import type { ItemKind, PictureName } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import {
  checkFile,
  finishFile,
  openPublicItem,
  openWithPages,
  pagesWith,
  readFileText,
  removeFile,
  sendItem,
  settleItem,
  textOnPage,
  wayToPage,
  whetherPublic,
  type ItemDraft,
  type MentionWish,
} from '../../src/archive/index.ts';
import { madeUpPhoto, testLinks } from '../../src/testing/index.ts';
import { BELITSA, DONKA, fileArchive } from './tools.ts';

const { signal } = new AbortController();
const PEOPLE: readonly MentionWish[] = [
  DONKA,
  {
    ...{ role: 'named', name: 'Рада Примерова', declared: 'unknown', position: null },
    ...{ bornIn: 1960, diedIn: null },
  },
];

/** Items with everything that belongs to them, and what everybody gets of them. */
async function world() {
  const all = await fileArchive();
  const { ana, move } = all;
  const tools = { ...all.tools, signal, links: testLinks };
  const publish = async (item: string) => {
    await sendItem(ana, item, tools);
    await move(item, 'server', 'processing');
    await move(item, 'server', 'in_review');
    await move(item, 'team', 'published');
  };
  /** Photographs that somebody has brought and our team has published. */
  const album = async (photos: number, changes: Partial<ItemDraft> = {}) => {
    const item = await all.draft('album');
    await all.keep(item, { kind: 'album', ...changes });
    const files: string[] = [];
    for (let number = 1; number <= photos; number += 1) {
      const id = await all.bring(item, madeUpPhoto(`photograph ${String(number)}`));
      await checkFile(id, tools);
      files.push(id);
    }
    await publish(item);
    return { item, files };
  };
  /** The same for books of so many pages. */
  const books = async (kind: ItemKind, ...pages: readonly number[]) => {
    const item = await all.draft(kind);
    await all.keep(item, { kind });
    const files: string[] = [];
    for (const count of pages) {
      const bytes = Buffer.from(`%PDF-1.7 with ${String(count)} pages`);
      const { id } = await all.announce(item, bytes, { type: 'application/pdf' });
      await all.deliver(id, bytes, [1]);
      await finishFile(ana, id, tools);
      await checkFile(id, tools);
      files.push(id);
    }
    await sendItem(ana, item, tools);
    // Asks a program to read them.
    await settleItem(item, tools);
    await move(item, 'server', 'in_review');
    await move(item, 'team', 'published');
    return { item, files };
  };
  const open = async (item: string) => {
    const shown = await openPublicItem(item, tools);
    if (shown?.kind === 'audio') throw new Error('Nobody has brought a recording here.');
    return shown;
  };
  const lend = (item: string) => openWithPages(item, tools);
  const isPublic = (item: string) => whetherPublic(item, tools.database);
  const way = async (item: string, number: number, name: PictureName = 'small') =>
    (await wayToPage({ item, number, name }, tools)).address;
  const text = (item: string, number: number) => textOnPage({ item, number }, tools.database);
  const find = (item: string, typed: string, after = 0) =>
    pagesWith({ item, typed, after }, tools.database);
  return { ...all, tools, album, books, open, lend, isPublic, way, text, find };
}

describe('the page of an item', () => {
  it('tells what everybody may know, and nothing that only its contributor or our team knows', async () => {
    const { album, open } = await world();
    const { item } = await album(2, { mentions: PEOPLE, rightsNote: 'Дал ми го е чичо ми.' });
    const picture = { pages: 1, width: 900, height: 600 };
    const { declared, ...donka } = DONKA;
    expect(declared).toBe('deceased');

    expect(await open(item)).toEqual({
      ...{ kind: 'album', title: 'Жътва край реката', description: 'Намерена в стар куфар.' },
      ...{ dated: 'лятото на 1903 г.', date: { edtf: '1903-07', calendar: 'unknown' } },
      ...{ institution: null, source: null, rights: 'author_unknown', language: null },
      settlements: [BELITSA],
      // Rada may be alive, and nothing on the page says that somebody is missing.
      mentions: [{ ...donka, id: expect.any(String) as unknown }],
      pictures: [
        { ...picture, first: 1 },
        { ...picture, first: 2 },
      ],
      isForLibraries: true,
    });
  });

  it('is there only while the item is published', async () => {
    const { album, draft, isPublic, keep, move, open } = await world();
    const begun = await draft();
    await keep(begun);
    const { item } = await album(1);
    const seen = async (id: string) => [await isPublic(id), (await open(id))?.title];

    expect(await seen(begun)).toEqual([false, undefined]);
    expect(await seen(randomUUID())).toEqual([false, undefined]);
    expect(await seen(item)).toEqual([true, 'Жътва край реката']);
    await move(item, 'team', 'hidden');
    expect(await seen(item)).toEqual([false, undefined]);
  });

  it('says that nothing is known of the time', async () => {
    const { album, open } = await world();
    const { item } = await album(1, { rights: 'own_work', dated: null, date: null });
    expect(await open(item)).toMatchObject({ rights: 'own_work', dated: null, date: null });
  });

  it('is not there if there is nothing to look at or to hear', async () => {
    const { database, lend, move, open, published, begin, ana, tools } = await world();
    const song = await published();
    await database.admin.query(
      "UPDATE archive_item SET kind = 'audio', language = 'bg' WHERE id = $1",
      [song],
    );
    expect(await open(song)).toBeUndefined();
    expect(await lend(song)).toBeUndefined();

    const empty = await begin();
    await sendItem(ana, empty, tools);
    await move(empty, 'server', 'processing');
    await move(empty, 'server', 'published');
    expect(await open(empty)).toBeUndefined();
    expect(await lend(empty)).toBeUndefined();
  });
});

describe('an item for the programs of libraries', () => {
  it('has the size of each page, and is otherwise what everybody may know', async () => {
    const { books, lend, move, open } = await world();
    const { item } = await books('document', 2, 1);

    const lent = await lend(item);
    expect(lent?.item).toEqual(await open(item));
    expect(lent?.pages).toEqual([
      { number: 1, width: 900, height: 600 },
      { number: 2, width: 900, height: 600 },
      { number: 3, width: 900, height: 600 },
    ]);
    await move(item, 'team', 'hidden');
    expect(await lend(item)).toBeUndefined();
    expect(await lend(randomUUID())).toBeUndefined();
  });

  it('is not there if living people can be seen on it', async () => {
    const { album, database, lend, open } = await world();
    const { item } = await album(1);
    await database.admin.query('UPDATE archive_item SET shows_living = true WHERE id = $1', [item]);
    expect(await open(item)).toMatchObject({ title: 'Жътва край реката', isForLibraries: false });
    expect(await lend(item)).toBeUndefined();
  });

  it('is not there if it is longer than they can take', async () => {
    const { books, database, lend } = await world();
    const { item, files } = await books('book', 1, 2, 3, 4, 5, 6);
    const grow = (file: string) =>
      database.admin.query(
        `WITH grown AS (UPDATE archive_file SET pages = 2000 WHERE id = $1)
         INSERT INTO archive_page (file_id, number, width, height)
         SELECT id, number, 300, 400 FROM archive_file, generate_series(pages + 1, 2000) AS number WHERE id = $1`,
        [file],
      );

    for (const file of files.slice(1)) await grow(file);
    expect(await lend(item)).toBeUndefined();
    await database.admin.query('DELETE FROM archive_file WHERE id = $1', [files[0]]);
    expect((await lend(item))?.pages).toHaveLength(10_000);
  });
});

describe('the picture of a page', () => {
  it('is the one of this name, or the largest that there is', async () => {
    const { album, way } = await world();
    const { item, files } = await album(2);
    const at = (file: string | undefined, name: string) =>
      `https://files.invalid/copies/${file ?? ''}/${name}?for=300`;

    expect(await way(item, 1)).toBe(at(files[0], 'small'));
    expect(await way(item, 2, 'medium')).toBe(at(files[1], 'medium'));
    expect(await way(item, 2, 'large')).toBe(at(files[1], 'medium'));
  });

  it('is counted through all the books of an item', async () => {
    const { books, open, way } = await world();
    const { item, files } = await books('book', 2, 3);
    expect((await open(item))?.pictures).toMatchObject([
      { first: 1, pages: 2 },
      { first: 3, pages: 3 },
    ]);

    const [one, two] = files;
    expect([await way(item, 2), await way(item, 3), await way(item, 5)]).toEqual([
      expect.stringContaining(`${one ?? ''}/pages/2/small`),
      expect.stringContaining(`${two ?? ''}/pages/1/small`),
      expect.stringContaining(`${two ?? ''}/pages/3/small`),
    ]);
  });

  it('is not there after the last one, and not for an item that nobody may see', async () => {
    const { ana, album, move, text, tools, way } = await world();
    const { item, files } = await album(2);
    const gone = { code: 'not_found' };
    for (const number of [0, 3]) {
      await expect(way(item, number)).rejects.toMatchObject(gone);
      await expect(text(item, number)).rejects.toMatchObject(gone);
    }
    await expect(way(randomUUID(), 1)).rejects.toMatchObject(gone);

    await move(item, 'team', 'hidden');
    await expect(way(item, 1)).rejects.toMatchObject(gone);
    await expect(text(item, 1)).rejects.toMatchObject(gone);
    await expect(removeFile(ana, files[0] ?? '', tools)).rejects.toMatchObject({
      code: 'conflict',
    });
  });
});

it('gives what a program has read on a page, or says that it still will', async () => {
  const { album, books, text, tools } = await world();
  const { item, files } = await books('book', 2, 1);
  expect(await text(item, 1)).toEqual({
    text: null,
    isAwaited: true,
    isByProgram: false,
    isChecked: false,
  });

  await readFileText(files[0] ?? '', { ...tools });
  expect(await text(item, 2)).toEqual({
    ...{
      text: 'a made-up copy: medium of page 2',
      isAwaited: false,
      isByProgram: true,
      isChecked: false,
    },
  });
  expect(await text(item, 3)).toEqual({
    text: null,
    isAwaited: true,
    isByProgram: false,
    isChecked: false,
  });

  const { item: photographs } = await album(1);
  expect(await text(photographs, 1)).toEqual({
    text: null,
    isAwaited: false,
    isByProgram: false,
    isChecked: false,
  });
});

describe('the words in a book', () => {
  it('lead to its pages, ten at a time', async () => {
    const { books, find, files, tools } = await world();
    const { item, files: read } = await books('book', 12, 2);
    expect(await find(item, 'made')).toEqual({ count: 0, pages: [], next: null, isAwaited: true });

    await readFileText(read[0] ?? '', { ...tools, files });
    const first = await find(item, 'PAGE made-up');
    expect(first).toMatchObject({ count: 12, next: 10, isAwaited: true });
    expect(first.pages.map(({ number }) => number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);

    await readFileText(read[1] ?? '', { ...tools, files });
    expect(await find(item, 'page', 12)).toMatchObject({ count: 14, next: null, isAwaited: false });
    const [found, ...others] = (await find(item, 'page 12')).pages;
    expect([found?.number, others]).toEqual([12, []]);
    expect(found?.extract).toEqual([
      { text: 'a made-up copy: medium of ', isFound: false },
      { text: 'page', isFound: true },
      { text: ' ', isFound: false },
      { text: '12', isFound: true },
    ]);
  });

  it('are not looked for if nobody may see it, or if there is no word', async () => {
    const { books, find, move, tools } = await world();
    const { item, files } = await books('book', 2);
    await readFileText(files[0] ?? '', tools);
    for (const typed of ['?', 'of horses']) {
      expect(await find(item, typed), typed).toMatchObject({ count: 0, pages: [], next: null });
    }
    await expect(find(randomUUID(), 'page')).rejects.toMatchObject({ code: 'not_found' });
    await move(item, 'team', 'hidden');
    await expect(find(item, 'page')).rejects.toMatchObject({ code: 'not_found' });
  });
});
