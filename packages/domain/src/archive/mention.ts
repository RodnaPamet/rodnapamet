import { birthday, type Day } from '../access/age.ts';
import { OLDEST_LIVING } from '../visibility/living.ts';
import type { Period } from '../visibility/person.ts';

/**
 * What somebody has to do with an item: they can be seen on it, are named in it, speak in it, or have made
 * it.
 */
export const MENTION_ROLES = ['shown', 'named', 'speaks', 'made'] as const;

export type MentionRole = (typeof MENTION_ROLES)[number];

/** What the contributor says. "unknown" is treated like "living". */
export const DECLARED = ['living', 'deceased', 'unknown'] as const;

export type Declared = (typeof DECLARED)[number];

export const MENTIONED_NAME = { min: 1, max: 150 } as const;

/** Thousandths of the width and of the height of the picture, from its upper left corner. */
export const POSITIONS = 1000;

/** Where in the item somebody is: a spot in a picture, or a moment in a recording. */
export type Position = { readonly x: number; readonly y: number } | { readonly second: number };

/** Somebody in an item of the archive, as the contributor names them. */
export interface Mention {
  readonly id: string;
  readonly role: MentionRole;
  /** As it is written on the back of the photo, or as the family says it: "баба Гана". */
  readonly name: string;
  readonly declared: Declared;
  /** The member who says so. */
  readonly declaredBy: string;
  /** Another member who says that they have died, or one of us. */
  readonly confirmedBy: string | null;
  readonly bornIn: number | null;
  readonly diedIn: number | null;
  readonly position: Position | null;
}

/** What cannot be right about somebody's years. */
export function wrongOfYears(
  { bornIn, diedIn, declared }: Pick<Mention, 'bornIn' | 'declared' | 'diedIn'>,
  today: Day,
): ('bornIn' | 'declared' | 'diedIn')[] {
  const now = yearOf(today);
  const isWrong = {
    bornIn: bornIn !== null && bornIn > now,
    diedIn: diedIn !== null && (diedIn > now || (bornIn !== null && diedIn < bornIn)),
    // Whoever has a year of death has died.
    declared: diedIn !== null && declared !== 'deceased',
  };
  return (['bornIn', 'diedIn', 'declared'] as const).filter((part) => isWrong[part]);
}

/** Whoever was born before this day has died. */
export const oldestBirthday = (today: Day): Day => birthday(today, -OLDEST_LIVING);

/**
 * Whether somebody has certainly died because of their age: they were born, or were already there when the
 * item was made, so long ago that hardly anybody has lived longer.
 */
export function isTooOldToLive(
  { bornIn }: Pick<Mention, 'bornIn'>,
  item: Period,
  today: Day,
): boolean {
  const bornBy = bornIn === null ? item.latest : `${String(bornIn)}-12-31`;
  return bornBy !== undefined && bornBy < oldestBirthday(today);
}

/**
 * Whether everybody may read the name: the person was born too long ago, or the contributor says that they
 * have died and somebody else says so too. Everybody else is living until shown otherwise.
 */
export const isGone = (mention: Mention, item: Period, today: Day): boolean =>
  isTooOldToLive(mention, item, today) ||
  (mention.declared === 'deceased' &&
    mention.confirmedBy !== null &&
    mention.confirmedBy !== mention.declaredBy);

const yearOf = (day: Day): number => Number(day.slice(0, 4));
