import { readFile } from 'node:fs/promises';
import path from 'node:path';
import {
  faultsOf,
  faultsOfNames,
  regionOf,
  soundOf,
  soundsOf,
  type Catalogue,
  type NameLanguage,
  type PlaceName,
  type PlaceNameKind,
  type SettlementKind,
  type SettlementStatus,
} from '@rodnapamet/domain';
import type { Database, ViewerTransaction } from './database.ts';
import type { PrismaClient } from './generated/client.ts';

type RawSql = Pick<PrismaClient, '$queryRaw' | '$executeRaw'>;

/** How many rows were new or have changed. */
export interface Brought {
  readonly areas: number;
  readonly settlements: number;
  readonly names: number;
}

/** The list that comes with this version of the site. docs/places.md tells how to make a new one. */
export async function readPlaces(): Promise<Catalogue> {
  return (await readData('places.json')) as Catalogue;
}

/** The names that these places had, or have among neighbours. */
export async function readPlaceNames(): Promise<readonly PlaceName[]> {
  return ((await readData('place-names.json')) as { names: PlaceName[] }).names;
}

async function readData(file: string): Promise<unknown> {
  return JSON.parse(await readFile(path.join(import.meta.dirname, '../data', file), 'utf8'));
}

/**
 * Brings the regions, municipalities and settlements of the list into the database with all their
 * names, and changes only what differs. A name can go, but never a settlement: a list that has lost
 * one, or that gave its id to another, is refused as a whole.
 */
export async function bringPlaces(
  { withSystem }: Pick<Database, 'withSystem'>,
  catalogue: Catalogue,
  names: readonly PlaceName[],
): Promise<Brought> {
  const faults = [...faultsOf(catalogue), ...faultsOfNames(names, catalogue)];
  if (faults.length > 0) throw new Error(`The list of places has faults:\n${faults.join('\n')}`);

  const regions = catalogue.regions.map(({ code, name, nameLatin, slug }) => {
    return { id: code, kind: 'region', name, name_latin: nameLatin, slug };
  });
  const municipalities = catalogue.municipalities.map(({ code, name, nameLatin }) => {
    return { id: code, kind: 'municipality', name, name_latin: nameLatin, part_of: regionOf(code) };
  });
  const settlements = catalogue.settlements.map(({ nameLatin, mergedInto, ...settlement }) => {
    return { ...settlement, name_latin: nameLatin, merged_into: mergedInto };
  });

  const present = catalogue.settlements.map(({ id, name }) => {
    return { settlement: id, language: 'bg', name, kind: 'present', source: 'register' } as const;
  });
  const allNames = [...present, ...names].map((name) => {
    return { ...name, sound: soundOf(name.name, name.language) };
  });

  return await withSystem('bring the list of places', async (tx) => {
    // Prisma knows no "only if something differs", and one statement for each place takes a minute.
    const raw = tx as unknown as RawSql;
    const areaRows = JSON.stringify([...regions, ...municipalities]);
    const settlementRows = JSON.stringify(settlements);
    const nameRows = JSON.stringify(allNames);

    const lost = await raw.$queryRaw<{ id: string; name: string }[]>`
      SELECT id, name FROM settlement AS here
      WHERE ekatte IS NOT NULL AND NOT EXISTS (
        SELECT FROM jsonb_to_recordset(${settlementRows}::jsonb) AS list(id text, ekatte text)
        WHERE list.id = here.id AND list.ekatte = here.ekatte
      )
      ORDER BY id::integer LIMIT 20`;
    if (lost.length > 0) {
      const names = lost.map(({ id, name }) => `${id} ${name}`).join(', ');
      throw new Error(`The list has lost these settlements or changed their id: ${names}`);
    }

    const areas = await raw.$executeRaw`
      INSERT INTO area AS here (id, kind, name, name_latin, slug, part_of)
      SELECT * FROM jsonb_to_recordset(${areaRows}::jsonb)
        AS list(id text, kind area_kind, name text, name_latin text, slug text, part_of text)
      ON CONFLICT (id) DO UPDATE
      SET (kind, name, name_latin, slug, part_of) =
        (excluded.kind, excluded.name, excluded.name_latin, excluded.slug, excluded.part_of)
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
  /** What it is called today. */
  readonly name: string;
  readonly kind: SettlementKind;
  readonly status: SettlementStatus;
  readonly municipality: string | null;
  readonly region: string | null;
  /** The name by which it was found, which may be one that nobody uses any more. */
  readonly because: {
    readonly name: string;
    readonly language: NameLanguage;
    readonly kind: PlaceNameKind;
    readonly since: number | null;
    readonly until: number | null;
  };
}

type FoundRow = Omit<FoundPlace, 'because'> & {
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
    SELECT here.id, here.name, here.kind, here.status, municipality.name AS municipality,
      region.name AS region, hit.name AS written, hit.language, hit.kind AS name_kind, hit.since,
      hit.until
    FROM (
      SELECT DISTINCT ON (settlement) * FROM settlement_name
      WHERE sound = ANY(${soundsOf(written)}) ORDER BY settlement, kind, language, name
    ) AS hit
      JOIN settlement AS here ON here.id = hit.settlement
      LEFT JOIN area AS municipality ON municipality.id = here.municipality
      LEFT JOIN area AS region ON region.id = municipality.part_of
    ORDER BY hit.kind, here.kind, here.id::integer LIMIT ${most}`;
  return rows.map(({ written: name, language, name_kind: kind, since, until, ...place }) => {
    return { ...place, because: { name, language, kind, since, until } };
  });
}
