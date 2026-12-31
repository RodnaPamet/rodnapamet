/** The languages of the site. This file lies apart from the addresses, so that no browser loads all of those with it. */
export const LOCALES = ['bg', 'en'] as const;

export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = 'bg';
