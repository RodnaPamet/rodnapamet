import type { Locale } from '../i18n/routing.ts';

/** Puts a day and a time in the place of {moment}, as they are in Bulgaria. */
export function withMoment(words: string, moment: string, language: Locale): string {
  const both = new Intl.DateTimeFormat(language, {
    ...{ dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Sofia' },
  } as const);
  return words.replace('{moment}', both.format(new Date(moment)));
}

/** Puts a day in the place of {day}, as it is in Bulgaria: the same day as in our letters. */
export function withDay(words: string, moment: string, language: Locale): string {
  const day = new Intl.DateTimeFormat(language, { dateStyle: 'long', timeZone: 'Europe/Sofia' });
  return words.replace('{day}', day.format(new Date(moment)));
}
