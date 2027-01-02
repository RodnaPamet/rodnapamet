import type { OpenedReport } from '@rodnapamet/contracts';
import type { ReportOutcome } from '@rodnapamet/domain';

/** What has to be read of a report to tell what has been said about it since it was sent. */
export const ANSWERS = {
  ...{ outcome: true, answer: true, answeredAt: true, objection: true, objectedAt: true },
  ...{ finalOutcome: true, finalAnswer: true, reconsideredAt: true },
} as const;

export interface AnswersRow {
  readonly outcome: ReportOutcome | null;
  readonly answer: string | null;
  readonly answeredAt: Date | null;
  readonly objection: string | null;
  readonly objectedAt: Date | null;
  readonly finalOutcome: ReportOutcome | null;
  readonly finalAnswer: string | null;
  readonly reconsideredAt: Date | null;
}

type Answers = OpenedReport['answers'];

/** An answer is whole or not there: the database takes care of that. */
const answerOf = (at: Date | null, outcome: ReportOutcome | null, text: string | null): Answers =>
  at && outcome && text ? [{ answeredAt: at.toISOString(), outcome, text }] : [];

/** What we have answered, the first answer first, and what whoever reported says to it. */
export const answersTo = (row: AnswersRow): Pick<OpenedReport, 'answers' | 'objection'> => ({
  answers: [
    ...answerOf(row.answeredAt, row.outcome, row.answer),
    ...answerOf(row.reconsideredAt, row.finalOutcome, row.finalAnswer),
  ],
  objection:
    row.objectedAt && row.objection
      ? { objectedAt: row.objectedAt.toISOString(), text: row.objection }
      : null,
});
