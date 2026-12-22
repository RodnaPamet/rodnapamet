import bg from '../../messages/bg.json' with { type: 'json' };
import en from '../../messages/en.json' with { type: 'json' };
import type { Locale } from './routing.ts';

export type Messages = typeof bg;

/** Every text of the site in each language. */
export const MESSAGES: Readonly<Record<Locale, Messages>> = { bg, en };
