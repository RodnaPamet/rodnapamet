import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { dayOf, hasDay } from './calendar.ts';

describe('a day of the Julian calendar', () => {
  it.each([
    // The peace of San Stefano, the last day of the old calendar in Bulgaria, and leap days that are not ours.
    [1878, 2, 19, '1878-03-03'],
    [1916, 3, 31, '1916-04-13'],
    [1900, 2, 28, '1900-03-12'],
    [1900, 2, 29, '1900-03-13'],
    [1900, 3, 1, '1900-03-14'],
    [1700, 2, 28, '1700-03-10'],
    [1700, 3, 1, '1700-03-12'],
    [1600, 2, 29, '1600-03-10'],
    [1582, 10, 5, '1582-10-15'],
    [865, 12, 31, '0866-01-04'],
  ])('%i-%i-%i was %s by ours', (year, month, day, expected) => {
    expect(dayOf({ year, month, day }, 'julian')).toBe(expected);
  });

  it('comes in the same order as our days, and never on the same day as another one', async () => {
    const later = (year: number, days: number) => {
      const moment = new Date(Date.UTC(year, 0, 1 + days));
      return {
        year: moment.getUTCFullYear(),
        month: moment.getUTCMonth() + 1,
        day: moment.getUTCDate(),
      };
    };
    await fc.assert(
      fc.property(fc.integer({ min: 500, max: 2100 }), fc.nat({ max: 364 }), (year, days) => {
        const [one, next] = [later(year, days), later(year, days + 1)];
        expect(dayOf(one, 'julian') < dayOf(next, 'julian')).toBe(true);
        expect(dayOf(one, 'gregorian') <= dayOf(one, 'julian')).toBe(true);
      }),
    );
  });
});

describe('a day of our calendar', () => {
  it('stays as it is', () => {
    expect(dayOf({ year: 1935, month: 6, day: 12 }, 'gregorian')).toBe('1935-06-12');
  });

  it('is written with four digits also in early years', () => {
    expect(dayOf({ year: 681, month: 1, day: 1 }, 'gregorian')).toBe('0681-01-01');
  });
});

describe('the days of a month', () => {
  it.each([
    [1, 31],
    [2, 28],
    [3, 31],
    [4, 30],
    [5, 31],
    [6, 30],
    [7, 31],
    [8, 31],
    [9, 30],
    [10, 31],
    [11, 30],
    [12, 31],
  ])('month %i has %i', (month, days) => {
    expect(hasDay({ year: 1935, month, day: days }, 'gregorian')).toBe(true);
    expect(hasDay({ year: 1935, month, day: days + 1 }, 'gregorian')).toBe(false);
  });

  it.each([
    [1936, true, true],
    [1935, false, false],
    [1900, false, true],
    [2000, true, true],
  ])('29 February %i is one by our calendar: %s, by the Julian one: %s', (year, ours, julian) => {
    const day = { year, month: 2, day: 29 };
    expect(hasDay(day, 'gregorian')).toBe(ours);
    expect(hasDay(day, 'julian')).toBe(julian);
    expect(hasDay(day, 'unknown')).toBe(julian);
    expect(hasDay({ ...day, day: 30 }, 'julian')).toBe(false);
    expect(hasDay({ year, month: 1, day: 31 }, 'julian')).toBe(true);
  });
});
