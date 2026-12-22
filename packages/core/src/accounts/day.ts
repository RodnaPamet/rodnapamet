const DAY = { dateStyle: 'long', timeZone: 'Europe/Sofia' } as const;
const MINUTE = { ...DAY, timeStyle: 'short' } as const;
const FORMATS = {
  bg: {
    day: new Intl.DateTimeFormat('bg-BG', DAY),
    minute: new Intl.DateTimeFormat('bg-BG', MINUTE),
  },
  en: {
    day: new Intl.DateTimeFormat('en-GB', DAY),
    minute: new Intl.DateTimeFormat('en-GB', MINUTE),
  },
};
export type Language = keyof typeof FORMATS;

/** A day as it stands in letters and text messages. */
export const dayIn = (language: Language, moment: Date): string =>
  FORMATS[language].day.format(moment);

/** The same with the time, in Bulgaria. */
export const minuteIn = (language: Language, moment: Date): string =>
  FORMATS[language].minute.format(moment);
