import { testDatabase } from '@rodnapamet/db/testing';
import { plantAreas } from '@rodnapamet/db/testing/planters';
import { expect, it } from 'vitest';
import { listWholes, placesOnMap, settlementsOf } from '../src/places.ts';

async function atlas() {
  const database = await testDatabase();
  await plantAreas(database);
  return database;
}

it('lists every region and land with its municipalities and their settlements', async () => {
  expect(await listWholes(await atlas())).toEqual([
    {
      kind: 'region',
      name: 'Габрово',
      nameLatin: 'Gabrovo',
      slug: 'gabrovo',
      parts: [
        {
          id: 'GAB29',
          name: 'Севлиево',
          nameLatin: 'Sevlievo',
          slug: 'sevlievo',
          country: 'BG',
          settlements: 0,
        },
        // Not counting the one that is a part of the town now.
        {
          id: 'GAB35',
          name: 'Трявна',
          nameLatin: 'Tryavna',
          slug: 'tryavna',
          country: 'BG',
          settlements: 4,
        },
      ],
    },
    {
      kind: 'land',
      name: 'Македония',
      nameLatin: 'Macedonia',
      slug: 'makedoniya',
      parts: [
        {
          id: 'Q1',
          name: 'Костур',
          nameLatin: 'Kostur',
          slug: 'kostur',
          country: 'GR',
          settlements: 1,
        },
        {
          id: 'Q2',
          name: 'Охрид',
          nameLatin: 'Ohrid',
          slug: 'ohrid',
          country: 'MK',
          settlements: 1,
        },
      ],
    },
  ]);
});

it('lists a region that has no municipalities yet', async () => {
  const database = await testDatabase();
  await database.admin.query(
    `INSERT INTO area (id, kind, name, name_latin, slug)
     VALUES ('VID', 'region', 'Видин', 'Vidin', 'vidin')`,
  );
  expect(await listWholes(database)).toMatchObject([{ slug: 'vidin', parts: [] }]);
});

it('lists the settlements of a municipality, but none that belongs to another now', async () => {
  const database = await atlas();
  const inTryavna = await settlementsOf(database, 'GAB35');
  expect(inTryavna.map(({ name }) => name)).toEqual([
    'Трявна',
    'Белица',
    'Пустото',
    'Соколски манастир',
  ]);
  expect(inTryavna[0]).toEqual({
    id: '11',
    name: 'Трявна',
    nameLatin: 'Tryavna',
    kind: 'town',
    status: 'existing',
  });
  expect(await settlementsOf(database, 'GAB29')).toEqual([]);
});

it('gives the points of all places for the map, in the language of the reader', async () => {
  const database = await atlas();
  await database.admin.query(`UPDATE settlement SET latitude = 42.123456 WHERE id = '11'`);
  await database.admin.query(
    `UPDATE settlement SET latitude = NULL, longitude = NULL WHERE id = '13'`,
  );

  const [sevlievo, tryavna, ...abroad] = await placesOnMap(database, 'bg');
  expect(sevlievo).toMatchObject({ id: 'GAB29', places: [] });
  // Nobody knows where one of them was.
  expect(tryavna).toEqual({
    id: 'GAB35',
    name: 'Трявна',
    slug: 'tryavna',
    country: 'BG',
    whole: { kind: 'region', slug: 'gabrovo' },
    places: [
      {
        id: '11',
        name: 'Трявна',
        kind: 'town',
        status: 'existing',
        latitude: 42.1235,
        longitude: 25.49,
      },
      expect.objectContaining({ id: '12', kind: 'village' }),
      expect.objectContaining({ id: '14', kind: 'monastery' }),
    ],
  });
  expect(abroad).toMatchObject([
    {
      id: 'Q1',
      country: 'GR',
      whole: { kind: 'land', slug: 'makedoniya' },
      places: [{ status: 'abandoned' }],
    },
    { id: 'Q2', places: [{ name: 'Охрид' }] },
  ]);

  const inEnglish = await placesOnMap(database, 'en');
  expect(inEnglish[1]).toMatchObject({ name: 'Tryavna', slug: 'tryavna' });
  expect(inEnglish[1]?.places.map(({ name }) => name)).toEqual([
    'Tryavna',
    'Belitsa',
    'Sokolski manastir',
  ]);
});
