import {
  Refusal,
  REVIEWS_AT_ONCE,
  type ReviewQueue,
  type ReviewsWish,
} from '@rodnapamet/contracts';
import { standingNow, type SignedIn, type SystemTransaction } from '@rodnapamet/db';
import { may, MOST_SETTLEMENTS } from '@rodnapamet/domain';
import { contentOf } from '../archive/content.ts';
import { interviewOf } from '../archive/interview.ts';
import { reasonsFor, type ItemToReview } from '../archive/reasons.ts';
import { firstOf, PLACE, placeOf } from '../corrections/page.ts';
import type { StaffTools } from '../staff.ts';
import { hiddenSince, notBefore, takenIn } from './item.ts';

/** What is new waits since it was sent, and what nobody sees any more since then. */
const QUEUES = {
  new: { state: 'in_review', orderBy: [{ sentAt: 'asc' }, { id: 'asc' }] },
  hidden: { state: 'hidden', orderBy: [{ changedAt: 'asc' }, { id: 'asc' }] },
} as const;

/**
 * What waits for a review by whoever asks, the longest first. It leaves out what they may not review, as mayReview() in
 * item.ts says it.
 */
export const listReviews = (
  who: SignedIn,
  { which = 'new', after }: ReviewsWish,
  { database, clock }: StaffTools,
): Promise<ReviewQueue> =>
  database.withSystem('List the items that wait for a review', async (tx) => {
    const now = clock.now();
    const standing = await standingNow(tx, who, now);
    if (!may(standing, 'review_item', null)) throw new Refusal('forbidden');
    const { state, orderBy } = QUEUES[which];
    const found = await tx.archiveItem.findMany({
      where: {
        ...{ state, memberId: { not: who.member.id } },
        settlements: { none: { settlement: { in: [...(standing?.stewardOf ?? [])] } } },
      },
      orderBy: [...orderBy],
      select: {
        ...{ id: true, memberId: true, kind: true, title: true, watched: true },
        ...{ state: true, sentAt: true, changedAt: true },
        review: { select: { reviewer: true, takenAt: true, until: true } },
        settlements: { select: { place: { select: PLACE } }, take: MOST_SETTLEMENTS },
      },
      ...(after !== undefined && { cursor: { id: after }, skip: 1 }),
      take: REVIEWS_AT_ONCE + 1,
    });
    const { shown, next } = firstOf(found, REVIEWS_AT_ONCE);
    const items: ReviewQueue['items'] = [];
    for (const item of shown) {
      const { id, kind, title, sentAt, changedAt, settlements } = item;
      const taken = takenIn(item, now);
      items.push({
        ...{ id, kind, title },
        sentAt: (sentAt ?? changedAt).toISOString(),
        places: settlements.map(({ place }) => placeOf(place)),
        ...(await whatOf(tx, item, now)),
        hiddenAt: hiddenSince(item)?.toISOString() ?? null,
        taken: taken && {
          until: taken.until.toISOString(),
          isYours: taken.by === who.member.id,
        },
      });
    }
    return { items, next };
  });

/** Why one of us has to look at it, and when everybody can see it at the earliest. */
async function whatOf(
  tx: SystemTransaction,
  item: Omit<ItemToReview, 'content'>,
  now: Date,
): Promise<Pick<ReviewQueue['items'][number], 'notBefore' | 'reasons'>> {
  const content = await contentOf(tx, { id: item.id });
  const earliest = notBefore(await interviewOf(tx, item.id));
  return {
    reasons: content ? [...(await reasonsFor(tx, { ...item, content }, now))] : [],
    notBefore: earliest?.toISOString() ?? null,
  };
}
