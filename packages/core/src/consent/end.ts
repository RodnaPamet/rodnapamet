import { holdGiver, takeBackConsent, type SystemTransaction, type TakenBack } from '@rodnapamet/db';
import { moveItems, type Which } from '../archive/move.ts';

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
 * goes back. Only our team can publish it again.
 */
async function closeItems(tx: SystemTransaction, { consentId, at: now }: TakenBack): Promise<void> {
  const which = await itemsOf(tx, consentId);
  if (!which) return;
  // This also makes everybody wait who is about to publish one of them.
  await tx.archiveItem.updateMany({
    where: { ...which, state: { not: 'removed' } },
    data: { watched: true },
  });
  for (const to of ['hidden', 'draft'] as const) await moveItems(tx, 'server', { which, to, now });
}

/** What a consent is about. News are about nothing in the archive, and a recording may not have arrived yet. */
async function itemsOf(tx: SystemTransaction, consentId: string): Promise<Which | undefined> {
  const { purpose, thingId } = await tx.consent.findUniqueOrThrow({
    where: { id: consentId },
    select: { purpose: true, thingId: true },
  });
  if (purpose !== 'lent') return thingId === null ? undefined : { id: thingId };
  await holdGiver(tx, consentId);
  return { giver: consentId };
}
