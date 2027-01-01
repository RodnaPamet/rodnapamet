import type { Locale } from '../../i18n/locales.ts';
import bg from './messages/bg.json' with { type: 'json' };
import en from './messages/en.json' with { type: 'json' };

/** What contributors read about what our team has taken down. */
export const TAKEN_DOWN: Readonly<Record<Locale, typeof bg>> = { bg, en };
