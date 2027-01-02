'use client';

import { Alert, TextButton } from '@rodnapamet/ui';
import { useState, type ReactNode } from 'react';
import { ask } from '../forms/ask.ts';

interface OpenTexts {
  readonly opening: string;
  readonly failed: string;
  readonly gone: string;
  readonly tooMany: string;
  /** Somebody else was faster. */
  readonly taken?: string;
}

/**
 * Opens something for one of us, such as a request. It never opens by itself, because every opening
 * is written down.
 */
export function Open({
  method = 'POST',
  path,
  content,
  id,
  name,
  texts,
  onOpened,
  onStale,
  children,
}: {
  readonly method?: 'POST' | 'DELETE';
  readonly path: string;
  /** What the button says to the server. */
  readonly content?: object;
  readonly id: string;
  /** For screen readers, where the words on the button do not say which one. */
  readonly name?: string;
  readonly texts: OpenTexts;
  /** What the server has answered, in the shape of its contract. */
  readonly onOpened: (answer: unknown) => void;
  readonly onStale: () => void;
  readonly children: ReactNode;
}) {
  const [state, setState] = useState<
    'resting' | 'sending' | 'failed' | 'gone' | 'tooMany' | 'taken'
  >('resting');
  const open = async () => {
    if (state === 'sending') return;
    setState('sending');
    const answer = await ask(method, path.replace('{id}', id), content);
    if (answer.outcome === 'done') {
      // Some of what it opens leaves the button where it is.
      setState('resting');
      onOpened(answer.body);
    } else if (answer.outcome === 'notYou') {
      onStale();
    } else {
      const { outcome } = answer;
      const isKnown = outcome === 'gone' || outcome === 'tooMany' || outcome === 'taken';
      setState(isKnown ? outcome : 'failed');
    }
  };
  return (
    <>
      {state !== 'resting' && state !== 'sending' && (
        <Alert tone="error">{texts[state] ?? texts.failed}</Alert>
      )}
      <TextButton aria-label={state === 'sending' ? undefined : name} onClick={() => void open()}>
        {state === 'sending' ? texts.opening : children}
      </TextButton>
    </>
  );
}
