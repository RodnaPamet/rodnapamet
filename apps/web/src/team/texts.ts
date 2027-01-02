import type { wordsOfRecord } from '@rodnapamet/core/console/texts';
import type { Messages } from '../i18n/messages.ts';

export { filled } from '../forms/filled.ts';

/** Every text of the pages for our team. The words in it that change stand in braces. */
export type TeamTexts = Messages['team'];

/** What finding an account needs of them. */
export type SearchTexts = Pick<TeamTexts, 'find' | 'failed' | 'gone' | 'tooMany'>;

/** What opening an account needs of them. */
export type OpeningTexts = Pick<
  TeamTexts,
  'failed' | 'gone' | 'tooMany' | 'opening' | 'opened' | 'account'
>;

/** What the page with the lost accounts needs of them, beside its own. */
export type RecoveryTexts = OpeningTexts & Pick<TeamTexts, 'checks' | 'close'>;

/** Every text of the page with the lost accounts. */
export type LostTexts = Messages['recoveries'];

/** Every text of the page with the consents of people who call. */
export type CallerTexts = Messages['callers'];

/** Every text of the page with the requests about data. */
export type DeskTexts = Messages['requestDesk'];

/** Every text of the page with the reports about the archive. */
export type ReportTexts = Messages['reportDesk'];

/** Every text of the page with those who are said to have died. */
export type DeathTexts = Messages['deathDesk'];

export type RecordWords = ReturnType<typeof wordsOfRecord>;

/** What opening an account needs of them. */
export type OpeningWords = Omit<RecordWords, 'actions'>;
