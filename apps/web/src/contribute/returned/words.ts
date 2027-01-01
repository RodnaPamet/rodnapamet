import type { Locale } from '../../i18n/locales.ts';
import bg from './messages/bg.json' with { type: 'json' };
import en from './messages/en.json' with { type: 'json' };

/** What a contributor reads about something that our team has sent back. */
export const RETURNED: Readonly<Record<Locale, typeof bg>> = { bg, en };
