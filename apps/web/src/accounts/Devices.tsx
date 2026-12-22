'use client';

import type { OpenSession } from '@rodnapamet/contracts';
import { Alert, Loading, Notice, RibbonLink, TextButton } from '@rodnapamet/ui';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ask } from '../forms/ask.ts';
import { useWorks } from '../forms/hooks.ts';
import type { Locale } from '../i18n/routing.ts';
import css from './Devices.module.css';
import { signOutHere } from './sign-out.ts';
import { rememberSignedIn } from './signed-in.ts';

type Text =
  | 'loading'
  | 'notLoaded'
  | 'again'
  | 'notYou'
  | 'signIn'
  | 'unknown'
  | 'current'
  | 'lastUsed'
  | 'end'
  | 'endOthers'
  | 'signOut'
  | 'ended'
  | 'failed';

/**
 * The devices on which somebody is signed in, and the ways to end that. The page itself holds
 * nothing personal: this asks for it once the page is open.
 */
export function Devices({
  paths,
  home,
  language,
  texts,
  children,
}: {
  readonly paths: Readonly<Record<'all' | 'one' | 'current', string>>;
  readonly home: string;
  readonly language: Locale;
  readonly texts: Readonly<Record<Text, string>>;
  /** Stands above the devices, and only if somebody is signed in. */
  readonly children: ReactNode;
}) {
  const works = useWorks();
  const [open, setOpen] = useState<readonly OpenSession[] | 'loading' | 'notLoaded' | 'notYou'>(
    'loading',
  );
  const [news, setNews] = useState<string>();
  const place = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open !== 'loading') return undefined;
    let isGone = false;
    void ask('GET', paths.all).then((answer) => {
      if (isGone) return;
      if (answer.outcome === 'done') {
        rememberSignedIn(true);
        setOpen((answer.body as { sessions: readonly OpenSession[] }).sessions);
      } else if (answer.outcome === 'notYou') {
        rememberSignedIn(false);
        setOpen('notYou');
      } else {
        setOpen('notLoaded');
      }
    });
    return () => {
      isGone = true;
    };
  }, [open, paths.all]);

  const end = async (to: string, stays: (session: OpenSession) => boolean) => {
    setNews(undefined);
    const { outcome } = await ask('DELETE', to);
    if (outcome === 'notYou') {
      rememberSignedIn(false);
      setOpen('notYou');
    } else if (outcome === 'done' || outcome === 'gone') {
      setOpen((sessions) => (typeof sessions === 'string' ? sessions : sessions.filter(stays)));
      setNews(texts.ended);
      // The button that was pressed is no longer there, and the focus would go with it.
      place.current?.focus();
    } else {
      setNews(texts.failed);
    }
  };

  const signOut = async () => {
    setNews(undefined);
    if (!(await signOutHere(paths.current, home))) setNews(texts.failed);
  };

  if (!works) return children;
  if (open === 'loading') {
    return (
      <>
        {children}
        <Loading label={texts.loading} />
      </>
    );
  }
  if (open === 'notYou') {
    return (
      <>
        <Alert>{texts.notYou}</Alert>
        <RibbonLink href={`${home}#Login`}>{texts.signIn}</RibbonLink>
      </>
    );
  }
  if (open === 'notLoaded') {
    return (
      <>
        <Alert tone="error">{texts.notLoaded}</Alert>
        <TextButton
          onClick={() => {
            setOpen('loading');
          }}
        >
          {texts.again}
        </TextButton>
      </>
    );
  }

  const day = new Intl.DateTimeFormat(language, { dateStyle: 'long' });
  return (
    <div ref={place} tabIndex={-1}>
      {children}
      <ul className={css['devices']}>
        {open.map((session) => {
          const { id, isCurrent, lastUsedAt } = session;
          const device = session.device || texts.unknown;
          return (
            <li key={id}>
              <div>
                <b>{device}</b>
                <span>
                  {isCurrent
                    ? texts.current
                    : `${texts.lastUsed} ${day.format(new Date(lastUsedAt))}`}
                </span>
              </div>
              {isCurrent ? (
                <TextButton onClick={() => void signOut()}>{texts.signOut}</TextButton>
              ) : (
                <TextButton
                  aria-label={`${texts.end}: ${device}`}
                  onClick={() =>
                    void end(paths.one.replace('{id}', id), (other) => other.id !== id)
                  }
                >
                  {texts.end}
                </TextButton>
              )}
            </li>
          );
        })}
      </ul>
      {open.some(({ isCurrent }) => !isCurrent) && (
        <TextButton onClick={() => void end(paths.all, ({ isCurrent }) => isCurrent)}>
          {texts.endOthers}
        </TextButton>
      )}
      <Notice>{news}</Notice>
    </div>
  );
}
