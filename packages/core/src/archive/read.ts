import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { emit, type Database, type SystemTransaction } from '@rodnapamet/db';
import { MOST_PAGES, readingOf, wordsToFind, type Extent } from '@rodnapamet/domain';
import type { Converters } from '../converters/index.ts';
import type { FileStore } from '../files.ts';
import { inFolder } from '../folder.ts';
import { keptKey, viewsOf } from './kept.ts';

export interface ReadTools {
  readonly database: Pick<Database, 'withSystem'>;
  readonly converters: Pick<Converters, 'read'>;
  readonly files: Pick<FileStore, 'read'>;
  readonly signal: AbortSignal;
}

/** A file whose text is wanted, as long as nobody hides something else in it. */
interface Wanted {
  readonly id: string;
  readonly reading: 'asked';
  readonly veiled: { readonly equals: number[] };
}

/**
 * Reads what is written on the pages of a file, and writes down each page before it reads the next. It reads the
 * copies that everybody gets, so nothing that is hidden in a picture comes into its text. A book needs a quarter of an
 * hour. Whoever goes on after an interruption begins with the first page without a text.
 */
export async function readFileText(id: string, tools: ReadTools): Promise<void> {
  const { database } = tools;
  const file = await database.withSystem('Reads which pages have no text yet', async (tx) => {
    const found = await tx.archiveFile.findUnique({
      where: { id, reading: 'asked' },
      select: { itemId: true, veiled: true, width: true, height: true, pages: true },
    });
    return found && { ...found, waiting: await pagesWithoutText(tx, id, found) };
  });
  // Somebody has taken it out, has hidden something else in it, or has read it already.
  if (!file) return;
  const wanted: Wanted = { id, reading: 'asked', veiled: { equals: file.veiled } };
  for (const page of file.waiting) {
    const key = { without: file.veiled, page: file.pages === null ? undefined : page.number };
    const reading = readingOf(await readCopy(id, page, key, tools));
    const isWanted = await database.withSystem('Writes down the text of a page', async (tx) => {
      if (!(await isStillWanted(tx, wanted))) return false;
      const { text: body, hidesNumber } = reading;
      await tx.archiveText.createMany({
        data: [{ fileId: id, page: page.number, body, hidesNumber, words: wordsToFind(body) }],
        skipDuplicates: true,
      });
      return true;
    });
    if (!isWanted) return;
  }
  await database.withSystem('Writes down that a file is read', async (tx) => {
    const { count } = await tx.archiveFile.updateMany({ where: wanted, data: { reading: 'done' } });
    if (count === 1) await emit(tx, { name: 'archive_item.file_checked', about: file.itemId });
  });
}

/** Nobody can change that until this transaction ends, so no text of an earlier picture comes to a new one. */
async function isStillWanted(tx: SystemTransaction, wanted: Wanted): Promise<boolean> {
  const { count } = await tx.archiveFile.updateMany({ where: wanted, data: { reading: 'asked' } });
  return count === 1;
}

type Page = Extent & { readonly number: number };

/** Those of a PDF, or the picture itself as the only page. */
async function pagesWithoutText(
  tx: SystemTransaction,
  id: string,
  { width, height, pages }: Record<'width' | 'height' | 'pages', number | null>,
): Promise<readonly Page[]> {
  const read = await tx.archiveText.findMany({
    where: { fileId: id },
    select: { page: true },
    take: MOST_PAGES,
  });
  const known = new Set(read.map(({ page }) => page));
  if (pages === null)
    return known.size > 0 || width === null || height === null
      ? []
      : [{ number: 1, width, height }];
  const all = await tx.archivePage.findMany({
    where: { fileId: id },
    select: { number: true, width: true, height: true },
    orderBy: { number: 'asc' },
    take: MOST_PAGES,
  });
  return all.filter(({ number }) => !known.has(number));
}

/** What the program says of the largest copy of a page. */
const readCopy = (
  id: string,
  extent: Extent,
  of: Parameters<typeof keptKey>[2],
  { converters, files, signal }: ReadTools,
): Promise<string> =>
  inFolder(async (folder) => {
    signal.throwIfAborted();
    const largest = viewsOf({ ...extent, seconds: null }).at(-1) ?? 'small';
    const copy = await files.read(keptKey(id, largest, of));
    if (!copy) throw new Error(`A copy of ${id} is not in the storage.`);
    const place = path.join(folder, 'page.webp');
    await writeFile(place, copy.bytes);
    return converters.read({ path: place, folder, signal });
  });
