'use client';

import type { ConfirmedRequest } from '@rodnapamet/contracts';
import { Alert, FormColumn, RibbonButton } from '@rodnapamet/ui';
import { useState, type ReactNode, type SyntheticEvent } from 'react';
import { ask } from '../forms/ask.ts';
import { Done } from '../forms/Done.tsx';
import { useLink, useWorks } from '../forms/hooks.ts';
import type { Locale } from '../i18n/routing.ts';

interface Texts {
  readonly title: string;
  readonly submit: string;
  readonly sending: string;
  /** With {number} and {day} in the places of what we answer. */
  readonly done: string;
  readonly noLink: string;
  readonly refused: Readonly<Record<'gone' | 'tooMany' | 'failed', ReactNode>>;
}

/** Hands a request to the team, once whoever asked has opened the link in our letter. */
export function ConfirmRequest({
  to,
  language,
  texts,
  children,
}: {
  readonly to: string;
  readonly language: Locale;
  readonly texts: Texts;
  readonly children: ReactNode;
}) {
  const works = useWorks();
  const link = useLink();
  const [state, setState] = useState<
    'ready' | 'sending' | keyof Texts['refused'] | ConfirmedRequest
  >('ready');

  const confirm = async (event: SyntheticEvent) => {
    event.preventDefault();
    if (state === 'sending') return;
    setState('sending');
    const { outcome, ...answer } = await ask('POST', to, { token: link });
    if ('body' in answer) setState(answer.body as ConfirmedRequest);
    else setState(outcome === 'gone' || outcome === 'tooMany' ? outcome : 'failed');
  };

  if (typeof state === 'object') {
    const day = new Intl.DateTimeFormat(language, { dateStyle: 'long', timeZone: 'UTC' });
    const last = day.format(new Date(state.answerBy));
    return <Done>{texts.done.replace('{number}', state.number).replace('{day}', last)}</Done>;
  }
  if (works && !link) return <Alert tone="error">{texts.noLink}</Alert>;
  return (
    <>
      {children}
      <FormColumn
        aria-label={texts.title}
        disabled={!works}
        onSubmit={(event) => void confirm(event)}
      >
        {state !== 'ready' && state !== 'sending' && (
          <Alert tone="error">{texts.refused[state]}</Alert>
        )}
        <RibbonButton type="submit">
          {state === 'sending' ? texts.sending : texts.submit}
        </RibbonButton>
      </FormColumn>
    </>
  );
}
