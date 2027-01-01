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
