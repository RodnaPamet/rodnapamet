'use client';

import type { StandingConsent } from '@rodnapamet/contracts';
import { Alert, Lead, RibbonButton } from '@rodnapamet/ui';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { NotThere, useOwn, type MissingText } from '../accounts/own.tsx';
import { rememberSignedIn } from '../accounts/signed-in.ts';
import { ask } from '../forms/ask.ts';
import { Done } from '../forms/Done.tsx';
import { useSameId } from '../forms/hooks.ts';
import { ConsentList } from './ConsentList.tsx';

type NewsText = 'title' | 'text' | 'submit' | 'sending' | 'done' | 'noEmail' | 'failed';

/** What a member has agreed to, and our news for whoever wants them. */
export function OwnConsents({
  paths,
  home,
  language,
  texts,
  list,
  news,
  children,
}: {
  readonly paths: Readonly<{ all: string; one: string }>;
  readonly home: string;
  readonly language: ComponentProps<typeof ConsentList>['language'];
  readonly texts: Readonly<Record<MissingText, string>>;
  readonly list: ComponentProps<typeof ConsentList>['texts'];
  readonly news: {
    readonly version: number;
    readonly texts: Readonly<Record<NewsText, ReactNode>>;
  };
  /** Stands above everything. */
  readonly children: ReactNode;
}) {
  const { own, setOwn, refresh } = useOwn<{ consents: readonly StandingConsent[] }>(paths.all);
  const [state, setState] = useState<'asking' | 'sending' | 'done' | 'noEmail' | 'failed'>(
    'asking',
  );
  const idOf = useSameId();

  if (typeof own === 'string') {
    const again = () => {
      setOwn('loading');
      refresh();
    };
    return (
      <NotThere reason={own} home={home} onAgain={again} texts={texts}>
        {children}
      </NotThere>
    );
  }

  const agree = async () => {
    if (state === 'sending') return;
    setState('sending');
    const words = { purpose: 'news', textVersion: news.version, language };
    const { outcome } = await ask('POST', paths.all, { ...words, id: idOf(words) });
    if (outcome === 'done') {
      setState('done');
      refresh();
    } else if (outcome === 'notYou') {
      rememberSignedIn(false);
      setOwn('notYou');
    } else {
      setState(outcome === 'taken' ? 'noEmail' : 'failed');
    }
  };

  const { consents } = own;
  const getsNews = consents.some(({ purpose }) => purpose === 'news');
  return (
    <>
      <ConsentList
        consents={consents}
        language={language}
        requestFor={(id) => ({ method: 'DELETE', path: paths.one.replace('{id}', id) })}
        texts={list}
        onTaken={(id) => {
          setState('asking');
          setOwn({ consents: consents.filter((consent) => consent.id !== id) });
        }}
        onStale={refresh}
      >
        {children}
      </ConsentList>
      {state === 'done' && <Done>{news.texts.done}</Done>}
      {state !== 'done' && !getsNews && (
        <>
          <Lead strong>{news.texts.title}</Lead>
          <p>{news.texts.text}</p>
          {(state === 'noEmail' || state === 'failed') && (
            <Alert tone="error">{news.texts[state]}</Alert>
          )}
          <RibbonButton onClick={() => void agree()}>
            {state === 'sending' ? news.texts.sending : news.texts.submit}
          </RibbonButton>
        </>
      )}
    </>
  );
}
