import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import type { Database } from '@rodnapamet/db';
import { MOST_PAGES, type Extent } from '@rodnapamet/domain';
import type { Converters, Faulty } from '../converters/index.ts';
import type { FileStore } from '../files.ts';
import { keep } from './kept.ts';

export interface PageTools {
  readonly database: Pick<Database, 'withSystem'>;
  readonly converters: Pick<Converters, 'convert' | 'pagesOf'>;
  readonly files: FileStore;
  readonly signal: AbortSignal;
}

/** What we learn of a book: how many pages it has, and how large the first one is, which stands for all. */
export type BookMeasures = Extent & { readonly pages: number };

/** Nobody reads this answer: what we find is written down only of a file that is still there. */
const GONE: Faulty = { fault: 'broken' };

/**
 * Makes a picture of every page of a PDF, and brings each one to where it stays before it draws the next. A large book
 * needs half an hour, and meanwhile somebody may have to stop us. Whoever goes on then begins with the first page that is
 * not written down yet.
 */
export async function drawPages(
  id: string,
  { file, folder }: { readonly file: string; readonly folder: string },
  tools: PageTools,
): Promise<{ readonly measures: BookMeasures } | Faulty> {
  const { database, converters, signal } = tools;
  const counted = await converters.pagesOf({ path: file, folder, signal });
  if ('fault' in counted) return counted;
  const drawn = await database.withSystem('Reads which pages of a book are drawn', (tx) =>
    tx.archivePage.findMany({
      where: { fileId: id },
      select: { number: true, width: true, height: true },
      take: MOST_PAGES,
    }),
  );
  const known = new Map<number, Extent>(drawn.map(({ number, ...extent }) => [number, extent]));
  const extentOf = async (page: number) =>
    known.get(page) ?? (await drawPage(id, { file, folder, page }, tools));

  const first = await extentOf(1);
  if ('fault' in first) return first;
  for (let page = 2; page <= counted.pages; page += 1) {
    const next = await extentOf(page);
    if ('fault' in next) return next;
  }
  return { measures: { ...first, pages: counted.pages } };
}

async function drawPage(
  id: string,
  { file, folder, page }: { readonly file: string; readonly folder: string; readonly page: number },
  { database, converters, files, signal }: PageTools,
): Promise<Extent | Faulty> {
  signal.throwIfAborted();
  // The pictures of a thousand pages would fill the disk of a worker, so each page has a folder of its own.
  const place = await mkdtemp(path.join(folder, 'page-'));
  const type = 'application/pdf';
  const made = await converters.convert({ path: file, type, folder: place, signal, page });
  if ('fault' in made) return made;
  if (!('width' in made.measures)) throw new Error(`Page ${String(page)} of ${id} has no size.`);
  const { width, height } = made.measures;
  await keep(id, made.copies, files, { page });
  await rm(place, { recursive: true });
  const isThere = await database.withSystem('Writes down a page of a book', async (tx) => {
    // Its contributor may have taken it out while we were drawing.
    const waiting = await tx.archiveFile.count({ where: { id, state: 'arrived' } });
    if (waiting === 0) return false;
    // Somebody else may have drawn the same one, if we were so slow that they took us for lost.
    const data = [{ fileId: id, number: page, width, height }];
    await tx.archivePage.createMany({ data, skipDuplicates: true });
    return true;
  });
  return isThere ? { width, height } : GONE;
}
