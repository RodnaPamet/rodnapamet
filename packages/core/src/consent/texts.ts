import type { Purpose } from '@rodnapamet/domain';
import bg from '../../messages/bg.json' with { type: 'json' };
import en from '../../messages/en.json' with { type: 'json' };

type Language = 'bg' | 'en';

/**
 * What people agree to. A text that somebody has agreed to stays as it is for good, because it is the
 * proof of what they have read. If it has to change, a new one follows it: tests/consent/texts.test.ts.
 */
const TEXTS: Readonly<Record<Language, Readonly<Partial<Record<Purpose, readonly string[]>>>>> = {
  bg: bg.consent,
  en: en.consent,
};

export interface ConsentText {
  readonly version: number;
  readonly text: string;
}

/** What we ask today, or nothing for a purpose about which we do not ask yet. */
export function newestText(purpose: Purpose, language: Language): ConsentText | undefined {
  const texts = TEXTS[language][purpose] ?? [];
  const text = texts.at(-1);
  return text === undefined ? undefined : { version: texts.length, text };
}

/** What somebody has once agreed to. */
export const textOf = (purpose: Purpose, language: Language, version: number): string | undefined =>
  TEXTS[language][purpose]?.[version - 1];
