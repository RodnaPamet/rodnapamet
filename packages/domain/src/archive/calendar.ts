import type { Day } from '../access/age.ts';

/**
 * By which calendar a day or a month was written. Nobody can tell it from the year: the state changed in
 * 1916, the Church in 1968, and our neighbours at other times. So a person says it, or it stays unknown.
 */
export const CALENDARS = ['gregorian', 'julian', 'unknown'] as const;

export type Calendar = (typeof CALENDARS)[number];

/** The days that are the same in both calendars end long before this, and from here on the Julian one is late. */
export const FIRST_YEAR = 500;

const DAY = 86_400_000;

/** A day as somebody wrote it, by whatever calendar. */
export interface Written {
  readonly year: number;
  /** 1 to 12. */
  readonly month: number;
  readonly day: number;
}

/** Which day of our calendar it was. 19 February 1878, by the calendar of that time, was 3 March. */
export function dayOf(written: Written, calendar: 'gregorian' | 'julian'): Day {
  const late = calendar === 'julian' ? daysLate(written) : 0;
  return new Date(momentOf(written) + late * DAY).toISOString().slice(0, 10);
}

/** The Julian calendar has a leap day every four years, so each year of a century without one adds a day. */
function daysLate({ year, month }: Written): number {
  const last = month > 2 ? year : year - 1;
  return Math.floor(last / 100) - Math.floor(last / 400) - 2;
}

/** Date.UTC() would take a year below 100 for one of the last century. */
function momentOf({ year, month, day }: Written): number {
  return new Date(0).setUTCFullYear(year, month - 1, day);
}

/** Whether a month had such a day. 29 February 1900 was a day of the Julian calendar only. */
export function hasDay({ year, month, day }: Written, calendar: Calendar): boolean {
  const isLeap =
    year % 4 === 0 && (calendar !== 'gregorian' || year % 100 !== 0 || year % 400 === 0);
  return day <= (month === 2 && isLeap ? 29 : lastDay(month));
}

const SHORT_MONTHS: readonly number[] = [4, 6, 9, 11];

const lastDay = (month: number): number =>
  month === 2 ? 28 : SHORT_MONTHS.includes(month) ? 30 : 31;
