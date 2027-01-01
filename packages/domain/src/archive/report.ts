import { type Day, dayInBulgaria } from '../access/age.ts';
import { monthsAfter } from '../access/months.ts';
import { OBJECTION_MONTHS } from '../access/suspension.ts';

/** What can be wrong with something in the archive, in the words of whoever sees it. ADR 0060. */
export const REPORT_KINDS = [
  /** Somebody in it is alive. This hides the item at once, before one of us has looked. */
  'alive',
  /** It tells something private. */
  'privacy',
  /** It belongs to somebody who has not agreed. */
  'rights',
  /** What is told about it is not true. */
  'mistake',
  'unlawful',
  'other',
] as const;
export type ReportKind = (typeof REPORT_KINDS)[number];

/** How long the explanation is. Less than a few words tell us nothing. */
export const REPORT_WORDS = { min: 10, max: 2000 } as const;

/** Whether such a report hides an item before one of us has looked: a person is living until shown otherwise. */
export const hidesAtOnce = (kind: ReportKind): boolean => kind === 'alive';

/**
 * What has come of a report. Each says how the item is now, so we first do in the archive what is to be done, and
 * then answer. ADR 0061.
 */
export const REPORT_OUTCOMES = [
  /** It is not in the archive any more, or not until it is put right. */
  'not_shown',
  /** What was wrong is right now, and it stays. */
  'corrected',
  /** Nothing was wrong. */
  'unfounded',
] as const;
export type ReportOutcome = (typeof REPORT_OUTCOMES)[number];

/** How long our answer is. Whoever reported learns why, not only what. */
export const ANSWER_WORDS = { min: 10, max: 1000 } as const;

/** What can be said about an item that everybody sees, or that nobody sees. */
export const outcomesFor = (isShown: boolean): readonly ReportOutcome[] =>
  REPORT_OUTCOMES.filter((outcome) => (outcome === 'not_shown') !== isShown);

/** What of a report says whether its sender can still object. */
export interface AnsweredReport {
  readonly outcome: ReportOutcome | null;
  readonly answeredAt: Date | null;
  readonly objectedAt: Date | null;
}

/** The last day on which whoever reported can object to our answer: once, and while the item stays. */
export const lastDayToObject = (report: AnsweredReport): Day | null =>
  report.answeredAt && report.outcome !== 'not_shown' && !report.objectedAt
    ? monthsAfter(dayInBulgaria(report.answeredAt), OBJECTION_MONTHS)
    : null;
