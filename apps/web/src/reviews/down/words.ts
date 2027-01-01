import type { Locale } from '../../i18n/locales.ts';
import bg from './messages/bg.json' with { type: 'json' };
import en from './messages/en.json' with { type: 'json' };

/** The words for what is down or goes down. They come with the forms, because most visits to the list need none of them. */
export const DOWN: Readonly<Record<Locale, typeof bg>> = { bg, en };
