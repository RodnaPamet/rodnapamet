import type { Locale } from '../i18n/locales.ts';
import bg from './messages/bg.json' with { type: 'json' };
import en from './messages/en.json' with { type: 'json' };

/** What stands around the question who is in a picture. */
export const RECOGNISING: Readonly<Record<Locale, typeof bg>> = { bg, en };
