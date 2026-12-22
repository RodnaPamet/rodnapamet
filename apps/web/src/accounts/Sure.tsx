'use client';

import { Alert, RibbonButton } from '@rodnapamet/ui';
import { useState } from 'react';
import { ask } from '../forms/ask.ts';

/** Does something after one more question. */
export function Sure({
  method,
  path,
  content,
  how,
  button,
  failed,
  onDone,
  onStale,
}: {
  readonly method: 'DELETE' | 'POST';
  readonly path: string;
  readonly content?: object;
  readonly how: string;
  readonly button: string;
  readonly failed: string;
  readonly onDone: (answer: unknown) => void;
  /** The page shows something that is no longer so. */
  readonly onStale: () => void;
}) {
  const [state, setState] = useState<'asking' | 'sending' | 'failed'>('asking');
  const go = async () => {
    if (state === 'sending') return;
    setState('sending');
    const answer = await ask(method, path, content);
    if (answer.outcome === 'done') onDone(answer.body);
    else if (answer.outcome === 'notYou' || answer.outcome === 'gone') onStale();
    else setState('failed');
  };
  return (
    <>
      <p>{how}</p>
      {state === 'failed' && <Alert tone="error">{failed}</Alert>}
      <RibbonButton onClick={() => void go()}>{button}</RibbonButton>
    </>
  );
}
