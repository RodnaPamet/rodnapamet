import { describe, expect, it } from 'vitest';
import { afterQuiet, dueAt, isTimeZone, USUAL_HOURS, type QuietHours } from './hours.ts';
import type { Pace } from './topics.ts';

const due = (pace: Exclude<Pace, 'never'>, now: string, hours: Partial<QuietHours> = {}) =>
  dueAt(pace, { ...USUAL_HOURS, ...hours }, new Date(now)).toISOString();

describe('when somebody hears of what happens', () => {
  it('comes ten minutes later by day, so that what belongs together comes together', () => {
    expect(due('at_once', '2027-01-02T10:00:30Z')).toBe('2027-01-02T10:10:30.000Z');
  });

  it.each([
    // Nine in the evening in Sofia is seven in Greenwich, in summer six.
    ['2027-01-02T18:49:59Z', '2027-01-02T18:59:59.000Z'],
    ['2027-01-02T18:50:00Z', '2027-01-03T06:00:00.000Z'],
    ['2027-01-02T22:30:00Z', '2027-01-03T06:00:00.000Z'],
    ['2027-01-03T05:49:59Z', '2027-01-03T06:00:00.000Z'],
    ['2027-01-03T05:50:00Z', '2027-01-03T06:00:00.000Z'],
    ['2027-01-03T05:51:00Z', '2027-01-03T06:01:00.000Z'],
    ['2027-07-02T18:30:00Z', '2027-07-03T05:00:00.000Z'],
  ])('waits for the morning if it is quiet: %s', (now, then) => {
    expect(due('at_once', now)).toBe(then);
  });

  it('can be quiet by day', () => {
    const hours = { from: 9, until: 17 };
    expect(due('at_once', '2027-01-02T06:30:00Z', hours)).toBe('2027-01-02T06:40:00.000Z');
    expect(due('at_once', '2027-01-02T07:00:00Z', hours)).toBe('2027-01-02T15:00:00.000Z');
    expect(due('at_once', '2027-01-02T15:00:00Z', hours)).toBe('2027-01-02T15:10:00.000Z');
  });

  it('is never quiet if the quiet hours end when they begin', () => {
    const hours = { from: 8, until: 8 };
    for (const now of ['2027-01-02T05:30:00Z', '2027-01-02T06:30:00Z', '2027-01-02T23:30:00Z']) {
      expect(due('at_once', now, hours)).toBe(now.replace(':30:00Z', ':40:00.000Z'));
    }
  });

  it.each([
    ['2027-01-02T05:59:59Z', '2027-01-02T06:00:00.000Z'],
    ['2027-01-02T06:00:00Z', '2027-01-03T06:00:00.000Z'],
    ['2027-01-02T12:00:00Z', '2027-01-03T06:00:00.000Z'],
  ])('comes once a day when the quiet hours end: %s', (now, then) => {
    expect(due('daily', now)).toBe(then);
  });

  it('goes by the clock of the member, also where that is not a whole hour away', () => {
    const noon = '2027-01-02T12:00:00Z';
    expect(due('daily', noon, { timeZone: 'America/Chicago' })).toBe('2027-01-02T14:00:00.000Z');
    expect(due('daily', noon, { timeZone: 'Asia/Kathmandu' })).toBe('2027-01-03T02:15:00.000Z');
    expect(due('daily', noon, { until: 0 })).toBe('2027-01-02T22:00:00.000Z');
  });

  it('comes also on the days on which the clocks change', () => {
    // On 28 March 2027 it is four in Sofia right after three. On 31 October it is three twice.
    expect(due('daily', '2027-03-27T12:00:00Z', { until: 3 })).toBe('2027-03-28T01:00:00.000Z');
    expect(due('daily', '2027-10-30T12:00:00Z', { until: 3 })).toBe('2027-10-31T00:00:00.000Z');
    expect(due('daily', '2027-10-31T00:30:00Z', { until: 3 })).toBe('2027-11-01T01:00:00.000Z');
  });
});

describe('something that is late already', () => {
  const after = (time: string) => afterQuiet(USUAL_HOURS, new Date(time)).toISOString();

  it('goes at once by day', () => {
    expect(after('2027-01-02T10:03:30Z')).toBe('2027-01-02T10:03:30.000Z');
    expect(after('2027-01-03T06:00:00Z')).toBe('2027-01-03T06:00:00.000Z');
  });

  it('waits for the morning at night', () => {
    expect(after('2027-01-02T19:00:00Z')).toBe('2027-01-03T06:00:00.000Z');
    expect(after('2027-01-03T05:59:59Z')).toBe('2027-01-03T06:00:00.000Z');
  });
});

describe('the name of a time zone', () => {
  it.each(['Europe/Sofia', 'America/Argentina/Buenos_Aires', 'UTC'])('can be %s', (name) => {
    expect(isTimeZone(name)).toBe(true);
  });

  it.each(['', '+02:00', 'Europe/Plovdiv', 'Sofia', ' Europe/Sofia'])('cannot be "%s"', (name) => {
    expect(isTimeZone(name)).toBe(false);
  });
});
