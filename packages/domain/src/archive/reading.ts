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
 * The text of a page as we keep it, whoever wrote it down. Each line stays a line, as on the page, so that both can be
 * read side by side. No line begins or ends with a space, and no more than one empty line follows another.
 */
export const pageText = (raw: string): string =>
  raw
    .normalize('NFC')
    .split(/\r?\n|[\u2028\u2029\f\v]/u)
    .map((line) =>
      line
        .replace(/(?!\t)[\p{Cc}\p{Cf}]/gu, '')
        .replace(/\s+/gu, ' ')
        .trim(),
    )
    .join('\n')
    .replace(/\n{3,}/gu, '\n\n')
    .trim();

/** The text of a page from what a program has read on it. */
export function readingOf(raw: string): Reading {
  const clean = pageText(raw);
  const safe = withoutEgn(clean);
  return { text: withOldLetters(safe).slice(0, MOST_READ), hidesNumber: safe !== clean };
}
