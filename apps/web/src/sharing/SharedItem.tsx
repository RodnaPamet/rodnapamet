'use client';

import { Alert, Lead, RibbonButton } from '@rodnapamet/ui';
import { useState, type ReactNode } from 'react';
import { NotThere, type MissingText } from '../accounts/own.tsx';
import { useQuery } from '../archive/wish.ts';
import { ask } from '../forms/ask.ts';
import { useBehindHash, useWorks } from '../forms/hooks.ts';
import type { Locale } from '../i18n/routing.ts';
import { Shown, type SeenTexts } from './Shown.tsx';

export type SharedTexts = SeenTexts &
  Readonly<
    Record<
      | 'about'
      | 'warning'
      | 'open'
      | 'opening'
      | 'incomplete'
      | 'gone'
      | 'own'
      | 'failed'
      | 'tooMany'
      | 'records',
      string
    >
  >;

export interface Around {
  /** From the contracts. "look" has "{link}" in it. */
  readonly paths: Readonly<Record<'open' | 'look', string>>;
  readonly pages: Readonly<Record<'home' | 'records' | 'shown', string>>;
  readonly texts: SharedTexts;
  readonly missing: Readonly<Record<MissingText, string>>;
  /** Leads to where one tells us that something should not be seen. */
  readonly report: ReactNode;
  readonly language: Locale;
}

const SECRET = /^[\w-]{43}$/u;
const NUMBER = /^\?link=([\da-f-]{36})$/u;

/**
 * The page behind a private link. The link brings a secret behind its "#". Once it is opened, its number stands in the
 * address instead: with that the member can come back, and nobody else.
 */
export function SharedItem(around: Around) {
  const works = useWorks();
  const secret = useBehindHash();
  const there = NUMBER.exec(useQuery() ?? '')?.[1];
  const [opened, setOpened] = useState<string>();
  const link = opened ?? there;
  const { texts } = around;
  if (link !== undefined) return <Shown link={link} {...around} />;
  if (works && !SECRET.test(secret)) return <Alert tone="error">{texts.incomplete}</Alert>;
  return (
    <>
      <Lead>{texts.about}</Lead>
      <p>{texts.warning}</p>
      {works && <Opening key={secret} {...{ secret, ...around }} onOpened={setOpened} />}
    </>
  );
}

type Outcome = 'resting' | 'sending' | 'notYou' | 'gone' | 'own' | 'tooMany' | 'failed';

/** It never opens by itself, because whoever has sent the link then learns who has opened it. */
function Opening({
  secret,
  paths,
  pages,
  texts,
  missing,
  onOpened,
}: Around & { readonly secret: string; readonly onOpened: (link: string) => void }) {
  const [state, setState] = useState<Outcome>('resting');
  const open = async () => {
    if (state === 'sending') return;
    setState('sending');
    const answer = await ask('POST', paths.open, { token: secret });
    if (answer.outcome === 'done') {
      const { id } = answer.body as { readonly id: string };
      history.replaceState(null, '', `${location.pathname}?link=${id}`);
      onOpened(id);
    } else {
      const { outcome } = answer;
      const isKnown = outcome === 'notYou' || outcome === 'gone' || outcome === 'tooMany';
      if (isKnown) setState(outcome);
      else setState(outcome === 'taken' ? 'own' : 'failed');
    }
  };
  if (state === 'notYou') {
    return (
      <NotThere reason="notYou" home={pages.home} texts={missing} onAgain={() => void open()}>
        {null}
      </NotThere>
    );
  }
  if (state === 'own') {
    return (
      <>
        <Alert>{texts.own}</Alert>
        <p>
          <a href={pages.records}>{texts.records}</a>
        </p>
      </>
    );
  }
  return (
    <>
      {(state === 'gone' || state === 'tooMany' || state === 'failed') && (
        <Alert tone="error">{texts[state]}</Alert>
      )}
      {state !== 'gone' && (
        <RibbonButton onClick={() => void open()}>
          {state === 'sending' ? texts.opening : texts.open}
        </RibbonButton>
      )}
    </>
  );
}
