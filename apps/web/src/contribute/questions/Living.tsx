'use client';

import type { HiddenPlace } from '@rodnapamet/domain';
import { Alert, Choices, TextButton } from '@rodnapamet/ui';
import type { RefObject } from 'react';
import css from '../../accounts/Devices.module.css';
import { filled } from '../../forms/filled.ts';
import type { HidingTexts } from '../hiding.ts';
import { Step, type Question } from './Step.tsx';
import { textIn } from './text-in.ts';

type Words = 'title' | 'about' | 'question' | 'yes' | 'no';

export type LivingTexts = Readonly<Record<Words, string>> & {
  readonly hide: HidingTexts &
    Readonly<Record<'waits' | 'list' | 'none' | 'change' | 'add', string>>;
  readonly wrong: Readonly<Record<'showsLiving' | 'hidden', string>>;
};

const FIELDS = ['showsLiving', 'hidden'];

const ANSWERS = { yes: true, no: false } as const;

const answerIn = (entries: FormData): boolean | null => {
  const said = textIn(entries, 'showsLiving') as keyof typeof ANSWERS | null;
  return said && ANSWERS[said];
};

/** Whether somebody can be recognised who may be alive. Then their face is hidden before anybody else sees it. */
export function Living({
  texts,
  veils,
  adder,
  onAnswer,
  onMove,
  onAdd,
  ...question
}: Question & {
  readonly texts: LivingTexts;
  /** What is hidden in the picture above. Nothing while there is no picture to see. */
  readonly veils: readonly HiddenPlace[] | undefined;
  /** The button that hides one more. */
  readonly adder: RefObject<HTMLButtonElement | null>;
  /** Hears the answer at once, because the picture can be touched after a yes. */
  readonly onAnswer: (showsLiving: boolean | null) => void;
  readonly onMove: (place: number, button: HTMLElement) => void;
  readonly onAdd: (button: HTMLElement) => void;
}) {
  const { draft } = question;
  const { showsLiving } = draft;
  return (
    <Step
      title={texts.title}
      fields={FIELDS}
      wrongs={texts.wrong}
      question={question}
      onChange={(entries) => {
        onAnswer(answerIn(entries));
      }}
      read={(entries) => {
        const said = answerIn(entries);
        if (said !== true) return { showsLiving: said, hidden: [] };
        return veils && (draft.hidden ?? []).length === 0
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
        </>
      )}
    </Step>
  );
}
