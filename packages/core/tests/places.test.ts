import { testDatabase } from '@rodnapamet/db/testing';
import { plantAreas, plantNames } from '@rodnapamet/db/testing/planters';
import { expect, it } from 'vitest';
import {
  listSettlements,
  listWholes,
  pastOf,
  placesOnMap,
  searchPlaces,
  settlementsOf,
} from '../src/places.ts';

async function atlas() {
  const database = await testDatabase();
  await plantAreas(database);
  return database;
}

it('lists every region and land with its municipalities and their settlements', async () => {
  expect(await listWholes(await atlas())).toEqual([
    {
      id: 'GAB',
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
      id: 'makedoniya',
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

it('lists every settlement, also one that is a part of another', async () => {
  const settlements = await listSettlements(await atlas());
  expect(settlements.map(({ id }) => id)).toEqual(['10000', '10001', '11', '12', '13', '14', '15']);
  expect(settlements.at(-1)).toEqual({
    id: '15',
    name: 'Горно Трявна',
    nameLatin: 'Gorno Tryavna',
    kind: 'village',
    status: 'merged',
    municipality: 'GAB35',
    latitude: 42.87,
    longitude: 25.48,
    mergedInto: '11',
  });
});

it('tells the names of a settlement, the oldest first, without mere spellings', async () => {
  const database = await atlas();
  await database.admin.query(`
    INSERT INTO settlement_name (settlement, language, name, kind, since, until, source, sound) VALUES
      ('10000', 'mk', 'Охрид', 'present', NULL, NULL, 'geonames', 'x'),
      ('10000', 'tr', 'Ohri', 'foreign', NULL, NULL, 'geonames', 'x'),
      ('10000', 'bg', 'Охрида', 'spelling', NULL, NULL, 'geonames', 'x'),
      ('10000', 'bg', 'Лихнида', 'former', NULL, 1900, 'wikidata', 'x'),
      ('10000', 'bg', 'Лихнидос', 'former', 1880, 1890, 'wikidata', 'x'),
      ('11', 'bg', 'Тревна', 'former', NULL, NULL, 'geonames', 'x')`);

  expect(await pastOf(database, '10000')).toEqual({
    names: [
      { name: 'Лихнидос', language: 'bg', kind: 'former', since: 1880, until: 1890 },
      { name: 'Лихнида', language: 'bg', kind: 'former', since: null, until: 1900 },
      { name: 'Охрид', language: 'mk', kind: 'present', since: null, until: null },
      { name: 'Ohri', language: 'tr', kind: 'foreign', since: null, until: null },
    ],
    history: null,
  });
  expect(await pastOf(database, '12')).toEqual({ names: [], history: null });
});

it('tells what members have written about the past of a settlement, and from where they know it', async () => {
  const database = await atlas();
  const history = { text: 'Селото е на два рида.\nЧешмата е от 1882.', source: 'Летописна книга' };
  await database.admin.query(
    `UPDATE settlement SET history = $1, history_source = $2 WHERE id = '12'`,
    [history.text, history.source],
  );

  expect(await pastOf(database, '12')).toMatchObject({ history });
  expect(await pastOf(database, '11')).toMatchObject({ history: null });
  expect(await pastOf(database, '999999')).toEqual({ names: [], history: null });
});

it('finds a place by what somebody types, and says so when that was another name', async () => {
  const database = await atlas();
  await plantNames(database);
  const found = async (typed: string) => (await searchPlaces(database, typed)).places;

  const belitsa = {
    ...{ id: '12', name: 'Белица', nameLatin: 'Belitsa', kind: 'village', status: 'existing' },
    municipality: { name: 'Трявна', nameLatin: 'Tryavna' },
    region: { name: 'Габрово', nameLatin: 'Gabrovo' },
    country: 'BG',
  };
  expect(await searchPlaces(database, 'с. Белица')).toEqual({
    places: [expect.objectContaining({ ...belitsa, foundBy: null })],
    hasMore: false,
  });
  expect(await found('тревненци')).toMatchObject([
    { ...belitsa, foundBy: { name: 'Тревненци', kind: 'former' } },
  ]);
  expect(await found('Охрид')).toMatchObject([{ id: '10000', country: 'MK', foundBy: null }]);
  expect(await found('Ohri')).toMatchObject([
    { id: '10000', name: 'Охрид', foundBy: { name: 'Ohri', kind: 'foreign' } },
  ]);
  expect(await found('Враца')).toEqual([]);
});

it('says nothing of a mere spelling, and calls the name in the language there a foreign one', async () => {
  const database = await atlas();
  await plantNames(database);
  await database.admin.query(`
    INSERT INTO settlement_name (settlement, language, name, kind, source) VALUES
      ('10001', 'bg', 'Загоричане', 'spelling', 'geonames'),
      ('10001', 'el', 'Βασιλειάδα', 'present', 'geonames')`);
  await database.admin.query(`
    INSERT INTO settlement_search
      (settlement, language, name, sound, before, bones, nearly, obscurity) VALUES
      ('10001', 'bg', 'Загоричане', 'zagorichane', '', 'skrxn', '{zagorichane}', 40),
      ('10001', 'el', 'Βασιλειάδα', 'vasiliada', '', 'fslt', '{vasiliada}', 40)`);

  const spelling = await searchPlaces(database, 'Загоричане');
  expect(spelling.places).toMatchObject([{ id: '10001', foundBy: null }]);
  const greek = await searchPlaces(database, 'Βασιλειάδα');
  expect(greek.places).toMatchObject([
    { id: '10001', foundBy: { name: 'Βασιλειάδα', kind: 'foreign' } },
  ]);
});
