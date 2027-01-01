'use client';

import { Alert, Loading, RibbonLink, TextButton } from '@rodnapamet/ui';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ask } from '../forms/ask.ts';
import { useWorks } from '../forms/hooks.ts';
import { rememberPage } from './came-from.ts';
import { rememberSignedIn } from './signed-in.ts';

/** Why there is nothing to see yet. */
export type Missing = 'loading' | 'notLoaded' | 'notYou';

/**
 * Something that belongs to the member. The page itself holds nothing personal: this asks for it once
 * the page is open.
 */
export function useOwn<Own extends object>(path: string) {
  const [own, setOwn] = useState<Own | Missing>('loading');
  const [time, setTime] = useState(1);

  useEffect(() => {
    let isGone = false;
    void ask('GET', path).then((answer) => {
      if (isGone) return;
      if (answer.outcome === 'done') {
        rememberSignedIn(true);
        setOwn(answer.body as Own);
      } else if (answer.outcome === 'notYou') {
        rememberSignedIn(false);
        setOwn('notYou');
      } else {
        setOwn('notLoaded');
      }
    });
    return () => {
      isGone = true;
    };
  }, [path, time]);

  /** Looks again, while the page shows what it has. */
  const refresh = useCallback(() => {
    setTime((last) => last + 1);
  }, []);
  return { own, setOwn, refresh };
}

export type MissingText = 'loading' | 'notLoaded' | 'again' | 'notYou' | 'signIn';

/** Takes the place of what belongs to the member, while it is not there. */
export function NotThere({
  reason,
  home,
  onAgain,
  texts,
  children,
}: {
  readonly reason: Missing;
  readonly home: string;
  readonly onAgain: () => void;
  readonly texts: Readonly<Record<MissingText, string>>;
  /** Stands above it, and only if somebody may be signed in. */
  readonly children: ReactNode;
}) {
  const works = useWorks();
  if (!works || reason === 'loading') {
    return (
      <>
        {children}
        {works && <Loading label={texts.loading} />}
      </>
    );
  }
  if (reason === 'notYou') {
    return (
      <>
        <Alert>{texts.notYou}</Alert>
        <RibbonLink href={`${home}#Login`} onClick={rememberPage}>
          {texts.signIn}
        </RibbonLink>
      </>
    );
  }
  return (
    <>
      <Alert tone="error">{texts.notLoaded}</Alert>
      <TextButton onClick={onAgain}>{texts.again}</TextButton>
    </>
  );
}
