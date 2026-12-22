import type { Answers, Pages } from './measure.ts';

/** What one night found. The file of the last nights is a list of these. */
export interface Night {
  readonly date: string;
  readonly commit: string;
  /** By page: the time in which 95 of 100 visits were answered. The median of all runs. */
  readonly milliseconds: Readonly<Record<string, number>>;
  readonly slow: readonly string[];
}

export function median(values: readonly number[]): number {
  const sorted = values.toSorted((a, b) => a - b);
  const middle = sorted[Math.floor(sorted.length / 2)];
  if (middle === undefined || sorted.length % 2 === 0) {
    throw new Error('The middle needs an odd number of runs.');
  }
  return middle;
}

/** One run can meet a busy computer. The middle of several does not care about that. */
export function judge(
  pages: Pages,
  runs: readonly Answers[],
): Pick<Night, 'milliseconds' | 'slow'> {
  const milliseconds = Object.fromEntries(
    Object.keys(pages).map((page) => [
      page,
      median(runs.map((answers) => answers[page]?.milliseconds ?? NaN)),
    ]),
  );
  // Written this way, a missing number counts as slow.
  const slow = Object.entries(pages)
    .filter(([page, { limit }]) => !((milliseconds[page] ?? NaN) <= limit))
    .map(([page]) => page);
  return { milliseconds, slow };
}

/** Pages that were slow tonight and also the night before. A single bad night can be an accident. */
export const alarming = (tonight: Night, before: Night | undefined) =>
  tonight.slow.filter((page) => before?.slow.includes(page));
