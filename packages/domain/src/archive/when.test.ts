import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { CALENDARS } from './calendar.ts';
import {
  mayBeOldStyle,
  needsCalendar,
  periodOf,
  saidIn,
  wrongOfDate,
  type ItemDate,
} from './when.ts';

const TODAY = '2026-12-25';

const plain = (edtf: string): ItemDate => ({ edtf, calendar: null });

describe('the days between which something is from', () => {
  it.each([
    ['1935', '1935-01-01', '1935-12-31'],
    ['193X', '1930-01-01', '1939-12-31'],
    ['18XX', '1800-01-01', '1899-12-31'],
    ['1935~', '1930-01-01', '1940-12-31'],
    ['1935?', '1930-01-01', '1940-12-31'],
    ['1935%', '1930-01-01', '1940-12-31'],
    ['193X~', '1925-01-01', '1944-12-31'],
    ['18XX~', '1780-01-01', '1919-12-31'],
    ['1912/1918', '1912-01-01', '1918-12-31'],
    ['1912~/1918', '1907-01-01', '1918-12-31'],
    ['1912/1918~', '1912-01-01', '1923-12-31'],
  ])('%s: %s to %s', (edtf, earliest, latest) => {
    expect(periodOf(plain(edtf))).toEqual({ earliest, latest });
  });

  it.each([
    ['1935-06-12', '1935-06-12', '1935-06-12'],
    ['1935-06', '1935-06-01', '1935-06-30'],
    ['1936-02', '1936-02-01', '1936-02-29'],
    ['1935-12', '1935-12-01', '1935-12-31'],
    ['1935-06-12~', '1935-05-12', '1935-07-12'],
    ['1935-06~', '1934-12-01', '1935-12-30'],
    ['1935-06/1935-08-02', '1935-06-01', '1935-08-02'],
  ])('%s by our calendar: %s to %s', (edtf, earliest, latest) => {
    expect(periodOf({ edtf, calendar: 'gregorian' })).toEqual({ earliest, latest });
  });

  it('leaves out an open end', () => {
    expect(periodOf(plain('../1912'))).toEqual({ latest: '1912-12-31' });
    expect(periodOf(plain('1944/..'))).toEqual({ earliest: '1944-01-01' });
  });

  it('moves a Julian day, and stretches one of which nobody knows the calendar by the 13 days', () => {
    const edtf = '1911-05-06';
    expect(periodOf({ edtf, calendar: 'julian' })).toEqual({
      earliest: '1911-05-19',
      latest: '1911-05-19',
    });
    expect(periodOf({ edtf, calendar: 'unknown' })).toEqual({
      earliest: '1911-05-06',
      latest: '1911-05-19',
    });
  });

  it('never takes the calendar from the year', () => {
    // The state changed in 1916, the Church in 1968, and neighbours at other times.
    for (const edtf of ['1890-05-06', '1950-05-06', '2020-05-06']) {
      const { earliest, latest } = periodOf({ edtf, calendar: 'unknown' });
      expect(earliest).toBe(edtf);
      expect(latest).not.toBe(edtf);
    }
  });

  it('holds every day of the narrower date', async () => {
    const day = fc
      .date({ min: new Date('1700-01-01'), max: new Date('2020-01-01'), noInvalidDate: true })
      .map((moment) => moment.toISOString().slice(0, 10));
    await fc.assert(
      fc.property(day, fc.constantFrom(...CALENDARS), (edtf, calendar) => {
        const only = periodOf({ edtf, calendar });
        const month = periodOf({ edtf: edtf.slice(0, 7), calendar });
        const about = periodOf({ edtf: `${edtf}~`, calendar });
        const unknown = periodOf({ edtf, calendar: 'unknown' });
        for (const wide of [month, about, unknown]) {
          expect((wide.earliest ?? '9') <= (only.earliest ?? '')).toBe(true);
          expect((wide.latest ?? '') >= (only.latest ?? '9')).toBe(true);
        }
      }),
    );
  });
});

describe('what is wrong with a date', () => {
  it.each(['1935', '193X', '18XX~', '../1912', '1944/..', '1912/1912', '2026', '0500', '202X'])(
    'nothing with %s',
    (edtf) => {
      expect(wrongOfDate(plain(edtf), TODAY)).toBeUndefined();
    },
  );

  it.each([
    '',
    'около 1935',
    '35',
    '1935-6',
    '1935-13',
    '1935-00',
    '1935-06-00',
    '1935-06-32',
    '193X-06',
    '1X35',
    '1935~~',
    'a1935',
    '1935 ',
    '../..',
    '/1912',
    '1912/',
    '..',
    '1912/1913/1914',
    '1912/лято',
    '0499',
    '../0499',
  ])('"%s" is not written as one', (edtf) => {
    expect(wrongOfDate(plain(edtf), TODAY)).toBe('written');
  });

  it('there are days that no month has', () => {
    expect(wrongOfDate({ edtf: '1935-02-29', calendar: 'gregorian' }, TODAY)).toBe('written');
    expect(wrongOfDate({ edtf: '1900-02-29', calendar: 'gregorian' }, TODAY)).toBe('written');
    expect(wrongOfDate({ edtf: '1900-02-29', calendar: 'julian' }, TODAY)).toBeUndefined();
    expect(wrongOfDate({ edtf: '1935-06-31', calendar: null }, TODAY)).toBe('written');
    expect(wrongOfDate({ edtf: '1935/1936-06-31', calendar: 'unknown' }, TODAY)).toBe('written');
  });

  it('a day or a month needs a word about the calendar, and a year has none', () => {
    expect(wrongOfDate(plain('1935-06'), TODAY)).toBe('calendar');
    expect(wrongOfDate(plain('1935-06-12'), TODAY)).toBe('calendar');
    expect(wrongOfDate(plain('1935/1936-06'), TODAY)).toBe('calendar');
    expect(wrongOfDate({ edtf: '1935', calendar: 'julian' }, TODAY)).toBe('calendar');
    expect(wrongOfDate({ edtf: '1935-06', calendar: 'unknown' }, TODAY)).toBeUndefined();
  });

  it('it can end before it begins', () => {
    expect(wrongOfDate(plain('1918/1912'), TODAY)).toBe('backwards');
    const edtf = '1935-06-12/1935-06-11';
    expect(wrongOfDate({ edtf, calendar: 'gregorian' }, TODAY)).toBe('backwards');
    expect(wrongOfDate({ edtf, calendar: 'unknown' }, TODAY)).toBeUndefined();
  });

  it('it can be still to come', () => {
    expect(wrongOfDate(plain('2027'), TODAY)).toBe('future');
    expect(wrongOfDate(plain('2027/..'), TODAY)).toBe('future');
    expect(wrongOfDate(plain('../2027'), TODAY)).toBe('future');
    expect(wrongOfDate({ edtf: '2026-12-25', calendar: 'gregorian' }, TODAY)).toBeUndefined();
    expect(wrongOfDate({ edtf: '2026-12-26', calendar: 'gregorian' }, TODAY)).toBe('future');
  });
});

it('asks for a calendar as soon as a month is named', () => {
  expect(['1935', '193X', '../1912', 'лято'].map(needsCalendar)).toEqual([
    false,
    false,
    false,
    false,
  ]);
  expect(['1935-06', '1935-06-12~', '../1912-03', '1912-03/..'].map(needsCalendar)).toEqual([
    true,
    true,
    true,
    true,
  ]);
});

it('can mean two days only before Bulgaria changed its calendar', () => {
  expect(['1912-03-04', '1916-03', '../1935-06', '1912'].map(mayBeOldStyle)).toEqual([
    true,
    true,
    true,
    false,
  ]);
  expect(['1916-04-01', '1935-06', '1935-06/..'].map(mayBeOldStyle)).toEqual([false, false, false]);
});

describe('what a date says', () => {
  const plain = { month: 1, day: 1, doubt: undefined };

  it.each([
    ['1935', { only: { ...plain, precision: 'year', year: 1935 } }],
    ['1935~', { only: { ...plain, precision: 'year', year: 1935, doubt: '~' } }],
    ['1935-06?', { only: { ...plain, precision: 'month', year: 1935, month: 6, doubt: '?' } }],
    ['1935-06-12', { only: { ...plain, precision: 'day', year: 1935, month: 6, day: 12 } }],
    ['193X%', { only: { ...plain, precision: 'decade', year: 1930, doubt: '%' } }],
    ['18XX', { only: { ...plain, precision: 'century', year: 1800 } }],
    ['../1912', { to: { ...plain, precision: 'year', year: 1912 } }],
    ['1944/..', { from: { ...plain, precision: 'year', year: 1944 } }],
    [
      '1912/191X',
      {
        from: { ...plain, precision: 'year', year: 1912 },
        to: { ...plain, precision: 'decade', year: 1910 },
      },
    ],
    ['някога', {}],
  ])('%s', (edtf, said) => {
    expect(saidIn(edtf)).toEqual(said);
  });
});
