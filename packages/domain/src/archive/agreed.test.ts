import { describe, expect, it } from 'vitest';
import { worthOf, type GivenConsent } from './agreed.ts';

const at = (hour: number) => new Date(Date.UTC(2026, 11, 31, hour));

const given = (from: number, to?: number): GivenConsent => ({
  givenAt: at(from),
  endedAt: to === undefined ? null : at(to),
});

const worth = (
  one: GivenConsent,
  others: readonly GivenConsent[] = [],
  lastPicture: Date | null = at(1),
) => worthOf(one, { others: [one, ...others], lastPicture });

describe('what a consent to a photograph is worth', () => {
  it('stands as long as nothing has happened', () => {
    expect(worth(given(2))).toBe('stands');
    expect(worth(given(2), [given(1), given(3)])).toBe('stands');
    expect(worth(given(2), [], null)).toBe('stands');
  });

  it('is over once it has been taken back', () => {
    expect(worth(given(2, 3))).toBe('ended');
    expect(worth(given(2, 3), [], at(5))).toBe('ended');
  });

  it('says nothing about a picture that came later', () => {
    expect(worth(given(2), [], at(3))).toBe('overtaken');
    expect(worth(given(2), [], at(2))).toBe('stands');
  });

  it('has to be given again after somebody else has changed their mind', () => {
    expect(worth(given(2), [given(1, 3)])).toBe('overtaken');
    expect(worth(given(3), [given(1, 3)])).toBe('overtaken');
    expect(worth(given(4), [given(1, 3)])).toBe('stands');
  });
});
