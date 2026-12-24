'use client';

import type { OpenedRequest } from '@rodnapamet/contracts';
import { Alert, TextButton } from '@rodnapamet/ui';
import { useState, type ReactNode } from 'react';
import { ask } from '../forms/ask.ts';
import type { DeskTexts } from './texts.ts';

/** Opens one request. It never opens by itself, because every opening is written down. */
export function Open({
  path,
  id,
  name,
  texts,
  onOpened,
  onStale,
  children,
}: {
  readonly path: string;
  readonly id: string;
  /** For screen readers, where the words on the button do not say which one. */
  readonly name?: string;
  readonly texts: DeskTexts;
  readonly onOpened: (request: OpenedRequest) => void;
  readonly onStale: () => void;
  readonly children: ReactNode;
}) {
  const [state, setState] = useState<'resting' | 'sending' | 'failed' | 'gone' | 'tooMany'>(
    'resting',
  );
  const open = async () => {
    if (state === 'sending') return;
    setState('sending');
    const answer = await ask('POST', path.replace('{id}', id));
    if (answer.outcome === 'done') {
      onOpened(answer.body as OpenedRequest);
    } else if (answer.outcome === 'notYou') {
      onStale();
    } else {
      const isKnown = answer.outcome === 'gone' || answer.outcome === 'tooMany';
      setState(isKnown ? answer.outcome : 'failed');
    }
  };
  return (
    <>
      {state !== 'resting' && state !== 'sending' && <Alert tone="error">{texts[state]}</Alert>}
      <TextButton aria-label={state === 'sending' ? undefined : name} onClick={() => void open()}>
        {state === 'sending' ? texts.opening : children}
      </TextButton>
    </>
  );
}
