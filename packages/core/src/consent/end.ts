import { takeBackConsent, type SystemTransaction, type TakenBack } from '@rodnapamet/db';
import { canMove } from '@rodnapamet/domain';
import { moveItem } from '../archive/move.ts';

/**
 * Takes a consent back, and with it whatever it was about out of the sight of others. Answers how many consents have
 * ended, because the same person may have said yes more than once.
 */
export async function endConsent(tx: SystemTransaction, what: TakenBack): Promise<number> {
  const ended = await takeBackConsent(tx, what);
  if (ended > 0) await closeItem(tx, what);
  return ended;
}

/**
 * Nobody but its contributor sees the photograph from this moment on: what was published is hidden, and what was on its
 * way goes back. Only our team can publish it again. News are about nothing in the archive, and a recording may not have
 * arrived yet.
 */
async function closeItem(tx: SystemTransaction, { consentId, at }: TakenBack): Promise<void> {
  const { thingId: id } = await tx.consent.findUniqueOrThrow({
    where: { id: consentId },
    select: { thingId: true },
  });
  if (id === null) return;
  // This also makes everybody wait who is about to publish it.
  await tx.archiveItem.updateMany({
    where: { id, state: { not: 'removed' } },
    data: { watched: true },
  });
  const item = await tx.archiveItem.findUnique({ where: { id }, select: { state: true } });
  const to =
    item && (['hidden', 'draft'] as const).find((next) => canMove('server', item.state, next));
  if (to) await moveItem(tx, 'server', { id, to, now: at });
}
