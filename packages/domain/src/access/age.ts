/** A day in the calendar, as in "2010-05-31". */
export type Day = string;

/** The youngest who may have a profile. From this age on Bulgarian law lets them agree to it themselves. */
export const YOUNGEST = 14;

/** From then on nothing is closed to a member because of their age. */
export const GROWN_UP = 18;

/** "unknown" until they have told us. Until then they may do no more than a visitor. */
export type Age = 'unknown' | 'young' | 'grown';

/** What we keep of somebody's age: for the young the day on which they grow up, and nothing for others. */
export interface KnownAge {
  readonly grownUpOn: Day | null;
}

export function ageOf(known: KnownAge | null, today: Day): Age {
  if (!known) return 'unknown';
  return known.grownUpOn !== null && known.grownUpOn > today ? 'young' : 'grown';
}

const inBulgaria = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Sofia',
  dateStyle: 'short',
});

/** What stands on the calendars of Bulgaria at this moment. */
export const dayInBulgaria = (moment: Date): Day => inBulgaria.format(moment);
