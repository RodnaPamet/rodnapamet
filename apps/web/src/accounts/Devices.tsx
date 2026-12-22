'use client';

import type { OpenSession } from '@rodnapamet/contracts';
import { Notice, TextButton } from '@rodnapamet/ui';
import { useRef, useState, type ReactNode } from 'react';
import { ask } from '../forms/ask.ts';
import type { Locale } from '../i18n/routing.ts';
import css from './Devices.module.css';
import { signOutHere } from './sign-out.ts';

type Text =
  'unknown' | 'current' | 'lastUsed' | 'end' | 'endOthers' | 'signOut' | 'ended' | 'failed';

/** The devices on which somebody is signed in, and the ways to end that. */
export function Devices({
  paths,
  home,
  language,
  sessions,
  texts,
  onEnd,
  onGone,
  children,
}: {
  readonly paths: Readonly<Record<'all' | 'one' | 'current', string>>;
  readonly home: string;
  readonly language: Locale;
  readonly sessions: readonly OpenSession[];
  readonly texts: Readonly<Record<Text, string>>;
  /** Some devices have been signed out: those for which this is false. */
  readonly onEnd: (stays: (session: OpenSession) => boolean) => void;
  /** Nobody is signed in here any more. */
  readonly onGone: () => void;
  /** Stands above the devices. */
  readonly children: ReactNode;
}) {
  const [news, setNews] = useState<string>();
  const place = useRef<HTMLDivElement>(null);

  const end = async (to: string, stays: (session: OpenSession) => boolean) => {
    setNews(undefined);
    const { outcome } = await ask('DELETE', to);
    if (outcome === 'notYou') {
      onGone();
    } else if (outcome === 'done' || outcome === 'gone') {
      onEnd(stays);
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

  const day = new Intl.DateTimeFormat(language, { dateStyle: 'long' });
  return (
    <div ref={place} tabIndex={-1}>
      {children}
      <ul className={css['devices']}>
        {sessions.map((session) => {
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
      {sessions.some(({ isCurrent }) => !isCurrent) && (
        <TextButton onClick={() => void end(paths.all, ({ isCurrent }) => isCurrent)}>
          {texts.endOthers}
        </TextButton>
      )}
      <Notice>{news}</Notice>
    </div>
  );
}
