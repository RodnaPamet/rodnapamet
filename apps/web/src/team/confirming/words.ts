import type { Locale } from '../../i18n/locales.ts';
import bg from './messages/bg.json' with { type: 'json' };
import en from './messages/en.json' with { type: 'json' };

/** The words of the form. They come with it, because few who open something need them. */
export const CONFIRMING: Readonly<Record<Locale, typeof bg>> = { bg, en };
