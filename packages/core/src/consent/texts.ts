import { Refusal } from '@rodnapamet/contracts';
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

/** The same for a page that asks. It can not be opened without something to ask. */
export function textToAsk(purpose: Purpose, language: Language): ConsentText {
  const asked = newestText(purpose, language);
  if (!asked) throw new Error(`There is no text yet with which we ask about "${purpose}".`);
  return asked;
}

/** What somebody has once agreed to. */
export const textOf = (purpose: Purpose, language: Language, version: number): string | undefined =>
  TEXTS[language][purpose]?.[version - 1];

/** With an older text somebody has agreed to something else, so the page has to be opened again. */
export function refuseOtherText(purpose: Purpose, language: Language, version: number): void {
  if (version !== newestText(purpose, language)?.version) throw wrongText();
}

export const wrongText = (): Refusal =>
  new Refusal('bad_request', { fields: ['body.textVersion'] });
