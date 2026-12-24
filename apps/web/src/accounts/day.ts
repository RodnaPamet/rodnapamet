import type { Locale } from '../i18n/routing.ts';

/** Puts a day in the place of {day}, as it is in Bulgaria: the same day as in our letters. */
export function withDay(words: string, moment: string, language: Locale): string {
  const day = new Intl.DateTimeFormat(language, { dateStyle: 'long', timeZone: 'Europe/Sofia' });
  return words.replace('{day}', day.format(new Date(moment)));
}
