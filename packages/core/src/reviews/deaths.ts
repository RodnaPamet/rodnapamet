import {
  DEATHS_AT_ONCE,
  Refusal,
  type DeathConfirmation,
  type Deaths,
  type DeathsWish,
  type OpenedDeath,
} from '@rodnapamet/contracts';
import { lockItem, standingNow, type SignedIn, type SystemTransaction } from '@rodnapamet/db';
import { dayInBulgaria, isGone, may, MOST_SETTLEMENTS, oldestBirthday } from '@rodnapamet/domain';
import { contentOf } from '../archive/content.ts';
import { writeDown } from '../audit.ts';
import { firstOf } from '../corrections/page.ts';
import type { StaffTools } from '../staff.ts';
import { holdContributor, mayReview } from './item.ts';

const LISTED = {
  ...{ id: true, role: true },
  item: { select: { id: true, kind: true, title: true } },
} as const;

/** Whom the contributor says to have died, and nobody else yet. What was born too long ago needs nobody's word. */
const isDoubtful = (now: Date) => {
  const day = oldestBirthday(dayInBulgaria(now));
  return {
    declared: 'deceased' as const,
    confirmedBy: null,
    OR: [
      { bornIn: { gte: Number(day.slice(0, 4)) } },
      { bornIn: null, item: { OR: [{ latest: null }, { latest: { gte: new Date(day) } }] } },
    ],
  };
};

/**
 * The people in published items whose names nobody can read, because only the contributor says that they have died. It
 * leaves out what whoever asks may not review.
 */
export const listDeaths = (
  who: SignedIn,
  { after }: DeathsWish,
  { database, clock }: StaffTools,
): Promise<Deaths> =>
  database.withSystem('List deaths that nobody has confirmed', async (tx) => {
    const now = clock.now();
    const standing = await standingNow(tx, who, now);
    if (!may(standing, 'review_item', null)) throw new Refusal('forbidden');
    const found = await tx.personMention.findMany({
      where: {
        AND: [
          isDoubtful(now),
          {
            memberId: { not: who.member.id },
            item: {
              state: 'published',
              settlements: { none: { settlement: { in: [...(standing?.stewardOf ?? [])] } } },
            },
          },
        ],
      },
      orderBy: { id: 'asc' },
      select: LISTED,
      ...(after !== undefined && { cursor: { id: after }, skip: 1 }),
      take: DEATHS_AT_ONCE + 1,
    });
    const { shown, next } = firstOf(found, DEATHS_AT_ONCE);
    return { deaths: [...shown], next };
  });

/** Who it is. Every opening is written down, because they may be alive. */
export const openDeath = (
  who: SignedIn,
  id: string,
  { database, clock }: StaffTools,
): Promise<OpenedDeath> =>
  database.withSystem('Show one of us who is said to have died', async (tx) => {
    const { item, name, bornIn, diedIn, role } = await findToConfirm(tx, who, id, clock.now());
    // Before the answer leaves us: what cannot be written down is not shown.
    await writeDown(database, who.member, { action: 'death_opened', item: item.id });
    const { kind, title } = item;
    return { id, role, item: { id: item.id, kind, title }, name, bornIn, diedIn };
  });

/** One of us says it too, and how they know. From then on everybody reads the name. */
export const confirmDeath = (
  who: SignedIn,
  { id, knownFrom }: DeathConfirmation & { readonly id: string },
  { database, clock }: StaffTools,
): Promise<void> =>
  database.withSystem('Confirm that somebody in an item has died', async (tx) => {
    const now = clock.now();
    const about = await tx.personMention.findUnique({ where: { id }, select: { itemId: true } });
    if (about) {
      // Nobody reports in the meantime that they are alive.
      await holdContributor(tx, about.itemId);
      await lockItem(tx, about.itemId);
    }
    const { item } = await findToConfirm(tx, who, id, now);
    await tx.personMention.updateMany({ where: { id }, data: { confirmedBy: who.member.id } });
    await writeDown(database, who.member, {
      ...{ action: 'death_confirmed', item: item.id, reason: knownFrom },
    });
  });

/** Somebody in an item whose death waits for a second word, for somebody who may give it. */
async function findToConfirm(tx: SystemTransaction, who: SignedIn, id: string, now: Date) {
  const found = await tx.personMention.findUnique({
    where: { id },
    select: {
      ...{ role: true, name: true, bornIn: true, diedIn: true },
      item: {
        select: {
          ...{ id: true, memberId: true, kind: true, title: true, state: true },
          settlements: { select: { settlement: true }, take: MOST_SETTLEMENTS },
        },
      },
    },
  });
  const standing = await standingNow(tx, who, now);
  const settlements = found?.item.settlements.map(({ settlement }) => settlement) ?? [];
  const about = found && { memberId: found.item.memberId, settlements };
  if (!mayReview(standing, who.member.id, about ?? undefined)) throw new Refusal('forbidden');
  if (!found) throw new Refusal('not_found');
  const { item } = found;
  const content = await contentOf(tx, { id: item.id });
  const mention = content?.mentions.find((one) => one.id === id);
  const waits =
    content &&
    mention?.declared === 'deceased' &&
    !isGone(mention, content.when, dayInBulgaria(now));
  if (!waits || !IN_SIGHT.includes(item.state)) throw new Refusal('conflict');
  return found;
}

/** A draft is its contributor's alone. */
const IN_SIGHT: readonly string[] = ['in_review', 'published', 'hidden'];
