'use client';

import { containsEgn } from '@rodnapamet/domain';
import { Alert, FormColumn, RibbonButton, TextButton, TextField } from '@rodnapamet/ui';
import { useState, useSyncExternalStore, type ReactNode, type SyntheticEvent } from 'react';
import { flushSync } from 'react-dom';
import { ask, type Refused } from '../forms/ask.ts';
import { Done } from '../forms/Done.tsx';
import { useFirstMistake, useSameId, useWorks } from '../forms/hooks.ts';
import type { Locale } from '../i18n/routing.ts';
import { rememberSignedIn } from './signed-in.ts';

type Field = 'email' | 'password' | 'repeat';

interface Way {
  readonly fields: readonly Field[];
  /** A letter follows, in the language of the page. */
  readonly sendsLetter?: true;
  /** The page was opened from a letter, and proves it with what stands behind the # there. */
  readonly needsLink?: true;
  /** Whether somebody is signed in with this browser afterwards. */
  readonly signsIn?: boolean;
}

const WAYS = {
  signIn: { fields: ['email', 'password'], signsIn: true },
  signUp: { fields: ['email', 'password', 'repeat'], sendsLetter: true },
  confirm: { fields: ['password'], needsLink: true, signsIn: true },
  forgotten: { fields: ['email'], sendsLetter: true },
  newPassword: { fields: ['password', 'repeat'], needsLink: true, signsIn: false },
} as const satisfies Record<string, Way>;

export type AccountWay = keyof typeof WAYS;

export interface AccountTexts extends Readonly<
  Record<Field | 'submit' | 'sending' | 'sentTo' | 'otherAddress', string>
> {
  readonly title: string;
  /** For a new password. */
  readonly passwordHint: string;
  readonly done: ReactNode;
  readonly refused: Readonly<Record<Refused, ReactNode>>;
  /** The page was opened without the link from the letter. Only pages that need one have this. */
  readonly noLink?: ReactNode;
  readonly wrong: Readonly<Record<Field | 'egn', string>>;
}

/** Everything that opens an account or a way into it, without leaving the page. */
export function AccountForm({
  way,
  to,
  language,
  limits,
  next,
  texts,
  children,
}: {
  readonly way: AccountWay;
  readonly to: string;
  readonly language: Locale;
  readonly limits: { readonly email: number; readonly password: { min: number; max: number } };
  /** Where somebody goes who has signed in. */
  readonly next: string;
  readonly texts: AccountTexts;
  /** What the form is for. It goes away together with the form. */
  readonly children: ReactNode;
}) {
  const { fields, sendsLetter, needsLink, signsIn }: Way = WAYS[way];
  const works = useWorks();
  const link = useLink();
  const [state, setState] = useState<'writing' | 'sending' | 'done' | Refused>('writing');
  const [sentTo, setSentTo] = useState('');
  const [wrong, setWrong] = useState<Partial<Record<Field, string>>>({});
  const form = useFirstMistake(fields, wrong);
  const idOf = useSameId();

  const submit = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (state === 'sending') return;
    // All fields hold text, so there is nothing else among the entries.
    const entries = Object.fromEntries(new FormData(event.currentTarget));
    const { repeat, ...typed } = entries as Partial<Record<Field, string>>;

    const mistakes = {
      ...(containsEgn(typed.email ?? '') && { email: texts.wrong.egn }),
      ...(repeat !== undefined && repeat !== typed.password && { repeat: texts.wrong.repeat }),
    };
    setWrong(mistakes);
    if (Object.keys(mistakes).length > 0) {
      setState('writing');
      return;
    }

    setState('sending');
    const words = {
      ...typed,
      ...(sendsLetter && { language }),
      ...(needsLink && { token: link }),
    };
    const answer = await ask('POST', to, sendsLetter ? { ...words, id: idOf(words) } : words);
    if (answer.outcome === 'wrong') {
      const known = fields.filter((field) => answer.fields.includes(field));
      setWrong(Object.fromEntries(known.map((field) => [field, texts.wrong[field]])));
      setState(known.length > 0 ? 'writing' : 'failed');
      return;
    }
    setSentTo(typed.email ?? '');
    setState(answer.outcome);
    if (answer.outcome !== 'done' || signsIn === undefined) return;
    rememberSignedIn(signsIn);
    // Without the page that somebody came from, "back" would show a link that is used up.
    if (signsIn && needsLink) location.replace(next);
    else if (signsIn) location.assign(next);
  };

  const correctAddress = () => {
    // The button goes away with the news, so the focus has to move on at once.
    flushSync(() => {
      setState('writing');
    });
    form.current?.querySelector('input')?.focus();
  };

  if (state === 'done') {
    return (
      <>
        <Done>{texts.done}</Done>
        {sendsLetter && (
          <p>
            {texts.sentTo} <b>{sentTo}</b>
            <br />
            <TextButton onClick={correctAddress}>{texts.otherAddress}</TextButton>
          </p>
        )}
      </>
    );
  }
  if (works && needsLink && !link) return <Alert tone="error">{texts.noLink}</Alert>;

  const isNew = fields.includes('repeat');
  const secret = {
    type: 'password',
    autoComplete: `${isNew ? 'new' : 'current'}-password`,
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
        {fields.includes('email') && (
          <TextField
            label={texts.email}
            name="email"
            type="email"
            autoComplete="username"
            required
            maxLength={limits.email}
            defaultValue={sentTo}
            error={wrong.email}
          />
        )}
        {fields.includes('password') && (
          <TextField
            {...secret}
            label={texts.password}
            name="password"
            {...(isNew && { hint: texts.passwordHint, minLength: limits.password.min })}
            error={wrong.password}
          />
        )}
        {isNew && <TextField {...secret} label={texts.repeat} name="repeat" error={wrong.repeat} />}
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
