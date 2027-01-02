import {
  COVER_REASONS,
  MOST_MENTIONS,
  MOST_SETTLEMENTS,
  MOST_SPEAKERS,
  periodOf,
  type CoverReason,
  type Day,
  type ItemFacts,
  type ItemState,
  type Mention,
  type Period,
  type Position,
} from '@rodnapamet/domain';
import type { MentionToJudge } from '@rodnapamet/db';
import type { ItemTables } from './move.ts';

/** An item as it is kept, with everybody who is mentioned in it. Not for the eyes of others. */
export interface ItemContent {
  readonly state: Exclude<ItemState, 'removed'>;
  readonly changedAt: Date;
  /** The consent of whoever has given it to the contributor. Nothing if it is the contributor's own. */
  readonly giver: string | null;
  /** When one of us has last covered a part of it, and for what reasons since the beginning. */
  readonly covered: { readonly at: Date; readonly reasons: readonly CoverReason[] } | null;
  readonly facts: ItemFacts;
  readonly when: Period;
  readonly mentions: readonly Mention[];
}

const FACTS = {
  ...{ kind: true, title: true, description: true, dated: true, dateEdtf: true, calendar: true },
  ...{ holder: true, institution: true, source: true, rights: true, rightsNote: true },
  ...{ language: true, showsLiving: true },
} as const;

export const MENTION = {
  ...{ id: true, role: true, name: true, declared: true, declaredBy: true, confirmedBy: true },
  ...{ bornIn: true, diedIn: true, x: true, y: true, second: true },
} as const;

/** Reads an item. Nothing if there is none, or if it has been removed. */
export async function contentOf(
  tx: ItemTables,
  which: { readonly id: string; readonly memberId?: string },
): Promise<ItemContent | undefined> {
  const { id } = which;
  const item = await tx.archiveItem.findFirst({
    where: which,
    select: {
      ...FACTS,
      ...{ state: true, changedAt: true, giver: true, coveredAt: true, coveredFor: true },
    },
  });
  if (!item || item.state === 'removed') return undefined;
  const places = await tx.itemSettlement.findMany({
    where: { itemId: id },
    select: { settlement: true },
    orderBy: { settlement: 'asc' },
    take: MOST_SETTLEMENTS,
  });
  const { state, changedAt, giver, coveredAt, coveredFor, dateEdtf, calendar, ...facts } = item;
  const date = dateEdtf === null ? null : { edtf: dateEdtf, calendar };
  return {
    ...{ state, changedAt, giver, when: date ? periodOf(date) : {} },
    covered: coveredAt && {
      at: coveredAt,
      reasons: COVER_REASONS.filter((reason) => coveredFor.includes(reason)),
    },
    mentions: await mentionsOf(tx, id),
    facts: { ...facts, date, settlements: places.map(({ settlement }) => settlement) },
  };
}

export async function mentionsOf(tx: ItemTables, itemId: string): Promise<readonly Mention[]> {
  const found = await tx.personMention.findMany({
    where: { itemId },
    select: MENTION,
    orderBy: { id: 'asc' },
    take: MOST_MENTIONS + MOST_SPEAKERS,
  });
  return found.map(mentionIn);
}

/** Somebody in an item, from the columns that they are kept in. */
export const mentionIn = ({ x, y, second, ...mention }: MentionToJudge): Mention => ({
  ...mention,
  position: positionOf(x, y, second),
});

function positionOf(x: number | null, y: number | null, second: number | null): Position | null {
  if (x !== null && y !== null) return { x, y };
  return second === null ? null : { second };
}

/** The columns for what somebody tells of an item. The date must have been looked at before. */
export function columnsOf(facts: ItemFacts) {
  const { kind, title, description, holder, institution, source } = facts;
  const { rights, rightsNote, language, showsLiving } = facts;
  return {
    ...{ kind, title, description, holder, institution, source },
    ...{ rights, rightsNote, language, showsLiving },
    ...columnsOfDate(facts),
  };
}

/** The columns for when it was made: as it was written, and as it is sorted. */
export function columnsOfDate({ dated, date }: Pick<ItemFacts, 'dated' | 'date'>) {
  const { earliest, latest } = date ? periodOf(date) : {};
  return {
    ...{ dated, dateEdtf: date?.edtf ?? null, calendar: date?.calendar ?? null },
    ...{ earliest: dayFor(earliest), latest: dayFor(latest) },
  };
}

const dayFor = (day: Day | undefined) => (day === undefined ? null : new Date(day));

/** Where somebody stands or speaks, in the columns of a mention. */
export function columnsOfPosition(position: Position | null) {
  if (position === null) return { x: null, y: null, second: null };
  return 'second' in position
    ? { x: null, y: null, second: position.second }
    : { x: position.x, y: position.y, second: null };
}
