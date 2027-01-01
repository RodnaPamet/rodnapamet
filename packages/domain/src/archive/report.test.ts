import { describe, expect, it } from 'vitest';
import {
  ANSWER_WORDS,
  hidesAtOnce,
  lastDayToObject,
  outcomesFor,
  REPORT_KINDS,
  REPORT_OUTCOMES,
  REPORT_WORDS,
} from './report.ts';

describe('a report about an item', () => {
  it('hides it at once only when somebody in it is alive', () => {
    expect(REPORT_KINDS.filter(hidesAtOnce)).toEqual(['alive']);
  });

  it('is explained in a few words, or in a page of them', () => {
    expect(REPORT_WORDS).toEqual({ min: 10, max: 2000 });
  });
});

describe('our answer to a report', () => {
  it('says how the item is now', () => {
    expect(outcomesFor(true)).toEqual(['corrected', 'unfounded']);
    expect(outcomesFor(false)).toEqual(['not_shown']);
  });

  it('is explained in a few words', () => {
    expect(ANSWER_WORDS).toEqual({ min: 10, max: 1000 });
  });

  const answeredAt = new Date('2027-08-30T22:30:00Z');

  it('can be objected to for six months, by the day in Bulgaria', () => {
    const first = { answeredAt, objectedAt: null };
    expect(REPORT_OUTCOMES.map((outcome) => lastDayToObject({ ...first, outcome }))).toEqual([
      null,
      '2028-02-29',
      '2028-02-29',
    ]);
  });

  it('can be objected to once, and not before it is there', () => {
    const outcome = 'unfounded';
    expect(lastDayToObject({ outcome, answeredAt, objectedAt: answeredAt })).toBeNull();
    expect(lastDayToObject({ outcome: null, answeredAt: null, objectedAt: null })).toBeNull();
  });
});
