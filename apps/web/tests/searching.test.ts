import {
  meetRecording,
  searchArchive,
  totalsOfArchive,
  type ArchiveFound,
  type ArchiveSearch,
} from '@rodnapamet/contracts';
import { EXAMPLES, plantExamples } from '@rodnapamet/db/testing/examples';
import { plantAreas } from '@rodnapamet/db/testing/planters';
import { beforeEach, expect, it } from 'vitest';
import { connect } from './connect.ts';
import { indexExamples } from './example-items.ts';
import { BOYAN, join, theDatabase } from './people.ts';

const { photo, talk } = EXAMPLES;
let boyan: Awaited<ReturnType<typeof join>>;

beforeEach(async () => {
  const database = theDatabase();
  await plantAreas(database);
  await plantExamples(database.admin, '12');
  await indexExamples(database);
  boyan = await join(BOYAN);
});

const search = (query: ArchiveSearch): Promise<ArchiveFound> => boyan.ask(searchArchive, { query });

it('a member finds an item, and reads what it is and where it is from', async () => {
  const wedding = {
    ...{ id: photo, kind: 'photo', title: 'Сватбата на баба Донка' },
    ...{ dated: '3 март 1911', date: { edtf: '1911-03-03', calendar: 'julian' } },
    settlements: [{ id: '12', name: 'Белица', nameLatin: 'Belitsa' }],
    ...{ picture: { width: 2400, height: 1800 }, seconds: null },
  };
  const { items, ...counted } = await search({ typed: 'сватба' });
  expect(counted).toEqual({ count: 1, isMore: false, next: null, place: null, area: null });
  expect(items).toMatchObject([{ ...wedding, extract: { where: 'about' } }]);
  for (const wish of [{ from: '1911', to: '1911' }, { family: 'Примеров' }] as const)
    expect(await search({ ...wish, kind: 'photo' })).toMatchObject({ items: [wedding] });
});

it('a place that is a part of another one today leads to that one', async () => {
  expect(await search({ place: '15' })).toMatchObject({ place: { id: '11', name: 'Трявна' } });
  expect(await search({ place: '12', area: 'GAB35' })).toMatchObject({
    place: { id: '12', name: 'Белица', nameLatin: 'Belitsa', kind: 'village' },
    area: { id: 'GAB35', kind: 'municipality', name: 'Трявна', nameLatin: 'Tryavna' },
  });
  // Our pages know regions and lands by their names in addresses.
  for (const area of ['GAB', 'gabrovo']) {
    const { count, area: whole } = await search({ area });
    expect(count).toBe(3);
    expect(whole).toMatchObject({ id: 'GAB', kind: 'region', name: 'Габрово' });
  }
  expect(await search({ area: 'GAB99', place: '999999' })).toEqual({
    ...{ count: 0, isMore: false, next: null, items: [], place: null, area: null },
  });
});

it('a visitor who wants to be surprised gets a recording', async () => {
  const { id } = await connect().ask(meetRecording);
  expect(id).toBe(talk);
  expect(await search({ kind: 'audio', form: 'values' })).toMatchObject({
    items: [{ id: talk, picture: null, seconds: expect.any(Number) as number }],
  });
});

it('a member who wants to look around learns how much there is of each part', async () => {
  const one = { count: 1, isMore: false };
  expect(await boyan.ask(totalsOfArchive)).toEqual({
    areas: [{ id: 'GAB', slug: 'gabrovo', count: 3, isMore: false }],
    decades: [
      { from: 1900, ...one },
      { from: 1910, ...one },
      { from: 2020, ...one },
    ],
    kinds: [
      { kind: 'photo', ...one },
      { kind: 'book', ...one },
      { kind: 'audio', ...one },
    ],
    forms: [{ form: 'values', ...one }],
  });
});

it('a visitor can neither search the whole archive nor look around in it', async () => {
  const visitor = connect();
  const refused = { status: 401, code: 'unauthenticated' };
  for (const query of [{ typed: 'сватба' }, {}])
    await expect(visitor.ask(searchArchive, { query })).rejects.toMatchObject(refused);
  await expect(visitor.ask(totalsOfArchive)).rejects.toMatchObject(refused);
});
