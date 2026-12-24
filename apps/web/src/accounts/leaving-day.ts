import type { Locale } from '../i18n/routing.ts';

/** Puts the day on which an account goes in the place of {day}: the same day as in our letters. */
export function withLeavingDay(words: string, leavesAt: string, language: Locale): string {
  const day = new Intl.DateTimeFormat(language, { dateStyle: 'long', timeZone: 'Europe/Sofia' });
  return words.replace('{day}', day.format(new Date(leavesAt)));
}
