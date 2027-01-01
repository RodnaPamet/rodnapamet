import { MESSAGES } from '../../i18n/messages.ts';
import type { Locale } from '../../i18n/routing.ts';

/** The questions about a photograph in words that fit a recording, and those that only a recording has. */
export function ofRecordings(language: Locale) {
  const { tell, interview } = MESSAGES[language];
  const { step, next, back, saving, failed, tooMany, moved, dates } = tell;
  const { what, when, where, who, whom, rights, living, send, sent } = interview;
  const { form, chapters, speakers, consent, muted, written, questions, player } = interview;
  const { recording, part, waiting } = interview;
  return {
    ...{ step, next, back, saving, failed, tooMany, moved, dates },
    ...{ form, chapters, speakers, consent, muted, written, player, recording, part, waiting },
    questions: Object.values(questions),
    what: { ...tell.what, ...what },
    when: { ...tell.when, ...when },
    where: { ...tell.where, ...where },
    who: { ...tell.who, ...who },
    whom: { ...tell.whom, ...whom },
    rights: { ...tell.rights, ...rights, wrong: { ...tell.rights.wrong, ...rights.wrong } },
    living: { ...tell.living, ...living },
    send: { ...tell.send, ...send },
    sent: { ...tell.sent, ...sent },
  };
}
