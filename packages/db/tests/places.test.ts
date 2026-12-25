import { randomUUID } from 'node:crypto';
import {
  faultsOf,
  faultsOfNames,
  VISITOR,
  type Catalogue,
  type PlaceName,
  type Settlement,
} from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import { bringPlaces, findPlaces, readPlaceNames, readPlaces } from '../src/places.ts';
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

/** The rest of a row of which only the first values matter. */
const NOTHING = ', NULL, NULL, NULL, NULL';

const listOf = (...settlements: Settlement[]): Catalogue => ({
  validOn: '2025-12-31',
  regions: [{ code: 'BGS', name: 'Бургас', nameLatin: 'Burgas', slug: 'burgas' }],
  municipalities: [{ code: 'BGS17', name: 'Поморие', nameLatin: 'Pomorie' }],
  settlements,
});

describe('the list that comes with the site', () => {
  it('is sound and has every settlement of the official register', async () => {
    const list = await readPlaces();
    expect(faultsOf(list)).toEqual([]);
    expect(list.regions).toHaveLength(28);
    expect(list.municipalities).toHaveLength(265);
    const existing = list.settlements.filter(({ status }) => status === 'existing');
    expect(existing).toHaveLength(5256);
    expect(existing.every(({ ekatte }) => ekatte !== undefined)).toBe(true);
  });

  it('comes into the database once, and the next time changes nothing', async () => {
    const db = await testDatabase();
    const [list, names] = [await readPlaces(), await readPlaceNames()];
    expect(faultsOfNames(names, list)).toEqual([]);
    const { length } = list.settlements;
    const all = { areas: 293, settlements: length, names: length + names.length };
    expect(await bringPlaces(db, list, names)).toEqual(all);
    expect(await bringPlaces(db, list, names)).toEqual({ areas: 0, settlements: 0, names: 0 });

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

describe('a newer list', () => {
  it('changes only what differs', async () => {
    const db = await testDatabase();
    await bringPlaces(db, listOf(TOWN, VILLAGE), []);
    const newer = listOf(TOWN, { ...VILLAGE, status: 'merged', mergedInto: 1 });
    expect(await bringPlaces(db, newer, [])).toEqual({ areas: 0, settlements: 1, names: 0 });
    const { rows } = await db.admin.query(
      'SELECT id, status, merged_into FROM settlement ORDER BY id',
    );
    expect(rows).toEqual([
      { id: '1', status: 'existing', merged_into: null },
      { id: '2', status: 'merged', merged_into: '1' },
    ]);
  });

  it('leaves the settlements alone that only the database knows', async () => {
    const db = await testDatabase();
    await db.admin.query(
      `INSERT INTO settlement (id, name, name_latin, kind, status)
       VALUES ('9', 'Кривини', 'Krivini', 'hamlet', 'abandoned')`,
    );
    expect(await bringPlaces(db, listOf(TOWN), [])).toEqual({ areas: 2, settlements: 1, names: 1 });
    expect((await db.admin.query('SELECT FROM settlement')).rowCount).toBe(2);
  });

  it.each([
    ['has lost a settlement', listOf(TOWN)],
    ['has given its id to another', listOf(TOWN, { ...VILLAGE, ekatte: '00014' })],
  ])('is refused if it %s', async (_, list) => {
    const db = await testDatabase();
    await bringPlaces(db, listOf(TOWN, VILLAGE), []);
    await expect(bringPlaces(db, list, [])).rejects.toThrow('changed their id: 2 Каменар');
  });

  it('is refused with all its faults', async () => {
    const db = await testDatabase();
    const list = listOf({ ...TOWN, name: 'Pomorie' }, { ...VILLAGE, latitude: 0 });
    await expect(bringPlaces(db, list, [{ ...FORMER, settlement: 3 }])).rejects.toThrow(
      /has the name "Pomorie"\.\nSettlement 2 lies outside Bulgaria\.\n.*"Анхиало" of settlement 3/su,
    );
    expect((await db.admin.query('SELECT FROM settlement')).rowCount).toBe(0);
  });

  it('brings names, changes them and lets them go', async () => {
    const db = await testDatabase();
    const bring = async (name: string, ...names: PlaceName[]) =>
      (await bringPlaces(db, listOf({ ...TOWN, name }), names)).names;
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
    await bringPlaces(db, await readPlaces(), await readPlaceNames());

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
    await bringPlaces(db, listOf(TOWN), [foreign, FORMER]);
    expect(await find(db, 'Анхиало')).toEqual([
      {
        ...{ id: '1', name: 'Поморие', kind: 'town', status: 'existing' },
        ...{ municipality: 'Поморие', region: 'Бургас' },
        because: { name: 'Анхиало', language: 'bg', kind: 'former', since: null, until: 1934 },
      },
    ]);
    expect(await find(db, 'Помория')).toEqual([]);
    expect(await find(db, ' - ')).toEqual([]);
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
    await bringPlaces(
      db,
      list,
      [2, 3].map((settlement) => ({ ...once, settlement })),
    );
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
    ['a name in no language', name('Bulgarian', 'anhialo', 'NULL, NULL')],
    ['a sound in Cyrillic', name('bg', 'анхиало', 'NULL, NULL')],
    ['a year before the state', name('bg', 'anhialo', '1396, NULL')],
    ['a name that ended before it began', name('bg', 'anhialo', '1934, 1906')],
  ])('%s', async (_, sql) => {
    const db = await testDatabase();
    await bringPlaces(db, listOf(TOWN), []);
    await expect(db.admin.query(sql)).rejects.toThrow('check constraint');
  });

  it('that a place goes while something points to it', async () => {
    const db = await testDatabase();
    await bringPlaces(db, listOf(TOWN), []);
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
