import type { Day } from '../access/age.ts';
import type { Period } from '../visibility/person.ts';
import { dayOf, FIRST_YEAR, hasDay, type Calendar, type Written } from './calendar.ts';

/**
 * When something in the archive is from, in the notation that archives and libraries share (EDTF, now a
 * part of ISO 8601): "1935", "1935-06", "1935-06-12", "193X" for the thirties, "18XX" for a century, a "~"
 * after it for "about", a "?" for "perhaps", a "%" for both. "1912/1918" lies somewhere between the two,
 * "../1912" is before the end of 1912, and "1944/.." is after the beginning of 1944.
 */
export interface ItemDate {
  readonly edtf: string;
  /** Nothing where only years are named, because thirteen days do not matter there. */
  readonly calendar: Calendar | null;
}

/**
 * "written": it is no date. "backwards": it ends before it begins. "future": it has not come yet.
 * "calendar": a day or a month stands without the word of somebody by which calendar, or a year with it.
 */
export type WrongOfDate = 'backwards' | 'calendar' | 'future' | 'written';

/** By how much "about" makes a time longer on each side. The notation leaves that to us. */
const ABOUT: Readonly<Record<Precision, Partial<Written>>> = {
  day: { month: 1 },
  month: { month: 6 },
  year: { year: 5 },
  century: { year: 20 },
};

type Precision = 'century' | 'day' | 'month' | 'year';

/** One of the two ends of a date, or a date without ends. */
interface Stretch {
  readonly precision: Precision;
  readonly isAbout: boolean;
  readonly first: Written;
  readonly last: Written;
}

const STRETCH =
  /^(?<year>\d{4}|\d{3}X|\d{2}XX)(?:(?<=\d)-(?<month>0[1-9]|1[0-2])(?:-(?<day>0[1-9]|[12]\d|3[01]))?)?(?<doubt>[?~%])?$/u;

const OPEN = '..';

/** The first and the last day on which it can have been, by our calendar. An open end is left out. */
export function periodOf({ edtf, calendar }: ItemDate): Period {
  const [from, to] = endsOf(edtf);
  return {
    ...(from && { earliest: earliestOf(from, calendar) }),
    ...(to && { latest: latestOf(to, calendar) }),
  };
}

export function wrongOfDate(date: ItemDate, today: Day): WrongOfDate | undefined {
  const known = endsOf(date.edtf).flatMap((end) => end ?? []);
  const isWhole = partsOf(date.edtf).every((part) => part === OPEN || stretchOf(part));
  if (!isWhole || known.length === 0) return 'written';
  if (known.some((end) => !isInTime(end, date.calendar ?? 'unknown'))) return 'written';
  if (known.some(namesMonth) !== (date.calendar !== null)) return 'calendar';
  const { earliest, latest } = periodOf(date);
  if (earliest && latest && earliest > latest) return 'backwards';
  const isToCome = [earliest, latest].every((day) => day === undefined || day > today);
  return isToCome ? 'future' : undefined;
}

/** One end of a date, for whoever has to say it in words. */
export interface SaidDate {
  readonly precision: 'century' | 'day' | 'decade' | 'month' | 'year';
  /** The first year of a decade or of a century. */
  readonly year: number;
  readonly month: number;
  readonly day: number;
  /** "about", "perhaps", or both. */
  readonly doubt: '~' | '?' | '%' | undefined;
}

/** What a date says: one time, or two between which it lies. An open end is left out. */
export function saidIn(
  edtf: string,
): { readonly only: SaidDate } | { readonly from?: SaidDate; readonly to?: SaidDate } {
  const [from, to] = partsOf(edtf).map(saidOf);
  if (from && !edtf.includes('/')) return { only: from };
  return { ...(from && { from }), ...(to && { to }) };
}

function saidOf(text: string): SaidDate | undefined {
  const stretch = stretchOf(text);
  if (!stretch) return undefined;
  const { precision, first } = stretch;
  const doubt = (['~', '?', '%'] as const).find((sign) => text.endsWith(sign));
  return {
    ...{ ...first, doubt },
    precision: precision === 'year' && text.includes('X') ? 'decade' : precision,
  };
}

/** Whether somebody has to say by which calendar it is written. */
export const needsCalendar = (edtf: string): boolean =>
  endsOf(edtf).some((end) => end !== undefined && namesMonth(end));

/** From this day on there is only one calendar in Bulgaria. */
const ONE_CALENDAR = '1916-04-01';

/** Whether it can mean two different days, because it may have been written by the calendar of that time. */
export const mayBeOldStyle = (edtf: string): boolean =>
  needsCalendar(edtf) &&
  !((periodOf({ edtf, calendar: 'gregorian' }).earliest ?? '') >= ONE_CALENDAR);

const namesMonth = ({ precision }: Stretch): boolean =>
  precision === 'day' || precision === 'month';

function isInTime({ precision, first }: Stretch, calendar: Calendar): boolean {
  return first.year >= FIRST_YEAR && (precision !== 'day' || hasDay(first, calendar));
}

const endsOf = (edtf: string): readonly [Stretch | undefined, Stretch | undefined] => {
  const [from, to] = partsOf(edtf);
  return [stretchOf(from), stretchOf(to)];
};

/** A date without a stroke begins and ends with the same. */
function partsOf(edtf: string): readonly [string, string] {
  const stroke = edtf.indexOf('/');
  return stroke === -1 ? [edtf, edtf] : [edtf.slice(0, stroke), edtf.slice(stroke + 1)];
}

function stretchOf(text: string): Stretch | undefined {
  const { year, month, day, doubt } = STRETCH.exec(text)?.groups ?? {};
  if (year === undefined) return undefined;
  const isAbout = doubt !== undefined;
  const [from, to] = [Number(year.replaceAll('X', '0')), Number(year.replaceAll('X', '9'))];
  if (month === undefined) {
    return {
      precision: year.endsWith('XX') ? 'century' : 'year',
      isAbout,
      first: { year: from, month: 1, day: 1 },
      last: { year: to, month: 12, day: 31 },
    };
  }
  const written = { year: from, month: Number(month) };
  if (day === undefined) {
    // Day 0 of a month is the last one of the month before it.
    return {
      precision: 'month',
      isAbout,
      first: { ...written, day: 1 },
      last: { ...written, month: written.month + 1, day: 0 },
    };
  }
  const only = { ...written, day: Number(day) };
  return { precision: 'day', isAbout, first: only, last: only };
}

/** The Julian calendar is late, so what is written in an unknown one was at the earliest as it stands there. */
function earliestOf({ first, isAbout, precision }: Stretch, calendar: Calendar | null): Day {
  const day = dayOf(first, calendar === 'julian' ? 'julian' : 'gregorian');
  return isAbout ? moved(day, ABOUT[precision], -1) : day;
}

function latestOf({ last, isAbout, precision }: Stretch, calendar: Calendar | null): Day {
  const isJulian = calendar === 'julian' || calendar === 'unknown';
  const day = dayOf(last, isJulian ? 'julian' : 'gregorian');
  return isAbout ? moved(day, ABOUT[precision], 1) : day;
}

function moved(day: Day, { year = 0, month = 0 }: Partial<Written>, direction: -1 | 1): Day {
  const moment = new Date(`${day}T00:00:00Z`);
  moment.setUTCMonth(moment.getUTCMonth() + direction * (year * 12 + month));
  return moment.toISOString().slice(0, 10);
}
