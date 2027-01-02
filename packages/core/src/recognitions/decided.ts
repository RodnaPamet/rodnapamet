import { randomUUID } from 'node:crypto';
import {
  RECOGNITIONS_AT_ONCE,
  Refusal,
  type OpenedRecognition,
  type RecognitionDecision,
  type RecognitionsToDecide,
  type RecognitionsWish,
} from '@rodnapamet/contracts';
import {
  lockItem,
  NOBODY,
  standingNow,
  type SignedIn,
  type SystemTransaction,
} from '@rodnapamet/db';
import { CONTRIBUTOR_DAYS, may, MOST_MENTIONS, MOST_SETTLEMENTS } from '@rodnapamet/domain';
import { writeDown } from '../audit.ts';
import { firstOf } from '../corrections/page.ts';
import { tell } from '../notifications/tell.ts';
import { holdContributor, mayReview } from '../reviews/item.ts';
import type { StaffTools } from '../staff.ts';
import { SAID } from './given.ts';

const DAY = 24 * 60 * 60 * 1000;

/**
 * What our team decides about: what the contributor says too, and what they have left without an answer for so long that
 * they will not give one. Who is no member any more cannot answer.
 */
const isOurs = (now: Date) => ({
  file: { item: { state: 'published' as const } },
  OR: [
    { agreedAt: { not: null } },
    { file: { memberId: NOBODY } },
    { sentAt: { lte: new Date(now.getTime() - CONTRIBUTOR_DAYS * DAY) } },
  ],
});

/** It leaves out what whoever asks may not decide: what they have said or brought themselves, and their own places. */
export const listRecognitionsToDecide = (
  who: SignedIn,
  { after }: RecognitionsWish,
  { database, clock }: StaffTools,
): Promise<RecognitionsToDecide> =>
  database.withSystem('List recognised people about whom our team decides', async (tx) => {
    const now = clock.now();
    const standing = await standingNow(tx, who, now);
    if (!may(standing, 'review_item', null)) throw new Refusal('forbidden');
    const notMine = { not: who.member.id };
    const homes = [...(standing?.stewardOf ?? [])];
    const found = await tx.recognition.findMany({
      where: {
        AND: [
          isOurs(now),
          {
            memberId: notMine,
            file: {
              memberId: notMine,
              item: { settlements: { none: { settlement: { in: homes } } } },
            },
          },
        ],
      },
      orderBy: { id: 'asc' },
      select: {
        ...{ id: true, agreedAt: true },
        file: { select: { item: { select: { id: true, kind: true, title: true } } } },
      },
      ...(after !== undefined && { cursor: { id: after }, skip: 1 }),
      take: RECOGNITIONS_AT_ONCE + 1,
    });
    const { shown, next } = firstOf(found, RECOGNITIONS_AT_ONCE);
    return {
      recognitions: shown.map(({ id, agreedAt, file }) => ({
        ...{ id, item: file.item, isAgreed: agreedAt !== null },
      })),
      next,
    };
  });

/** Who it is. Every opening is written down, because they may be alive. */
export const openRecognition = (
  who: SignedIn,
  id: string,
  { database, clock }: StaffTools,
): Promise<OpenedRecognition> =>
  database.withSystem('Show one of us who was recognised in a picture', async (tx) => {
    const { said, item, isAgreed } = await findToDecide(tx, who, id, clock.now());
    // Before the answer leaves us: what cannot be written down is not shown.
    await writeDown(database, who.member, { action: 'recognition_opened', item: item.id });
    return { ...said, item: { id: item.id, kind: item.kind, title: item.title }, isAgreed };
  });

/**
 * One of us says it too, and how they know that whoever it is has died. From then on everybody reads the name. Or they
 * decline, and nothing of it stays.
 */
export const decideRecognition = (
  who: SignedIn,
  { id, ...decision }: RecognitionDecision & { readonly id: string },
  { database, clock }: StaffTools,
): Promise<void> =>
  database.withSystem('Decide about somebody recognised in a picture', async (tx) => {
    const now = clock.now();
    const about = await tx.recognition.findUnique({
      where: { id },
      select: { file: { select: { itemId: true } } },
    });
    if (about) {
      // Nobody removes the item in the meantime, and two of us do not decide at once.
      await holdContributor(tx, about.file.itemId);
      await lockItem(tx, about.file.itemId);
    }
    const { said, by, item, isFirst } = await findToDecide(tx, who, id, now);
    if (decision.isConfirmed) {
      const count = await tx.personMention.count({ where: { itemId: item.id } });
      if (count >= MOST_MENTIONS) throw new Refusal('conflict');
      const { name, bornIn, diedIn, x, y } = said;
      await tx.personMention.createMany({
        data: {
          ...{ id: randomUUID(), itemId: item.id, memberId: item.memberId },
          ...{ role: 'shown', name, bornIn, diedIn, declared: 'deceased' },
          ...{ declaredBy: item.memberId, confirmedBy: who.member.id },
          // Places are only in the first picture, and the contributor may have moved it behind another one.
          ...(isFirst && { x, y }),
        },
      });
    }
    const { count } = await tx.recognition.deleteMany({ where: { id } });
    if (count === 0) throw new Refusal('conflict');
    await tell(
      tx,
      {
        memberId: by,
        kind: decision.isConfirmed ? 'recognition_accepted' : 'recognition_declined',
        about: { itemId: item.id },
      },
      now,
    );
    await writeDown(database, who.member, {
      ...(decision.isConfirmed
        ? { action: 'recognition_confirmed', reason: decision.knownFrom }
        : { action: 'recognition_declined' }),
      item: item.id,
    });
  });

/** Somebody recognised, for one of us who may decide about them. Whoever may not does not learn whether it is there. */
async function findToDecide(tx: SystemTransaction, who: SignedIn, id: string, now: Date) {
  const found = await tx.recognition.findFirst({
    where: { AND: [{ id }, isOurs(now)] },
    select: {
      ...{ ...SAID, memberId: true, agreedAt: true },
      file: {
        select: {
          position: true,
          item: {
            select: {
              ...{ id: true, memberId: true, kind: true, title: true },
              settlements: { select: { settlement: true }, take: MOST_SETTLEMENTS },
              files: { select: { position: true }, orderBy: { position: 'asc' }, take: 1 },
            },
          },
        },
      },
    },
  });
  const standing = await standingNow(tx, who, now);
  const settlements = found?.file.item.settlements.map(({ settlement }) => settlement) ?? [];
  const about = found && { memberId: found.file.item.memberId, settlements };
  // Nobody is the second one to say what they have said themselves.
  if (
    found?.memberId === who.member.id ||
    !mayReview(standing, who.member.id, about ?? undefined)
  ) {
    throw new Refusal('forbidden');
  }
  if (!found) throw new Refusal('not_found');
  const { memberId: by, agreedAt, file, ...said } = found;
  const { item } = file;
  return {
    ...{ said, by, item, isAgreed: agreedAt !== null },
    isFirst: item.files[0]?.position === file.position,
  };
}
