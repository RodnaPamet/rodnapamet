import { birthday, type Day } from '../access/age.ts';
import type { Period } from '../visibility/person.ts';
import { periodOf, wrongOfDate, type ItemDate } from './when.ts';

/** What can be put into the archive. Films are not among them for now (decision D14). */
export const ITEM_KINDS = ['photo', 'album', 'document', 'book', 'audio', 'map'] as const;

export type ItemKind = (typeof ITEM_KINDS)[number];

/** Who has the original. A relative is not named, because nobody asked them. An institution is. */
export const ORIGINAL_HOLDERS = ['contributor', 'relative', 'institution', 'unknown'] as const;

export type OriginalHolder = (typeof ORIGINAL_HOLDERS)[number];

/**
 * Why we may show it (decision D5). Whoever owns a print does not own the right to show it, so "it is ours"
 * is not one of the answers.
 *
 * - "own_work": the contributor took, wrote, drew or recorded it.
 * - "expired": who made it has been dead for more than 70 years.
 * - "author_unknown": nobody knows who made it, it was never published, and it is older than 70 years.
 * - "permission": whoever has the rights has agreed in writing.
 */
export const RIGHTS = ['own_work', 'expired', 'author_unknown', 'permission'] as const;

export type Rights = (typeof RIGHTS)[number];

/** For so many years after a death, or after an unknown author made it, a work is protected. */
export const PROTECTED_YEARS = 70;

export const TITLE_LENGTH = { min: 3, max: 200 } as const;

/** Also of the note about the rights. */
export const LONGEST_NOTE = 300;

export const LONGEST_DESCRIPTION = 5000;

/** Of the date as it is written, or as the family tells it: "in the autumn before the big flood". */
export const LONGEST_DATE = 100;

export const LONGEST_HOLDER = 200;

/** A wedding procession or a march can lead through a few places. More of them say nothing about any. */
export const MOST_SETTLEMENTS = 10;

/** A school photograph can have a hundred children. */
export const MOST_MENTIONS = 150;

/** Nobody works on so many things at once, and no program can fill our tables with empty ones. */
export const MOST_DRAFTS = 100;

/** What nobody has sent and nobody has touched for so long is given up. */
export const DRAFT_DAYS = 365;

/** So long before that its contributor hears of it. */
export const DRAFT_ENDING_DAYS = 14;

/** To so many members somebody can show an item at the same time before everybody sees it. */
export const MOST_PRIVATE_LINKS = 10;

/** A private link that nobody has opened by then does not work any more. */
export const PRIVATE_LINK_DAYS = 14;

/** For so long after somebody has given their photographs away the contributor can add more of them. */
export const GIVER_DAYS = 90;

/** From among so many of those who have agreed last the contributor chooses whose photograph it is. */
export const GIVERS_AT_ONCE = 5;

/** What somebody has told us about an item. Until it is sent anything may still be missing. */
export interface ItemFacts {
  readonly kind: ItemKind;
  readonly title: string | null;
  readonly description: string | null;
  /** When it is from, in the words of the original or of the family. */
  readonly dated: string | null;
  readonly date: ItemDate | null;
  /** Ids of towns and villages. None if nobody knows where it was. */
  readonly settlements: readonly string[];
  readonly holder: OriginalHolder | null;
  /** Its name, if an institution has the original. */
  readonly institution: string | null;
  /** From where the contributor has it, or where it was printed. */
  readonly source: string | null;
  readonly rights: Rights | null;
  /** Who made it and when they died, or who has agreed and when. Only our team reads it. */
  readonly rightsNote: string | null;
  /** ISO 639, as in "bg" or "cu". Nothing if nobody speaks and nothing is written. */
  readonly language: string | null;
  /** Whether somebody who is alive, or may be, can be recognised or is named. The contributor says it. */
  readonly showsLiving: boolean | null;
}

export type PartOfItem = Exclude<keyof ItemFacts, 'description' | 'kind' | 'source'>;

/**
 * What still has to be told or put right before an item can be sent. How long the texts are is the business
 * of the contracts and of the database.
 */
export function wrongOfItem(facts: ItemFacts, today: Day): readonly PartOfItem[] {
  const { title, date, dated, settlements, holder, institution, rights, rightsNote } = facts;
  const isDate = date === null || wrongOfDate(date, today) === undefined;
  const when = date && isDate ? periodOf(date) : {};
  const isWrong: Readonly<Partial<Record<PartOfItem, boolean>>> = {
    title: title === null,
    dated: date !== null && dated === null,
    date: !isDate,
    settlements:
      new Set(settlements).size !== settlements.length || settlements.length > MOST_SETTLEMENTS,
    holder: holder === null,
    institution: (holder === 'institution') !== (institution !== null),
    rights: rights === null || !isOldEnough(rights, when, today),
    rightsNote: (rights === 'expired' || rights === 'permission') && rightsNote === null,
    language: facts.kind === 'audio' && facts.language === null,
    showsLiving: facts.showsLiving === null,
  };
  return PARTS.filter((part) => isWrong[part]);
}

/** Nobody makes anything after their death, and what nobody signed is free only once it is old. */
function isOldEnough(rights: Rights, { earliest, latest }: Period, today: Day): boolean {
  const free = birthday(today, -PROTECTED_YEARS);
  if (rights === 'expired') return earliest === undefined || earliest < free;
  return rights !== 'author_unknown' || (latest !== undefined && latest < free);
}

const PARTS = [
  'title',
  'dated',
  'date',
  'settlements',
  'holder',
  'institution',
  'rights',
  'rightsNote',
  'language',
  'showsLiving',
] as const satisfies readonly PartOfItem[];
