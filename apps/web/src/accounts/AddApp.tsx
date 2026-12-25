'use client';

import type { AppToAdd, RecoveryCodes } from '@rodnapamet/contracts';
import { Alert, FormColumn, RibbonButton, TextField } from '@rodnapamet/ui';
import { useLayoutEffect, useRef, useState, type SyntheticEvent } from 'react';
import { ask } from '../forms/ask.ts';
import { useFirstMistake } from '../forms/hooks.ts';
import css from './AddApp.module.css';

const FIELDS = ['code'];
/** The cameras need it to find where the picture begins. */
const MARGIN = 4;

type Text =
  | 'how'
  | 'devices'
  | 'begin'
  | 'scan'
  | 'picture'
  | 'here'
  | 'key'
  | 'code'
  | 'wrong'
  | 'turnOn'
  | 'sending'
  | 'gone'
  | 'failed';
export type AddAppTexts = Readonly<Record<Text, string>>;

/** Leads somebody from "I want a second step" to the first figures from their app. */
export function AddApp({
  path,
  title,
  texts,
  onAdded,
  onStale,
}: {
  readonly path: string;
  readonly title: string;
  readonly texts: AddAppTexts;
  /** With the recovery codes, which nobody can show again. */
  readonly onAdded: (codes: RecoveryCodes) => void;
  /** The page shows something that is no longer so. */
  readonly onStale: () => void;
}) {
  const [app, setApp] = useState<AppToAdd>();
  const [state, setState] = useState<'writing' | 'sending' | 'gone' | 'failed'>('writing');
  const [wrong, setWrong] = useState<{ readonly code?: string }>({});
  const form = useFirstMistake(FIELDS, wrong);
  const steps = useRef<HTMLDivElement>(null);

  // The button that was pressed is gone, and what comes first is the picture and not the field.
  useLayoutEffect(() => {
    steps.current?.focus();
  }, [app]);

  const begin = async () => {
    if (state === 'sending') return;
    setState('sending');
    const answer = await ask('POST', path);
    if (answer.outcome === 'done') {
      setApp(answer.body as AppToAdd);
      setState('writing');
    } else if (answer.outcome === 'notYou' || answer.outcome === 'taken') {
      onStale();
    } else {
      setState('failed');
    }
  };

  const confirm = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (state === 'sending') return;
    const code = new FormData(event.currentTarget).get('code');
    setState('sending');
    setWrong({});
    const answer = await ask('PUT', path, { code });
    if (answer.outcome === 'done') {
      onAdded(answer.body as RecoveryCodes);
    } else if (answer.outcome === 'notYou') {
      onStale();
    } else if (answer.outcome === 'wrong') {
      setWrong({ code: texts.wrong });
      setState('writing');
    } else {
      setState(answer.outcome === 'gone' ? 'gone' : 'failed');
    }
  };

  const problem = (state === 'gone' || state === 'failed') && (
    <Alert tone="error">{texts[state]}</Alert>
  );

  if (!app) {
    return (
      <>
        <p>{texts.how}</p>
        <p>{texts.devices}</p>
        {problem}
        <RibbonButton onClick={() => void begin()}>
          {state === 'sending' ? texts.sending : texts.begin}
        </RibbonButton>
      </>
    );
  }

  const { key, address, picture } = app;
  const side = picture.size + 2 * MARGIN;
  return (
    <div ref={steps} tabIndex={-1}>
      <p>{texts.scan}</p>
      <svg
        className={css['picture']}
        viewBox={`${-MARGIN} ${-MARGIN} ${side} ${side}`}
        role="img"
        aria-label={texts.picture}
      >
        <path d={picture.path} />
      </svg>
      <p className={css['here']}>
        <a href={address}>{texts.here}</a>
      </p>
      <p>
        {texts.key}
        <br />
        <b className={css['key']}>{key.replaceAll(/.{4}(?!$)/gu, '$& ')}</b>
      </p>
      <FormColumn ref={form} aria-label={title} onSubmit={(event) => void confirm(event)}>
        <TextField
          label={texts.code}
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          required
          error={wrong.code}
        />
        {problem}
        <RibbonButton type="submit">
          {state === 'sending' ? texts.sending : texts.turnOn}
        </RibbonButton>
      </FormColumn>
    </div>
  );
}
