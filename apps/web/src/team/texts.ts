import type { wordsOfRecord } from '@rodnapamet/core/console/texts';
import type { Messages } from '../i18n/messages.ts';

/** Every text of the pages for our team. The words in it that change stand in braces. */
export type TeamTexts = Messages['team'];

/** What finding an account needs of them. */
export type SearchTexts = Pick<TeamTexts, 'find' | 'failed' | 'gone' | 'tooMany'>;

/** Every text of the page with the requests about data. */
export type DeskTexts = Messages['requestDesk'];

export type RecordWords = ReturnType<typeof wordsOfRecord>;

/** Puts words in their places. They can be a number, a role or a day. */
export const filled = (text: string, words: Readonly<Record<string, string | number>>): string =>
  Object.entries(words).reduce(
    (all, [name, word]) => all.replaceAll(`{${name}}`, () => String(word)),
    text,
  );
