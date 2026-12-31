'use client';

import type { OwnItemPage } from '@rodnapamet/contracts';
import { Alert, Choices, Lead, RibbonButton, TextButton } from '@rodnapamet/ui';
import { useState } from 'react';
import css from '../../accounts/Devices.module.css';
import { withDay } from '../../accounts/day.ts';
import { ask } from '../../forms/ask.ts';
import { takeFocus } from '../../forms/focus.ts';
import { useSameId } from '../../forms/hooks.ts';
import type { Locale } from '../../i18n/routing.ts';

export type Given = OwnItemPage['consents'][number];
type Way = Given['way'];

/** Who is about to agree: the contributor, or somebody at their side. */
export type Asked = 'own' | 'other';

export interface AgreedTexts extends Readonly<
  Record<
    | 'title'
    | 'about'
    | 'own'
    | 'other'
    | 'read'
    | 'how'
    | 'spoken'
    | 'signed'
    | 'signedHint'
    | 'agree'
    | 'write'
    | 'sending'
    | 'cancel'
    | 'failed'
    | 'tooMany'
    | 'moved',
    string
  >
> {
  readonly given: Readonly<Record<Way, string>>;
  /** Of those that do not count any more. */
  readonly worth: Readonly<Record<Exclude<Given['worth'], 'stands'>, string>>;
  readonly wrong: Readonly<Record<'way' | 'open', string>>;
}

/** What people agree to, and where that is written down. */
export interface Agreement {
  readonly path: string;
  readonly text: string;
  readonly version: number;
}

type State = 'resting' | 'sending' | 'way' | 'failed' | 'tooMany' | 'moved';

/** Who has agreed to be seen in a photograph, and a way to write down one more. */
export function Agreed({
  consents,
  asked,
  isOpen,
  finished,
  agreement,
  texts,
  language,
  onAsk,
  onGiven,
}: {
  readonly consents: readonly Given[];
  readonly asked: Asked | undefined;
  /** Somebody wants to go on while a consent is neither written down nor given up. */
  readonly isOpen: boolean;
  /** How often somebody has agreed or given up here. Each time the title takes the focus. */
  readonly finished: number;
  readonly agreement: Agreement;
  readonly texts: AgreedTexts;
  readonly language: Locale;
  readonly onAsk: (asked: Asked | undefined) => void;
  /** With the code for the slip of whoever has no account. */
  readonly onGiven: (consent: Given, code: string | null) => void;
}) {
  const [state, setState] = useState<State>('resting');
  const idOf = useSameId();

  /** Nobody agrees twice for themselves. */
  const isIn = consents.some(({ way, worth }) => way === 'tap' && worth === 'stands');
  const others = isIn ? (['other'] as const) : (['own', 'other'] as const);

  const begin = (who: Asked | undefined) => {
    setState('resting');
    onAsk(who);
  };
  const agree = async (form: HTMLFormElement | null) => {
    if (state === 'sending' || !form) return;
    const way = asked === 'own' ? 'tap' : (new FormData(form).get('agreedWay') as Way | null);
    if (!way) {
      setState('way');
      return;
    }
    setState('sending');
    const words = { way, textVersion: agreement.version, language };
    // The next person says the same words, and that is another consent.
    const id = idOf({ ...words, after: consents.length });
    const answer = await ask('POST', agreement.path, { ...words, id });
    const { outcome } = answer;
    if (outcome === 'done') {
      setState('resting');
      const { code } = answer.body as { readonly code: string | null };
      onGiven({ id, way, givenAt: new Date().toISOString(), worth: 'stands' }, code);
      return;
    }
    setState(outcome === 'tooMany' || outcome === 'failed' ? outcome : 'moved');
  };

  return (
    <>
      <h3 key={finished} ref={finished > 0 ? takeFocus : undefined} tabIndex={-1}>
        {texts.title}
      </h3>
      <p>{texts.about}</p>
      {consents.length > 0 && (
        <ul className={css['devices']} aria-label={texts.title}>
          {consents.map(({ id, way, givenAt, worth }) => (
            <li key={id}>
              <div>
                <b>{withDay(texts.given[way], givenAt, language)}</b>
                {worth !== 'stands' && <span>{texts.worth[worth]}</span>}
              </div>
            </li>
          ))}
        </ul>
      )}
      {asked === undefined ? (
        others.map((who) => (
          <TextButton
            key={who}
            onClick={() => {
              begin(who);
            }}
          >
            {texts[who]}
          </TextButton>
        ))
      ) : (
        <>
          <h4 ref={takeFocus} tabIndex={-1}>
            {texts[asked]}
          </h4>
          {asked === 'other' && <p>{texts.read}</p>}
          <Lead>{agreement.text}</Lead>
          {asked === 'other' && (
            <Choices
              question={texts.how}
              name="agreedWay"
              options={[
                { value: 'spoken', text: texts.spoken },
                { value: 'signed', text: texts.signed, hint: texts.signedHint },
              ]}
            />
          )}
          {state === 'way' && <Alert tone="error">{texts.wrong.way}</Alert>}
          {isOpen && <Alert tone="error">{texts.wrong.open}</Alert>}
          {(state === 'failed' || state === 'tooMany' || state === 'moved') && (
            <Alert tone="error">{texts[state]}</Alert>
          )}
          <RibbonButton name="agreed" onClick={(event) => void agree(event.currentTarget.form)}>
            {state === 'sending' ? texts.sending : asked === 'own' ? texts.agree : texts.write}
          </RibbonButton>
          <TextButton
            onClick={() => {
              begin(undefined);
            }}
          >
            {texts.cancel}
          </TextButton>
        </>
      )}
    </>
  );
}
