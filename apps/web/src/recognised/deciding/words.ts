import type { Locale } from '../../i18n/locales.ts';
import bg from './messages/bg.json' with { type: 'json' };
import en from './messages/en.json' with { type: 'json' };

/** What stands around those whom others have recognised, for whoever has brought the picture and for our team. */
export const DECIDING: Readonly<Record<Locale, typeof bg>> = { bg, en };
