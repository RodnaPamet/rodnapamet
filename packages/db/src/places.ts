import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { faultsOf, regionOf, type Catalogue } from '@rodnapamet/domain';
import type { Database } from './database.ts';
import type { PrismaClient } from './generated/client.ts';

/** How many rows were new or have changed. */
export interface Brought {
  readonly areas: number;
  readonly settlements: number;
}

/** The list that comes with this version of the site. docs/places.md tells how to make a new one. */
export async function readPlaces(): Promise<Catalogue> {
  const file = path.join(import.meta.dirname, '../data/places.json');
  return JSON.parse(await readFile(file, 'utf8')) as Catalogue;
}

/**
 * Brings the regions, municipalities and settlements of the list into the database, and changes only
 * what differs. It never deletes: a list that has lost a settlement, or that gave its id to another,
 * is refused as a whole.
 */
export async function bringPlaces(
  { withSystem }: Pick<Database, 'withSystem'>,
  catalogue: Catalogue,
): Promise<Brought> {
  const faults = faultsOf(catalogue);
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

  return await withSystem('bring the list of places', async (tx) => {
    // Prisma knows no "only if something differs", and one statement for each place takes a minute.
    const raw = tx as unknown as Pick<PrismaClient, '$queryRaw' | '$executeRaw'>;
    const areaRows = JSON.stringify([...regions, ...municipalities]);
    const settlementRows = JSON.stringify(settlements);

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
    return { areas, settlements: places };
  });
}
