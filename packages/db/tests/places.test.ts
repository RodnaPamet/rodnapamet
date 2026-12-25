import { randomUUID } from 'node:crypto';
import { type PlaceName } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import { bringPlaces, faultsOfPlaces, readPlaces } from '../src/places.ts';
import { KNOWN_ABROAD } from './known-abroad.ts';
import {
  abroadOf,
  FORMER,
  listOf,
  listsOf,
  OHRI,
  OHRID,
  TOWN,
  VILLAGE,
} from './lists-of-places.ts';
import { COUNTED } from './places-by-region.ts';
import { newMember, testDatabase } from './setup/database.ts';

/** The rest of a row of which only the first values matter. */
const NOTHING = ', NULL, NULL, NULL, NULL';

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

  it('have as many towns and villages in each region as the statistics office counted', async () => {
    const { regions, municipalities, settlements } = (await readPlaces()).places;
    const counts = regions.map(({ code, name }) => {
      const here = (municipality?: string) => municipality?.startsWith(code);
      const places = settlements.filter(
        (one) => one.status === 'existing' && here(one.municipality),
      );
      const towns = places.filter(({ kind }) => kind === 'town').length;
      const areas = municipalities.filter((one) => here(one.code)).length;
      return [name, [areas, towns, places.length - towns]];
    });
    expect(Object.fromEntries(counts)).toEqual(COUNTED);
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
        'SELECT name, kind, until FROM settlement_name ORDER BY kind, name',
      );
      return rows;
    };
    const present = { name: 'Анхиало', kind: 'present', until: null };
    expect(await bring('Анхиало')).toBe(1);
    expect(await namesNow()).toEqual([present]);

    // A place that gets another name keeps the old one as a former name.
    expect(await bring('Поморие', FORMER)).toBe(2);
    const renamed = { ...present, name: 'Поморие' };
    expect(await namesNow()).toEqual([renamed, { ...present, kind: 'former', until: 1934 }]);

    expect(await bring('Поморие', { ...FORMER, until: 1935 })).toBe(1);
    expect(await namesNow()).toEqual([renamed, { ...present, kind: 'former', until: 1935 }]);
    expect(await bring('Поморие')).toBe(0);
    expect(await namesNow()).toEqual([renamed]);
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
