import { readFile } from 'node:fs/promises';
import path from 'node:path';
import {
  faultsOf,
  faultsOfAbroad,
  faultsOfNames,
  IDS_ABROAD,
  namedAbroad,
  obscurityOf,
  regionOf,
  type Catalogue,
  type CatalogueAbroad,
  type PlaceName,
} from '@rodnapamet/domain';
import type { Database, SystemTransaction } from './database.ts';
import type { PrismaClient } from './generated/client.ts';
import { searchRows } from './place-search.ts';

type RawSql = Pick<PrismaClient, '$queryRaw' | '$executeRaw'>;

/** All that comes with this version of the site. docs/places.md tells how to make new lists. */
export interface ListsOfPlaces {
  /** The settlements of Bulgaria. */
  readonly places: Catalogue;
  /** The names that these had, or have among neighbours. */
  readonly names: readonly PlaceName[];
  /** The settlements beyond the border. */
  readonly abroad: CatalogueAbroad;
  /** What these are called in their own country, and what they were called. */
  readonly namesAbroad: readonly PlaceName[];
}

/** How many rows were new or have changed. */
export interface Brought {
  readonly areas: number;
  readonly settlements: number;
  readonly names: number;
}

export async function readPlaces(): Promise<ListsOfPlaces> {
  const [places, names, abroad, namesAbroad] = await Promise.all([
    readData('places.json'),
    readData('place-names.json'),
    readData('places-abroad.json'),
    readData('place-names-abroad.json'),
  ]);
  return {
    places: places as Catalogue,
    names: (names as { names: PlaceName[] }).names,
    abroad: abroad as CatalogueAbroad,
    namesAbroad: (namesAbroad as { names: PlaceName[] }).names,
  };
}

async function readData(file: string): Promise<unknown> {
  return JSON.parse(await readFile(path.join(import.meta.dirname, '../data', file), 'utf8'));
}

/** What is wrong with the lists, one sentence for each fault. */
export function faultsOfPlaces({ places, names, abroad, namesAbroad }: ListsOfPlaces): string[] {
  return [
    ...faultsOf(places),
    ...faultsOfNames(names, places),
    ...faultsOfAbroad(abroad),
    ...faultsOfNames(namesAbroad, namedAbroad(abroad)),
  ];
}

function areasOf({ places, abroad }: ListsOfPlaces) {
  return [
    ...places.regions.map(({ code, name, nameLatin, slug }) => {
      return { id: code, kind: 'region', name, name_latin: nameLatin, slug, country: 'BG' };
    }),
    ...abroad.lands.map(({ id, name, nameLatin }) => {
      return { id, kind: 'land', name, name_latin: nameLatin, slug: id };
    }),
    ...places.municipalities.map(({ code, name, nameLatin }) => {
      const area = { id: code, name, name_latin: nameLatin, part_of: regionOf(code) };
      return { ...area, kind: 'municipality', country: 'BG' };
    }),
    ...abroad.areas.map(({ id, name, nameLatin, land, country }) => {
      return { id, kind: 'municipality', name, name_latin: nameLatin, part_of: land, country };
    }),
  ];
}

function settlementsOf({ places, abroad }: ListsOfPlaces) {
  return [
    ...places.settlements.map(({ nameLatin, mergedInto, ...settlement }) => {
      return { ...settlement, name_latin: nameLatin, merged_into: mergedInto };
    }),
    ...abroad.settlements.map(({ nameLatin, area, ...settlement }) => {
      return { ...settlement, name_latin: nameLatin, municipality: area };
    }),
  ];
}

/** What Bulgarians call a place today is in the list of places, and all its other names in another. */
function namesOf({ places, names, abroad, namesAbroad }: ListsOfPlaces) {
  const present = { language: 'bg', kind: 'present' } as const;
  return [
    ...places.settlements.map(({ id, name }): PlaceName => {
      return { settlement: id, name, ...present, source: 'register' };
    }),
    ...names,
    ...abroad.settlements.map(({ id, name }): PlaceName => {
      return { settlement: id, name, ...present, source: 'wikidata' };
    }),
    ...namesAbroad,
  ];
}

/** By the id of each settlement, how far down a list of equals it belongs. */
function obscuritiesOf({ places, abroad }: ListsOfPlaces): ReadonlyMap<number, number> {
  const names = new Map(
    [...places.regions, ...places.municipalities].map(({ code, name }) => [code, name]),
  );
  const areas = new Map(abroad.areas.map(({ id, name }) => [id, name]));
  return new Map([
    ...places.settlements.map((place) => {
      const municipality = names.get(place.municipality);
      const region = names.get(regionOf(place.municipality));
      return [place.id, obscurityOf({ ...place, municipality, region, isAbroad: false })] as const;
    }),
    ...abroad.settlements.map((place) => {
      const municipality = areas.get(place.area);
      const region = undefined;
      return [place.id, obscurityOf({ ...place, municipality, region, isAbroad: true })] as const;
    }),
  ]);
}

/**
 * Brings the areas and settlements of the lists into the database with all their names, and changes
 * only what differs. A name can go, but never a settlement: lists that have lost one, or that gave
 * the id of one to another, are refused as a whole.
 */
export async function bringPlaces(
  { withSystem }: Pick<Database, 'withSystem'>,
  lists: ListsOfPlaces,
): Promise<Brought> {
  const faults = faultsOfPlaces(lists);
  if (faults.length > 0) throw new Error(`The list of places has faults:\n${faults.join('\n')}`);

  const areaRows = JSON.stringify(areasOf(lists));
  const settlementRows = JSON.stringify(settlementsOf(lists));
  const names = namesOf(lists);
  const nameRows = JSON.stringify(names);
  const entryRows = JSON.stringify(searchRows(names, obscuritiesOf(lists)));

  const bring = async (tx: SystemTransaction) => {
    // Prisma knows no "only if something differs", and one statement for each place takes a minute.
    const raw = tx as unknown as RawSql;

    const lost = await raw.$queryRaw<{ id: string; name: string }[]>`
      SELECT id, name FROM settlement AS here
      WHERE (ekatte IS NOT NULL OR id::integer BETWEEN ${IDS_ABROAD.first} AND ${IDS_ABROAD.last})
        AND NOT EXISTS (
          SELECT FROM jsonb_to_recordset(${settlementRows}::jsonb) AS list(id text, ekatte text)
          WHERE list.id = here.id AND list.ekatte IS NOT DISTINCT FROM here.ekatte
        )
      ORDER BY id::integer LIMIT 20`;
    if (lost.length > 0) {
      const names = lost.map(({ id, name }) => `${id} ${name}`).join(', ');
      throw new Error(`The list has lost these settlements or changed their id: ${names}`);
    }

    const areas = await raw.$executeRaw`
      INSERT INTO area AS here (id, kind, name, name_latin, slug, part_of, country)
      SELECT * FROM jsonb_to_recordset(${areaRows}::jsonb)
        AS list(id text, kind area_kind, name text, name_latin text, slug text, part_of text,
          country text)
      ON CONFLICT (id) DO UPDATE
      SET (kind, name, name_latin, slug, part_of, country) =
        (excluded.kind, excluded.name, excluded.name_latin, excluded.slug, excluded.part_of,
          excluded.country)
      WHERE here IS DISTINCT FROM excluded`;
    const places = await raw.$executeRaw`
      INSERT INTO settlement AS here (id, ekatte, name, name_latin, kind, status, municipality,
        latitude, longitude, merged_into)
      SELECT * FROM jsonb_to_recordset(${settlementRows}::jsonb)
        AS list(id text, ekatte text, name text, name_latin text, kind settlement_kind,
          status settlement_status, municipality text, latitude double precision,
          longitude double precision, merged_into text)
      ON CONFLICT (id) DO UPDATE
      SET (ekatte, name, name_latin, kind, status, municipality, latitude, longitude, merged_into) =
        (excluded.ekatte, excluded.name, excluded.name_latin, excluded.kind, excluded.status,
          excluded.municipality, excluded.latitude, excluded.longitude, excluded.merged_into)
      WHERE here IS DISTINCT FROM excluded`;

    // A name that differs in anything goes and comes again.
    await raw.$executeRaw`
      DELETE FROM settlement_name WHERE (settlement, language, name) IN (
        SELECT settlement, language, name FROM (
          SELECT settlement, language, name, kind, since, until, source FROM settlement_name
          EXCEPT
          SELECT * FROM jsonb_to_recordset(${nameRows}::jsonb)
            AS list(settlement text, language text, name text, kind place_name_kind,
              since integer, until integer, source place_name_source)
        ) AS gone
      )`;
    const newNames = await raw.$executeRaw`
      INSERT INTO settlement_name (settlement, language, name, kind, since, until, source)
      SELECT * FROM jsonb_to_recordset(${nameRows}::jsonb)
        AS list(settlement text, language text, name text, kind place_name_kind,
          since integer, until integer, source place_name_source)
      ON CONFLICT DO NOTHING`;

    await raw.$executeRaw`
      DELETE FROM settlement_search WHERE (settlement, sound, before) IN (
        SELECT settlement, sound, before FROM (
          SELECT settlement, sound, before, language, name, bones, nearly, obscurity
          FROM settlement_search
          EXCEPT
          SELECT * FROM jsonb_to_recordset(${entryRows}::jsonb)
            AS list(settlement text, sound text, before text, language text, name text,
              bones text, nearly text[], obscurity smallint)
        ) AS gone
      )`;
    await raw.$executeRaw`
      INSERT INTO settlement_search
        (settlement, sound, before, language, name, bones, nearly, obscurity)
      SELECT * FROM jsonb_to_recordset(${entryRows}::jsonb)
        AS list(settlement text, sound text, before text, language text, name text,
          bones text, nearly text[], obscurity smallint)
      ON CONFLICT DO NOTHING`;
    return { areas, settlements: places, names: newNames };
  };
  // About three seconds on a fast computer, more on a busy one. Until then visitors see the list from before.
  return await withSystem('bring the list of places', bring, { milliseconds: 60_000 });
}
