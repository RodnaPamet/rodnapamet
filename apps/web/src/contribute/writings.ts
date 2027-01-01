import type { Locale } from '../i18n/routing.ts';
import bg from './messages/bg.json' with { type: 'json' };
import en from './messages/en.json' with { type: 'json' };
import type { TellTexts } from './Tell.tsx';

/** Only who gives a document or a book needs these words, so they are not among the others. */
const TEXTS = { bg, en } satisfies Record<Locale, unknown>;

/** The questions about a photograph in words that fit something written. */
export function ofWritings(texts: TellTexts, language: Locale): TellTexts {
  const { what, when, where, who, whom, rights, living, send, sent, ...others } = TEXTS[language];
  return {
    ...{ ...texts, ...others },
    what: { ...texts.what, ...what },
    when: { ...texts.when, ...when },
    where: { ...texts.where, ...where },
    who: { ...texts.who, ...who },
    whom: { ...texts.whom, ...whom },
    rights: { ...texts.rights, ...rights, wrong: { ...texts.rights.wrong, ...rights.wrong } },
    living: { ...texts.living, ...living },
    send: { ...texts.send, ...send },
    sent: { ...texts.sent, ...sent },
  };
}
