import { randomUUID } from 'node:crypto';
import {
  VISITOR,
  type Catalogue,
  type CatalogueAbroad,
  type PlaceName,
  type Settlement,
  type SettlementAbroad,
} from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import {
  bringPlaces,
  faultsOfPlaces,
  findPlaces,
  readPlaces,
  type ListsOfPlaces,
} from '../src/places.ts';
import { KNOWN_ABROAD } from './known-abroad.ts';
import { RENAMED } from './renamed-places.ts';
import { newMember, testDatabase, type TestDatabase } from './setup/database.ts';

const TOWN: Settlement = {
  id: 1,
  ekatte: '57491',
  name: 'Поморие',
  nameLatin: 'Pomorie',
  kind: 'town',
  municipality: 'BGS17',
  latitude: 42.5,
  longitude: 27.6,
  status: 'existing',
};
const VILLAGE: Settlement = { ...TOWN, id: 2, ekatte: '35691', name: 'Каменар', kind: 'village' };
const FORMER: PlaceName = {
  settlement: 1,
  name: 'Анхиало',
  language: 'bg',
  kind: 'former',
  until: 1934,
  source: 'wikidata',
};

const OHRID: SettlementAbroad = {
  id: 10_000,
  wikidata: 'Q156982',
  name: 'Охрид',
  nameLatin: 'Ohrid',
  kind: 'town',
  area: 'Q2374389',
  latitude: 41.12,
  longitude: 20.8,
  status: 'existing',
};
const OHRI: PlaceName = {
  ...{ settlement: 10_000, name: 'Ohri', language: 'tr', kind: 'foreign', source: 'wikidata' },
};

/** The rest of a row of which only the first values matter. */
const NOTHING = ', NULL, NULL, NULL, NULL';

const listOf = (...settlements: Settlement[]): Catalogue => ({
  validOn: '2025-12-31',
  regions: [{ code: 'BGS', name: 'Бургас', nameLatin: 'Burgas', slug: 'burgas' }],
  municipalities: [{ code: 'BGS17', name: 'Поморие', nameLatin: 'Pomorie' }],
  settlements,
});

const abroadOf = (...settlements: SettlementAbroad[]): CatalogueAbroad => ({
  validOn: '2026-12-25',
  lands: [{ id: 'makedoniya', name: 'Македония', nameLatin: 'Macedonia' }],
  areas: [{ id: 'Q2374389', country: 'MK', land: 'makedoniya', name: 'Охрид', nameLatin: 'Ohrid' }],
  settlements,
});

const NOWHERE: CatalogueAbroad = { validOn: '2026-12-25', lands: [], areas: [], settlements: [] };

/** Lists with these places in Bulgaria and with what the test says beside them. */
const listsOf = (places: Catalogue, more: Partial<ListsOfPlaces> = {}): ListsOfPlaces => ({
  ...{ places, names: [], abroad: NOWHERE, namesAbroad: [] },
  ...more,
});

describe('the lists that come with the site', () => {
  it('are sound and have every settlement of the official register', async () => {
    const lists = await readPlaces();
    expect(faultsOfPlaces(lists)).toEqual([]);
    const { places: list, abroad } = lists;
    expect(list.regions).toHaveLength(28);
    expect(list.municipalities).toHaveLength(265);
    const existing = list.settlements.filter(({ status }) => status === 'existing');
    expect(existing).toHaveLength(5256);
    expect(existing.every(({ ekatte }) => ekatte !== undefined)).toBe(true);
    expect(abroad.lands.map(({ name }) => name)).toEqual(Object.keys(KNOWN_ABROAD));
  });

  it('come into the database once, and the next time change nothing', async () => {
    const db = await testDatabase();
    const lists = await readPlaces();
    const { places, names, abroad, namesAbroad } = lists;
    const settlements = places.settlements.length + abroad.settlements.length;
    const all = {
      areas: 293 + abroad.lands.length + abroad.areas.length,
      settlements,
      names: settlements + names.length + namesAbroad.length,
    };
    expect(await bringPlaces(db, lists)).toEqual(all);
    expect(await bringPlaces(db, lists)).toEqual({ areas: 0, settlements: 0, names: 0 });

    // One region, one municipality and one place on the map for everyone, as a visitor sees them.
    const { rows } = await db.as(
      'rodnapamet_app',
      '',
      `SELECT count(*)::integer AS settlements, count(DISTINCT region.id)::integer AS regions,
         count(DISTINCT municipality.id)::integer AS municipalities
       FROM settlement JOIN area AS municipality ON municipality.id = settlement.municipality
         JOIN area AS region ON region.id = municipality.part_of AND region.kind = 'region'
       WHERE status = 'existing' AND latitude IS NOT NULL`,
    );
    expect(rows).toEqual([{ settlements: 5256, regions: 28, municipalities: 265 }]);
  });
});

describe('newer lists', () => {
  it('change only what differs', async () => {
    const db = await testDatabase();
    await bringPlaces(db, listsOf(listOf(TOWN, VILLAGE)));
    const newer = listOf(TOWN, { ...VILLAGE, status: 'merged', mergedInto: 1 });
    expect(await bringPlaces(db, listsOf(newer))).toEqual({ areas: 0, settlements: 1, names: 0 });
    const { rows } = await db.admin.query(
      'SELECT id, status, merged_into FROM settlement ORDER BY id',
    );
    expect(rows).toEqual([
      { id: '1', status: 'existing', merged_into: null },
      { id: '2', status: 'merged', merged_into: '1' },
    ]);
  });

  it('leave the settlements alone that only the database knows', async () => {
    const db = await testDatabase();
    await db.admin.query(
      `INSERT INTO settlement (id, name, name_latin, kind, status)
       VALUES ('9', 'Кривини', 'Krivini', 'hamlet', 'abandoned')`,
    );
    const brought = await bringPlaces(db, listsOf(listOf(TOWN)));
    expect(brought).toEqual({ areas: 2, settlements: 1, names: 1 });
    expect((await db.admin.query('SELECT FROM settlement')).rowCount).toBe(2);
  });

  it.each([
    ['one has lost a settlement', listOf(TOWN)],
    ['one has given an id to another', listOf(TOWN, { ...VILLAGE, ekatte: '00014' })],
  ])('are refused if %s', async (_, list) => {
    const db = await testDatabase();
    await bringPlaces(db, listsOf(listOf(TOWN, VILLAGE)));
    await expect(bringPlaces(db, listsOf(list))).rejects.toThrow('changed their id: 2 Каменар');
  });

  it('are refused if a place abroad is lost', async () => {
    const db = await testDatabase();
    const kumanovo = { ...OHRID, id: 10_001, wikidata: 'Q157065', name: 'Куманово' };
    await bringPlaces(db, listsOf(listOf(TOWN), { abroad: abroadOf(OHRID, kumanovo) }));
    await expect(
      bringPlaces(db, listsOf(listOf(TOWN), { abroad: abroadOf(OHRID) })),
    ).rejects.toThrow('changed their id: 10001 Куманово');
  });

  it('are refused with all their faults', async () => {
    const db = await testDatabase();
    const lists = listsOf(listOf({ ...TOWN, name: 'Pomorie' }, { ...VILLAGE, latitude: 0 }), {
      names: [{ ...FORMER, settlement: 3 }],
      abroad: abroadOf({ ...OHRID, id: 3 }),
      namesAbroad: [OHRI],
    });
    await expect(bringPlaces(db, lists)).rejects.toThrow(
      /has the name "Pomorie"\.\nSettlement 2 lies outside Bulgaria\.\n.*"Анхиало" of settlement 3.*Settlement 3.*"Ohri" of settlement 10000/su,
    );
    expect((await db.admin.query('SELECT FROM settlement')).rowCount).toBe(0);
  });

  it('bring names, change them and let them go', async () => {
    const db = await testDatabase();
    const bring = async (name: string, ...names: PlaceName[]) =>
      (await bringPlaces(db, listsOf(listOf({ ...TOWN, name }), { names }))).names;
    const namesNow = async () => {
      const { rows } = await db.admin.query<{ name: string; kind: string; sound: string }>(
        'SELECT name, kind, until, sound FROM settlement_name ORDER BY kind, name',
      );
      return rows;
    };
    const present = { name: 'Анхиало', kind: 'present', until: null, sound: 'anhialo' };
    expect(await bring('Анхиало')).toBe(1);
    expect(await namesNow()).toEqual([present]);

    // A place that gets another name keeps the old one as a former name.
    expect(await bring('Поморие', FORMER)).toBe(2);
    const renamed = { ...present, name: 'Поморие', sound: 'pomorie' };
    expect(await namesNow()).toEqual([renamed, { ...present, kind: 'former', until: 1934 }]);

    expect(await bring('Поморие', { ...FORMER, until: 1935 })).toBe(1);
    expect(await namesNow()).toEqual([renamed, { ...present, kind: 'former', until: 1935 }]);
    expect(await bring('Поморие')).toBe(0);
    expect(await namesNow()).toEqual([renamed]);
  });
});

describe('a search', () => {
  const find = async (db: TestDatabase, written: string, most = 50) =>
    await db.withViewer(VISITOR, async (tx) => await findPlaces(tx, written, most));

  it('finds the present place of every well-known former name, and says why', async () => {
    const db = await testDatabase();
    await bringPlaces(db, await readPlaces());

    const missed: string[] = [];
    for (const [region, places] of Object.entries(RENAMED)) {
      for (const [name, formerNames] of Object.entries(places)) {
        for (const former of formerNames) {
          const found = await find(db, former);
          const place = found.find((one) => one.name === name && one.region === region);
          // A few come as another spelling of a former name, or as the Turkish one.
          if (place === undefined || place.because.kind === 'present') missed.push(former);
        }
      }
    }
    expect(missed).toEqual([]);

    // Beyond the border a place has two names today, ours and the one of its state.
    for (const [land, places] of Object.entries(KNOWN_ABROAD)) {
      for (const [name, others] of Object.entries(places)) {
        for (const other of [name, ...others]) {
          const found = await find(db, other);
          if (!found.some((one) => one.name === name && one.region === land)) missed.push(other);
        }
      }
    }
    expect(missed).toEqual([]);

    // The same in other letters and languages, and as it was written before 1945.
    for (const [written, name] of [
      ['Горна-Джумая', 'Благоевград'],
      ['Кеманларъ', 'Исперих'],
      ['Gorna Dzhumaya', 'Благоевград'],
      ['Eski Cuma', 'Търговище'],
      ['Αγχίαλος', 'Поморие'],
    ] as const) {
      expect(
        (await find(db, written)).map((one) => one.name),
        written,
      ).toContain(name);
    }
  });

  it('tells of each settlement once, with what it is called today and where it is', async () => {
    const db = await testDatabase();
    const foreign: PlaceName = {
      ...{ settlement: 1, name: 'Anhialo', language: 'tr', kind: 'foreign', source: 'wikidata' },
    };
    await bringPlaces(db, listsOf(listOf(TOWN), { names: [foreign, FORMER] }));
    expect(await find(db, 'Анхиало')).toEqual([
      {
        ...{ id: '1', name: 'Поморие', nameThere: null, kind: 'town', status: 'existing' },
        ...{ municipality: 'Поморие', region: 'Бургас', country: 'BG' },
        because: { name: 'Анхиало', language: 'bg', kind: 'former', since: null, until: 1934 },
      },
    ]);
    expect(await find(db, 'Помория')).toEqual([]);
    expect(await find(db, ' - ')).toEqual([]);
  });

  it('tells of a place abroad what it is called there, and in which land and state it is', async () => {
    const db = await testDatabase();
    const there: PlaceName = { ...OHRI, name: 'Охрид', language: 'mk', kind: 'present' };
    await bringPlaces(
      db,
      listsOf(listOf(TOWN), { abroad: abroadOf(OHRID), namesAbroad: [there, OHRI] }),
    );
    const ohrid = {
      ...{ id: '10000', name: 'Охрид', nameThere: 'Охрид', kind: 'town', status: 'existing' },
      ...{ municipality: 'Охрид', region: 'Македония', country: 'MK' },
    };
    const because = { since: null, until: null };
    expect(await find(db, 'Охрид')).toEqual([
      { ...ohrid, because: { ...because, name: 'Охрид', language: 'bg', kind: 'present' } },
    ]);
    expect(await find(db, 'Ohri')).toEqual([
      { ...ohrid, because: { ...because, name: 'Ohri', language: 'tr', kind: 'foreign' } },
    ]);
  });

  it('puts the places of today first, and towns before villages', async () => {
    const db = await testDatabase();
    const named = (id: number, kind: Settlement['kind'], name: string): Settlement => {
      return { ...TOWN, id, ekatte: String(id).padStart(5, '0'), kind, name };
    };
    const once = { ...FORMER, name: 'Баня' };
    const list = listOf(
      ...[named(2, 'village', 'Горица'), named(3, 'town', 'Свети Влас')],
      ...[named(10, 'village', 'Баня'), named(9, 'village', 'Баня'), named(11, 'town', 'Баня')],
    );
    const names = [2, 3].map((settlement) => ({ ...once, settlement }));
    await bringPlaces(db, listsOf(list, { names }));
    const ids = async (most?: number) => (await find(db, 'Баня', most)).map(({ id }) => id);
    expect(await ids()).toEqual(['11', '9', '10', '3', '2']);
    expect(await ids(2)).toEqual(['11', '9']);
  });
});

describe('whatever our code does, the database refuses', () => {
  const settlement = (values: string) =>
    `INSERT INTO settlement (id, ekatte, name, name_latin, kind, status, municipality, latitude,
       longitude, merged_into) VALUES (${values})`;
  const area = (values: string) =>
    `INSERT INTO area (id, kind, name, name_latin, slug, part_of) VALUES (${values})`;
  const areaIn = (country: string, values: string) =>
    `INSERT INTO area (country, id, kind, name, name_latin, slug, part_of)
     VALUES (${country}, ${values})`;
  const name = (language: string, sound: string, years: string) =>
    `INSERT INTO settlement_name (settlement, language, name, kind, source, sound, since, until)
     VALUES ('1', '${language}', 'Анхиало', 'former', 'wikidata', '${sound}', ${years})`;

  it.each([
    ['an id that is no number', settlement(`'a', NULL, 'А', 'A', 'huts', 'flooded'${NOTHING}`)],
    ['an id that begins with 0', settlement(`'01', NULL, 'А', 'A', 'huts', 'flooded'${NOTHING}`)],
    ['a short EKATTE', settlement(`'9', '123', 'А', 'A', 'huts', 'flooded'${NOTHING}`)],
    ['a settlement without a name', settlement(`'9', NULL, '', 'A', 'huts', 'flooded'${NOTHING}`)],
    [
      'an existing one that is nowhere',
      settlement(`'9', NULL, 'А', 'A', 'huts', 'existing'${NOTHING}`),
    ],
    ['a merged one without another', settlement(`'9', NULL, 'А', 'A', 'huts', 'merged'${NOTHING}`)],
    [
      'one merged into itself',
      settlement(`'9', NULL, 'А', 'A', 'huts', 'merged', NULL, NULL, NULL, '9'`),
    ],
    [
      'one merged but still existing',
      settlement(`'9', NULL, 'А', 'A', 'huts', 'flooded', NULL, NULL, NULL, '1'`),
    ],
    ['half a point', settlement(`'9', NULL, 'А', 'A', 'huts', 'flooded', NULL, 42, NULL, NULL`)],
    [
      'a point beyond the earth',
      settlement(`'9', NULL, 'А', 'A', 'huts', 'flooded', NULL, 142, 27, NULL`),
    ],
    ['a region without an address', area(`'VAR', 'region', 'Варна', 'Varna', NULL, NULL`)],
    ['a region in a region', area(`'VAR', 'region', 'Варна', 'Varna', 'varna', 'BGS'`)],
    ['a municipality of nowhere', area(`'VAR01', 'municipality', 'Варна', 'Varna', NULL, NULL`)],
    ['one in the wrong region', area(`'VAR01', 'municipality', 'Варна', 'Varna', NULL, 'BGS'`)],
    ['an address with capitals', area(`'VAR', 'region', 'Варна', 'Varna', 'Varna', NULL`)],
    ['a land in a state', areaIn(`'RO'`, `'banat', 'land', 'Банат', 'Banat', 'banat', NULL`)],
    ['a land with two addresses', areaIn('NULL', `'banat', 'land', 'Банат', 'Banat', 'b', NULL`)],
    ['a region abroad', areaIn(`'RO'`, `'VAR', 'region', 'Варна', 'Varna', 'varna', NULL`)],
    [
      'a municipality of nobody',
      areaIn('NULL', `'Q9', 'municipality', 'Дебър', 'Debar', NULL, 'makedoniya'`),
    ],
    [
      'one abroad in a region of ours',
      areaIn(`'MK'`, `'Q9', 'municipality', 'Дебър', 'Debar', NULL, 'BGS'`),
    ],
    [
      'one of ours in a land',
      areaIn(`'BG'`, `'VAR01', 'municipality', 'Варна', 'Varna', NULL, 'makedoniya'`),
    ],
    [
      'a state with a long name',
      areaIn(`'Macedonia'`, `'Q9', 'municipality', 'Дебър', 'Debar', NULL, 'makedoniya'`),
    ],
    ['a name in no language', name('Bulgarian', 'anhialo', 'NULL, NULL')],
    ['a sound in Cyrillic', name('bg', 'анхиало', 'NULL, NULL')],
    ['a year before the state', name('bg', 'anhialo', '1396, NULL')],
    ['a name that ended before it began', name('bg', 'anhialo', '1934, 1906')],
  ])('%s', async (_, sql) => {
    const db = await testDatabase();
    await bringPlaces(db, listsOf(listOf(TOWN), { abroad: abroadOf(OHRID) }));
    await expect(db.admin.query(sql)).rejects.toThrow('check constraint');
  });

  it('that a place goes while something points to it', async () => {
    const db = await testDatabase();
    await bringPlaces(db, listsOf(listOf(TOWN), { abroad: abroadOf(OHRID) }));
    const { id } = newMember();
    await db.admin.query(
      `INSERT INTO member (id, email, language) VALUES ($1, 'a@example.org', 'bg')`,
      [id],
    );
    const role = `INSERT INTO role_grant (id, member_id, role, settlement, granted_at)
      VALUES ($1, $2, 'steward', $3, now())`;
    await expect(db.admin.query(role, [randomUUID(), id, '2'])).rejects.toThrow('foreign key');
    await db.admin.query(role, [randomUUID(), id, '1']);
    await expect(db.admin.query('DELETE FROM settlement')).rejects.toThrow('foreign key');
    await expect(db.admin.query(`DELETE FROM area WHERE id = 'BGS17'`)).rejects.toThrow(
      'foreign key',
    );
  });
});
