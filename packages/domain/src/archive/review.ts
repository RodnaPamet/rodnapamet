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

/**
 * What one of us has to have done before everybody sees an item. They tick each of them, and it stays written down
 * beside the decision.
 *
 * - "words": to read all that was told of it. Nobody living is named there, and no ЕГН stands there.
 * - "pictures": to look at each picture and each page. No ЕГН, no address of today and nobody's papers are on them.
 * - "living": to see that whoever can be recognised and may be alive has agreed, or that their face is covered.
 * - "sound": to listen to all of it. Whoever does not speak themselves and may be alive is muted.
 * - "consent": to hear or read how each speaker agrees. If it is doubtful that they have understood, nobody hears them.
 * - "rights": to read why we may show it.
 * - "double": to compare it with the item that has the very same file.
 */
export const REVIEW_CHECKS = [
  'words',
  'pictures',
  'living',
  'sound',
  'consent',
  'rights',
  'double',
] as const;

export type ReviewCheck = (typeof REVIEW_CHECKS)[number];

/** Which of them an item needs. A voice is covered by its consent, a face by its own. */
export function checksFor(
  kind: ItemKind,
  reasons: readonly ReviewReason[],
): readonly ReviewCheck[] {
  const isHeard = kind === 'audio';
  const needed: Readonly<Record<ReviewCheck, boolean>> = {
    words: true,
    pictures: !isHeard,
    living: !isHeard && (reasons.includes('living') || reasons.includes('child')),
    sound: isHeard,
    consent: isHeard,
    rights: reasons.includes('rights'),
    double: reasons.includes('double'),
  };
  return REVIEW_CHECKS.filter((check) => needed[check]);
}

/** What becomes of an item once somebody has looked at it. */
export const ITEM_OUTCOMES = ['published', 'sent_back'] as const;

export type ItemOutcome = (typeof ITEM_OUTCOMES)[number];

/** Why an item goes back to its contributor, who reads it and can send the item again. "other" says it in words. */
export const RETURN_REASONS = [
  'living_person',
  'consent_doubtful',
  'personal_number',
  'rights_unclear',
  'facts_unclear',
  'poor_quality',
  'double',
  'not_for_archive',
  'other',
] as const;

export type ReturnReason = (typeof RETURN_REASONS)[number];

/** Why one of us covers a place in a picture or mutes a moment of a recording. Everything else the contributor changes. */
export const COVER_REASONS = [
  'living_person',
  'consent_doubtful',
  'personal_number',
] as const satisfies readonly ReturnReason[];

export type CoverReason = (typeof COVER_REASONS)[number];

/** What one of us adds in their own words. */
export const RETURN_WORDS = { min: 10, max: 1000 } as const;

/** Whether the reasons alone tell somebody what to do. */
export const isExplained = (reasons: readonly ReturnReason[], words: string | null): boolean =>
  words !== null || !reasons.includes('other');

/** For how long nobody else can decide about an item that one of us has begun to look at. */
export const HOURS_TO_REVIEW = 24;

/** After so many items that everybody can see we trust a member with the next ones (decision D4). */
export const ACCEPTED_BEFORE_TRUST = 5;

/** Without a year of birth or a date the contributor's word about living people has to be enough. */
function wasChild({ bornIn, role }: Mention, { earliest }: Period): boolean {
  if (bornIn === null || !earliest || role === 'made') return false;
  return Number(earliest.slice(0, 4)) - bornIn <= GROWN_UP;
}
