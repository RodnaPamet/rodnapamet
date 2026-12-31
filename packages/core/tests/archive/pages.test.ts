import { VISITOR, type KeptName, type Viewer } from '@rodnapamet/domain';
import { describe, expect, it, vi } from 'vitest';
import {
  checkFile,
  finishFile,
  hidePlaces,
  keptKey,
  linkTo,
  removeFile,
  sendItem,
} from '../../src/archive/index.ts';
import type { Converted, Converters } from '../../src/converters/index.ts';
import { testLinks } from '../../src/testing/index.ts';
import { fileArchive } from './tools.ts';

const { signal } = new AbortController();

/** A book that has arrived and waits for somebody to look at it. */
async function arrived(pages: number) {
  const all = await fileArchive();
  const item = await all.draft('book');
  await all.keep(item, { kind: 'book' });
  const bytes = Buffer.from(`%PDF-1.7 with ${String(pages)} pages`);
  const { id } = await all.announce(item, bytes, { type: 'application/pdf' });
  await all.deliver(id, bytes, [1]);
  await finishFile(all.ana, id, all.tools);

  const drawn: (number | undefined)[] = [];
  /** Looks at it, and does something else before one of its pages is drawn. */
  const check = (before: (page: number) => unknown = () => undefined) => {
    const convert: Converters['convert'] = async (task) => {
      const instead = (await before(task.page ?? 0)) as Converted | undefined;
      drawn.push(task.page);
      return instead ?? all.tools.converters.convert(task);
    };
    return checkFile(id, {
      ...{ ...all.tools, signal },
      converters: { ...all.tools.converters, convert },
    });
  };
  /** Which pages are written down, and whose pictures lie in the storage. */
  const pagesOf = async () => {
    const { rows } = await all.database.admin.query<{ number: number }>(
      'SELECT number, width, height FROM archive_page WHERE file_id = $1 ORDER BY number',
      [id],
    );
    return rows;
  };
  const copy = async (page: number, name: KeptName = 'small') => {
    const found = await all.files.read(keptKey(id, name, { page }));
    return found && Buffer.from(found.bytes).toString();
  };
  return { ...all, item, id, bytes, drawn, check, pagesOf, copy };
}

describe('a book', () => {
  it('becomes a picture for each page, and keeps the original', async () => {
    const { ana, id, item, bytes, check, copy, fileRow, files, open, pagesOf } = await arrived(3);
    await check();

    expect(await fileRow(id)).toMatchObject({ state: 'ready', pages: 3, width: 900, height: 600 });
    const extent = { width: 900, height: 600 };
    expect(await pagesOf()).toEqual([1, 2, 3].map((number) => ({ number, ...extent })));
    expect([await copy(1), await copy(3, 'medium'), await copy(4)]).toEqual([
      ...['a made-up copy: small of page 1', 'a made-up copy: medium of page 3', undefined],
    ]);
    const original = await files.read(keptKey(id, 'original'));
    expect(Buffer.from(original?.bytes ?? [])).toEqual(bytes);
    expect(original?.type).toBe('application/pdf');
    expect(ana.id).toBe((await fileRow(id))?.['member_id']);
    expect((await open(item)).files).toMatchObject([
      { pages: 3, views: ['small', 'medium', 'original'] },
    ]);
  });

  it('is gone on with where somebody had to stop', async () => {
    const { id, check, drawn, fileRow, pagesOf } = await arrived(4);
    await expect(
      check((page) => {
        if (page === 3) throw new Error('The server has to go.');
      }),
    ).rejects.toThrow('The server has to go.');
    expect(await fileRow(id)).toMatchObject({ state: 'arrived', pages: null });
    expect(await pagesOf()).toHaveLength(2);

    drawn.length = 0;
    await check();
    expect(drawn).toEqual([3, 4]);
    expect(await fileRow(id)).toMatchObject({ state: 'ready', pages: 4 });
  });

  it('stops between two pages if the server has to go', async () => {
    const { id, tools, fileRow, pagesOf } = await arrived(3);
    const stop = new AbortController();
    const convert: Converters['convert'] = async (task) => {
      const made = await tools.converters.convert(task);
      stop.abort(new Error('The server has to go.'));
      return made;
    };
    const stopping = {
      ...tools,
      signal: stop.signal,
      converters: { ...tools.converters, convert },
    };
    await expect(checkFile(id, stopping)).rejects.toThrow('The server has to go.');
    expect(await fileRow(id)).toMatchObject({ state: 'arrived' });
    expect(await pagesOf()).toHaveLength(1);
  });

  it('is ready once, even if two look at it at the same time', async () => {
    const { id, check, database, fileRow, pagesOf } = await arrived(3);
    await check(async (page) => {
      // The other one has taken us for lost, and is quicker.
      if (page === 2) await check();
    });
    expect(await fileRow(id)).toMatchObject({ state: 'ready', pages: 3 });
    expect(await pagesOf()).toHaveLength(3);
    const told = `SELECT FROM outbox WHERE name = 'archive_item.file_checked'`;
    expect((await database.admin.query(told)).rowCount).toBe(1);
  });

  it.each([1, 2])('is refused as a whole if page %i cannot be drawn', async (bad) => {
    const { id, check, fileRow, kept } = await arrived(3);
    await check((page) => (page === bad ? { fault: 'broken' } : undefined));
    expect(await fileRow(id)).toMatchObject({ state: 'refused', fault: 'broken', pages: null });
    expect(await kept(id)).toEqual([]);
  });

  it('is refused if nobody can say how many pages it has', async () => {
    const { id, tools, fileRow, pagesOf } = await arrived(3);
    const pages = vi.fn(() => Promise.resolve({ fault: 'too_large' as const }));
    await checkFile(id, { ...tools, signal, converters: { ...tools.converters, pagesOf: pages } });
    expect(await fileRow(id)).toMatchObject({ state: 'refused', fault: 'too_large' });
    expect(await pagesOf()).toEqual([]);
  });

  it('is an error of ours if a page comes without a size', async () => {
    const { check, id } = await arrived(1);
    const sound = { copies: [], measures: { seconds: 1, wave: new Uint8Array(1) } };
    await expect(check(() => sound)).rejects.toThrow(`Page 1 of ${id} has no size.`);
  });

  it('leaves nothing behind if its contributor takes it out meanwhile', async () => {
    const { ana, id, check, drawn, fileRow, kept, pagesOf, tools } = await arrived(5);
    await check(async (page) => {
      if (page === 3) await removeFile(ana, id, tools);
    });
    expect(drawn, 'and nobody draws the rest').toEqual([1, 2, 3]);
    expect(await fileRow(id)).toBeUndefined();
    expect(await pagesOf()).toEqual([]);
    expect(await kept(id)).toEqual([]);
  });

  it('is seen page by page, by whoever may see it', async () => {
    const { ana, id, item, check, move, tools } = await arrived(3);
    await sendItem(ana, item, tools);
    await check();
    const addressOf = async (viewer: Viewer, name: KeptName, page?: number) =>
      (await linkTo(viewer, { id, name, page }, { ...tools, links: testLinks })).address;
    const place = `https://files.invalid/copies/${id}/pages`;

    expect(await addressOf(ana, 'small')).toBe(`${place}/1/small?for=300`);
    expect(await addressOf(ana, 'medium', 3)).toBe(`${place}/3/medium?for=300`);
    const whole = `https://files.invalid/originals/${id}?for=300&save`;
    expect(await addressOf(ana, 'original')).toBe(whole);
    for (const page of [0, 4])
      await expect(addressOf(ana, 'small', page)).rejects.toMatchObject({ code: 'not_found' });
    await expect(addressOf(VISITOR, 'small', 2)).rejects.toMatchObject({ code: 'not_found' });

    await move(item, 'server', 'processing');
    await move(item, 'server', 'in_review');
    await move(item, 'team', 'published');
    expect(await addressOf(VISITOR, 'small', 2)).toBe(`${place}/2/small?for=300`);
    await expect(addressOf(VISITOR, 'original')).rejects.toMatchObject({ code: 'not_found' });
  });

  it('has no places to hide', async () => {
    const { id, item, check, keep, fileRow, tools } = await arrived(2);
    await check();
    const places = [{ x: 500, y: 300, radius: 40 }];
    await expect(
      keep(item, { kind: 'book', showsLiving: true, hidden: [{ file: id, places }] }),
    ).rejects.toMatchObject({ code: 'bad_request' });
    await hidePlaces(id, { ...tools, signal });
    expect(await fileRow(id)).toMatchObject({ hidden: [], veiled: [] });
  });
});
