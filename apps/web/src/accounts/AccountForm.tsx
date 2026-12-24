'use client';

import { containsEgn } from '@rodnapamet/domain';
import { Alert, FormColumn, RibbonButton, TextButton, TextField } from '@rodnapamet/ui';
import { useState, useSyncExternalStore, type ReactNode, type SyntheticEvent } from 'react';
import { flushSync } from 'react-dom';
import { ask, type Refused } from '../forms/ask.ts';
import { Done } from '../forms/Done.tsx';
import { useFirstMistake, useSameId, useWorks } from '../forms/hooks.ts';
import type { Locale } from '../i18n/routing.ts';
import { WAYS, type AccountWay, type Field, type Way } from './account-ways.ts';
import { SecondStep, type SecondStepProps } from './SecondStep.tsx';
import { rememberSignedIn } from './signed-in.ts';

interface FieldTexts {
  readonly label: string;
  readonly hint?: string;
  readonly wrong: string;
}

/** Each form gets only the words that it can show. */
export interface AccountTexts {
  readonly title: string;
  /** The fields that this form has. */
  readonly fields: {
    readonly email?: FieldTexts & { readonly egn: string };
    readonly password?: FieldTexts;
    /** Only for a new password. */
    readonly repeat?: FieldTexts;
  };
  readonly submit: string;
  readonly sending: string;
  readonly done: ReactNode;
  readonly refused: Readonly<Record<Refused, ReactNode>>;
  /** If a letter follows. */
  readonly sentTo?: string;
  readonly otherAddress?: string;
  /** The page was opened without the link from the letter. */
  readonly noLink?: ReactNode;
}

/** Everything that opens an account or a way into it, without leaving the page. */
export function AccountForm({
  way,
  to,
  language,
  limits,
  next,
  secondStep,
  also,
  onEnd,
  texts,
  children,
}: {
  readonly way: AccountWay;
  readonly to: string;
  readonly language: Locale;
  readonly limits: { readonly email: number; readonly password: { min: number; max: number } };
  /** Where somebody goes who has signed in. */
  readonly next: string;
  /** For the way that may need more than a password. */
  readonly secondStep?: SecondStepProps;
  /** What the form sends beside the words that somebody types. */
  readonly also?: Readonly<Record<string, string | number>> | undefined;
  /** Called once there is nothing left to do here, because it is done or needs a new sign-in. */
  readonly onEnd?: (how: 'done' | 'notYou') => void;
  readonly texts: AccountTexts;
  /** What the form is for. It goes away together with the form. */
  readonly children: ReactNode;
}) {
  const { fields, method = 'POST', sendsLetter, needsLink, signsIn }: Way = WAYS[way];
  const { email, password, repeat } = texts.fields;
  const works = useWorks();
  const link = useLink();
  const [state, setState] = useState<'writing' | 'sending' | 'done' | Refused>('writing');
  const [sentTo, setSentTo] = useState('');
  const [half, setHalf] = useState<string>();
  const [wrong, setWrong] = useState<Partial<Record<Field, string>>>({});
  const form = useFirstMistake(fields, wrong);
  const idOf = useSameId();

  const submit = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (state === 'sending') return;
    // All fields hold text, so there is nothing else among the entries.
    const entries = Object.fromEntries(new FormData(event.currentTarget));
    const { repeat: again, ...typed } = entries as Partial<Record<Field, string>>;

    const mistakes = {
      ...(email && containsEgn(typed.email ?? '') && { email: email.egn }),
      ...(repeat && again !== typed.password && { repeat: repeat.wrong }),
    };
    setWrong(mistakes);
    if (Object.keys(mistakes).length > 0) {
      setState('writing');
      return;
    }

    setState('sending');
    const words = {
      ...typed,
      ...also,
      ...(sendsLetter && { language }),
      ...(needsLink && { token: link }),
    };
    const answer = await ask(method, to, sendsLetter ? { ...words, id: idOf(words) } : words);
    if (answer.outcome === 'wrong') {
      const known = fields.filter((field) => answer.fields.includes(field));
      setWrong(Object.fromEntries(known.map((field) => [field, texts.fields[field]?.wrong])));
      setState(known.length > 0 ? 'writing' : 'failed');
      return;
    }
    setSentTo(typed.email ?? '');
    if (answer.outcome === 'notYou' && answer.half) {
      setHalf(answer.half);
      return;
    }
    setState(answer.outcome);
    if (answer.outcome === 'done' || answer.outcome === 'notYou') onEnd?.(answer.outcome);
    if (answer.outcome !== 'done' || signsIn === undefined) return;
    rememberSignedIn(signsIn);
    // Without the page that somebody came from, "back" would show a link that is used up.
    if (signsIn && needsLink) location.replace(next);
    else if (signsIn) location.assign(next);
  };

  const beginAgain = () => {
    // The button goes away with what stands here now, so the focus has to move on at once.
    flushSync(() => {
      setHalf(undefined);
      setState('writing');
    });
    form.current?.querySelector('input')?.focus();
  };

  if (half && secondStep) return <SecondStep {...secondStep} half={half} onAgain={beginAgain} />;
  if (state === 'done') {
    return (
      <>
        <Done>{texts.done}</Done>
        {sendsLetter && (
          <p>
            {texts.sentTo} <b>{sentTo}</b>
            <br />
            <TextButton onClick={beginAgain}>{texts.otherAddress}</TextButton>
          </p>
        )}
      </>
    );
  }
  if (works && needsLink && !link) return <Alert tone="error">{texts.noLink}</Alert>;

  const secret = {
    type: 'password',
    autoComplete: `${repeat ? 'new' : 'current'}-password`,
    required: true,
    maxLength: limits.password.max,
  };
  return (
    <>
      {children}
      <FormColumn
        ref={form}
        aria-label={texts.title}
        disabled={!works}
        onSubmit={(event) => void submit(event)}
      >
        {email && (
          <TextField
            label={email.label}
            name="email"
            type="email"
            // For our news nobody signs in, so a password manager has nothing to do here.
            autoComplete={way === 'news' ? 'email' : 'username'}
            required
            maxLength={limits.email}
            defaultValue={sentTo}
            error={wrong.email}
          />
        )}
        {password && (
          <TextField
            {...secret}
            label={password.label}
            name="password"
            hint={password.hint}
            {...(repeat && { minLength: limits.password.min })}
            error={wrong.password}
          />
        )}
        {repeat && (
          <TextField {...secret} label={repeat.label} name="repeat" error={wrong.repeat} />
        )}
        {state !== 'writing' && state !== 'sending' && (
          <Alert tone="error">{texts.refused[state]}</Alert>
        )}
        <RibbonButton type="submit">
          {state === 'sending' ? texts.sending : texts.submit}
        </RibbonButton>
      </FormColumn>
    </>
  );
}

const LINK = /^#(?<token>[\w-]{64})$/u;

function whenLinkChanges(listener: () => void) {
  window.addEventListener('hashchange', listener);
  return () => {
    window.removeEventListener('hashchange', listener);
  };
}

/** What the link of a letter carries behind the #, or nothing. Browsers send that part nowhere. */
const useLink = () =>
  useSyncExternalStore(
    whenLinkChanges,
    () => LINK.exec(location.hash)?.groups?.['token'] ?? '',
    () => '',
  );
