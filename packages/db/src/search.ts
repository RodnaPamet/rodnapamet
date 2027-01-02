import type { Calendar, ItemKind, TermAsked } from '@rodnapamet/domain';
import type { RawSql } from './corrections.ts';
import type { SystemTransaction, ViewerTransaction } from './database.ts';
import { Prisma } from './generated/client.ts';
import type { OfItem } from './shown-items.ts';

/** How much a word says about an item. "A" weighs most. */
const WEIGHTS = ['A', 'B', 'C', 'D'] as const;

/** An item as the search finds it. Everybody can read on its page whatever stands here. */
export interface EntryToKeep {
  readonly item: string;
  /** What one can choose: see facetsOf() in packages/domain. */
  readonly facets: readonly string[];
  readonly words: {
    readonly title: readonly string[];
    readonly people: readonly string[];
    readonly about: readonly string[];
    readonly texts: readonly string[];
  };
}

/** PostgreSQL takes a list of words up to one megabyte, and an entry need not be larger than a book says in its texts. */
const MOST_BYTES = 800_000;
/** The place of a word, and how PostgreSQL finds it. */
const BYTES_BESIDE = 16;
/** The largest number of a place that PostgreSQL knows. */
const LAST_PLACE = 16_383;

const quoted = (term: string): string =>
  `'${term.replaceAll('\\', String.raw`\\`).replaceAll("'", "''")}'`;

/** The words with their weights, as PostgreSQL writes them. */
function vectorOf({ title, people, about, texts }: EntryToKeep['words']): string {
  const parts: string[] = [];
  let bytes = 0;
  for (const [at, terms] of [title, people, about, texts].entries()) {
    for (const term of terms) {
      bytes += Buffer.byteLength(term) + BYTES_BESIDE;
      if (bytes > MOST_BYTES) return parts.join(' ');
      const place = Math.min(parts.length + 1, LAST_PLACE);
      parts.push(`${quoted(term)}:${place}${WEIGHTS[at] ?? 'D'}`);
    }
  }
  return parts.join(' ');
}

/** Writes an item anew into the search, if it is published at this moment. */
export async function keepEntry(
  tx: SystemTransaction,
  { item, facets, words }: EntryToKeep,
  now: Date,
): Promise<void> {
  await (tx as unknown as RawSql).$executeRaw`
    INSERT INTO archive_entry (item_id, published_at, facets, words, asked_at)
    SELECT id, published_at, ${[...facets]}::text[], ${vectorOf(words)}::tsvector, ${now}::timestamptz
    FROM archive_item WHERE id = ${item}::uuid AND state = 'published'
    ON CONFLICT (item_id) DO UPDATE
    SET published_at = EXCLUDED.published_at, facets = EXCLUDED.facets, words = EXCLUDED.words,
      asked_at = EXCLUDED.asked_at`;
}

/** No item has more pages than this. */
const MOST_TEXTS = 10_000;

/** The texts of some published items that a person stands for, one for each page and up to so many of each item. */
export async function textsToFind(
  tx: ViewerTransaction,
  items: readonly string[],
  most = MOST_TEXTS,
): Promise<OfItem<{ readonly body: string }>[]> {
  if (items.length === 0) return [];
  return (tx as unknown as RawSql).$queryRaw<OfItem<{ readonly body: string }>[]>`
    SELECT asked.item, text.body
    FROM unnest(${[...items]}::uuid[]) AS asked (item) CROSS JOIN LATERAL (
      SELECT body, page FROM texts_to_find(asked.item) WITH ORDINALITY AS found (body, page) LIMIT ${most}
    ) AS text ORDER BY asked.item, text.page LIMIT ${items.length * most}`;
}

/** Takes an item out of the search. */
export async function forgetEntry(tx: SystemTransaction, item: string): Promise<void> {
  await tx.archiveEntry.deleteMany({ where: { itemId: item } });
}

/** Asks the worker to write each published item anew, as after a change of what the search knows. */
export const askForEntries = (tx: SystemTransaction): Promise<number> =>
  (tx as unknown as RawSql).$executeRaw`
    INSERT INTO outbox (id, aggregate_type, aggregate_id, name, data)
    SELECT gen_random_uuid(), 'archive_item', id, 'archive_item.to_index', '{}'
    FROM archive_item WHERE state = 'published'`;

/** Asks for those that were last written before some moment. Answers how many these are. */
export const askForOldEntries = (
  tx: SystemTransaction,
  { before, now, most }: { readonly before: Date; readonly now: Date; readonly most: number },
): Promise<number> =>
  (tx as unknown as RawSql).$executeRaw`
    WITH old AS (
      SELECT item_id FROM archive_entry WHERE asked_at < ${before}::timestamptz
      ORDER BY asked_at LIMIT ${most} FOR UPDATE SKIP LOCKED
    ), asked AS (
      UPDATE archive_entry SET asked_at = ${now}::timestamptz FROM old
      WHERE archive_entry.item_id = old.item_id RETURNING archive_entry.item_id
    )
    INSERT INTO outbox (id, aggregate_type, aggregate_id, name, data)
    SELECT gen_random_uuid(), 'archive_item', item_id, 'archive_item.to_index', '{}' FROM asked`;

/** Where an item is from, for whoever looks for it. */
export interface Surroundings {
  /** The settlements themselves, and those to which they belong now. */
  readonly settlements: readonly string[];
  /** Their municipalities, regions and lands. */
  readonly areas: readonly string[];
  /** All their names, also former ones. */
  readonly names: readonly string[];
}

/** No item has more places, and none of them more names. */
const MOST_AROUND = 2_000;

export async function surroundingsOf(
  tx: ViewerTransaction,
  settlements: readonly string[],
): Promise<Surroundings> {
  const rows = await (tx as unknown as RawSql).$queryRaw<
    { what: 'area' | 'name' | 'settlement'; value: string }[]
  >`
    WITH RECURSIVE place AS (
      SELECT id, merged_into, municipality, name, name_latin FROM settlement WHERE id = ANY (${[...settlements]})
      UNION
      SELECT next.id, next.merged_into, next.municipality, next.name, next.name_latin
      FROM settlement AS next JOIN place ON next.id = place.merged_into
    ), around AS (
      SELECT DISTINCT area.id, area.name, area.name_latin
      FROM place JOIN area AS inmost ON inmost.id = place.municipality
      JOIN area ON area.id IN (inmost.id, inmost.part_of)
    )
    SELECT 'settlement' AS what, id AS value FROM place
    UNION SELECT 'area', id FROM around
    UNION SELECT 'name', unnest(ARRAY[name, name_latin]) FROM place
    UNION SELECT 'name', unnest(ARRAY[name, name_latin]) FROM around
    UNION SELECT 'name', its.name FROM settlement_name AS its JOIN place ON place.id = its.settlement
    ORDER BY what, value LIMIT ${MOST_AROUND}`;
  const these = (which: string) =>
    rows.filter(({ what }) => what === which).map(({ value }) => value);
  return { settlements: these('settlement'), areas: these('area'), names: these('name') };
}

/** What somebody looks for. Without anything it is the whole archive. */
export interface EntriesAsked {
  readonly words: readonly TermAsked[];
  /** A family name: only among the people of an item. */
  readonly family: readonly TermAsked[];
  /** An item needs all of them. */
  readonly all: readonly string[];
  /** An item needs one of them, if there are any: the decades of a period. */
  readonly some: readonly string[];
  /** From 1. */
  readonly page: number;
}

/** How many items a page of results has. */
export const ENTRIES_ON_PAGE = 20;
/** Nobody reads further. Who does not find it in the first thousand writes one more word. */
export const MOST_ENTRIES = 1_000;
/** So many of the items with the words are compared with each other. */
const MOST_COMPARED = 2_000;

export interface EntriesFound {
  readonly items: readonly string[];
  /** How many there are, and never more than MOST_ENTRIES. */
  readonly count: number;
  /** Whether there are more than that. */
  readonly isMore: boolean;
}

const askedFor = ({ terms, isBegun }: TermAsked, weight: string): string => {
  const marks = `${isBegun ? '*' : ''}${weight}`;
  return `(${terms.map((term) => `${quoted(term)}${marks === '' ? '' : `:${marks}`}`).join(' | ')})`;
};

/** In the language of PostgreSQL. Nothing, if somebody looks for no word. */
function queryOf({ words, family }: EntriesAsked): string | undefined {
  const parts = [
    ...words.map((word) => askedFor(word, '')),
    ...family.map((word) => askedFor(word, 'B')),
  ];
  return parts.length === 0 ? undefined : parts.join(' & ');
}

/**
 * The best items first if somebody looks for words, and otherwise the newest. Whoever shows them has to read each again:
 * see foundToShow().
 */
export async function findEntries(
  tx: ViewerTransaction,
  asked: EntriesAsked,
): Promise<EntriesFound> {
  const query = queryOf(asked);
  const sql = tx as unknown as RawSql;
  const chosen = Prisma.join(
    [
      Prisma.sql`true`,
      ...(asked.all.length > 0 ? [Prisma.sql`facets @> ${[...asked.all]}::text[]`] : []),
      ...(asked.some.length > 0 ? [Prisma.sql`facets && ${[...asked.some]}::text[]`] : []),
      ...(query === undefined ? [] : [Prisma.sql`words @@ ${query}::tsquery`]),
    ],
    ' AND ',
  );
  const [{ count } = { count: 0 }] = await sql.$queryRaw<{ count: number }[]>`
    SELECT count(*)::integer AS count
    FROM (SELECT FROM archive_entry WHERE ${chosen} LIMIT ${MOST_ENTRIES + 1}) AS found LIMIT 1`;
  const counted = { count: Math.min(count, MOST_ENTRIES), isMore: count > MOST_ENTRIES };
  const skipped = (asked.page - 1) * ENTRIES_ON_PAGE;
  if (skipped >= counted.count) return { items: [], ...counted };
  const rows =
    query === undefined
      ? await sql.$queryRaw<{ item: string }[]>`
          SELECT item_id AS item FROM archive_entry WHERE ${chosen}
          ORDER BY published_at DESC, item_id DESC LIMIT ${ENTRIES_ON_PAGE} OFFSET ${skipped}`
      : await sql.$queryRaw<{ item: string }[]>`
          WITH found AS MATERIALIZED (
            SELECT item_id, published_at, words FROM archive_entry WHERE ${chosen} LIMIT ${MOST_COMPARED}
          )
          SELECT item_id AS item FROM found
          ORDER BY ts_rank(words, ${query}::tsquery) DESC, published_at DESC, item_id DESC
          LIMIT ${ENTRIES_ON_PAGE} OFFSET ${skipped}`;
  return { items: rows.map(({ item }) => item), ...counted };
}

/** How many entries have a facet, and whether there are more than we count. */
export interface EntriesCounted {
  readonly count: number;
  readonly isMore: boolean;
}

/** How many entries each of these facets has. Those that have none are missing. */
export async function countEntries(
  tx: ViewerTransaction,
  facets: readonly string[],
): Promise<ReadonlyMap<string, EntriesCounted>> {
  const rows = await (tx as unknown as RawSql).$queryRaw<{ facet: string; count: number }[]>`
    SELECT facet, (
      SELECT count(*)::integer
      FROM (SELECT FROM archive_entry WHERE facets @> ARRAY[facet] LIMIT ${MOST_ENTRIES + 1}) AS found
    ) AS count
    FROM unnest(${[...facets]}::text[]) AS facet LIMIT ${facets.length}`;
  return new Map(
    rows
      .filter(({ count }) => count > 0)
      .map(({ facet, count }) => [
        facet,
        { count: Math.min(count, MOST_ENTRIES), isMore: count > MOST_ENTRIES },
      ]),
  );
}

/** What an item has of its time: see facetsOf() in packages/domain. */
export interface EntryInTime {
  readonly item: string;
  /** The facet of the decade in which it stands. Nothing, if nobody knows its time well enough. */
  readonly decade: string | null;
  /** How many items stand in this decade. */
  readonly ofDecade: number;
  /** How many there are of all times. */
  readonly ofAll: number;
}

/** An archive has nothing from more decades than this: see DECADES_ASKED in packages/domain. */
const MOST_TIMES = 61;

/** "About 1938" can be from two decades, and "about the 1930s" from three. */
const MOST_NEAR = 3;

/**
 * The newest few of each decade, the oldest decade first. An item that can be from two stands in the
 * first, and one that can be from three in the middle one. What can be from more has no decade: an
 * item from the 19th century does not belong to the years after 1800 more than to others.
 */
export const entriesInTime = (
  tx: ViewerTransaction,
  { facets, most }: { readonly facets: readonly string[]; readonly most: number },
): Promise<EntryInTime[]> =>
  (tx as unknown as RawSql).$queryRaw<EntryInTime[]>`
    WITH chosen AS (
      SELECT item_id, published_at, (
        SELECT CASE WHEN count(*) <= ${MOST_NEAR} THEN percentile_disc(0.5) WITHIN GROUP (ORDER BY facet) END
        FROM unnest(facets) AS facet WHERE facet LIKE 'decade:%'
      ) AS decade
      FROM archive_entry WHERE facets @> ${[...facets]}::text[]
    ), lined AS (
      SELECT item_id, decade,
        row_number() OVER (PARTITION BY decade ORDER BY published_at DESC, item_id DESC) AS position,
        count(*) OVER (PARTITION BY decade)::integer AS of_decade,
        count(*) OVER ()::integer AS of_all
      FROM chosen
    )
    SELECT item_id AS item, decade, of_decade AS "ofDecade", of_all AS "ofAll"
    FROM lined WHERE position <= ${most} ORDER BY decade NULLS LAST, position LIMIT ${most * MOST_TIMES}`;

/** One recording, another one each time. Nothing, if there is none. */
export async function anyEntry(tx: ViewerTransaction, facet: string): Promise<string | undefined> {
  const [row] = await (tx as unknown as RawSql).$queryRaw<{ item: string }[]>`
    SELECT item_id AS item FROM archive_entry WHERE facets @> ${[facet]}::text[]
    ORDER BY random() LIMIT 1`;
  return row?.item;
}

/** An item in the list of results. */
export interface FoundItem {
  readonly id: string;
  readonly kind: ItemKind;
  readonly title: string;
  readonly description: string | null;
  readonly dated: string | null;
  readonly edtf: string | null;
  readonly calendar: Calendar | null;
  readonly settlements: readonly string[];
  /** The measures of its first picture. */
  readonly width: number | null;
  readonly height: number | null;
  /** How long the whole recording is. */
  readonly seconds: number | null;
}

/** Those of these items that are published at this moment, in the same order. */
export async function foundToShow(
  tx: ViewerTransaction,
  items: readonly string[],
): Promise<FoundItem[]> {
  if (items.length === 0) return [];
  const rows = await (tx as unknown as RawSql).$queryRaw<FoundItem[]>`
    SELECT id, kind, title, description, dated, date_edtf AS edtf, calendar, settlements, width, height, seconds
    FROM found_to_show(${[...items]}::uuid[]) LIMIT ${items.length}`;
  const byId = new Map(rows.map((row) => [row.id, row]));
  return items.flatMap((id) => byId.get(id) ?? []);
}
