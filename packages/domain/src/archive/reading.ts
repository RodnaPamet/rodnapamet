import { withOldLetters } from '../orthography/misread.ts';
import { withoutEgn } from '../privacy/egn.ts';

/** The page of a large newspaper has 30,000 signs. The database holds no more than this either. */
export const MOST_READ = 100_000;

/** What stands in the small picture of our own with which we find out whether a program can read. */
export const TWO_WORDS = 'Родна памет';

export interface Reading {
  readonly text: string;
  /** Whether there was a ЕГН. The text holds a mark in its place. */
  readonly hidesNumber: boolean;
}

/**
 * The text of a page from what a program has read on it. Each line stays a line, as on the page, so that both can be
 * read side by side.
 */
export function readingOf(raw: string): Reading {
  const lines = raw
    .normalize('NFC')
    .split(/\r?\n|[\u2028\u2029\f\v]/u)
    .map((line) =>
      line
        .replace(/(?!\t)[\p{Cc}\p{Cf}]/gu, '')
        .replace(/\s+/gu, ' ')
        .trim(),
    );
  const clean = lines
    .join('\n')
    .replace(/\n{3,}/gu, '\n\n')
    .trim();
  const safe = withoutEgn(clean);
  return { text: withOldLetters(safe).slice(0, MOST_READ), hidesNumber: safe !== clean };
}
