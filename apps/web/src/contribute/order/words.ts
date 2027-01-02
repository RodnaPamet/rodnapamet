import type { Locale } from '../../i18n/locales.ts';
import bg from './messages/bg.json' with { type: 'json' };
import en from './messages/en.json' with { type: 'json' };

/** What somebody reads who puts a picture in another place among the others. */
export const ORDER: Readonly<Record<Locale, typeof bg>> = { bg, en };
