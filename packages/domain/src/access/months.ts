import type { Day } from './age.ts';

/** The same day of a later month, or the last one if that month is too short to have it. */
export function monthsAfter(day: Day, months: number): Day {
  const later = new Date(`${day}T00:00:00Z`);
  const wanted = later.getUTCDate();
  later.setUTCMonth(later.getUTCMonth() + months);
  // A 31st that does not exist has become one of the first days of the month after it.
  if (later.getUTCDate() !== wanted) later.setUTCDate(0);
  return later.toISOString().slice(0, 10);
}
