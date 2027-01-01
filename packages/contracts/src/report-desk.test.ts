import { describe, expect, it } from 'vitest';
import { answerReport, listReports } from './report-desk.ts';

/** Has a valid check digit. It would belong to somebody born in 1875. */
const EGN = '7523169263';
const answer = { outcome: 'corrected', answer: 'Поправихме мястото.\n\nБлагодарим!' };
const wrongFields = (changes: object) =>
  answerReport.body
    .safeParse({ ...answer, ...changes })
    .error?.issues.map(({ path }) => path.join('.'));

describe('our answer to a report', () => {
  it('is taken as it was written', () => {
    expect(answerReport.body.parse(answer)).toEqual(answer);
  });

  it.each<[string, string, object]>([
    ['without what is done', 'outcome', { outcome: '' }],
    ['without a reason', 'answer', { answer: ' няма      ' }],
    ['with more than fits', 'answer', { answer: 'а'.repeat(1001) }],
    ['with an ЕГН', 'answer', { answer: `Номерът е ${EGN}.` }],
  ])('is refused %s', (_name, field, changes) => {
    expect(new Set(wrongFields(changes))).toEqual(new Set([field]));
  });
});

it('is asked for only when one says so', () => {
  expect(listReports.query.parse({})).toEqual({});
  expect(listReports.query.safeParse({ answered: 'no' }).success).toBe(false);
});
