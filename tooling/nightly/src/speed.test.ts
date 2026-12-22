import { describe, expect, it } from 'vitest';
import { alarming, judge, median, type Night } from './speed.ts';

const night = (...slow: string[]): Night => ({ date: '', commit: '', milliseconds: {}, slow });
const run = (milliseconds: number) => ({ home: { milliseconds, right: 1, wrong: 0 } });
const PAGES = { home: { address: '/', perSecond: 1, limit: 100 } };

describe('median', () => {
  it('is the one in the middle, by size and not by order', () => {
    expect(median([9, 100, 20])).toBe(20);
  });

  it('refuses to guess', () => {
    expect(() => median([])).toThrow('odd number');
    expect(() => median([1, 2])).toThrow('odd number');
  });
});

describe('judge', () => {
  it('does not mind two busy runs out of five', () => {
    expect(judge(PAGES, [900, 20, 30, 800, 25].map(run))).toEqual({
      milliseconds: { home: 30 },
      slow: [],
    });
  });

  it.each([
    [100, []],
    [100.1, ['home']],
    [NaN, ['home']],
  ])('judges %d ms with a limit of 100', (milliseconds, slow) => {
    expect(judge(PAGES, [run(milliseconds)]).slow).toEqual(slow);
  });

  it('counts a page without an answer as slow', () => {
    expect(judge(PAGES, [{}]).slow).toEqual(['home']);
  });
});

describe('alarming', () => {
  it('needs the same page to be slow twice in a row', () => {
    expect(alarming(night('home', 'region'), night('region', 'ready'))).toEqual(['region']);
    expect(alarming(night('home'), night())).toEqual([]);
    expect(alarming(night(), night('home'))).toEqual([]);
    expect(alarming(night('home'), undefined)).toEqual([]);
  });
});
