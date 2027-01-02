import type { Locale } from '../../i18n/locales.ts';
import bg from './messages/bg.json' with { type: 'json' };
import en from './messages/en.json' with { type: 'json' };

/** What stands around the corrections of texts that a member has sent. */
export const OWN_TEXTS: Readonly<Record<Locale, typeof bg>> = { bg, en };
