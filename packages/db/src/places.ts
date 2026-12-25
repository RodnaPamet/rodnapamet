import { readFile } from 'node:fs/promises';
import path from 'node:path';
import {
  faultsOf,
  faultsOfAbroad,
  faultsOfNames,
  IDS_ABROAD,
  namedAbroad,
  regionOf,
  soundOf,
  soundsOf,
  type Catalogue,
  type CatalogueAbroad,
  type NameLanguage,
  type PlaceName,
  type PlaceNameKind,
  type SettlementKind,
  type SettlementStatus,
} from '@rodnapamet/domain';
import type { Database, ViewerTransaction } from './database.ts';
import type { PrismaClient } from './generated/client.ts';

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
  ].map((name) => ({ ...name, sound: soundOf(name.name, name.language) }));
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

  return await withSystem('bring the list of places', async (tx) => {
    // Prisma knows no "only if something differs", and one statement for each place takes a minute.
    const raw = tx as unknown as RawSql;
    const areaRows = JSON.stringify(areasOf(lists));
    const settlementRows = JSON.stringify(settlementsOf(lists));
    const nameRows = JSON.stringify(namesOf(lists));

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
          SELECT settlement, language, name, kind, since, until, source, sound FROM settlement_name
          EXCEPT
          SELECT * FROM jsonb_to_recordset(${nameRows}::jsonb)
            AS list(settlement text, language text, name text, kind place_name_kind,
              since integer, until integer, source place_name_source, sound text)
        ) AS gone
      )`;
    const newNames = await raw.$executeRaw`
      INSERT INTO settlement_name (settlement, language, name, kind, since, until, source, sound)
      SELECT * FROM jsonb_to_recordset(${nameRows}::jsonb)
        AS list(settlement text, language text, name text, kind place_name_kind,
          since integer, until integer, source place_name_source, sound text)
      ON CONFLICT DO NOTHING`;
    return { areas, settlements: places, names: newNames };
  });
}

/** A settlement that a search has found. */
export interface FoundPlace {
  readonly id: string;
  /** What Bulgarians call it today. */
  readonly name: string;
  /** What it is called in its own country, if that is not Bulgaria. */
  readonly nameThere: string | null;
  readonly kind: SettlementKind;
  readonly status: SettlementStatus;
  readonly municipality: string | null;
  /** Abroad this is a land, such as Македония or Бесарабия. */
  readonly region: string | null;
  /** Two letters, such as BG. */
  readonly country: string | null;
  /** The name by which it was found, which may be one that nobody uses any more. */
  readonly because: {
    readonly name: string;
    readonly language: NameLanguage;
    readonly kind: PlaceNameKind;
    readonly since: number | null;
    readonly until: number | null;
  };
}

type FoundRow = Omit<FoundPlace, 'because' | 'nameThere'> & {
  readonly name_there: string | null;
  readonly written: string;
  readonly language: NameLanguage;
  readonly name_kind: PlaceNameKind;
  readonly since: number | null;
  readonly until: number | null;
};

/**
 * The settlements that are or were called like that, each of them once. Those of today come before
 * those of the past, and towns before villages.
 */
export async function findPlaces(
  tx: ViewerTransaction,
  written: string,
  most: number,
): Promise<FoundPlace[]> {
  const rows = await (tx as unknown as RawSql).$queryRaw<FoundRow[]>`
    SELECT here.id, here.name, there.name AS name_there, here.kind, here.status,
      municipality.name AS municipality, region.name AS region, municipality.country,
      hit.name AS written, hit.language, hit.kind AS name_kind, hit.since, hit.until
    FROM (
      SELECT DISTINCT ON (settlement) * FROM settlement_name
      WHERE sound = ANY(${soundsOf(written)}) ORDER BY settlement, kind, language, name
    ) AS hit
      JOIN settlement AS here ON here.id = hit.settlement
      LEFT JOIN area AS municipality ON municipality.id = here.municipality
      LEFT JOIN area AS region ON region.id = municipality.part_of
      LEFT JOIN settlement_name AS there
        ON there.settlement = here.id AND there.kind = 'present' AND there.language <> 'bg'
    ORDER BY hit.kind, here.kind, here.id::integer LIMIT ${most}`;
  return rows.map(({ written, language, name_kind: kind, since, until, ...row }) => {
    const { name_there: nameThere, ...place } = row;
    return { ...place, nameThere, because: { name: written, language, kind, since, until } };
  });
}
