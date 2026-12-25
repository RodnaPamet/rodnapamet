import { readFile } from 'node:fs/promises';
import { VISITOR, type PlaceName, type Settlement } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import type { ViewerTransaction } from '../src/database.ts';
import { Prisma, type PrismaClient } from '../src/generated/client.ts';
import { findPlaces, namesLike } from '../src/place-search.ts';
import { bringPlaces, readPlaces } from '../src/places.ts';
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
import { RENAMED } from './renamed-places.ts';
import { testDatabase, type TestDatabase } from './setup/database.ts';

const searchIn = async (db: TestDatabase, typed: string, most = 10) =>
  await db.withViewer(VISITOR, async (tx) => await findPlaces(tx, typed, most));

const find = async (db: TestDatabase, typed: string, most?: number) =>
  (await searchIn(db, typed, most)).places;

/** A test database with every place that the site knows. */
async function wholeAtlas(): Promise<TestDatabase> {
  const db = await testDatabase();
  await bringPlaces(db, await readPlaces());
  // Otherwise the plans depend on whether PostgreSQL has looked at the new tables already.
  await db.admin.query('ANALYZE');
  return db;
}

/** What people type, and what they mean: "Боженци → Боженците, Габрово". */
async function realSearches(): Promise<readonly (readonly [typed: string, meant: string])[]> {
  const file = await readFile(new URL('golden/place-queries.txt', import.meta.url), 'utf8');
  return file
    .slice(file.indexOf('\n\n'))
    .split('\n')
    .filter((line) => line !== '' && !line.startsWith('#'))
    .map((line) => line.split(' → ') as [string, string]);
}

/** Fewer than three in a hundred. Three places are called Башкьой, and the others are as good. */
const NOT_FIRST = ['Башкьой', 'с. Жер', 'Девен', 'Сливинград'];

describe('a search among all places', () => {
  it('has first what people mean when they type what they really type', async () => {
    const db = await wholeAtlas();
    const wrong: string[] = [];
    const searches = await realSearches();
    expect(searches.length).toBeGreaterThanOrEqual(300);
    for (const [typed, meant] of searches) {
      const [first] = await find(db, typed);
      const { name, municipality, region } = first ?? {};
      const [wanted, ...where] = meant.split(', ');
      const isRight =
        name === wanted && where.every((area, at) => [municipality, region][at]?.name === area);
      if (!isRight) wrong.push(typed);
    }
    expect(wrong).toEqual(NOT_FIRST);
  });

  it('finds the present place of every well-known former name, and says why', async () => {
    const db = await wholeAtlas();
    const missed: string[] = [];
    for (const [region, places] of Object.entries(RENAMED)) {
      for (const [name, formerNames] of Object.entries(places)) {
        for (const former of formerNames) {
          const found = await find(db, former);
          const place = found.find((one) => one.name === name && one.region?.name === region);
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
          const isThere = found.some((one) => one.name === name && one.region?.name === land);
          if (!isThere) missed.push(other);
        }
      }
    }
    expect(missed).toEqual([]);
  });

  it('is answered from the indexes, never by reading the whole table', async () => {
    const db = await wholeAtlas();
    const planOf = async (...sounds: string[]) =>
      await db.withViewer(VISITOR, async (tx: ViewerTransaction) => {
        const raw = tx as unknown as Pick<PrismaClient, '$queryRaw'>;
        const lines = await raw.$queryRaw<{ 'QUERY PLAN': string }[]>(
          Prisma.sql`EXPLAIN ${namesLike(sounds)}`,
        );
        return lines.map((line) => line['QUERY PLAN']).join('\n');
      });
    for (const sounds of [['zheravna'], ['so'], ['tarnovo', 'tyrnovo', 'trnovo']]) {
      const plan = await planOf(...sounds);
      expect(plan).toContain('on settlement_search_nearly_idx');
      expect(plan).toContain('settlement_search_sound_idx');
      expect(plan).not.toContain('Seq Scan on settlement_search');
      expect(plan).not.toContain('Seq Scan on settlement_name');
    }
    expect(await planOf('zheravna')).toContain('settlement_search_bones_idx');
  });
});

describe('a search', () => {
  it('tells of each settlement once, with what it is called today and where it is', async () => {
    const db = await testDatabase();
    const foreign: PlaceName = {
      ...{ settlement: 1, name: 'Anhialo', language: 'tr', kind: 'foreign', source: 'wikidata' },
    };
    await bringPlaces(db, listsOf(listOf(TOWN), { names: [foreign, FORMER] }));
    expect(await searchIn(db, 'Анхиало')).toEqual({
      places: [
        {
          ...{ id: '1', name: 'Поморие', nameLatin: 'Pomorie' },
          ...{ kind: 'town', status: 'existing', country: 'BG' },
          municipality: { name: 'Поморие', nameLatin: 'Pomorie' },
          region: { name: 'Бургас', nameLatin: 'Burgas' },
          because: { name: 'Анхиало', kind: 'former' },
        },
      ],
      hasMore: false,
    });
    expect(await find(db, 'Враца')).toEqual([]);
    expect(await find(db, ' - ')).toEqual([]);
  });

  it('tells of a place abroad in which land and state it is', async () => {
    const db = await testDatabase();
    const there: PlaceName = { ...OHRI, name: 'Охрид', language: 'mk', kind: 'present' };
    await bringPlaces(
      db,
      listsOf(listOf(TOWN), { abroad: abroadOf(OHRID), namesAbroad: [there, OHRI] }),
    );
    const ohrid = {
      ...{ id: '10000', name: 'Охрид', nameLatin: 'Ohrid' },
      ...{ kind: 'town', status: 'existing', country: 'MK' },
      municipality: { name: 'Охрид', nameLatin: 'Ohrid' },
      region: { name: 'Македония', nameLatin: 'Macedonia' },
    };
    const because = { name: 'Охрид', kind: 'present' };
    expect(await find(db, 'Охрид')).toEqual([{ ...ohrid, because }]);
    expect(await find(db, 'Охрид, Северна Македония')).toEqual([{ ...ohrid, because }]);
  });

  it('leads from a place that has become part of another one to that one', async () => {
    const db = await testDatabase();
    const part: Settlement = { ...VILLAGE, status: 'merged', mergedInto: 1 };
    await bringPlaces(db, listsOf(listOf(TOWN, part)));
    expect(await find(db, 'Каменар')).toMatchObject([
      { id: '1', name: 'Поморие', because: { name: 'Каменар', kind: 'former' } },
    ]);
  });

  it('finds a place whose municipality nobody knows', async () => {
    const db = await testDatabase();
    await bringPlaces(db, listsOf(listOf(TOWN)));
    await db.admin.query(`UPDATE settlement SET municipality = NULL, status = 'abandoned'`);
    expect(await find(db, 'Поморие')).toMatchObject([
      { id: '1', municipality: null, region: null, country: null },
    ]);
  });

  it('gives as many as asked for, the towns first, and says that there are others', async () => {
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
    const ids = async (most: number) => {
      const { places, hasMore } = await searchIn(db, 'Баня', most);
      return [places.map(({ id }) => id), hasMore];
    };
    expect(await ids(5)).toEqual([['11', '9', '10', '3', '2'], false]);
    expect(await ids(2)).toEqual([['11', '9'], true]);
  });

  it('knows a name as soon as the list has it, and no longer than that', async () => {
    const db = await testDatabase();
    const search = async (typed: string) => (await find(db, typed)).map(({ name }) => name);
    await bringPlaces(db, listsOf(listOf(TOWN), { names: [FORMER] }));
    expect(await search('Анхиало')).toEqual(['Поморие']);
    await bringPlaces(db, listsOf(listOf({ ...TOWN, name: 'Анхиало' })));
    expect(await search('Поморие')).toEqual([]);
    expect(await find(db, 'Анхиало')).toMatchObject([{ because: { kind: 'present' } }]);
  });
});
