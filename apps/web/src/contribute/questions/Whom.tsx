'use client';

import type { OwnItemPage } from '@rodnapamet/contracts';
import { Alert, Choices } from '@rodnapamet/ui';
import { useState } from 'react';
import { withMoment } from '../../accounts/day.ts';
import { takeFocus } from '../../forms/focus.ts';
import type { Locale } from '../../i18n/routing.ts';
import { Asking, type Agreement, type AskingTexts, type Fresh } from './Asking.tsx';
import { Step, type Question } from './Step.tsx';
import { textIn } from './text-in.ts';
import { ToGive, type ToGiveTexts } from './ToGive.tsx';

export type WhomTexts = Readonly<
  Record<
    | 'title'
    | 'about'
    | 'question'
    | 'own'
    | 'given'
    | 'other'
    | 'read'
    | 'thanks'
    | 'ended'
    | 'wrong'
    | 'open',
    string
  >
>;

const FIELDS = ['giver', 'agreed'];

/** The answers that are no number of a consent. */
const [OWN, OTHER] = ['own', 'other'];

/** For whom the contributor brings it. Whoever has no account agrees once to all that they give. */
export function Whom({
  texts,
  givers,
  onGiver,
  agreement,
  asking,
  slip,
  page,
  language,
  ...question
}: Question & {
  readonly texts: WhomTexts;
  readonly givers: OwnItemPage['givers'];
  readonly onGiver: (giver: Fresh) => void;
  readonly agreement: Agreement;
  readonly asking: AskingTexts;
  readonly slip: ToGiveTexts;
  /** Where whoever has given it takes it back. */
  readonly page: string;
  readonly language: Locale;
}) {
  const { draft, keep } = question;
  const { giver, holder } = draft;
  /** Of whom we know that they have taken their consent back. */
  const [ended, setEnded] = useState(() => (givers.some(({ id }) => id === giver) ? null : giver));
  const [answer, setAnswer] = useState(() => {
    if (ended) return null;
    // Nothing tells us that this question was answered with "for me", but the next one comes only after it.
    return giver ?? (holder === null ? null : OWN);
  });
  const [isOpen, setIsOpen] = useState(false);
  const [fresh, setFresh] = useState<{ readonly id: string; readonly code: string | null }>();

  // We can show the code only once, so nothing else is on the page until they have it.
  if (typeof fresh?.code === 'string') {
    return (
      <ToGive
        {...{ page, language, code: fresh.code, text: agreement.text, texts: slip }}
        onReady={() => {
          setFresh({ id: fresh.id, code: null });
        }}
      />
    );
  }
  return (
    <Step
      key={fresh?.id}
      title={texts.title}
      fields={FIELDS}
      wrongs={{ giver: texts.wrong, agreed: texts.open }}
      question={{
        ...question,
        keep: async (changes) => {
          const kept = await keep(changes);
          if (typeof kept === 'object') setEnded(changes.giver);
          return kept;
        },
      }}
      onChange={(entries) => {
        setAnswer(textIn(entries, 'giver'));
        setIsOpen(false);
      }}
      read={(entries) => {
        const said = textIn(entries, 'giver');
        setIsOpen(said === OTHER);
        if (said === null) return { wrong: ['giver'] };
        return said === OTHER ? { wrong: ['agreed'] } : { giver: said === OWN ? null : said };
      }}
    >
      {(wrong) => (
        <>
          {fresh ? (
            <p ref={takeFocus} tabIndex={-1}>
              {texts.thanks}
            </p>
          ) : (
            <p>{texts.about}</p>
          )}
          {ended && <Alert>{texts.ended}</Alert>}
          <Choices
            question={texts.question}
            name="giver"
            options={[
              { value: OWN, text: texts.own },
              ...givers.map(({ id, givenAt }) => ({
                value: id,
                text: withMoment(texts.given, givenAt, language),
              })),
              { value: OTHER, text: texts.other },
            ]}
            chosen={answer === null ? [] : [answer]}
          />
          {wrong['giver'] && answer === null && <Alert tone="error">{wrong['giver']}</Alert>}
          {answer === OTHER && (
            <>
              <p>{texts.read}</p>
              <Asking
                {...{ isOpen, agreement, language }}
                texts={{ ...asking, wrong: { ...asking.wrong, open: texts.open } }}
                onGiven={(consent, code) => {
                  onGiver(consent);
                  setAnswer(consent.id);
                  setEnded(null);
                  setFresh({ id: consent.id, code });
                }}
              />
            </>
          )}
        </>
      )}
    </Step>
  );
}
