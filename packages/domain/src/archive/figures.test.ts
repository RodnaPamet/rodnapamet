import { expect, it } from 'vitest';
import { FIGURES, ofAnswer, ofReport, waitOf } from './figures.ts';

const HOUR = 3_600_000;

it.each([
  [0, 'answered.day'],
  [24, 'answered.day'],
  [25, 'answered.week'],
  [7 * 24, 'answered.week'],
  [7 * 24 + 1, 'answered.month'],
  [30 * 24, 'answered.month'],
  [30 * 24 + 1, 'answered.longer'],
])('an answer after %i hours counts as %s', (hours, figure) => {
  const sent = new Date('2027-03-01T08:00:00Z');
  expect(waitOf(sent, new Date(sent.getTime() + hours * HOUR))).toBe(figure);
});

it('every figure has a name of its own, and a report and its answer are among them', () => {
  expect(new Set(FIGURES).size).toBe(FIGURES.length);
  expect(FIGURES).toContain(ofReport('alive'));
  expect(FIGURES).toContain(ofAnswer('corrected'));
});
