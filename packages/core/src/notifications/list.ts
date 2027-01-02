import { NOTIFICATIONS_AT_ONCE, type NotificationsPage } from '@rodnapamet/contracts';
import { foundToShow, type Database } from '@rodnapamet/db';
import { TOPIC_OF, type Member } from '@rodnapamet/domain';
import type { Clock } from '../clock.ts';
import { firstOf } from '../corrections/page.ts';

type Viewing = Pick<Database, 'withViewer'>;

/** What has happened to what a member has brought or suggested, the newest first. */
export const listNotifications = (
  member: Member,
  after: string | undefined,
  database: Viewing,
): Promise<NotificationsPage> =>
  database.withViewer(member, async (tx) => {
    const memberId = member.id;
    const found = await tx.notification.findMany({
      where: { memberId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: NOTIFICATIONS_AT_ONCE + 1,
      ...(after !== undefined && { cursor: { id: after }, skip: 1 }),
      select: {
        ...{ id: true, kind: true, createdAt: true, seenAt: true, itemId: true },
        // The database gives only an own item here. Those of others come from what everybody can see.
        item: { select: { kind: true, title: true, state: true } },
        place: { select: { id: true, name: true } },
      },
    });
    const { shown, next } = firstOf(found, NOTIFICATIONS_AT_ONCE);
    const ofOthers = shown.flatMap(({ itemId, item }) => (item === null && itemId ? [itemId] : []));
    const published = await foundToShow(tx, ofOthers);
    const others = new Map(published.map((one) => [one.id, one]));
    return {
      notifications: shown.map(({ id, kind, createdAt, seenAt, itemId, item, place }) => ({
        ...{ id, kind, topic: TOPIC_OF[kind], at: createdAt.toISOString() },
        isNew: seenAt === null,
        item:
          itemId === null
            ? null
            : {
                id: itemId,
                title: (item ?? others.get(itemId))?.title ?? null,
                kind: (item ?? others.get(itemId))?.kind ?? null,
                isPublished: item === null ? others.has(itemId) : item.state === 'published',
                isOwn: item !== null,
              },
        settlement: place,
      })),
      next,
    };
  });

/** The member has seen everything up to this one. What was seen here is not told in a letter any more. */
export const haveSeen = (
  member: Member,
  last: string,
  { database, clock }: { readonly database: Viewing; readonly clock: Clock },
): Promise<void> =>
  database.withViewer(member, async (tx) => {
    const memberId = member.id;
    const newest = await tx.notification.findFirst({
      where: { id: last, memberId },
      select: { createdAt: true },
    });
    if (!newest) return;
    await tx.notification.updateMany({
      where: { memberId, seenAt: null, createdAt: { lte: newest.createdAt } },
      data: { seenAt: clock.now() },
    });
  });
