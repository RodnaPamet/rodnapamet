'use client';

import { Notice } from '@rodnapamet/ui';
import { useState, type ReactNode } from 'react';
import { useWorks } from '../forms/hooks.ts';
import { signOutHere } from './sign-out.ts';

/** The last word of the menu in the part for members. */
export function SignOut({
  to,
  home,
  failed,
  children,
}: {
  readonly to: string;
  readonly home: string;
  /** What to say if the session is still open. */
  readonly failed: string;
  readonly children: ReactNode;
}) {
  const works = useWorks();
  const [hasFailed, setHasFailed] = useState(false);
  const signOut = async () => {
    setHasFailed(false);
    setHasFailed(!(await signOutHere(to, home)));
  };
  return (
    <>
      <button type="button" disabled={!works} onClick={() => void signOut()}>
        {children}
      </button>
      <Notice>{hasFailed ? failed : undefined}</Notice>
    </>
  );
}
