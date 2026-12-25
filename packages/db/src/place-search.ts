import {
  bonesOf,
  COUNTRY_NAMES,
  FEWEST_BONES,
  PLACE_NAME_KINDS,
  rank,
  readQuestion,
  searchEntries,
  withoutOne,
  type Candidate,
  type CountryAbroad,
  type PlaceName,
  type PlaceNameKind,
  type SettlementKind,
  type SettlementStatus,
} from '@rodnapamet/domain';
import type { ViewerTransaction } from './database.ts';
import { Prisma, type PrismaClient } from './generated/client.ts';

/** One place that somebody may have meant. */
export interface FoundPlace {
  readonly id: string;
  /** What Bulgarians call it today. */
  readonly name: string;
  readonly nameLatin: string;
  readonly kind: SettlementKind;
  readonly status: SettlementStatus;
  readonly municipality: AreaOfPlace | null;
  /** Abroad this is a land, such as Македония or Бесарабия. */
  readonly region: AreaOfPlace | null;
  readonly country: 'BG' | CountryAbroad | null;
  /** The name by which it was found, which may be one that nobody uses any more. */
  readonly because: { readonly name: string; readonly kind: PlaceNameKind };
}

export interface AreaOfPlace {
  readonly name: string;
  readonly nameLatin: string;
}

export interface Found {
  /** The most likely first, each place once. */
  readonly places: readonly FoundPlace[];
  /** There are others, which more letters would bring. */
  readonly hasMore: boolean;
}

/**
 * How many names the database gives for each kind of likeness. A beginning of two letters fits more
 * than that, and then the best known of them are enough.
 */
const MOST_NAMES = 300;

interface Row {
  readonly sound: string;
  readonly before: string;
  readonly bones: string;
  readonly obscurity: number;
  readonly written: string;
  readonly written_kind: PlaceNameKind;
  /** The name is of a place that has become part of this one. */
  readonly is_part: boolean;
  readonly id: string;
  readonly name: string;
  readonly name_latin: string;
  readonly kind: SettlementKind;
  readonly status: SettlementStatus;
  readonly municipality: string | null;
  readonly municipality_latin: string | null;
  readonly region: string | null;
  readonly region_latin: string | null;
  readonly country: 'BG' | CountryAbroad | null;
}

/**
 * The places that somebody may mean who typed this. The database finds every name that sounds like
 * it, begins like it or differs by a mistake, and `rank` puts them in order.
 */
export async function findPlaces(
  tx: ViewerTransaction,
  typed: string,
  most: number,
): Promise<Found> {
  const question = readQuestion(typed);
  const sounds = [...new Set(question.readings.flatMap((reading) => reading.sounds))];
  if (sounds.length === 0) return { places: [], hasMore: false };
  const rows = await (tx as unknown as Pick<PrismaClient, '$queryRaw'>).$queryRaw<Row[]>(
    namesLike(sounds),
  );
  const found = rank(question, rows.map(candidateOf));
  return {
    places: found.slice(0, most).map(({ row }) => placeOf(row)),
    hasMore: found.length > most,
  };
}

/** Every name that may be the one with one of these sounds, with the place that has it. */
export function namesLike(sounds: readonly string[]): Prisma.Sql {
  const bones = sounds.map(bonesOf).filter((sound) => sound.length >= FEWEST_BONES);
  // "{" follows "z", so all that begins with a sound lies between that and the sound with "{".
  return Prisma.sql`
    WITH hit AS (
      (SELECT settlement, language, name, sound, before, bones, obscurity FROM settlement_search
        WHERE nearly && ${sounds.flatMap(withoutOne)}
        ORDER BY sound = ANY(${sounds}) DESC, obscurity LIMIT ${MOST_NAMES})
      UNION
      (SELECT begun.* FROM unnest(${sounds}::text[]) AS typed(sound), LATERAL (
        SELECT settlement, language, name, sound, before, bones, obscurity FROM settlement_search
        WHERE sound >= typed.sound AND sound < typed.sound || '{'
        ORDER BY obscurity, length(sound) LIMIT ${MOST_NAMES}
      ) AS begun)
      UNION
      (SELECT begun.* FROM unnest(${bones}::text[]) AS typed(bones), LATERAL (
        SELECT settlement, language, name, sound, before, bones, obscurity FROM settlement_search
        WHERE bones >= typed.bones AND bones < typed.bones || '{'
        ORDER BY obscurity, length(bones) LIMIT ${MOST_NAMES}
      ) AS begun)
    )
    SELECT hit.sound, hit.before, hit.bones, hit.obscurity, hit.name AS written,
      why.kind AS written_kind, named.merged_into IS NOT NULL AS is_part, here.id, here.name,
      here.name_latin, here.kind, here.status,
      municipality.name AS municipality, municipality.name_latin AS municipality_latin,
      region.name AS region, region.name_latin AS region_latin, municipality.country
    FROM hit
      JOIN settlement_name AS why USING (settlement, language, name)
      JOIN settlement AS named ON named.id = hit.settlement
      JOIN settlement AS here ON here.id = coalesce(named.merged_into, named.id)
      LEFT JOIN area AS municipality ON municipality.id = here.municipality
      LEFT JOIN area AS region ON region.id = municipality.part_of
    ORDER BY here.id::integer`;
}

function candidateOf(row: Row): Candidate & { readonly row: Row } {
  return {
    settlement: row.id,
    sound: row.sound,
    before: row.before,
    bones: row.bones,
    nameKind: kindOfName(row),
    isTown: row.kind === 'town',
    obscurity: row.obscurity,
    areas: [
      row.municipality,
      row.region,
      ...(row.country === null ? [] : COUNTRY_NAMES[row.country]),
    ].filter((name) => name !== null),
    row,
  };
}

/** Nobody calls the whole by the present name of its part. */
function kindOfName({ written_kind: kind, is_part: isPart }: Row): PlaceNameKind {
  return isPart && kind === 'present' ? 'former' : kind;
}

function placeOf(row: Row): FoundPlace {
  return {
    id: row.id,
    name: row.name,
    nameLatin: row.name_latin,
    kind: row.kind,
    status: row.status,
    municipality: areaOf(row.municipality, row.municipality_latin),
    region: areaOf(row.region, row.region_latin),
    country: row.country,
    because: { name: row.written, kind: kindOfName(row) },
  };
}

function areaOf(name: string | null, nameLatin: string | null): AreaOfPlace | null {
  return name === null || nameLatin === null ? null : { name, nameLatin };
}

/**
 * The rows by which a search finds the places. Of names of one place that sound alike, the one
 * that says most stands for all.
 */
export function searchRows(
  names: readonly PlaceName[],
  obscurities: ReadonlyMap<number, number>,
): readonly object[] {
  const rows = new Map<string, object>();
  const inOrder = names.toSorted(
    (a, b) =>
      PLACE_NAME_KINDS.indexOf(a.kind) - PLACE_NAME_KINDS.indexOf(b.kind) ||
      Number(a.language !== 'bg') - Number(b.language !== 'bg'),
  );
  for (const { settlement, language, name } of inOrder) {
    for (const entry of searchEntries(name, language)) {
      const key = [settlement, entry.sound, entry.before].join(' ');
      if (rows.has(key)) continue;
      rows.set(key, {
        ...{ settlement, language, name, ...entry },
        obscurity: obscurities.get(settlement),
      });
    }
  }
  return [...rows.values()];
}
