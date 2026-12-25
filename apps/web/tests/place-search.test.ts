import { searchPlaces } from '@rodnapamet/contracts';
import { testDatabase } from '@rodnapamet/db/testing';
import { plantAreas, plantNames } from '@rodnapamet/db/testing/planters';
import { beforeEach, expect, it, vi } from 'vitest';
import { connect, useDatabase } from './connect.ts';

beforeEach(() => {
  vi.resetModules();
  vi.spyOn(process.stdout, 'write').mockReturnValue(true);
  vi.stubEnv('RATE_LIMIT_SECRET', 'only for this test, and long enough for it');
});

it('finds a place for everybody, however it is written, and says where it lies', async () => {
  const database = await testDatabase();
  await plantAreas(database);
  await plantNames(database);
  useDatabase(database);
  const browser = connect();

  const tryavna = {
    places: [
      {
        id: '11',
        name: 'Трявна',
        kind: 'town',
        municipality: { name: 'Трявна' },
        region: { name: 'Габрово' },
        country: 'BG',
        foundBy: null,
      },
      // Its people were called "Тревненци", which begins alike.
      { id: '12', foundBy: { name: 'Тревненци', kind: 'former' } },
    ],
    hasMore: false,
  };
  for (const typed of ['гр. Трявна', 'Tryavna', 'Трѣвна', 'Тривна, Габровско']) {
    expect(await browser.ask(searchPlaces, { query: { typed } }), typed).toMatchObject(tryavna);
  }
  expect(browser.last()?.headers.get('cache-control')).toBe('private, max-age=3600');

  expect(await browser.ask(searchPlaces, { query: { typed: 'Тревненци' } })).toMatchObject({
    places: [{ id: '12', name: 'Белица' }],
  });
  expect(await browser.ask(searchPlaces, { query: { typed: '?!' } })).toEqual({
    places: [],
    hasMore: false,
  });
});
