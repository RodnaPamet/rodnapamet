import type { Locale } from '../../i18n/locales.ts';
import bg from './messages/bg.json' with { type: 'json' };
import en from './messages/en.json' with { type: 'json' };

/** What a contributor reads about names that wait for the word of a second person. */
export const UNCONFIRMED: Readonly<Record<Locale, typeof bg>> = { bg, en };
