import { useLocale } from 'next-intl';
import type { Locale } from '../i18n/routing.ts';
import bg from './messages/bg.json' with { type: 'json' };
import en from './messages/en.json' with { type: 'json' };

export type Texts = typeof bg;

/** Made-up villages and people. They are not among the texts of the site, so no page carries them. */
export const TEXTS: Readonly<Record<Locale, Texts>> = { bg, en };

export const useTexts = () => TEXTS[useLocale()];
