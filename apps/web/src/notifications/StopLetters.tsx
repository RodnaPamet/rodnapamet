'use client';

import { Alert, FormColumn, RibbonButton } from '@rodnapamet/ui';
import { useState, type ReactNode, type SyntheticEvent } from 'react';
import { ask } from '../forms/ask.ts';
import { Done } from '../forms/Done.tsx';
import { useLink, useWorks } from '../forms/hooks.ts';

type Refused = 'gone' | 'tooMany' | 'failed';

export interface StopTexts extends Readonly<
  Record<'title' | 'submit' | 'sending' | 'noLink', string>
> {
  readonly done: ReactNode;
  readonly refused: Readonly<Record<Refused, ReactNode>>;
}

/** Ends the letters with our news for whoever opened the link in one of them. Nobody has to sign in for that. */
export function StopLetters({
  path,
  texts,
  children,
}: {
  readonly path: string;
  readonly texts: StopTexts;
  readonly children: ReactNode;
}) {
  const works = useWorks();
  const link = useLink();
  const [state, setState] = useState<'ready' | 'sending' | 'done' | Refused>('ready');

  const stop = async (event: SyntheticEvent) => {
    event.preventDefault();
    if (state === 'sending') return;
    setState('sending');
    const { outcome } = await ask('POST', `${path}?token=${link}`);
    const isKnown = outcome === 'done' || outcome === 'gone' || outcome === 'tooMany';
    setState(isKnown ? outcome : 'failed');
  };

  if (state === 'done') return <Done>{texts.done}</Done>;
  if (works && !link) return <Alert tone="error">{texts.noLink}</Alert>;
  return (
    <>
      {children}
      <FormColumn aria-label={texts.title} disabled={!works} onSubmit={(event) => void stop(event)}>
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
