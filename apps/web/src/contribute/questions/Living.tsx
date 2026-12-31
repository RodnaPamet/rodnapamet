'use client';

import type { HiddenPlace } from '@rodnapamet/domain';
import { Alert, Choices, TextButton } from '@rodnapamet/ui';
import { useState, type RefObject } from 'react';
import css from '../../accounts/Devices.module.css';
import { filled } from '../../forms/filled.ts';
import type { Locale } from '../../i18n/routing.ts';
import type { HidingTexts } from '../hiding.ts';
import { Agreed, type Agreement, type AgreedTexts, type Asked, type Given } from './Agreed.tsx';
import { Step, type Question } from './Step.tsx';
import { textIn } from './text-in.ts';
import { ToGive, type ToGiveTexts } from './ToGive.tsx';

type Words = 'title' | 'about' | 'question' | 'yes' | 'no';

export type LivingTexts = Readonly<Record<Words, string>> & {
  readonly hide: HidingTexts &
    Readonly<Record<'waits' | 'list' | 'none' | 'change' | 'add', string>>;
  readonly agree: AgreedTexts;
  readonly slip: ToGiveTexts;
  readonly wrong: Readonly<Record<'showsLiving' | 'hidden', string>>;
};

/** People agree to a photograph in one way or another, and they can take it back on this page. */
export interface Consents {
  readonly agreement: Agreement;
  /** Where whoever has no account takes it back. */
  readonly page: string;
}

const FIELDS = ['showsLiving', 'hidden', 'agreed'];

const ANSWERS = { yes: true, no: false } as const;

const answerIn = (entries: FormData): boolean | null => {
  const said = textIn(entries, 'showsLiving') as keyof typeof ANSWERS | null;
  return said && ANSWERS[said];
};

/**
 * Whether somebody can be recognised who may be alive. Then they have to agree, or their face is hidden before anybody
 * else sees it.
 */
export function Living({
  texts,
  veils,
  adder,
  onAnswer,
  onMove,
  onAdd,
  consents,
  onConsent,
  agreement,
  page,
  language,
  ...question
}: Question &
  Consents & {
    readonly texts: LivingTexts;
    /** What is hidden in the picture above. Nothing while there is no picture to see. */
    readonly veils: readonly HiddenPlace[] | undefined;
    /** The button that hides one more. */
    readonly adder: RefObject<HTMLButtonElement | null>;
    /** Hears the answer at once, because the picture can be touched after a yes. */
    readonly onAnswer: (showsLiving: boolean | null) => void;
    readonly onMove: (place: number, button: HTMLElement) => void;
    readonly onAdd: (button: HTMLElement) => void;
    readonly consents: readonly Given[];
    readonly onConsent: (consent: Given) => void;
    readonly language: Locale;
  }) {
  const { draft } = question;
  const { showsLiving } = draft;
  const [asked, setAsked] = useState<Asked>();
  const [isOpen, setIsOpen] = useState(false);
  const [finished, setFinished] = useState(0);
  const [code, setCode] = useState<string | null>(null);

  // We can show the code only once, so nothing else is on the page until they have it.
  if (code !== null) {
    return (
      <ToGive
        {...{ code, page, language, text: agreement.text, texts: texts.slip }}
        onReady={() => {
          setCode(null);
        }}
      />
    );
  }
  return (
    <Step
      title={texts.title}
      fields={FIELDS}
      wrongs={{ ...texts.wrong, agreed: texts.agree.wrong.open }}
      question={question}
      onChange={(entries) => {
        onAnswer(answerIn(entries));
      }}
      read={(entries) => {
        const said = answerIn(entries);
        if (said !== true) return { showsLiving: said, hidden: [] };
        setIsOpen(asked !== undefined);
        if (asked) return { wrong: ['agreed'] };
        const isSettled =
          (draft.hidden ?? []).length > 0 || consents.some(({ worth }) => worth === 'stands');
        return veils && !isSettled
          ? { wrong: ['hidden'] }
          : { showsLiving: said, hidden: draft.hidden };
      }}
    >
      {(wrong) => (
        <>
          <p>{texts.about}</p>
          <Choices
            question={texts.question}
            name="showsLiving"
            options={[
              { value: 'yes', text: texts.yes },
              { value: 'no', text: texts.no },
            ]}
            chosen={showsLiving === null ? [] : [showsLiving ? 'yes' : 'no']}
          />
          {showsLiving === true && !veils && <Alert>{texts.hide.waits}</Alert>}
          {showsLiving === true && veils && (
            <>
              {veils.length === 0 ? (
                <p>{texts.hide.none}</p>
              ) : (
                <ul className={css['devices']} aria-label={texts.hide.list}>
                  {veils.map((_, place) => (
                    <li key={place}>
                      <b>{filled(texts.hide.one, { number: place + 1 })}</b>
                      <TextButton
                        onClick={(event) => {
                          onMove(place, event.currentTarget);
                        }}
                      >
                        {filled(texts.hide.change, { number: place + 1 })}
                      </TextButton>
                    </li>
                  ))}
                </ul>
              )}
              <TextButton
                ref={adder}
                name="hidden"
                onClick={(event) => {
                  onAdd(event.currentTarget);
                }}
              >
                {texts.hide.add}
              </TextButton>
              {wrong['hidden'] && <Alert tone="error">{wrong['hidden']}</Alert>}
            </>
          )}
          {showsLiving === true && (
            <Agreed
              {...{ consents, asked, isOpen, finished, agreement, language, texts: texts.agree }}
              onAsk={(who) => {
                setAsked(who);
                setIsOpen(false);
                if (!who) setFinished(finished + 1);
              }}
              onGiven={(consent, given) => {
                onConsent(consent);
                setAsked(undefined);
                setFinished(finished + 1);
                setCode(given);
              }}
            />
          )}
        </>
      )}
    </Step>
  );
}
