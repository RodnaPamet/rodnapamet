import type { Locale } from '../i18n/routing.ts';

export const SOFIA = 'Europe/Sofia';

/** The clocks that a member may want to go by: ours, the one of their device, and the one chosen before. */
export function clocksFor(chosen: string): readonly string[] {
  const here = new Intl.DateTimeFormat().resolvedOptions().timeZone;
  return [...new Set([SOFIA, here, chosen])];
}

/** As in "Централноевропейско време (Berlin)". */
export function nameOfClock(timeZone: string, language: Locale): string {
  const words = new Intl.DateTimeFormat(language, { timeZone, timeZoneName: 'longGeneric' });
  const name = words.formatToParts(0).find(({ type }) => type === 'timeZoneName')?.value;
  const city = timeZone.split('/').at(-1)?.replaceAll('_', ' ');
  return `${name ?? timeZone} (${city ?? timeZone})`;
}
