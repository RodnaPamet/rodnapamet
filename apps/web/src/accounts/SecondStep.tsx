'use client';

import { Alert, FormColumn, Lead, RibbonButton, TextButton, TextField } from '@rodnapamet/ui';
import { useLayoutEffect, useState, type ReactNode, type SyntheticEvent } from 'react';
import { ask, type Refused } from '../forms/ask.ts';
import { Done } from '../forms/Done.tsx';
import { useFirstMistake } from '../forms/hooks.ts';
import { pageAfterSignIn } from './came-from.ts';
import { rememberSignedIn } from './signed-in.ts';

const FIELDS = ['code'];

/** Where the code comes from: the app shows figures, and the paper has letters as well. */
type Source = 'app' | 'paper';
const INPUTS = {
  app: { inputMode: 'numeric', autoComplete: 'one-time-code' },
  paper: { autoComplete: 'off', spellCheck: false },
} as const satisfies Record<Source, object>;

interface SourceTexts {
  readonly how: string;
  readonly code: string;
  /** Leads to the other source. */
  readonly other: string;
}

export interface SecondStepProps {
  readonly to: string;
  /** Where somebody goes who has signed in. */
  readonly next: string;
  readonly texts: Readonly<Record<Source, SourceTexts>> & {
    readonly title: string;
    /** The code was. */
    readonly wrong: string;
    readonly submit: string;
    readonly sending: string;
    readonly done: ReactNode;
    readonly again: string;
    readonly refused: Readonly<Record<Refused, string>>;
  };
}

/** Takes the place of the form with the first thing, if a member has chosen to show two. */
export function SecondStep({
  half,
  isLast = false,
  onAgain,
  to,
  next,
  texts,
}: SecondStepProps & {
  /** Our server knows by it what somebody has shown already. */
  readonly half: string;
  /** The page has nothing left to do afterwards, so "back" should not lead to it. */
  readonly isLast?: boolean;
  readonly onAgain: () => void;
}) {
  const [source, setSource] = useState<Source>('app');
  const [state, setState] = useState<'writing' | 'sending' | 'done' | Refused>('writing');
  const [wrong, setWrong] = useState<{ readonly code?: string }>({});
  const form = useFirstMistake(FIELDS, wrong);
  const { how, code: label, other } = texts[source];

  // What had the focus before is gone.
  useLayoutEffect(() => {
    form.current?.querySelector('input')?.focus();
  }, [form, source]);

  const submit = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (state === 'sending') return;
    const code = new FormData(event.currentTarget).get('code');
    setState('sending');
    setWrong({});
    const answer = await ask('POST', to, { id: half, code });
    if (answer.outcome === 'wrong') {
      setWrong({ code: texts.wrong });
      setState('writing');
      return;
    }
    setState(answer.outcome);
    if (answer.outcome !== 'done') return;
    rememberSignedIn(true);
    if (isLast) location.replace(pageAfterSignIn(next));
    else location.assign(pageAfterSignIn(next));
  };

  const change = () => {
    if (state === 'sending') return;
    setWrong({});
    setState('writing');
    setSource(source === 'app' ? 'paper' : 'app');
  };

  if (state === 'done') return <Done>{texts.done}</Done>;

  return (
    <>
      <Lead>{how}</Lead>
      <FormColumn ref={form} aria-label={texts.title} onSubmit={(event) => void submit(event)}>
        <TextField
          key={source}
          {...INPUTS[source]}
          label={label}
          name="code"
          required
          error={wrong.code}
        />
        {state !== 'writing' && state !== 'sending' && (
          <Alert tone="error">{texts.refused[state]}</Alert>
        )}
        <RibbonButton type="submit">
          {state === 'sending' ? texts.sending : texts.submit}
        </RibbonButton>
      </FormColumn>
      <p>
        <TextButton onClick={change}>{other}</TextButton>
        <br />
        <TextButton onClick={onAgain}>{texts.again}</TextButton>
      </p>
    </>
  );
}
