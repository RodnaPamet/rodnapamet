import { randomUUID } from 'node:crypto';
import { PLANTERS } from '@rodnapamet/db/testing/planters';
import type { HiddenPlace } from '@rodnapamet/domain';
import { makeEgn } from '@rodnapamet/domain/testing';
import { describe, expect, it } from 'vitest';
import {
  checkFile,
  finishFile,
  leaveOut,
  readFileText,
  removeFile,
  sendItem,
  settleItem,
  takeItemBack,
} from '../../src/archive/index.ts';
import type { Converters } from '../../src/converters/index.ts';
import { madeUpPhoto } from '../../src/testing/index.ts';
import { fileArchive } from './tools.ts';

const { signal } = new AbortController();
const NAME: HiddenPlace = { x: 500, y: 300, radius: 40 };
/** What the contributor says of all of them. They are from the year 1903, so nobody has to look because of that. */
const OLD = { rights: 'own_work' } as const;

type Read = (text: string, page: number) => string | Promise<string>;

/** Documents of a member at whose items nobody has to look without a reason. */
async function world() {
  const all = await fileArchive();
  const { ana, database } = all;
  await PLANTERS['profile']?.(database, ana);
  await database.admin.query(
    `INSERT INTO role_grant (id, member_id, role, granted_at)
     VALUES (gen_random_uuid(), $1, 'trusted', '2027-01-01')`,
    [ana.id],
  );
  const tools = { ...all.tools, signal };
  /** Reads a file. "says" is what the program finds on a page, instead of what is in the made-up copy. */
  const read = (id: string, says: Read = (text) => text, stop = signal) => {
    let page = 0;
    const converters: Pick<Converters, 'read'> = {
      read: async (task) => says(await tools.converters.read(task), (page += 1)),
    };
    return readFileText(id, { ...tools, converters, signal: stop });
  };
  const textsOf = async (id: string) => {
    const { rows } = await database.admin.query<{ page: number; body: string }>(
      'SELECT page, body FROM archive_text WHERE file_id = $1 ORDER BY page',
      [id],
    );
    return rows.map(({ page, body }) => `${String(page)}: ${body}`);
  };
  const eventsOf = async (name: string) => {
    const { rows } = await database.admin.query<{ about: string }>(
      'SELECT aggregate_id AS about FROM outbox WHERE name = $1',
      [name],
    );
    return rows.map(({ about }) => about);
  };
  const stateOf = async (id: string) => (await all.row(id))?.['state'];
  const readingOf = async (id: string) => (await all.fileRow(id))?.['reading'];
  const settle = (id: string) => settleItem(id, tools);

  /** A letter of so many pages that has been sent and looked at. Nobody has read it. */
  const letter = async (...pages: readonly string[]) => {
    const item = await all.draft('document');
    await all.keep(item, { ...OLD, kind: 'document' });
    const files: string[] = [];
    for (const page of pages) files.push(await all.bring(item, madeUpPhoto(page)));
    for (const file of files) await checkFile(file, tools);
    await sendItem(ana, item, tools);
    await settle(item);
    return { item, files, file: files[0] ?? '' };
  };
  /** The same for a book of one file. */
  const book = async (pages: number) => {
    const item = await all.draft('book');
    await all.keep(item, { ...OLD, kind: 'book' });
    const bytes = Buffer.from(`%PDF-1.7 with ${String(pages)} pages`);
    const { id } = await all.announce(item, bytes, { type: 'application/pdf' });
    await all.deliver(id, bytes, [1]);
    await finishFile(ana, id, all.tools);
    await checkFile(id, tools);
    await sendItem(ana, item, tools);
    await settle(item);
    return { item, file: id };
  };
  return { ...all, tools, read, textsOf, eventsOf, stateOf, readingOf, settle, letter, book };
}

describe('a letter that has been sent', () => {
  it('is read before anybody decides about it', async () => {
    const { letter, read, textsOf, eventsOf, stateOf, readingOf, settle } = await world();
    const { item, files } = await letter('front', 'back');
    expect(await stateOf(item)).toBe('processing');
    expect((await eventsOf('archive_file.to_read')).toSorted()).toEqual(files.toSorted());

    await read(files[0] ?? '', () => 'Мила мамо,\n пиша  ти');
    await settle(item);
    expect(await stateOf(item)).toBe('processing');
    expect([await readingOf(files[0] ?? ''), await readingOf(files[1] ?? '')]).toEqual([
      ...['done', 'asked'],
    ]);
    await read(files[1] ?? '');
    await settle(item);

    expect(await stateOf(item)).toBe('published');
    expect(await textsOf(files[0] ?? '')).toEqual(['1: Мила мамо,\nпиша ти']);
    expect(await textsOf(files[1] ?? '')).toEqual(['1: a made-up copy: medium']);
    // Each of them is asked for once, however often somebody wants to decide.
    expect(await eventsOf('archive_file.to_read')).toHaveLength(2);
  });

  it('is asked for once also when several want to decide at the same moment', async () => {
    const { letter, eventsOf, settle, move, database } = await world();
    const { item } = await letter('front', 'back');
    await move(item, 'server', 'in_review');
    // As after one of us has covered something in both pages.
    await database.withSystem('Nobody has asked for them', (tx) =>
      tx.archiveFile.updateMany({ where: { itemId: item }, data: { reading: null } }),
    );
    await Promise.all([settle(item), settle(item), settle(item), settle(item)]);
    expect(await eventsOf('archive_file.to_read')).toHaveLength(2 + 2);
  });

  it('is looked at by a person if a ЕГН is written in it, and its text does not show the number', async () => {
    const { letter, read, textsOf, stateOf, settle } = await world();
    const { item, file } = await letter('card');

    await read(file, () => `ЕГН ${makeEgn(1901, 2, 3, 4)}`);
    await settle(item);

    expect(await stateOf(item)).toBe('in_review');
    expect(await textsOf(file)).toEqual(['1: ЕГН [ЕГН]']);
  });

  it('is not read again if it comes back and is sent once more', async () => {
    const { ana, letter, read, tools, eventsOf, stateOf, settle } = await world();
    const { item, file } = await letter('front');
    await read(file);
    await settle(item);
    await takeItemBack(ana, item, tools);
    await sendItem(ana, item, tools);
    await settle(item);

    expect(await stateOf(item)).toBe('published');
    expect(await eventsOf('archive_file.to_read')).toEqual([file]);
  });

  it('is read again without what somebody hides in it later', async () => {
    const { ana, keep, letter, read, tools, textsOf, readingOf, stateOf, settle } = await world();
    const { item, file } = await letter('front');
    await read(file);
    await settle(item);
    await takeItemBack(ana, item, tools);
    const hidden = [{ file, places: [NAME] }];
    await keep(item, { ...OLD, kind: 'document', showsLiving: true, hidden });
    await sendItem(ana, item, tools);
    await leaveOut(file, tools);
    expect([await textsOf(file), await readingOf(file)]).toEqual([[], null]);

    await settle(item);
    await read(file);
    await settle(item);

    expect(await textsOf(file)).toEqual(['1: a made-up copy: medium without 500,300,40']);
    expect(await stateOf(item)).toBe('in_review');
  });

  it('gets no text of a picture that shows more than the one that is there now', async () => {
    const { database, letter, read, textsOf, readingOf } = await world();
    const { file } = await letter('front');

    // While the program reads, somebody hides something, and the new picture is wanted too.
    await read(file, async (text) => {
      await database.admin.query(
        `UPDATE archive_file SET hidden = '{500,300,40}', veiled = '{500,300,40}' WHERE id = $1`,
        [file],
      );
      return text;
    });

    expect([await textsOf(file), await readingOf(file)]).toEqual([[], 'asked']);
  });

  it('is forgotten with the picture if somebody takes it out', async () => {
    const { ana, letter, read, tools, textsOf, eventsOf, settle } = await world();
    const { item, files } = await letter('front', 'back');
    const [file = '', other = ''] = files;
    await read(file);
    await read(other);
    await settle(item);
    await takeItemBack(ana, item, tools);
    await removeFile(ana, file, tools);

    expect(await textsOf(file)).toEqual([]);
    await read(file);
    await read(randomUUID());
    expect(await eventsOf('archive_item.file_checked')).toHaveLength(4);
  });
});

describe('a book that has been sent', () => {
  it('is read page by page', async () => {
    const { book, read, textsOf, stateOf, settle } = await world();
    const { item, file } = await book(3);
    await read(file, (text, page) => (page === 2 ? '' : text));
    await settle(item);

    expect(await textsOf(file)).toEqual([
      '1: a made-up copy: medium of page 1',
      '2: ',
      '3: a made-up copy: medium of page 3',
    ]);
    expect(await stateOf(item)).toBe('published');
  });

  it('is gone on with where somebody had to stop', async () => {
    const { book, read, textsOf, readingOf } = await world();
    const { file } = await book(4);
    const stop = new AbortController();
    const stopping: Read = (text, page) => {
      if (page === 2) stop.abort(new Error('The server has to go.'));
      return text;
    };
    await expect(read(file, stopping, stop.signal)).rejects.toThrow('The server has to go.');
    expect([await textsOf(file), await readingOf(file)]).toMatchObject([{ length: 2 }, 'asked']);

    const again: number[] = [];
    await read(file, (text, page) => {
      again.push(page);
      return text;
    });
    expect(again).toEqual([1, 2]);
    expect((await textsOf(file)).at(-1)).toBe('4: a made-up copy: medium of page 4');
    expect(await readingOf(file)).toBe('done');
  });

  it('is read once, even if two read it at the same time', async () => {
    const { book, read, textsOf, eventsOf } = await world();
    const { file } = await book(2);
    const before = await eventsOf('archive_item.file_checked');
    await Promise.all([read(file), read(file)]);

    expect(await textsOf(file)).toHaveLength(2);
    expect(await eventsOf('archive_item.file_checked')).toHaveLength(before.length + 1);
  });

  it('waits if one of its pictures cannot be found', async () => {
    const { book, read, tools, readingOf } = await world();
    const { file } = await book(1);
    for await (const key of tools.files.list(`copies/${file}`)) await tools.files.remove(key);

    await expect(read(file)).rejects.toThrow('is not in the storage');
    expect(await readingOf(file)).toBe('asked');
  });
});

it('nobody reads a photograph', async () => {
  const { ana, draft, keep, bring, tools, stateOf, readingOf, settle } = await world();
  const item = await draft();
  await keep(item, OLD);
  const file = await bring(item, madeUpPhoto());
  await checkFile(file, tools);
  await sendItem(ana, item, tools);
  await settle(item);
  expect([await stateOf(item), await readingOf(file)]).toEqual(['published', null]);
});
