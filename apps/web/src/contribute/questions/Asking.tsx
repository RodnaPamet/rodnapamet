'use client';

import type { OwnItemPage } from '@rodnapamet/contracts';
import { Alert, Choices, Lead, RibbonButton, TextButton } from '@rodnapamet/ui';
import { useState } from 'react';
import { ask } from '../../forms/ask.ts';
import { useSameId } from '../../forms/hooks.ts';
import type { Locale } from '../../i18n/routing.ts';

type Way = OwnItemPage['consents'][number]['way'];

/** A consent that has just been written down. */
export type Fresh = OwnItemPage['givers'][number];

export type AskingTexts = Readonly<
  Record<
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
> & { readonly wrong: Readonly<Record<'way' | 'open', string>> };

/** What people agree to, and where that is written down. */
export interface Agreement {
  readonly path: string;
  readonly text: string;
  readonly version: number;
}

/** The words to which somebody agrees, and the button with which that is written down. */
export function Asking({
  isOwn = false,
  isOpen,
  agreement,
  texts,
  language,
  onCancel,
  onGiven,
}: {
  /** The contributor agrees, and nobody at their side. */
  readonly isOwn?: boolean;
  /** Somebody wants to go on while the consent is neither written down nor given up. */
  readonly isOpen: boolean;
  readonly agreement: Agreement;
  readonly texts: AskingTexts;
  readonly language: Locale;
  readonly onCancel?: () => void;
  /** With the code for the slip of whoever has no account. */
  readonly onGiven: (consent: Fresh, code: string | null) => void;
}) {
  const [state, setState] = useState<
    'resting' | 'sending' | 'way' | 'failed' | 'tooMany' | 'moved'
  >('resting');
  const idOf = useSameId();

  const agree = async (form: HTMLFormElement | null) => {
    if (state === 'sending' || !form) return;
    const way = isOwn ? 'tap' : (new FormData(form).get('agreedWay') as Way | null);
    if (!way) {
      setState('way');
      return;
    }
    setState('sending');
    const words = { way, textVersion: agreement.version, language };
    const id = idOf(words);
    const answer = await ask('POST', agreement.path, { ...words, id });
    const { outcome } = answer;
    if (outcome === 'done') {
      const { code } = answer.body as { readonly code: string | null };
      onGiven({ id, way, givenAt: new Date().toISOString() }, code);
      return;
    }
    setState(outcome === 'tooMany' || outcome === 'failed' ? outcome : 'moved');
  };

  return (
    <>
      <Lead>{agreement.text}</Lead>
      {!isOwn && (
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
        {state === 'sending' ? texts.sending : isOwn ? texts.agree : texts.write}
      </RibbonButton>
      {onCancel && <TextButton onClick={onCancel}>{texts.cancel}</TextButton>}
    </>
  );
}
