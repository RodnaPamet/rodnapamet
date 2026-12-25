'use client';

import { Alert, FormColumn, RibbonButton } from '@rodnapamet/ui';
import { useState, type ReactNode, type SyntheticEvent } from 'react';
import { ask } from '../forms/ask.ts';
import { useFirstMistake } from '../forms/hooks.ts';

type Wrong = Readonly<Record<string, string | undefined>>;

export interface TeamFormTexts {
  readonly title: string;
  readonly submit: string;
  readonly sending: string;
  readonly failed: string;
  readonly gone: string;
  readonly taken: string;
  readonly tooMany: string;
}

/** A form on the pages for our team. It says what is wrong before it sends anything. */
export function TeamForm({
  path,
  fields,
  read,
  meant = (name) => name,
  wrongs,
  texts,
  onDone,
  onStale,
  children,
}: {
  readonly path: string;
  /** In the order in which they stand. */
  readonly fields: readonly string[];
  /** What to send, or the names of the fields with a mistake. */
  readonly read: (entries: FormData) => object | readonly string[];
  /** The field that the server means, if it calls it something else. */
  readonly meant?: (name: string) => string;
  /** What to say about each field. */
  readonly wrongs: Readonly<Record<string, string>>;
  readonly texts: TeamFormTexts;
  readonly onDone: (answer: unknown) => void;
  /** Nobody is signed in any more. */
  readonly onStale: () => void;
  readonly children: (wrong: Wrong) => ReactNode;
}) {
  const [state, setState] = useState<
    'writing' | 'sending' | 'failed' | 'gone' | 'taken' | 'tooMany'
  >('writing');
  const [wrong, setWrong] = useState<Wrong>({});
  const form = useFirstMistake(fields, wrong);
  const mark = (names: readonly string[]) => {
    const known = fields.filter((field) => names.includes(field));
    setWrong(Object.fromEntries(known.map((field) => [field, wrongs[field]])));
    setState(known.length > 0 ? 'writing' : 'failed');
  };

  const submit = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (state === 'sending') return;
    const wish = read(new FormData(event.currentTarget));
    if (Array.isArray(wish)) {
      mark(wish as readonly string[]);
      return;
    }
    setWrong({});
    setState('sending');
    const answer = await ask('POST', path, wish);
    switch (answer.outcome) {
      case 'done':
        setState('writing');
        onDone(answer.body);
        break;
      case 'wrong':
        mark(answer.fields.map(meant));
        break;
      case 'notYou':
        onStale();
        break;
      case 'gone':
      case 'taken':
      case 'tooMany':
      case 'failed':
        setState(answer.outcome);
    }
  };

  return (
    <FormColumn ref={form} aria-label={texts.title} onSubmit={(event) => void submit(event)}>
      {children(wrong)}
      {state !== 'writing' && state !== 'sending' && <Alert tone="error">{texts[state]}</Alert>}
      <RibbonButton type="submit">
        {state === 'sending' ? texts.sending : texts.submit}
      </RibbonButton>
    </FormColumn>
  );
}
