import type { Figure } from '@rodnapamet/domain';
import type { Locale } from '../i18n/locales.ts';
import bg from './messages/bg.json' with { type: 'json' };
import en from './messages/en.json' with { type: 'json' };

interface Words extends Omit<typeof bg, 'names'> {
  readonly names: Readonly<Record<Figure, string>>;
}

/** What we call each figure. */
export const COUNTED: Readonly<Record<Locale, Words>> = { bg, en };
