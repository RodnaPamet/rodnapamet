import {
  asPlaceName,
  COUNTRIES_ABROAD,
  FIRST_OF_MEMBERS,
  isOfMembers,
  OTHER_NAME_KINDS,
  PLACE_NAME_KINDS,
  toLatin,
  type CorrectedPlace,
  type CountryAbroad,
  type NameFact,
  type NameLanguage,
  type PlaceFacts,
  type PlaceName,
} from '@rodnapamet/domain';
import type { SystemTransaction, ViewerTransaction } from './database.ts';
import { Prisma, type PrismaClient } from './generated/client.ts';
import { searchRows } from './place-search.ts';

/** What Prisma cannot say in its own words. */
export type RawSql = Pick<PrismaClient, '$queryRaw' | '$executeRaw'>;

/** The number of the lock for the pages of all settlements: the import holds it alone. */
export const PAGES = 4600;

const NAME = {
  language: true,
  name: true,
  kind: true,
  since: true,
  until: true,
  source: true,
} as const;

/** What the page of a settlement tells now, as far as members can correct it. */
export interface PageOfSettlement extends CorrectedPlace {
  readonly version: number;
  readonly facts: PlaceFacts;
}

/** Why a page became another: a member knew it from somewhere, or an older version came back. */
export type ReasonOfVersion = { readonly source: string } | { readonly restored: number };

/** Undefined if there is no such settlement, or if it is a part of another one today and has no page. */
export async function pageOf(
  tx: ViewerTransaction | SystemTransaction,
  id: string,
): Promise<PageOfSettlement | undefined> {
  const settlement = await tx.settlement.findUnique({
    where: { id, mergedInto: null },
    select: {
      ...{ name: true, status: true, version: true, latitude: true, longitude: true },
      ...{ history: true, historySource: true, area: { select: { country: true } } },
      names: {
        where: { kind: { in: [...OTHER_NAME_KINDS] } },
        select: NAME,
        orderBy: [{ kind: 'asc' }, { since: 'asc' }, { language: 'asc' }, { name: 'asc' }],
        take: 100,
      },
    },
  });
  if (settlement === null) return undefined;
  const { name, status, version, latitude, longitude, history, historySource } = settlement;
  const country = settlement.area?.country ?? 'BG';
  const language = COUNTRIES_ABROAD[country as CountryAbroad] as NameLanguage | undefined;
  const isNamedByUs = language !== undefined || isOfMembers(Number(id));
  return {
    ...{ name, status, version, isNamedByUs, ...(language && { language }) },
    facts: {
      ours: isNamedByUs ? name : null,
      point: latitude === null || longitude === null ? null : { latitude, longitude },
      // The query asks for no other languages and kinds than these.
      names: settlement.names as NameFact[],
      history:
        history === null || historySource === null
          ? null
          : { text: history, source: historySource },
    },
  };
}

/**
 * Makes a page tell something else, and keeps what it told before. The first version is kept only when
 * there is a second one, because most pages will never have it. Only places that members told us of have
 * it from the beginning. The caller has locked the page.
 */
export async function rewritePage(
  tx: SystemTransaction,
  settlement: string,
  {
    from,
    to,
    reason,
    now,
  }: {
    readonly from: PageOfSettlement;
    readonly to: PlaceFacts;
    readonly reason: ReasonOfVersion;
    readonly now: Date;
  },
): Promise<number> {
  const keep = async (number: number, content: PlaceFacts, why: Partial<ReasonOfVersion>) => {
    const version = { settlement, number, content: { ...content } as object, madeAt: now, ...why };
    await tx.settlementVersion.createMany({ data: version, skipDuplicates: number === 1 });
  };
  if (from.version === 1) await keep(1, from.facts, {});

  const { ours, point, history } = to;
  await tx.settlement.update({
    where: { id: settlement },
    data: {
      ...(ours !== null && { name: ours, nameLatin: toLatin(ours) }),
      ...{ latitude: point?.latitude ?? null, longitude: point?.longitude ?? null },
      ...{ history: history?.text ?? null, historySource: history?.source ?? null },
      version: from.version + 1,
    },
  });
  const raw = tx as unknown as RawSql;
  const [place] = await raw.$queryRaw<{ obscurity: number }[]>`
    SELECT coalesce(max(obscurity), 0)::int AS obscurity FROM settlement_search
    WHERE settlement = ${settlement}`;
  const obscurities = new Map([[Number(settlement), place?.obscurity ?? 0]]);
  await writeNames(raw, await namesFor(tx, settlement, to), obscurities, settlement);

  // Read back, because a name that the state gives today is not one of the others as well.
  const page = await pageOf(tx, settlement);
  await keep(from.version + 1, page?.facts ?? to, reason);
  return from.version + 1;
}

/** Until the end of the transaction nobody else changes the page of this settlement. */
export async function lockPage(tx: SystemTransaction, settlement: string): Promise<void> {
  const raw = tx as unknown as RawSql;
  await raw.$executeRaw`SELECT pg_advisory_xact_lock_shared(${PAGES})`;
  await raw.$executeRaw`SELECT FROM settlement WHERE id = ${settlement} FOR UPDATE`;
}

/** What the pages that members have corrected tell now, by the id of the settlement. */
export async function correctedPages(
  tx: SystemTransaction,
): Promise<ReadonlyMap<number, PlaceFacts>> {
  const pages = await tx.settlement.findMany({
    where: { version: { gt: 1 } },
    select: { id: true, versions: { orderBy: { number: 'desc' }, take: 1 } },
    take: MOST_SETTLEMENTS,
  });
  return new Map(
    pages.flatMap(({ id, versions }) =>
      versions.map(({ content }) => [Number(id), content as unknown as PlaceFacts] as const),
    ),
  );
}
/** More than there are. */
const MOST_SETTLEMENTS = 100_000;

/** The settlements of our lists with what members say of them instead. */
export function correctedPlaces(
  listed: readonly { readonly id: number }[],
  corrected: ReadonlyMap<number, PlaceFacts>,
): object[] {
  return listed.map((row) => {
    const facts = corrected.get(row.id);
    if (facts === undefined) return row;
    const { ours, point } = facts;
    const { latitude, longitude } = point ?? {};
    const names = ours === null ? {} : { name: ours, name_latin: toLatin(ours) };
    return { ...row, ...names, latitude, longitude };
  });
}

/** All names of our lists, with what members say instead of some of these. */
export function correctedLists(
  listed: readonly PlaceName[],
  corrected: ReadonlyMap<number, PlaceFacts>,
): PlaceName[] {
  const names = Map.groupBy(listed, ({ settlement }) => settlement);
  return [...names].flatMap(([settlement, own]) => {
    const facts = corrected.get(settlement);
    return facts === undefined ? own : correctedNames(own, settlement, facts);
  });
}

/** The names of a settlement as our lists have them, with what members say instead of some of these. */
function correctedNames(
  listed: readonly PlaceName[],
  settlement: number,
  { ours, names }: PlaceFacts,
): PlaceName[] {
  const kept = listed.flatMap((name): PlaceName[] => {
    if (name.kind === 'spelling') return [name];
    if (name.kind !== 'present') return [];
    if (ours === null || name.language !== 'bg' || name.name === ours) return [name];
    // Whoever knows the place by the name in our list still finds it.
    return [
      { ...name, name: ours, source: 'members' },
      { ...name, kind: 'spelling' },
    ];
  });
  // The same name twice stays once: as that of the state first, and last as only another spelling.
  const lastFirst = [...kept, ...names.map((name) => asPlaceName(settlement, name))].toSorted(
    (a, b) => PLACE_NAME_KINDS.indexOf(b.kind) - PLACE_NAME_KINDS.indexOf(a.kind),
  );
  return [...new Map(lastFirst.map((name) => [`${name.language} ${name.name}`, name])).values()];
}

/**
 * The names that a page gets with a correction. What our list says about it is still in the database,
 * except for another spelling that became a name of its own: the next import of the list brings it back.
 */
async function namesFor(tx: SystemTransaction, settlement: string, to: PlaceFacts) {
  const names = await tx.settlementName.findMany({
    where: { settlement, kind: { in: ['present', 'spelling'] } },
    select: NAME,
    take: 100,
  });
  const first = await tx.settlementVersion.findUnique({
    where: { settlement_number: { settlement, number: 1 } },
  });
  const { ours } = first?.content as unknown as PlaceFacts;
  const source = isOfMembers(Number(settlement)) ? ('members' as const) : ('wikidata' as const);
  const listed = names.map((name) => {
    const isOurs = ours !== null && name.kind === 'present' && name.language === 'bg';
    const row = isOurs ? { ...name, name: ours, source } : name;
    // Our lists have no other languages. We took the names of places abroad from Wikidata.
    return asPlaceName(Number(settlement), { ...row, language: row.language as NameLanguage });
  });
  return correctedNames(listed, Number(settlement), to);
}

/**
 * Leaves exactly these names in the database, and what a search finds them by. Says how many are new.
 * With the id of a settlement it touches the names of that one alone, and without one those of all
 * settlements in our lists: places that members told us of are not in these.
 */
export async function writeNames(
  raw: RawSql,
  names: readonly PlaceName[],
  obscurities: ReadonlyMap<number, number>,
  settlement?: string,
): Promise<number> {
  const nameRows = JSON.stringify(names);
  const entryRows = JSON.stringify(searchRows(names, obscurities));
  const only =
    settlement === undefined
      ? Prisma.sql`WHERE settlement::integer < ${FIRST_OF_MEMBERS}`
      : Prisma.sql`WHERE settlement = ${settlement}`;
  await raw.$executeRaw`
    DELETE FROM settlement_name WHERE (settlement, language, name) IN (
      SELECT settlement, language, name FROM (
        SELECT settlement, language, name, kind, since, until, source FROM settlement_name
        ${only}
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
        FROM settlement_search ${only}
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
  return newNames;
}
