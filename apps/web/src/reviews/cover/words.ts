import type { Locale } from '../../i18n/locales.ts';
import bg from './messages/bg.json' with { type: 'json' };
import en from './messages/en.json' with { type: 'json' };

/** The words for covering a face or a moment ourselves. They come with an opened review, as the form does. */
export const COVER: Readonly<Record<Locale, typeof bg>> = { bg, en };
