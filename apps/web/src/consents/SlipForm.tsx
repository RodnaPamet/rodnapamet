'use client';

import type { OpenedSlip, StandingConsent } from '@rodnapamet/contracts';
import { Alert, FormColumn, Loading, RibbonButton, TextButton, TextField } from '@rodnapamet/ui';
import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
  type SyntheticEvent,
} from 'react';
import { flushSync } from 'react-dom';
import { ask } from '../forms/ask.ts';
import { behindHash } from '../forms/behind-hash.ts';
import { useFirstMistake, useWorks } from '../forms/hooks.ts';
import { ConsentList } from './ConsentList.tsx';

const FIELDS = ['code'];

type Text =
  | 'title'
  | 'code'
  | 'codeHint'
  | 'open'
  | 'opening'
  | 'other'
  | 'wrong'
  | 'unknown'
  | 'tooMany'
  | 'failed';

/** "following": the code came with the address, so it opens the slip without a press. */
type State = 'writing' | 'sending' | 'following' | 'tooMany' | 'failed';

/** For people without an account: with the code on their slip they see their consents and end them. */
export function SlipForm({
  paths,
  language,
  texts,
  list,
  found,
  children,
}: {
  readonly paths: Readonly<Record<'open' | 'takeBack', string>>;
  readonly language: ComponentProps<typeof ConsentList>['language'];
  readonly texts: Readonly<Record<Text, string>>;
  readonly list: ComponentProps<typeof ConsentList>['texts'];
  /** Stands above what the code has opened. */
  readonly found: ReactNode;
  /** What the form is for. It goes away together with the form. */
  readonly children: ReactNode;
}) {
  const works = useWorks();
  const [code, setCode] = useState('');
  const [consents, setConsents] = useState<readonly StandingConsent[]>();
  const [state, setState] = useState<State>('writing');
  const [wrong, setWrong] = useState<Readonly<Record<string, string>>>({});
  const form = useFirstMistake(FIELDS, wrong);
  const slip = useRef<HTMLDivElement>(null);

  const open = async (typed: string, how: 'sending' | 'following') => {
    setCode(typed);
    setConsents(undefined);
    setWrong({});
    setState(how);
    const answer = await ask('POST', paths.open, { code: typed });
    const { outcome } = answer;
    if (outcome === 'done') {
      flushSync(() => {
        setConsents((answer.body as OpenedSlip).consents);
        setState('writing');
      });
      // The button that was pressed is gone. Whoever has followed a link reads from the top.
      if (how === 'sending') slip.current?.focus();
      return;
    }
    if (outcome === 'wrong') setWrong({ code: texts.wrong });
    if (outcome === 'gone') setWrong({ code: texts.unknown });
    const isRefused = outcome === 'tooMany' || outcome === 'failed';
    setState(isRefused ? outcome : 'writing');
  };

  const follow = useEffectEvent(() => {
    const digits = takeCode();
    if (digits) void open(digits, 'following');
  });
  useEffect(() => {
    const look = () => {
      follow();
    };
    look();
    // Also if somebody follows the link in another letter while this page is open.
    window.addEventListener('hashchange', look);
    return () => {
      window.removeEventListener('hashchange', look);
    };
  }, []);

  if (consents) {
    const remove = (id: string) => {
      setConsents(consents.filter((consent) => consent.id !== id));
    };
    return (
      <div tabIndex={-1} ref={slip}>
        <ConsentList
          consents={consents}
          language={language}
          requestFor={(id) => ({
            method: 'POST',
            path: paths.takeBack,
            content: { code, consent: id },
          })}
          texts={list}
          onTaken={remove}
          onStale={remove}
        >
          {found}
        </ConsentList>
        <TextButton
          onClick={() => {
            // The button goes away with the list, so the focus has to move on at once.
            flushSync(() => {
              setConsents(undefined);
              setCode('');
            });
            form.current?.querySelector('input')?.focus();
          }}
        >
          {texts.other}
        </TextButton>
      </div>
    );
  }
  if (state === 'following') return <Loading label={texts.opening} />;

  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (state === 'sending') return;
    // The only field holds text.
    void open(new FormData(event.currentTarget).get('code') as string, 'sending');
  };
  return (
    <>
      {children}
      <FormColumn ref={form} aria-label={texts.title} disabled={!works} onSubmit={submit}>
        <TextField
          label={texts.code}
          hint={texts.codeHint}
          name="code"
          inputMode="numeric"
          autoComplete="off"
          required
          maxLength={40}
          defaultValue={code}
          error={wrong['code']}
        />
        {(state === 'tooMany' || state === 'failed') && <Alert tone="error">{texts[state]}</Alert>}
        <RibbonButton type="submit">
          {state === 'sending' ? texts.opening : texts.open}
        </RibbonButton>
      </FormColumn>
    </>
  );
}

const LINK = /^#(?<digits>\d{12})$/u;

/** Takes the code out of the address, because it works for years and others may use this browser too. */
function takeCode(): string | undefined {
  const digits = LINK.exec(behindHash())?.groups?.['digits'];
  if (digits) history.replaceState(null, '', location.pathname);
  return digits;
}
