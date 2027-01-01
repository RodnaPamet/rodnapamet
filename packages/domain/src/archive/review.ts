import { GROWN_UP, type Day } from '../access/age.ts';
import type { Period } from '../visibility/person.ts';
import type { ItemKind, Rights } from './item.ts';
import { isTooOldToLive, type Mention } from './mention.ts';

/**
 * Why one of us has to look at an item before everybody sees it (decision D4).
 *
 * - "new_contributor": we do not know the contributor's work yet.
 * - "watched": one of us has sent it back or hidden it before, or somebody on it has taken their consent back.
 * - "living": somebody who may be alive can be recognised or is named.
 * - "child": somebody was under 18 when it was made. For the dead this holds as well.
 * - "recording": somebody has to listen to it.
 * - "recent_document": it was written after 1950, or nobody knows when.
 * - "personal_number": a program has read a ЕГН on it.
 * - "rights": a person has to read why we may show it.
 * - "double": everybody can already see the very same file in another item.
 */
export const REVIEW_REASONS = [
  'new_contributor',
  'watched',
  'living',
  'child',
  'recording',
  'recent_document',
  'personal_number',
  'rights',
  'double',
] as const;

export type ReviewReason = (typeof REVIEW_REASONS)[number];

/** What was written later speaks of people who live, of their health, their money and their numbers. */
const LAST_OLD_DAY: Day = '1950-12-31';

/** What a program reads. An album holds pictures, and a map speaks of nobody. */
export const WRITTEN: readonly ItemKind[] = ['document', 'book'];

/** What the contributor made themselves, or what is old, needs no more than their word. */
const ON_THEIR_WORD: readonly (Rights | null)[] = ['own_work', 'expired'];

export interface Sent {
  readonly kind: ItemKind;
  readonly when: Period;
  readonly rights: Rights | null;
  readonly showsLiving: boolean | null;
  readonly mentions: readonly Mention[];
  /** Whether one of us has sent it back or hidden it before. */
  readonly isWatched: boolean;
  /** Whether the very same file is in an item that everybody can see. */
  readonly isDouble: boolean;
  /** Whether a program has read a ЕГН in one of its files. */
  readonly holdsNumber: boolean;
  /** Whether the contributor may publish without a review. */
  readonly isTrusted: boolean;
}

/** Every reason that there is. With none of them the item is published as soon as its files are ready. */
export function reviewReasons(sent: Sent, today: Day): readonly ReviewReason[] {
  const { kind, when, rights, showsLiving, mentions } = sent;
  const mayLive = (mention: Mention) =>
    mention.declared !== 'deceased' && !isTooOldToLive(mention, when, today);
  const holds: Readonly<Record<ReviewReason, boolean>> = {
    new_contributor: !sent.isTrusted,
    watched: sent.isWatched,
    living: showsLiving !== false || mentions.some(mayLive),
    child: mentions.some(
      (mention) => wasChild(mention, when) && !isTooOldToLive(mention, when, today),
    ),
    recording: kind === 'audio',
    recent_document: WRITTEN.includes(kind) && !(when.latest && when.latest <= LAST_OLD_DAY),
    personal_number: sent.holdsNumber,
    rights: !ON_THEIR_WORD.includes(rights),
    double: sent.isDouble,
  };
  return REVIEW_REASONS.filter((reason) => holds[reason]);
}

/**
 * Whether what somebody whom we trust corrects on an item takes effect before one of us has read it. That is so
 * where they could publish such an item without us. By which right we show it has been read already.
 */
export const isCorrectedFreely = (
  item: Omit<Sent, 'isDouble' | 'isTrusted'>,
  today: Day,
): boolean =>
  reviewReasons({ ...item, isDouble: false, isTrusted: true }, today).every(
    (reason) => reason === 'rights',
  );

/** Without a year of birth or a date the contributor's word about living people has to be enough. */
function wasChild({ bornIn, role }: Mention, { earliest }: Period): boolean {
  if (bornIn === null || !earliest || role === 'made') return false;
  return Number(earliest.slice(0, 4)) - bornIn <= GROWN_UP;
}
