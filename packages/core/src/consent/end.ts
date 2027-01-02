import {
  holdGiver,
  NOBODY,
  takeBackConsent,
  type SystemTransaction,
  type TakenBack,
} from '@rodnapamet/db';
import { moveItem, moveItems, type Which } from '../archive/move.ts';
import { tell } from '../notifications/tell.ts';

/** Nobody gives more photographs away. If somebody does, the contributor hears of so many of them. */
const MOST_TOLD = 5000;

/**
 * Takes a consent back, and with it whatever it was about out of the sight of others. Answers how many consents have
 * ended, because the same person may have said yes more than once.
 */
export async function endConsent(tx: SystemTransaction, what: TakenBack): Promise<number> {
  const ended = await takeBackConsent(tx, what);
  if (ended > 0) await closeItems(tx, what);
  return ended;
}

/**
 * Nobody but the contributor sees any of it from this moment on: what was published is hidden, and what was on its way
 * goes back. Only our team can publish it again. What belongs to nobody is removed, because nobody could do anything
 * about it any more.
 */
async function closeItems(tx: SystemTransaction, { consentId, at: now }: TakenBack): Promise<void> {
  const which = await itemsOf(tx, consentId);
  if (!which) return;
  // This also makes everybody wait who is about to publish one of them.
  await tx.archiveItem.updateMany({
    where: { ...which, state: { not: 'removed' } },
    data: { watched: true },
  });
  const left = await tx.archiveItem.findMany({
    where: { ...which, memberId: NOBODY, state: { not: 'removed' } },
    select: { id: true },
    take: MOST_TOLD,
  });
  for (const { id } of left) await moveItem(tx, 'server', { id, to: 'removed', now });
  for (const to of ['hidden', 'draft'] as const) await moveItems(tx, 'server', { which, to, now });
  const closed = await tx.archiveItem.findMany({
    where: { ...which, state: { in: ['hidden', 'draft'] }, changedAt: now },
    select: { id: true, memberId: true },
    take: MOST_TOLD,
  });
  const news = closed.map(({ id, memberId }) => ({
    ...{ memberId, kind: 'item_hidden' as const },
    about: { itemId: id },
  }));
  await tell(tx, news, now);
}

/**
 * What nobody sees any more without this consent. News are about nothing in the archive, and without the one to their name
 * only the name of a speaker goes: the recording stays.
 */
async function itemsOf(tx: SystemTransaction, consentId: string): Promise<Which | undefined> {
  const { purpose, thingId } = await tx.consent.findUniqueOrThrow({
    where: { id: consentId },
    select: { purpose: true, thingId: true },
  });
  if (thingId !== null) return purpose === 'named' ? undefined : { id: thingId };
  if (purpose !== 'lent') return undefined;
  await holdGiver(tx, consentId);
  return { giver: consentId };
}
