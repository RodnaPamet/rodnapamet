import type { Pace } from './topics.ts';

/** When a member wants to be left alone. The hours are those of a clock on their wall. */
export interface QuietHours {
  /** As in "Europe/Sofia". */
  readonly timeZone: string;
  /** From 0 to 23. If both are the same, no hour is quiet. */
  readonly from: number;
  readonly until: number;
}

export const USUAL_HOURS: QuietHours = { timeZone: 'Europe/Sofia', from: 21, until: 8 };

const MINUTE = 60_000;
/** All time zones on earth are a number of quarters of an hour away from each other. */
const QUARTER = 15 * MINUTE;
/** What happens within so many minutes comes in one letter. */
const GATHERED_MINUTES = 10;

export function isTimeZone(name: string): boolean {
  // Node also takes "+02:00", which knows nothing of summer.
  if (!/^[A-Z]/iu.test(name)) return false;
  try {
    return new Intl.DateTimeFormat('en', { timeZone: name }).resolvedOptions().timeZone !== '';
  } catch {
    return false;
  }
}

const isQuiet = ({ from, until }: QuietHours, hour: number): boolean =>
  from <= until ? hour >= from && hour < until : hour >= from || hour < until;

const hourIn = ({ timeZone }: QuietHours) => {
  const clock = new Intl.DateTimeFormat('en', { timeZone, hour: 'numeric', hourCycle: 'h23' });
  return (time: number) => Number(clock.format(time));
};

/**
 * Whether it has become this hour while the clock went from one to the other. In spring it can leave out the hour
 * itself.
 */
function hasCome(wanted: number, before: number, after: number): boolean {
  const ahead = (hour: number) => (hour - before + 24) % 24;
  return ahead(wanted) > 0 && ahead(wanted) <= ahead(after);
}

/** The next time at which quiet hours end, or would end if there were any. */
function nextEnd(hours: QuietHours, now: Date): Date {
  const hourAt = hourIn(hours);
  let time = Math.floor(now.getTime() / QUARTER) * QUARTER + QUARTER;
  while (!hasCome(hours.until, hourAt(time - QUARTER), hourAt(time))) time += QUARTER;
  return new Date(time);
}

/** The same time, or the end of the quiet hours if it falls in them. */
export const afterQuiet = (hours: QuietHours, time: Date): Date =>
  isQuiet(hours, hourIn(hours)(time.getTime())) ? nextEnd(hours, time) : time;

/**
 * When somebody hears of what happens now: in a few minutes, or else once a day, when the quiet hours end. Never in the
 * quiet hours.
 */
export const dueAt = (pace: Exclude<Pace, 'never'>, hours: QuietHours, now: Date): Date =>
  pace === 'at_once'
    ? afterQuiet(hours, new Date(now.getTime() + GATHERED_MINUTES * MINUTE))
    : nextEnd(hours, now);
