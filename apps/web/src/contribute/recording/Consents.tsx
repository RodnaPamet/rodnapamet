'use client';

import type { InterviewBody } from '@rodnapamet/contracts';
import { canAgree } from '@rodnapamet/domain';
import { TextButton } from '@rodnapamet/ui';
import { useState } from 'react';
import css from '../../accounts/Devices.module.css';
import { withDay } from '../../accounts/day.ts';
import { filled } from '../../forms/filled.ts';
import { takeFocus } from '../../forms/focus.ts';
import type { Locale } from '../../i18n/routing.ts';
import { Step, type Question, type Told } from '../questions/Step.tsx';
import { ToGive, type ToGiveTexts } from '../questions/ToGive.tsx';
import { textIn } from '../questions/text-in.ts';
import { Agreeing, type Agreements, type AgreeingTexts } from './Agreeing.tsx';
import { type Heard, oneOf, type OwnConsent, type OwnInterview, type Part } from './interview.ts';

export type ConsentsTexts = Readonly<
  Record<
    | (
        | 'title'
        | 'about'
        | 'none'
        | 'list'
        | 'missing'
        | 'ask'
        | 'again'
        | 'asking'
        | 'own'
        | 'read'
      )
    | ('withName' | 'listen'),
    string
  >
> & {
  readonly given: Readonly<Record<OwnConsent['way'], string>>;
  /** Of those that do not count any more. */
  readonly worth: Readonly<Record<Exclude<OwnConsent['worth'], 'stands'>, string>>;
  readonly agree: AgreeingTexts;
};

const FIELDS = ['agreed'];

/** Who of the speakers has agreed to the recording. Without that it goes nowhere. */
export function Consents({
  texts,
  slip,
  told,
  path,
  agreements,
  parts,
  now,
  page,
  language,
  onListen,
  onGiven,
  ...question
}: Question<InterviewBody> & {
  readonly texts: ConsentsTexts;
  /** Of the paper that whoever has no account takes home. */
  readonly slip: ToGiveTexts;
  /** What the server knows of the speakers and of their consents. */
  readonly told: OwnInterview['speakers'];
  /** From the contract, with "{speaker}" in it. */
  readonly path: string;
  readonly agreements: Agreements;
  readonly parts: readonly Part[];
  /** Where the player is. */
  readonly now: Heard | undefined;
  /** Where the code is typed. */
  readonly page: string;
  readonly language: Locale;
  readonly onListen: (place: Heard) => void;
  readonly onGiven: () => void;
}) {
  const { speakers } = question.draft;
  const [asked, setAsked] = useState<string>();
  /** How they agree. */
  const [said, setSaid] = useState<'spoken' | 'signed' | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  /** How often somebody has agreed or given up here. Each time the list takes the focus. */
  const [finished, setFinished] = useState(0);
  const [paper, setPaper] = useState<{ readonly text: string; readonly code: string }>();

  // We can show the code only once, so nothing else is on the page until they have it.
  if (paper) {
    return (
      <ToGive
        {...{ ...paper, page, language, texts: slip }}
        onReady={() => {
          setPaper(undefined);
        }}
      />
    );
  }
  const settle = () => {
    setAsked(undefined);
    setSaid(null);
    setIsOpen(false);
    setFinished(finished + 1);
  };
  return (
    <Step
      title={texts.title}
      fields={FIELDS}
      wrongs={{ agreed: texts.agree.wrong.open }}
      question={question}
      onChange={(entries) => {
        setSaid(oneOf(['spoken', 'signed'] as const, textIn(entries, 'agreedWay')));
      }}
      read={(): Told<InterviewBody> => {
        setIsOpen(asked !== undefined);
        return asked === undefined ? {} : { wrong: ['agreed'] };
      }}
    >
      {() => (
        <>
          <p>{texts.about}</p>
          {speakers.length === 0 && <p>{texts.none}</p>}
          <h3 key={finished} ref={finished > 0 ? takeFocus : undefined} tabIndex={-1}>
            {texts.list}
          </h3>
          <ul className={css['devices']}>
            {speakers.map(({ id, name }) => {
              const consent = told.find(({ who }) => who.id === id)?.consent ?? null;
              const { heard = null } = consent ?? {};
              return (
                <li key={id}>
                  <div>
                    <b>{name}</b>
                    <small>
                      {consent
                        ? withDay(texts.given[consent.way], consent.givenAt, language)
                        : texts.missing}
                    </small>
                    {consent?.isNamed && <small>{texts.withName}</small>}
                    {consent && consent.worth !== 'stands' && (
                      <span>{texts.worth[consent.worth]}</span>
                    )}
                  </div>
                  {heard && (
                    <TextButton
                      onClick={() => {
                        onListen({ file: heard.file, second: heard.from });
                      }}
                    >
                      {filled(texts.listen, { name })}
                    </TextButton>
                  )}
                  {asked === undefined && (
                    <TextButton
                      onClick={() => {
                        setAsked(id);
                      }}
                    >
                      {filled(consent?.worth === 'stands' ? texts.again : texts.ask, { name })}
                    </TextButton>
                  )}
                </li>
              );
            })}
          </ul>
          {speakers
            .filter(({ id }) => id === asked)
            .map((speaker) => (
              <section key={speaker.id} aria-labelledby="agreeing">
                <h3 id="agreeing" ref={takeFocus} tabIndex={-1}>
                  {filled(texts.asking, { name: speaker.name })}
                </h3>
                <p>{canAgree(speaker, 'tap', false) ? texts.own : texts.read}</p>
                <Agreeing
                  {...{
                    speaker,
                    said,
                    agreements,
                    parts,
                    now,
                    isOpen,
                    language,
                    texts: texts.agree,
                  }}
                  path={path.replace('{speaker}', speaker.id)}
                  onCancel={settle}
                  onGiven={(text, code) => {
                    settle();
                    if (code !== null) setPaper({ text, code });
                    onGiven();
                  }}
                />
              </section>
            ))}
        </>
      )}
    </Step>
  );
}
