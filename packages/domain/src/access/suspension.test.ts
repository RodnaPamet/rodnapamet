import { describe, expect, it } from 'vitest';
import {
  EXPLANATION_LENGTH,
  OBJECTION_MONTHS,
  SUSPENSION_CAUSES,
  SUSPENSION_DAYS,
  SUSPENSION_GROUNDS,
} from './suspension.ts';

describe('a suspension', () => {
  it('says what was broken and how we came to know, as the Digital Services Act asks (art. 17)', () => {
    expect(SUSPENSION_GROUNDS).toEqual(['law', 'rules']);
    expect(SUSPENSION_CAUSES).toEqual(['report', 'team']);
    expect(EXPLANATION_LENGTH.min).toBeGreaterThan('Спам.'.length);
  });

  it('with a known end is over within a year', () => {
    expect(SUSPENSION_DAYS).toEqual({ min: 1, max: 365 });
  });

  it('can be objected to for the six months that the same law asks of larger sites (art. 20)', () => {
    expect(OBJECTION_MONTHS).toBeGreaterThanOrEqual(6);
  });
});
