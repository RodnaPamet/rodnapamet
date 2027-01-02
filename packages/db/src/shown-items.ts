import type { Calendar, Declared, ItemKind, MentionRole, Rights } from '@rodnapamet/domain';
import type { RawSql } from './corrections.ts';
import type { SystemTransaction, ViewerTransaction } from './database.ts';

/** What is kept of an item that everybody can see. The people in it are apart: see mentionsToJudge(). */
export interface PublishedItem {
  readonly kind: ItemKind;
  readonly title: string;
  readonly description: string | null;
  readonly dated: string | null;
  readonly edtf: string | null;
  readonly calendar: Calendar | null;
  /** Which institution has the original. That a family has it stays unsaid. */
  readonly institution: string | null;
  readonly source: string | null;
  readonly rights: Rights;
  readonly language: string | null;
  readonly settlements: readonly string[];
}

/** Nothing if it is not published at this moment, whatever the reason. */
export async function itemToShow(
  tx: ViewerTransaction,
  id: string,
): Promise<PublishedItem | undefined> {
  const [row] = await (tx as unknown as RawSql).$queryRaw<PublishedItem[]>`
    SELECT kind, title, description, dated, date_edtf AS edtf, calendar, institution, source, rights, language,
      settlements
    FROM item_to_show(${id}::uuid) LIMIT 1`;
  return row;
}

/** Whether the programs of other libraries may show it too: not if there are living people on it. */
export async function isForLibraries(tx: ViewerTransaction, item: string): Promise<boolean> {
  const [row] = await (tx as unknown as RawSql).$queryRaw<{ isFor: boolean }[]>`
    SELECT is_for_libraries(${item}::uuid) AS "isFor" LIMIT 1`;
  return row?.isFor === true;
}

/** A row that belongs to one of the items that were asked for. */
export type OfItem<Row> = Row & { readonly item: string };

/** Somebody in a published item, as the database has them. */
export interface MentionToJudge {
  readonly id: string;
  readonly role: MentionRole;
  readonly name: string;
  readonly declared: Declared;
  readonly declaredBy: string;
  readonly confirmedBy: string | null;
  readonly bornIn: number | null;
  readonly diedIn: number | null;
  readonly x: number | null;
  readonly y: number | null;
  readonly second: number | null;
}

/**
 * Everybody who is mentioned in some published items, up to so many of each. They may be alive, so nothing of them goes
 * any further than to redactMentions().
 */
export async function mentionsToJudge(
  tx: ViewerTransaction,
  items: readonly string[],
  most: number,
): Promise<readonly OfItem<MentionToJudge>[]> {
  if (items.length === 0) return [];
  return (tx as unknown as RawSql).$queryRaw<OfItem<MentionToJudge>[]>`
    SELECT asked.item, who.*
    FROM unnest(${[...items]}::uuid[]) AS asked (item) CROSS JOIN LATERAL (
      SELECT id, role, name, declared, declared_by AS "declaredBy", confirmed_by AS "confirmedBy",
        born_in AS "bornIn", died_in AS "diedIn", x, y, second
      FROM mentions_to_judge(asked.item) ORDER BY id LIMIT ${most}
    ) AS who ORDER BY asked.item, who.id LIMIT ${items.length * most}`;
}

/** A picture of a published item, or a whole book. */
export interface PublishedFile {
  readonly file: string;
  /** The number of its first page in the whole item. */
  readonly first: number;
  /** How many pages a book has. Then the measures are those of the first one. */
  readonly pages: number | null;
  readonly width: number;
  readonly height: number;
  /** Whether a program still reads what is written on it. Nothing if nobody has asked for that. */
  readonly reading: 'asked' | 'done' | null;
}

/** The pictures of a published item, one after another. */
export const picturesToShow = (
  tx: ViewerTransaction | SystemTransaction,
  item: string,
  most: number,
): Promise<readonly PublishedFile[]> =>
  (tx as unknown as RawSql).$queryRaw<PublishedFile[]>`
    SELECT file, first, pages, width, height, reading
    FROM pictures_to_show(${item}::uuid) ORDER BY first LIMIT ${most}`;

/** The one that has this page of the whole item. Nothing if it has not so many. */
export async function pictureWithPage(
  tx: ViewerTransaction | SystemTransaction,
  item: string,
  page: number,
): Promise<PublishedFile | undefined> {
  const [row] = await (tx as unknown as RawSql).$queryRaw<PublishedFile[]>`
    SELECT file, first, pages, width, height, reading
    FROM pictures_to_show(${item}::uuid)
    WHERE ${page}::integer BETWEEN first AND first + coalesce(pages, 1) - 1 LIMIT 1`;
  return row;
}

/** A file of a published item that has a text, or can have one. */
export interface FileToRead {
  readonly file: string;
  /** Which one of the item it is, from 1. */
  readonly part: number;
  /** The number of its first page in the whole item. */
  readonly first: number;
  /** A picture is one page, and a recording has one for each ten minutes: see pagesOfSound(). */
  readonly pages: number;
  /** Of the picture, or of the first page of a book. Nothing of a recording. */
  readonly width: number | null;
  readonly height: number | null;
  /** How long a recording is. */
  readonly seconds: number | null;
  /**
   * Whether a program still reads what is written on it, or has done so. A recording is "done" if a program has written
   * down its words. Nothing if nobody has asked for that.
   */
  readonly reading: 'asked' | 'done' | null;
}

/** The files of a published item in which there is something to read, one after another. */
export const filesToRead = (
  tx: ViewerTransaction | SystemTransaction,
  item: string,
  most: number,
): Promise<readonly FileToRead[]> =>
  (tx as unknown as RawSql).$queryRaw<FileToRead[]>`
    SELECT file, part, first, pages, width, height, seconds, reading
    FROM files_to_read(${item}::uuid) ORDER BY first LIMIT ${most}`;

/** The one that has this page of the whole item. Nothing if it has not so many. */
export async function fileWithPage(
  tx: ViewerTransaction | SystemTransaction,
  item: string,
  page: number,
): Promise<FileToRead | undefined> {
  const [row] = await (tx as unknown as RawSql).$queryRaw<FileToRead[]>`
    SELECT file, part, first, pages, width, height, seconds, reading
    FROM files_to_read(${item}::uuid)
    WHERE ${page}::integer BETWEEN first AND first + pages - 1 LIMIT 1`;
  return row;
}

/** How many pages a published item has: all its files together. */
export async function countPages(
  tx: ViewerTransaction | SystemTransaction,
  item: string,
): Promise<number> {
  const [row] = await (tx as unknown as RawSql).$queryRaw<{ pages: number }[]>`
    SELECT coalesce(sum(pages), 0)::integer AS pages FROM files_to_read(${item}::uuid) LIMIT 1`;
  return row?.pages ?? 0;
}

/** Whether there is anything to read on any page of it. */
export async function isWrittenDown(tx: ViewerTransaction, item: string): Promise<boolean> {
  const [row] = await (tx as unknown as RawSql).$queryRaw<{ is: boolean }[]>`
    SELECT is_written_down(${item}::uuid) AS "is" LIMIT 1`;
  return row?.is === true;
}

/** A page of a published item, counted through the whole item, and how large it is as it was sent. */
export interface PublishedPage {
  readonly number: number;
  readonly width: number;
  readonly height: number;
}

/** Every page of an item that is for other libraries, and none of the others. */
export const pagesToShow = (
  tx: ViewerTransaction | SystemTransaction,
  item: string,
  most: number,
): Promise<PublishedPage[]> =>
  (tx as unknown as RawSql).$queryRaw<PublishedPage[]>`
    SELECT number, width, height FROM pages_to_show(${item}::uuid) ORDER BY number LIMIT ${most}`;

/** The text of a page as it is now. */
export interface PublishedText {
  readonly body: string;
  /** Whether somebody has compared all of it with the picture or the sound. Before that it may be full of mistakes. */
  readonly isChecked: boolean;
}

/** What is written on a page of a file. Nothing if it has no text yet, or if nobody may see it. */
export async function textToShow(
  tx: ViewerTransaction,
  file: string,
  page: number,
): Promise<PublishedText | undefined> {
  const [row] = await (tx as unknown as RawSql).$queryRaw<PublishedText[]>`
    SELECT body, text_is_checked(${file}::uuid, ${page}::integer) AS "isChecked"
    FROM text_to_show(${file}::uuid, ${page}::integer) AS shown(body) WHERE body IS NOT NULL LIMIT 1`;
  return row;
}

/** A page of a published item on which the words stand that somebody looks for. */
export interface FoundPage {
  /** Which of the whole item it is. */
  readonly number: number;
  readonly body: string;
}

/**
 * The pages behind the given one on which all of these words stand, and how many there are in the whole item. Each word
 * comes with the ways in which it can stand there. No words at all stand on every page.
 */
export async function pagesWithWords(
  tx: ViewerTransaction,
  {
    item,
    words,
    after,
    most,
  }: {
    readonly item: string;
    readonly words: readonly (readonly string[])[];
    readonly after: number;
    readonly most: number;
  },
): Promise<{ readonly count: number; readonly pages: readonly FoundPage[] }> {
  const rows = await (tx as unknown as RawSql).$queryRaw<
    { count: number; number: number | null; body: string | null }[]
  >`
    WITH found AS MATERIALIZED (
      SELECT number, file, page FROM pages_with_words(${item}::uuid, ${JSON.stringify(words)}::jsonb)
    ), shown AS (
      SELECT number, text_to_show(file, page) AS body FROM found
      WHERE number > ${after}::integer ORDER BY number LIMIT ${most}
    )
    SELECT (SELECT count(*) FROM found)::integer AS count, number, body
    FROM (VALUES (1)) AS always(one) LEFT JOIN shown ON true ORDER BY number LIMIT ${most}`;
  return {
    count: rows[0]?.count ?? 0,
    pages: rows.flatMap(({ number, body }) =>
      number === null || body === null ? [] : [{ number, body }],
    ),
  };
}
