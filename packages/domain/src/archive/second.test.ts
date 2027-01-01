import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { clockOf } from './second.ts';

describe('a place in a recording', () => {
  it.each([
    [0, '0:00'],
    [9.9, '0:09'],
    [59, '0:59'],
    [60, '1:00'],
    [75, '1:15'],
    [3599, '59:59'],
    [3600, '1:00:00'],
    [3725, '1:02:05'],
    [36_000, '10:00:00'],
    [-3, '0:00'],
  ])('%d seconds are %s', (second, clock) => {
    expect(clockOf(second)).toBe(clock);
  });

  it('can be reckoned back', async () => {
    await fc.assert(
      fc.property(fc.nat(200_000), (second) => {
        const back = clockOf(second)
          .split(':')
          .reduce((sum, part) => sum * 60 + Number(part), 0);
        expect(back).toBe(second);
      }),
    );
  });
});
