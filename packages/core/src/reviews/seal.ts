import type { SealWish } from '@rodnapamet/contracts';
import { emit, lockItem, NOBODY, type SignedIn, type SystemTransaction } from '@rodnapamet/db';
import { dayInBulgaria, MOST_FILES, sealedUntil } from '@rodnapamet/domain';
import { contentOf } from '../archive/content.ts';
import { interviewOf } from '../archive/interview.ts';
import { moveItem } from '../archive/move.ts';
import { writeDown } from '../audit.ts';
import { countFigure } from '../figures.ts';
import type { StaffTools } from '../staff.ts';
import { findInArchive, holdContributor } from './item.ts';
import { endTakedown } from './takedown.ts';

/**
 * Takes an item away from everybody at once, also from our team, and keeps it for the police. One of us is enough,
 * because waiting for a second person can cost somebody their safety. Whoever has brought it is not told.
 */
export async function sealItem(
  who: SignedIn,
  { item: id, explanation }: Pick<SealWish, 'item' | 'explanation'>,
  { database, clock }: StaffTools,
): Promise<void> {
  await database.withSystem('Seal what may be evidence of a crime', async (tx) => {
    const now = clock.now();
    await holdContributor(tx, id);
    await lockItem(tx, id);
    await findInArchive(tx, who, id, now);
    await tx.itemReview.deleteMany({ where: { itemId: id } });
    await endTakedown(tx, id, now);
    await seal(tx, { id, by: who.member.id, explanation, now });
    await countFigure(tx, now, 'seal');
    // What cannot be written down does not happen.
    await writeDown(database, who.member, { action: 'item_sealed', item: id });
  });
}

/** Keeps everything that we know about an item where the site cannot read it again, and removes the item. */
export async function seal(
  tx: SystemTransaction,
  {
    id,
    by,
    explanation,
    now,
  }: {
    readonly id: string;
    readonly by: string;
    readonly explanation: string;
    readonly now: Date;
  },
): Promise<void> {
  const item = await tx.archiveItem.findUniqueOrThrow({
    where: { id },
    select: {
      ...{ memberId: true, begunAt: true, sentAt: true, publishedAt: true },
      files: {
        select: {
          ...{ id: true, position: true, type: true, size: true, state: true, transcript: true },
          ...{ fingerprint: true, begunAt: true, arrivedAt: true },
        },
        orderBy: { position: 'asc' },
        take: MOST_FILES,
      },
    },
  });
  const { memberId, files, ...times } = item;
  const contributor =
    memberId === NOBODY
      ? null
      : await tx.member.findUnique({
          where: { id: memberId },
          select: {
            ...{ id: true, createdAt: true, email: true, phone: true },
            profile: { select: { name: true } },
          },
        });
  const kept = {
    ...{ contributor, ...times, content: await contentOf(tx, { id }) },
    interview: await interviewOf(tx, id),
    files: files.map(({ fingerprint, ...file }) => ({
      ...file,
      sha256: Buffer.from(fingerprint).toString('hex'),
    })),
  };
  await tx.itemSeal.createMany({
    data: {
      ...{ itemId: id, memberId, sealedAt: now, sealedBy: by, explanation },
      ...{ kept: JSON.parse(JSON.stringify(kept)) as object, files: files.map((file) => file.id) },
      keepUntil: new Date(sealedUntil(dayInBulgaria(now))),
    },
  });
  await moveItem(tx, 'team', { id, to: 'removed', now });
  await emit(tx, { name: 'archive_item.sealed', about: id });
}
