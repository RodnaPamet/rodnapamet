import type { Day } from '../access/age.ts';
import { wrongOfYears, type Mention } from './mention.ts';

/**
 * How somebody knows who is in a picture of somebody else. They choose it and write nothing, so nobody can use it to
 * write to whoever has brought the picture.
 */
export const RECOGNISED_FROM = ['relative', 'acquaintance', 'told', 'written'] as const;

export type RecognisedFrom = (typeof RECOGNISED_FROM)[number];

/** So many people can a member name in one item, and in all of them together, before somebody has decided about them. */
export const MOST_RECOGNISED = { inItem: 10, altogether: 50 } as const;

/**
 * So many days whoever has brought a picture is the only one who decides who is in it. If they have said nothing by
 * then, our team decides.
 */
export const CONTRIBUTOR_DAYS = 30;

/** What cannot be right about the years of somebody who has died. */
export const wrongOfRecognised = (
  years: Pick<Mention, 'bornIn' | 'diedIn'>,
  today: Day,
): ('bornIn' | 'diedIn')[] => {
  const wrong = wrongOfYears({ ...years, declared: 'deceased' }, today);
  return (['bornIn', 'diedIn'] as const).filter((part) => wrong.includes(part));
};
