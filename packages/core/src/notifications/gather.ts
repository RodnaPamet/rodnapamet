import { randomUUID } from 'node:crypto';
import { emit, type Database } from '@rodnapamet/db';
import { afterQuiet } from '@rodnapamet/domain';
import type { Clock } from '../clock.ts';
import { hoursOf, WISHES } from './wishes.ts';

/** So many members in one go. Whoever waits longest comes first. */
const AT_ONCE = 200;

/**
 * Puts everything that waits for a member into one letter, as soon as the first of it is due. Answers whether others
 * may still wait. Two workers can do this at once: whoever comes second finds nothing left to gather.
 */
export async function gatherNotifications({
  database,
  clock,
}: {
  readonly database: Pick<Database, 'withSystem'>;
  readonly clock: Clock;
}): Promise<boolean> {
  const now = clock.now();
  const waiting = await database.withSystem('Look who is to hear of something', (tx) =>
    tx.notificationDelivery.groupBy({
      by: ['memberId', 'channel'],
      where: { roundId: null, dueAt: { lte: now } },
      orderBy: { _min: { dueAt: 'asc' } },
      take: AT_ONCE,
    }),
  );
  for (const who of waiting) {
    await database.withSystem('Gather what a member is to hear', async (tx) => {
      const id = randomUUID();
      const { memberId, channel } = who;
      const waits = { memberId, channel, roundId: null };
      // The hours in which they want to be left alone may be others by now, or we come late.
      const member = await tx.member.findUnique({ where: { id: memberId }, select: WISHES });
      const may = member ? afterQuiet(hoursOf(member), now) : now;
      if (may > now) {
        await tx.notificationDelivery.updateMany({
          where: { ...waits, dueAt: { lt: may } },
          data: { dueAt: may },
        });
        return;
      }
      await tx.notificationRound.createMany({ data: { id, memberId, channel, madeAt: now } });
      const { count } = await tx.notificationDelivery.updateMany({
        where: waits,
        data: { roundId: id },
      });
      if (count > 0) await emit(tx, { name: 'notifications.gathered', about: id });
      else await tx.notificationRound.deleteMany({ where: { id } });
    });
  }
  return waiting.length === AT_ONCE;
}
