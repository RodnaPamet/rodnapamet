'use client';

import { bulgarianMobile } from '@rodnapamet/domain';
import { Alert, FormColumn, RibbonButton, TextButton, TextField } from '@rodnapamet/ui';
import { useState, type ReactNode, type SyntheticEvent } from 'react';
import { flushSync } from 'react-dom';
import { ask, type Refused } from '../forms/ask.ts';
import { Done } from '../forms/Done.tsx';
import { useFirstMistake, useSameId, useWorks } from '../forms/hooks.ts';
import type { Locale } from '../i18n/routing.ts';
import { rememberSignedIn } from './signed-in.ts';

const FIELDS = ['phone', 'code'] as const;
type Field = (typeof FIELDS)[number];

export interface PhoneTexts extends Readonly<Record<Field, string>> {
  readonly title: string;
  readonly phoneHint: string;
  /** Stands before the number, while somebody waits for the code. */
  readonly sentTo: string;
  readonly newCode: string;
  readonly sentAgain: string;
  readonly otherNumber: string;
  readonly submit: string;
  readonly sending: string;
  readonly done: ReactNode;
  readonly refused: Readonly<Record<Refused, ReactNode>>;
  readonly wrong: Readonly<Record<Field, string>>;
}

/** A code that is on its way. */
interface Call {
  readonly id: string;
  readonly phone: string;
  /** Which one it is for this number, beginning with 1. */
  readonly time: number;
}

/** Asks for a telephone number, sends a code there and lets in whoever has it. */
export function PhoneForm({
  to,
  language,
  longest,
  next,
  texts,
  children,
}: {
  readonly to: { readonly ask: string; readonly enter: string };
  readonly language: Locale;
  /** How much somebody can type as a number. */
  readonly longest: number;
  /** Where somebody goes who has signed in. */
  readonly next: string;
  readonly texts: PhoneTexts;
  /** What the form is for. It goes away once a code is on its way. */
  readonly children: ReactNode;
}) {
  const works = useWorks();
  const [phone, setPhone] = useState('');
  const [call, setCall] = useState<Call>();
  const [state, setState] = useState<'writing' | 'sending' | 'done' | Refused>('writing');
  const [wrong, setWrong] = useState<Partial<Record<Field, string>>>({});
  const form = useFirstMistake(FIELDS, wrong);
  const idOf = useSameId();

  /** Tells what came of a request, and whether the page can go on. */
  const send = async (path: string, words: object, field: Field) => {
    setState('sending');
    setWrong({});
    const answer = await ask('POST', path, words);
    if (answer.outcome === 'wrong') {
      const isKnown = answer.fields.includes(field);
      if (isKnown) setWrong({ [field]: texts.wrong[field] });
      setState(isKnown ? 'writing' : 'failed');
    } else if (answer.outcome !== 'done') {
      setState(answer.outcome);
    }
    return answer.outcome === 'done';
  };

  /** Shows the other field. The focus has to move on at once, because the old one goes away. */
  const turnTo = (stage: Call | undefined) => {
    flushSync(() => {
      setWrong({});
      setState('writing');
      setCall(stage);
    });
    form.current?.querySelector('input')?.focus();
  };

  const sendCode = async (time: number) => {
    const wish = { phone, language };
    const id = idOf({ ...wish, time });
    if (await send(to.ask, { ...wish, id }, 'phone')) turnTo({ id, phone, time });
  };

  const submit = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (state === 'sending') return;
    if (!call) {
      // Whatever else somebody typed here by mistake, such as an ЕГН, stays in the browser.
      if (bulgarianMobile(phone)) return sendCode(1);
      setState('writing');
      setWrong({ phone: texts.wrong.phone });
      return;
    }
    const code = new FormData(event.currentTarget).get('code');
    if (!(await send(to.enter, { id: call.id, code }, 'code'))) return;
    setState('done');
    rememberSignedIn(true);
    location.assign(next);
  };

  if (state === 'done') return <Done>{texts.done}</Done>;

  return (
    <>
      {!call && children}
      <FormColumn
        ref={form}
        aria-label={texts.title}
        disabled={!works}
        onSubmit={(event) => void submit(event)}
      >
        {call ? (
          <TextField
            key={call.id}
            label={texts.code}
            // The parts of a number stay on one line.
            hint={`${texts.sentTo} ${call.phone.replaceAll(' ', '\u00A0')}`}
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            required
            error={wrong.code}
          />
        ) : (
          <TextField
            label={texts.phone}
            hint={texts.phoneHint}
            name="phone"
            type="tel"
            autoComplete="tel"
            required
            maxLength={longest}
            value={phone}
            onChange={(event) => {
              setPhone(event.target.value);
            }}
            error={wrong.phone}
          />
        )}
        {state !== 'writing' && state !== 'sending' && (
          <Alert tone="error">{texts.refused[state]}</Alert>
        )}
        {state === 'writing' && call && call.time > 1 && !wrong.code && (
          <Alert tone="success">{texts.sentAgain}</Alert>
        )}
        <RibbonButton type="submit">
          {state === 'sending' ? texts.sending : texts.submit}
        </RibbonButton>
      </FormColumn>
      {call && (
        <p>
          <TextButton
            onClick={() => {
              if (state !== 'sending') void sendCode(call.time + 1);
            }}
          >
            {texts.newCode}
          </TextButton>
          <br />
          <TextButton
            onClick={() => {
              if (state !== 'sending') turnTo(undefined);
            }}
          >
            {texts.otherNumber}
          </TextButton>
        </p>
      )}
    </>
  );
}
