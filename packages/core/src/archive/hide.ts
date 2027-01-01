import path from 'node:path';
import { emit, type Database } from '@rodnapamet/db';
import {
  momentsFrom,
  numbersOf,
  numbersOfMoments,
  placesFrom,
  type FileType,
  type HiddenPlace,
  type MutedInFile,
} from '@rodnapamet/domain';
import type { Clock } from '../clock.ts';
import type { Converters } from '../converters/index.ts';
import type { FileStore } from '../files.ts';
import { inFolder } from '../folder.ts';
import { keep, keptKey, removeKept } from './kept.ts';
import type { ItemTables } from './move.ts';
import { muteSpeech } from './speech.ts';

/** What the contributor does not want anybody else to see in one of the pictures of an item. */
export interface HiddenInFile {
  readonly file: string;
  readonly places: readonly HiddenPlace[];
}

export interface HideTools {
  readonly database: Pick<Database, 'withSystem'>;
  readonly converters: Pick<Converters, 'convert'>;
  readonly files: FileStore;
  readonly clock: Clock;
  readonly signal: AbortSignal;
}

/** What a contributor keeps from others in a picture or in a recording, as the database writes it. */
interface Wanted {
  readonly hidden: readonly number[];
  readonly muted: readonly number[];
}

/** The same beside what our copies leave out already. */
interface LeftOut extends Wanted {
  readonly veiled: readonly number[];
  readonly silenced: readonly number[];
}

const isTheSame = (one: readonly number[], other: readonly number[]): boolean =>
  one.join() === other.join();

/** Whether our copies of a file leave out exactly what its contributor wants. */
export const isLeftOut = ({ hidden, veiled, muted, silenced }: LeftOut): boolean =>
  isTheSame(hidden, veiled) && isTheSame(muted, silenced);

/**
 * Makes copies of a picture on which the places cannot be seen that its contributor has hidden, or one of a recording in
 * which the moments cannot be heard that they have muted. The original stays as it is, and so do the copies that only
 * the contributor gets. Whoever asks a second time changes nothing.
 */
export async function leaveOut(id: string, tools: HideTools): Promise<void> {
  const { database, files, clock } = tools;
  const file = await database.withSystem('Reads what nobody else shall see or hear', (tx) =>
    tx.archiveFile.findUnique({
      where: { id },
      select: {
        ...{ itemId: true, type: true, seconds: true },
        ...{ hidden: true, veiled: true, muted: true, silenced: true },
      },
    }),
  );
  // Somebody has taken it out, perhaps while we made these copies.
  if (!file) return removeKept(id, files);
  if (isLeftOut(file)) return;
  const { itemId, hidden, muted, seconds } = file;

  const type = file.type as FileType;
  if (hidden.length + muted.length > 0) await makeCopies(id, { type, hidden, muted }, tools);
  const isWritten = await database.withSystem('Writes down what the copies lack', async (tx) => {
    const { count } = await tx.archiveFile.updateMany({
      where: { id, hidden: { equals: hidden }, muted: { equals: muted } },
      data: { veiled: hidden, silenced: muted, reading: null },
    });
    if (count !== 1) return false;
    if (seconds !== null) await muteSpeech(tx, { id, muted }, clock.now());
    // It was read from a picture that showed something else.
    else await tx.archiveText.deleteMany({ where: { fileId: id } });
    await emit(tx, { name: 'archive_item.file_checked', about: itemId });
    return true;
  });
  // By now somebody has hidden something else, or has taken the file out.
  if (!isWritten) await leaveOut(id, tools);
}

const makeCopies = (
  id: string,
  { type, hidden, muted }: Wanted & { readonly type: FileType },
  { converters, files, signal }: HideTools,
): Promise<void> =>
  inFolder(async (folder) => {
    const place = path.join(folder, 'original');
    if (!(await files.save(keptKey(id, 'original'), place, signal)))
      throw new Error(`The original of ${id} is not in the storage.`);
    const made = await converters.convert({
      ...{ path: place, type, folder, signal },
      ...{ hidden: placesFrom(hidden), muted: momentsFrom(muted) },
    });
    // We could make copies of it once, so there is nothing wrong with it.
    if ('fault' in made)
      throw new Error(`The file ${id} cannot be copied a second time: ${made.fault}.`);
    // A picture has no moments, and a recording has no places.
    await keep(id, made.copies, files, { without: [...hidden, ...muted] });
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

/**
 * Writes down what a contributor wants to mute in the recordings of a draft. In all others of the item nothing is muted.
 * wrongOfMuted() has to find nothing wrong with it.
 */
export async function keepMuted(
  tx: Pick<ItemTables, 'archiveFile'>,
  files: readonly { readonly id: string; readonly muted: readonly number[] }[],
  muted: readonly MutedInFile[],
): Promise<void> {
  const wishes = new Map(muted.map(({ file, moments }) => [file, numbersOfMoments(moments)]));
  for (const { id, muted: before } of files) {
    const wish = wishes.get(id) ?? [];
    if (!isTheSame(before, wish))
      await tx.archiveFile.updateMany({ where: { id }, data: { muted: [...wish] } });
  }
}
