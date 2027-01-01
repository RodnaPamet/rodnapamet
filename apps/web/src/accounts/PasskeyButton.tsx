'use client';

import type { PasskeyQuestion } from '@rodnapamet/contracts';
import { Alert, TextButton } from '@rodnapamet/ui';
import { useState } from 'react';
import { ask } from '../forms/ask.ts';
import { pageAfterSignIn } from './came-from.ts';
import { forgetPasskey, showPasskey, useHasPasskeys } from './passkey-browser.ts';
import { rememberSignedIn } from './signed-in.ts';

type Refused = 'stopped' | 'gone' | 'tooMany' | 'failed';

/** Lets somebody in with the finger, the face or the code that opens their device. */
export function PasskeyButton({
  paths,
  next,
  texts,
}: {
  readonly paths: Readonly<Record<'ask' | 'enter', string>>;
  /** Where somebody goes who has signed in. */
  readonly next: string;
  readonly texts: Readonly<Record<Refused | 'enter' | 'sending', string>>;
}) {
  const hasPasskeys = useHasPasskeys();
  const [state, setState] = useState<'waiting' | 'sending' | Refused>('waiting');

  const enter = async () => {
    if (state === 'sending') return;
    setState('sending');
    const refused = await tryPasskey(paths);
    if (refused) {
      setState(refused);
      return;
    }
    rememberSignedIn(true);
    location.assign(pageAfterSignIn(next));
  };

  if (hasPasskeys === false) return null;
  return (
    <>
      {state !== 'waiting' && state !== 'sending' && <Alert tone="error">{texts[state]}</Alert>}
      <p>
        <TextButton disabled={!hasPasskeys} onClick={() => void enter()}>
          {state === 'sending' ? texts.sending : texts.enter}
        </TextButton>
      </p>
    </>
  );
}

/** Begins a session, or says why not. */
async function tryPasskey({
  ask: toAsk,
  enter,
}: Readonly<Record<'ask' | 'enter', string>>): Promise<Refused | undefined> {
  const asked = await ask('POST', toAsk);
  if (asked.outcome !== 'done') return asked.outcome === 'tooMany' ? 'tooMany' : 'failed';
  const question = asked.body as PasskeyQuestion;
  const shown = await showPasskey(question);
  if (typeof shown === 'string') return shown === 'stopped' ? 'stopped' : 'failed';
  const { outcome } = await ask('POST', enter, shown);
  if (outcome === 'done') return undefined;
  if (outcome === 'gone') await forgetPasskey(question.rpId, shown.id);
  return outcome === 'gone' || outcome === 'tooMany' ? outcome : 'failed';
}
