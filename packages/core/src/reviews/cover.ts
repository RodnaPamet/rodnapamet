import type { CoverWish } from '@rodnapamet/contracts';
import { emit, lockItem, type SignedIn, type SystemTransaction } from '@rodnapamet/db';
import {
  momentsFrom,
  MOST_FILES,
  MOST_HIDDEN,
  MOST_MUTED,
  numbersOf,
  numbersOfMoments,
  placesFrom,
  wrongOfMuted,
} from '@rodnapamet/domain';
import { refusal } from '../archive/refusal.ts';
import { writeDown } from '../audit.ts';
import type { StaffTools } from '../staff.ts';
import { findTaken, holdContributor } from './item.ts';

/**
 * Covers places in the pictures of an item that this member of our team has taken, or mutes moments of its recordings.
 * That is for an item that cannot wait for its contributor, or has none any more. It only adds to what the contributor
 * keeps from others. They read when it was done and why, and whatever they change then is looked at again.
 */
export async function coverInReview(
  who: SignedIn,
  id: string,
  wish: CoverWish,
  { database, clock }: StaffTools,
): Promise<void> {
  await database.withSystem('Cover what nobody else shall see or hear in an item', async (tx) => {
    const now = clock.now();
    await holdContributor(tx, id);
    await lockItem(tx, id);
    await findTaken(tx, who, id, now);
    const files = await coveredFiles(tx, id, wish);
    for (const { id: file, ...data } of files) {
      await tx.archiveFile.updateMany({ where: { id: file }, data });
      await emit(tx, { name: 'archive_file.hidden', about: file });
    }
    const item = await tx.archiveItem.findUnique({ where: { id }, select: { coveredFor: true } });
    const reasons = new Set([...(item?.coveredFor ?? []), wish.reason]);
    await tx.archiveItem.updateMany({
      where: { id },
      data: { watched: true, coveredAt: now, coveredFor: [...reasons] },
    });
    // What cannot be written down does not happen, because we do not undo it.
    await writeDown(database, who.member, { action: 'item_covered', item: id });
  });
}

/** What the wish changes in the files of the item. */
async function coveredFiles(
  tx: SystemTransaction,
  itemId: string,
  { hidden, muted }: CoverWish,
): Promise<{ readonly id: string; readonly hidden: number[]; readonly muted: number[] }[]> {
  const files = await tx.archiveFile.findMany({
    where: { itemId, state: 'ready' },
    select: { id: true, width: true, pages: true, seconds: true, hidden: true, muted: true },
    take: MOST_FILES,
  });
  // A place belongs to a file, and does not say which page of a PDF it is on.
  const pictures = files.filter(({ width, pages }) => width !== null && pages === null);
  const places = new Map(hidden.map((one) => [one.file, one.places]));
  const isKnown = hidden.every(({ file }) => pictures.some(({ id }) => id === file));
  if (places.size !== hidden.length || !isKnown) throw refusal(['hidden']);
  const wrong = wrongOfMuted(muted, new Map(files.map(({ id, seconds }) => [id, seconds])));
  if (wrong.length > 0) throw refusal(wrong);
  const moments = new Map(muted.map((one) => [one.file, one.moments]));

  const changed = files.flatMap((file) => {
    const covers = [...placesFrom(file.hidden), ...(places.get(file.id) ?? [])];
    const silence = [...momentsFrom(file.muted), ...(moments.get(file.id) ?? [])];
    const now = { hidden: [...numbersOf(covers)], muted: [...numbersOfMoments(silence)] };
    if (placesFrom(now.hidden).length > MOST_HIDDEN) throw refusal(['hidden']);
    if (momentsFrom(now.muted).length > MOST_MUTED) throw refusal(['muted']);
    const isAsBefore =
      now.hidden.join() === file.hidden.join() && now.muted.join() === file.muted.join();
    return isAsBefore ? [] : [{ id: file.id, ...now }];
  });
  // All of it is covered already, so there would be nothing to tell its contributor.
  if (changed.length === 0) throw refusal(['hidden', 'muted']);
  return changed;
}
