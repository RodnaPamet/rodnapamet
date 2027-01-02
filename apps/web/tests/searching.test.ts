import {
  meetRecording,
  searchArchive,
  totalsOfArchive,
  type ArchiveFound,
  type ArchiveSearch,
} from '@rodnapamet/contracts';
import { testDatabase, type TestDatabase } from '@rodnapamet/db/testing';
import { EXAMPLES, plantExamples } from '@rodnapamet/db/testing/examples';
import { plantAreas } from '@rodnapamet/db/testing/planters';
import { beforeEach, expect, it, vi } from 'vitest';
import { connect, useDatabase } from './connect.ts';
import { indexExamples } from './example-items.ts';

const { photo, talk } = EXAMPLES;
let database: TestDatabase;

beforeEach(async () => {
  vi.resetModules();
  vi.spyOn(process.stdout, 'write').mockReturnValue(true);
  database = await testDatabase();
  await plantAreas(database);
  await plantExamples(database.admin, '12');
  await indexExamples(database);
  useDatabase(database);
});

const search = (query: ArchiveSearch): Promise<ArchiveFound> =>
  connect().ask(searchArchive, { query });

it('everybody finds an item, and reads what it is and where it is from', async () => {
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

it('whoever wants to be surprised gets a recording', async () => {
  const { id } = await connect().ask(meetRecording);
  expect(id).toBe(talk);
  expect(await search({ kind: 'audio', form: 'values' })).toMatchObject({
    items: [{ id: talk, picture: null, seconds: expect.any(Number) as number }],
  });
});

it('whoever wants to look around learns how much there is of each part', async () => {
  const one = { count: 1, isMore: false };
  expect(await connect().ask(totalsOfArchive)).toEqual({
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
