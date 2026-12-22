const inBulgaria = { dateStyle: 'long', timeZone: 'Europe/Sofia' } as const;
const FORMATS = {
  bg: new Intl.DateTimeFormat('bg-BG', inBulgaria),
  en: new Intl.DateTimeFormat('en-GB', inBulgaria),
};
export type Language = keyof typeof FORMATS;

/** A day as it stands in letters and text messages. */
export const dayIn = (language: Language, moment: Date): string => FORMATS[language].format(moment);
