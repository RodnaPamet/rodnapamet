import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { emit, type Database } from '@rodnapamet/db';
import { numbersOf, placesFrom, type FileType, type HiddenPlace } from '@rodnapamet/domain';
import type { Converters } from '../converters/index.ts';
import type { FileStore } from '../files.ts';
import { inFolder } from '../folder.ts';
import { keep, keptKey, removeKept } from './kept.ts';
import type { ItemTables } from './move.ts';

/** What the contributor does not want anybody else to see in one of the pictures of an item. */
export interface HiddenInFile {
  readonly file: string;
  readonly places: readonly HiddenPlace[];
}

export interface HideTools {
  readonly database: Pick<Database, 'withSystem'>;
  readonly converters: Pick<Converters, 'convert'>;
  readonly files: FileStore;
  readonly signal: AbortSignal;
}

export const isTheSame = (one: readonly number[], other: readonly number[]): boolean =>
  one.join() === other.join();

/**
 * Makes copies of a picture on which the places cannot be seen that its contributor has hidden. The original stays as
 * it is, and so do the copies that only the contributor gets. Whoever asks a second time changes nothing.
 */
export async function hidePlaces(id: string, tools: HideTools): Promise<void> {
  const { database, files } = tools;
  const file = await database.withSystem('Reads what nobody shall see in a picture', (tx) =>
    tx.archiveFile.findUnique({
      where: { id },
      select: { itemId: true, type: true, hidden: true, veiled: true },
    }),
  );
  // Somebody has taken it out, perhaps while we made these copies.
  if (!file) return removeKept(id, files);
  const { itemId, type, hidden, veiled } = file;
  if (isTheSame(hidden, veiled)) return;

  if (hidden.length > 0) await makeCopies(id, { type: type as FileType, hidden }, tools);
  const isWritten = await database.withSystem('Writes down what the copies hide', async (tx) => {
    const { count } = await tx.archiveFile.updateMany({
      where: { id, hidden: { equals: hidden } },
      data: { veiled: hidden, reading: null },
    });
    // It was read from a picture that showed something else.
    if (count === 1) await tx.archiveText.deleteMany({ where: { fileId: id } });
    if (count === 1) await emit(tx, { name: 'archive_item.file_checked', about: itemId });
    return count === 1;
  });
  // By now somebody has hidden something else, or has taken the picture out.
  if (!isWritten) await hidePlaces(id, tools);
}

const makeCopies = (
  id: string,
  { type, hidden }: { readonly type: FileType; readonly hidden: readonly number[] },
  { converters, files, signal }: HideTools,
): Promise<void> =>
  inFolder(async (folder) => {
    const original = await files.read(keptKey(id, 'original'));
    if (!original) throw new Error(`The original of ${id} is not in the storage.`);
    const place = path.join(folder, 'original');
    await writeFile(place, original.bytes);
    const made = await converters.convert({
      ...{ path: place, type, folder, signal, hidden: placesFrom(hidden) },
    });
    // We could draw it once, so there is nothing wrong with it.
    if ('fault' in made) throw new Error(`The picture ${id} cannot be drawn again: ${made.fault}.`);
    await keep(id, made.copies, files, { hidden });
  });

/**
 * Writes down what a contributor wants to hide in the pictures of a draft. In all others of the item nothing is hidden.
 * Answers whether these are pictures of the item that we have looked at already.
 */
export async function keepHidden(
  tx: Pick<ItemTables, 'archiveFile'>,
  itemId: string,
  { hidden, most }: { readonly hidden: readonly HiddenInFile[]; readonly most: number },
): Promise<boolean> {
  const wishes = new Map(hidden.map(({ file, places }) => [file, numbersOf(places)]));
  const pictures = await tx.archiveFile.findMany({
    where: { itemId, state: 'ready', width: { not: null }, pages: null },
    select: { id: true, hidden: true },
    take: most,
  });
  const known = new Set(pictures.map(({ id }) => id));
  if (wishes.size !== hidden.length || hidden.some(({ file }) => !known.has(file))) return false;
  for (const { id, hidden: before } of pictures) {
    const wish = wishes.get(id) ?? [];
    if (!isTheSame(before, wish))
      await tx.archiveFile.updateMany({ where: { id }, data: { hidden: [...wish] } });
  }
  return true;
}
