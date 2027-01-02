import { randomUUID } from 'node:crypto';
import { NOBODY, type SystemTransaction } from '@rodnapamet/db';
import { dueAt, TOPIC_OF, type Channel, type NotificationKind } from '@rodnapamet/domain';
import { hoursOf, paceOf, WISHES } from './wishes.ts';

/** The ways in which we can reach somebody today. Messages on a telephone begin with the app. */
const CHANNELS_IN_USE = ['email'] as const satisfies readonly Channel[];

/** What happened to something that a member has brought or suggested: to an item, or for a settlement. */
export interface News {
  readonly memberId: string;
  readonly kind: NotificationKind;
  readonly about: { readonly itemId: string } | { readonly settlement: string };
}

/**
 * Tells members what has happened, in the same transaction in which it happens. So nobody hears of what did not happen in
 * the end, and nobody hears of it twice. The letters go out later: see gatherNotifications(). Of items whose contributor
 * has left us nobody hears anything.
 */
export async function tell(
  tx: SystemTransaction,
  news: News | readonly News[],
  now: Date,
): Promise<void> {
  const told = [news]
    .flat()
    .filter(({ memberId }) => memberId !== NOBODY)
    .map(({ about, ...each }) => ({
      ...{ ...each, ...about },
      ...{ id: randomUUID(), createdAt: now },
    }));
  if (told.length === 0) return;
  await tx.notification.createMany({ data: told });
  const members = await tx.member.findMany({
    // Somebody whose account ends, or who has died, gets no letters any more.
    where: { id: { in: told.map(({ memberId }) => memberId) }, departure: null },
    select: { id: true, email: true, ...WISHES },
    take: told.length,
  });
  const deliveries = told.flatMap(({ id, memberId, kind }) => {
    const member = members.find((each) => each.id === memberId);
    if (!member?.email) return [];
    return CHANNELS_IN_USE.flatMap((channel) => {
      const pace = paceOf(member, { topic: TOPIC_OF[kind], channel });
      if (pace === 'never') return [];
      return { notificationId: id, channel, memberId, dueAt: dueAt(pace, hoursOf(member), now) };
    });
  });
  await tx.notificationDelivery.createMany({ data: deliveries });
}
