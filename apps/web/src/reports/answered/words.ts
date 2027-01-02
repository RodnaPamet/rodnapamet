import type { Locale } from '../../i18n/locales.ts';
import bg from './messages/bg.json' with { type: 'json' };
import en from './messages/en.json' with { type: 'json' };

/** What the page of a receipt says about our answers. Most receipts are opened before there is one. */
export const ANSWERED: Readonly<Record<Locale, typeof bg>> = { bg, en };
