import { testDatabase } from '@rodnapamet/db/testing';
import { plantAreas } from '@rodnapamet/db/testing/planters';
import { expect, it } from 'vitest';
import { listWholes, settlementsOf } from '../src/places.ts';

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
