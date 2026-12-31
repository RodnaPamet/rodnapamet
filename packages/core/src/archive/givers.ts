import type { ViewerTransaction } from '@rodnapamet/db';
import { GIVER_DAYS, GIVERS_AT_ONCE, type ConsentGiven, type Member } from '@rodnapamet/domain';

/**
 * Somebody without an account who has given photographs or documents to a member for the archive. Who they are is known
 * only to this member.
 */
export interface Giver {
  readonly id: string;
  readonly way: ConsentGiven;
  readonly givenAt: Date;
}

type Consents = Pick<ViewerTransaction, 'consent'>;

const GIVER = { id: true, way: true, givenAt: true } as const;

const DAY = 24 * 60 * 60 * 1000;

/** Those whose photographs this member can still add to the archive. */
const thatGiveTo = ({ id }: Member, now: Date) =>
  ({
    purpose: 'lent',
    takenBy: id,
    withdrawal: null,
    givenAt: { gte: new Date(now.getTime() - GIVER_DAYS * DAY) },
  }) as const;

/** From among whom the member chooses, the last one first, and whoever stands behind the item today. */
export async function giversFor(
  tx: Consents,
  member: Member,
  { giver, now }: { readonly giver: string | null; readonly now: Date },
): Promise<readonly Giver[]> {
  const last = await tx.consent.findMany({
    where: thatGiveTo(member, now),
    select: GIVER,
    orderBy: [{ givenAt: 'desc' }, { id: 'desc' }],
    take: GIVERS_AT_ONCE,
  });
  if (giver === null || last.some(({ id }) => id === giver)) return last;
  const own = await tx.consent.findFirst({
    where: { id: giver, withdrawal: null },
    select: GIVER,
  });
  return own ? [...last, own] : last;
}

/** Whether somebody has given something to this member not long ago, and still agrees. */
export const hasGiven = async (
  tx: Consents,
  member: Member,
  { giver, now }: { readonly giver: string; readonly now: Date },
): Promise<boolean> =>
  (await tx.consent.count({ where: { ...thatGiveTo(member, now), id: giver } })) > 0;

/** Whether an item is the contributor's own, or whoever has given it still agrees. */
export const isStoodBehind = async (tx: Consents, giver: string | null): Promise<boolean> =>
  giver === null || (await tx.consent.count({ where: { id: giver, withdrawal: null } })) > 0;
