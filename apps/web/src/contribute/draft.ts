import type { DraftWish, OwnItemPage } from '@rodnapamet/contracts';
import { ask } from '../forms/ask.ts';
import type { Keep } from './questions/Step.tsx';

/** What the server tells of an item, in the form in which it wants to hear it again. */
export const draftOf = ({ facts, mentions }: OwnItemPage): DraftWish => ({
  ...facts,
  mentions: mentions.map(({ id, role, name, declared, bornIn, diedIn, position }) => ({
    ...{ id, role, name, declared: declared ?? 'unknown' },
    ...{ bornIn: bornIn ?? null, diedIn: diedIn ?? null, position: position ?? null },
  })),
});

/** "mentions.0.bornIn" is the field "bornIn" of a form with one person in it, and "date.edtf" is "date". */
const fieldOf = (name: string): string => {
  const parts = name.split('.');
  return (parts[0] === 'mentions' ? parts.at(-1) : parts[0]) ?? name;
};

/** Keeps a draft as a whole, with the changes. "onKept" hears what the server has now. */
export const keeperOf =
  (path: string, draft: DraftWish, onKept: (draft: DraftWish) => void): Keep =>
  async (changes) => {
    const next = { ...draft, ...changes };
    const answer = await ask('PUT', path, next);
    if (answer.outcome === 'done') {
      onKept(next);
      return 'kept';
    }
    if (answer.outcome === 'wrong') return { wrong: answer.fields.map(fieldOf) };
    if (answer.outcome === 'tooMany' || answer.outcome === 'failed') return answer.outcome;
    return 'moved';
  };
