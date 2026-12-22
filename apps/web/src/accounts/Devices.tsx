'use client';

import type { OpenSession } from '@rodnapamet/contracts';
import { Notice, TextButton } from '@rodnapamet/ui';
import { useRef, useState, type ReactNode } from 'react';
import { ask } from '../forms/ask.ts';
import type { Locale } from '../i18n/routing.ts';
import css from './Devices.module.css';
import { NotThere, useOwn, type MissingText } from './own.tsx';
import { signOutHere } from './sign-out.ts';
import { rememberSignedIn } from './signed-in.ts';

type Text =
  | MissingText
  | 'unknown'
  | 'current'
  | 'lastUsed'
  | 'end'
  | 'endOthers'
  | 'signOut'
  | 'ended'
  | 'failed';

/** The devices on which somebody is signed in, and the ways to end that. */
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
  const { own, setOwn, refresh } = useOwn<{ readonly sessions: readonly OpenSession[] }>(paths.all);
  const [news, setNews] = useState<string>();
  const place = useRef<HTMLDivElement>(null);

  const end = async (to: string, stays: (session: OpenSession) => boolean) => {
    setNews(undefined);
    const { outcome } = await ask('DELETE', to);
    if (outcome === 'notYou') {
      rememberSignedIn(false);
      setOwn('notYou');
    } else if (outcome === 'done' || outcome === 'gone') {
      setOwn((now) => (typeof now === 'string' ? now : { sessions: now.sessions.filter(stays) }));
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

  const day = new Intl.DateTimeFormat(language, { dateStyle: 'long' });
  return (
    <div ref={place} tabIndex={-1}>
      {children}
      <ul className={css['devices']}>
        {own.sessions.map((session) => {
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
      {own.sessions.some(({ isCurrent }) => !isCurrent) && (
        <TextButton onClick={() => void end(paths.all, ({ isCurrent }) => isCurrent)}>
          {texts.endOthers}
        </TextButton>
      )}
      <Notice>{news}</Notice>
    </div>
  );
}
