import type { DraftWish, OwnItemPage } from '@rodnapamet/contracts';
import { isTooOldToLive, periodOf } from '@rodnapamet/domain';
import { ask } from '../forms/ask.ts';
import type { Keep } from './questions/Step.tsx';

/** What the server tells of an item, in the form in which it wants to hear it again. */
export const draftOf = ({ facts, giver, mentions, files }: OwnItemPage): DraftWish => ({
  ...facts,
  giver,
  mentions: mentions.map(({ id, role, name, declared, bornIn, diedIn, position }) => ({
    ...{ id, role, name, declared: declared ?? 'unknown' },
    ...{ bornIn: bornIn ?? null, diedIn: diedIn ?? null, position: position ?? null },
  })),
  hidden: files.flatMap(({ id, hidden }) =>
    hidden.length > 0 ? [{ file: id, places: hidden }] : [],
  ),
});

/** Of these a form has one at a time. */
const LISTS = ['mentions', 'chapters', 'speakers'];

/** "mentions.0.bornIn" is the field "bornIn" of a form with one person in it, and "date.edtf" is "date". */
const fieldOf = (name: string): string => {
  const [first = name, ...others] = name.split('.');
  return LISTS.includes(first) ? (others.at(-1) ?? first) : first;
};

/** Whether everybody has died who can be seen, because it is from so long ago. */
export const isLongAgo = ({ date }: Pick<DraftWish, 'date'>): boolean =>
  date !== null &&
  isTooOldToLive({ bornIn: null }, periodOf(date), new Date().toISOString().slice(0, 10));

/** What follows from the date for the question about living people, which is not asked about old photographs. */
function withAge(draft: DraftWish, wasLongAgo: boolean): DraftWish {
  if (isLongAgo(draft)) return { ...draft, showsLiving: false, hidden: [] };
  return wasLongAgo ? { ...draft, showsLiving: null } : draft;
}

/** Sends a draft as a whole. "onKept" hears what the server has now. */
export async function put<Draft extends object>(
  path: string,
  next: Draft,
  onKept: (draft: Draft) => void,
): ReturnType<Keep<Draft>> {
  const answer = await ask('PUT', path, next);
  if (answer.outcome === 'done') {
    onKept(next);
    return 'kept';
  }
  if (answer.outcome === 'wrong') return { wrong: answer.fields.map(fieldOf) };
  if (answer.outcome === 'tooMany' || answer.outcome === 'failed') return answer.outcome;
  return 'moved';
}

/** Keeps a draft with the changes. */
export const keeperOf =
  (path: string, draft: DraftWish, onKept: (draft: DraftWish) => void): Keep =>
  (changes) =>
    put(path, withAge({ ...draft, ...changes }, isLongAgo(draft)), onKept);
