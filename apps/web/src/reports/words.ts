import type { Locale } from '../i18n/locales.ts';
import bg from './messages/bg.json' with { type: 'json' };
import en from './messages/en.json' with { type: 'json' };

/** The words of the form. They are loaded with it, so that a page of the archive does not carry them. */
export const REPORTING: Readonly<Record<Locale, typeof bg>> = { bg, en };
