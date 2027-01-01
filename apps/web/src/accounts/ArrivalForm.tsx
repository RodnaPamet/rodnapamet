'use client';

import type { ProviderAnswer } from '@rodnapamet/contracts';
import { Alert, FormColumn, Lead, Loading, RibbonButton, TextField } from '@rodnapamet/ui';
import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type ReactNode,
  type SyntheticEvent,
} from 'react';
import { flushSync } from 'react-dom';
import { ask, type Refused } from '../forms/ask.ts';
import { behindHash } from '../forms/behind-hash.ts';
import { Done } from '../forms/Done.tsx';
import { useFirstMistake } from '../forms/hooks.ts';
import { pageAfterSignIn } from './came-from.ts';
import { SecondStep, type SecondStepProps } from './SecondStep.tsx';
import { rememberSignedIn } from './signed-in.ts';

const FIELDS = ['code'];

export interface ArrivalTexts {
  readonly title: string;
  /** Why somebody needs a code now. */
  readonly how: ReactNode;
  readonly code: string;
  /** Stands before the address to which the code goes. */
  readonly sentTo: string;
  readonly submit: string;
  readonly sending: string;
  readonly done: ReactNode;
  readonly refused: Readonly<Record<Refused, ReactNode>>;
  readonly wrong: string;
}

/** Takes what somebody brings from Google or Apple out of the address, where nobody should copy it. */
function takeVisit() {
  const brought = new URLSearchParams(behindHash().slice(1));
  history.replaceState(null, '', location.pathname);
  const [code, state] = [brought.get('code'), brought.get('state')];
  return code && state ? { code, state } : undefined;
}

/** Finishes the sign-in of whoever comes back from Google or Apple, some of them with a code. */
export function ArrivalForm({
  to,
  next,
  door,
  secondStep,
  texts,
}: {
  readonly to: { readonly arrive: string; readonly enter: string };
  /** Where somebody goes who has signed in. */
  readonly next: string;
  /** Where one signs in with something else. */
  readonly door: string;
  readonly secondStep: SecondStepProps;
  readonly texts: ArrivalTexts;
}) {
  const [letter, setLetter] = useState<ProviderAnswer['letter']>(null);
  const [half, setHalf] = useState<string>();
  const [state, setState] = useState<'writing' | 'sending' | 'done' | Refused>('sending');
  const [wrong, setWrong] = useState<{ readonly code?: string }>({});
  const form = useFirstMistake(FIELDS, wrong);

  const enter = () => {
    setState('done');
    rememberSignedIn(true);
    // "Back" would lead to a page that has nothing left to do.
    location.replace(pageAfterSignIn(next));
  };

  const arrive = useEffectEvent(async () => {
    const visit = takeVisit();
    const answer = visit ? await ask('POST', to.arrive, visit) : { outcome: 'gone' as const };
    if (answer.outcome !== 'done') {
      // A visit counts once, so there is nothing here that somebody could try again.
      const { outcome } = answer;
      if (outcome === 'notYou') setHalf(answer.half);
      setState(outcome === 'tooMany' || outcome === 'taken' ? outcome : 'gone');
      return;
    }
    const { letter: sent } = answer.body as ProviderAnswer;
    if (!sent) {
      enter();
      return;
    }
    flushSync(() => {
      setState('writing');
      setLetter(sent);
    });
    form.current?.querySelector('input')?.focus();
  });

  const hasArrived = useRef(false);
  useEffect(() => {
    if (hasArrived.current) return;
    hasArrived.current = true;
    void arrive();
  }, []);

  const submit = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (state === 'sending') return;
    const code = new FormData(event.currentTarget).get('code');
    setState('sending');
    setWrong({});
    const answer = await ask('POST', to.enter, { id: letter?.id, code });
    if (answer.outcome === 'done') {
      enter();
    } else if (answer.outcome !== 'wrong') {
      setHalf(answer.half);
      setState(answer.outcome);
    } else {
      const isKnown = answer.fields.includes('code');
      if (isKnown) setWrong({ code: texts.wrong });
      setState(isKnown ? 'writing' : 'failed');
    }
  };

  if (half) {
    const again = () => {
      location.assign(door);
    };
    return <SecondStep {...secondStep} half={half} isLast onAgain={again} />;
  }
  if (state === 'done') return <Done>{texts.done}</Done>;
  const refused = state !== 'writing' && state !== 'sending' && (
    <Alert tone="error">{texts.refused[state]}</Alert>
  );
  if (!letter) return refused || <Loading label={texts.sending} />;

  return (
    <>
      <Lead>{texts.how}</Lead>
      <FormColumn ref={form} aria-label={texts.title} onSubmit={(event) => void submit(event)}>
        <TextField
          label={texts.code}
          hint={`${texts.sentTo} ${letter.email}`}
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          required
          error={wrong.code}
        />
        {refused}
        <RibbonButton type="submit">
          {state === 'sending' ? texts.sending : texts.submit}
        </RibbonButton>
      </FormColumn>
    </>
  );
}
