import type { ReportKind, ReportOutcome } from './report.ts';
import { REPORT_KINDS, REPORT_OUTCOMES } from './report.ts';

/** How soon we answer a report. */
const WAITS = ['day', 'week', 'month', 'longer'] as const;
type Wait = (typeof WAITS)[number];

/**
 * What we count each year of what we do with the archive, for everybody to read. A name stays as it is for good, because
 * the years are compared.
 */
export const FIGURES = [
  ...REPORT_KINDS.map((kind) => `report.${kind}` as const),
  ...REPORT_OUTCOMES.map((outcome) => `answer.${outcome}` as const),
  ...WAITS.map((wait) => `answered.${wait}` as const),
  ...(['objection', 'objection.upheld'] as const),
  ...(['takedown.law', 'takedown.rules', 'takedown.report', 'takedown.team'] as const),
  ...(['removal', 'seal', 'suspension.law', 'suspension.rules'] as const),
] as const;

export type Figure = (typeof FIGURES)[number];

const DAY = 86_400_000;

/** Under which figure an answer counts that took this long. */
export function waitOf(sent: Date, answered: Date): `answered.${Wait}` {
  const days = (answered.getTime() - sent.getTime()) / DAY;
  if (days <= 1) return 'answered.day';
  if (days <= 7) return 'answered.week';
  return days <= 30 ? 'answered.month' : 'answered.longer';
}

/** The figures of a report that somebody sends, and of our answer to it. */
export const ofReport = (kind: ReportKind): Figure => `report.${kind}`;
export const ofAnswer = (outcome: ReportOutcome): Figure => `answer.${outcome}`;
