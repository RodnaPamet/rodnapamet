import { ITEMS_AT_ONCE } from '@rodnapamet/contracts';
import type { Database } from '@rodnapamet/db';
import type { ItemKind, Member, SuspensionCause, SuspensionGround } from '@rodnapamet/domain';

/** Why one of us has taken an item down. */
export interface Takedown {
  readonly takenDownAt: Date;
  readonly ground: SuspensionGround;
  readonly cause: SuspensionCause;
  readonly explanation: string;
}

/** What its contributor learns of it. Who it was they do not learn. */
export interface OwnTakedown extends Takedown {
  readonly item: string;
  readonly kind: ItemKind;
  readonly sentAt: Date;
  readonly title: string | null;
  readonly removedAt: Date | null;
}

/**
 * Of what the member has brought: what one of us has taken down, and what another one has removed then. Left out is what
 * is back on the site or with the member, and what they have removed themselves.
 */
export async function listTakedowns(
  member: Member,
  { database }: { readonly database: Database },
): Promise<OwnTakedown[]> {
  const found = await database.withViewer(member, (tx) =>
    tx.itemTakedown.findMany({
      where: {
        memberId: member.id,
        OR: [
          { endedAt: null, item: { state: 'hidden' } },
          { endedAt: { not: null }, item: { state: 'removed' } },
        ],
      },
      orderBy: { takenDownAt: 'desc' },
      take: ITEMS_AT_ONCE,
      select: {
        ...{ itemId: true, takenDownAt: true, ground: true, cause: true, explanation: true },
        ...{
          endedAt: true,
          item: { select: { kind: true, sentAt: true, title: true, changedAt: true } },
        },
      },
    }),
  );
  return found.flatMap(({ itemId, item, endedAt, ...takedown }) => {
    const { kind, sentAt, title, changedAt } = item;
    // Reasons that ended earlier than the item were not those for which it was removed.
    const isLast = endedAt === null || endedAt.getTime() === changedAt.getTime();
    if (!sentAt || !isLast) return [];
    return [{ ...takedown, item: itemId, kind, sentAt, title, removedAt: endedAt }];
  });
}
