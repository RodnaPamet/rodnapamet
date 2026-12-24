'use client';

import type { OwnAccount } from '@rodnapamet/contracts';
import { Alert } from '@rodnapamet/ui';
import { useState, type ReactNode } from 'react';
import type { Locale } from '../i18n/routing.ts';
import { Copy, type CopyText } from './Copy.tsx';
import { Departure, type DepartureText } from './Departure.tsx';
import { NotThere, useOwn, type MissingText } from './own.tsx';
import { SignInAgain } from './SignInAgain.tsx';

/** What members can do with everything that we keep about them. */
export function OwnData({
  paths,
  doors,
  language,
  texts,
  aboutCopy,
  aboutLeaving,
}: {
  readonly paths: Readonly<Record<'account' | 'copy' | 'departure' | 'session', string>>;
  /** Where one signs in. */
  readonly doors: Readonly<Record<'home' | 'email' | 'phone', string>>;
  readonly language: Locale;
  readonly texts: Readonly<
    Record<MissingText | CopyText | DepartureText | 'signInAgain' | 'signInAgainHow', string>
  >;
  readonly aboutCopy: ReactNode;
  readonly aboutLeaving: ReactNode;
}) {
  const { own, setOwn, refresh } = useOwn<OwnAccount>(paths.account);
  const [hasFailed, setHasFailed] = useState(false);

  if (typeof own === 'string') {
    const again = () => {
      setOwn('loading');
      refresh();
    };
    return (
      <NotThere reason={own} home={doors.home} onAgain={again} texts={texts}>
        {aboutCopy}
        {aboutLeaving}
      </NotThere>
    );
  }

  const isFresh = own.canChangeUntil !== null;
  return (
    <>
      {hasFailed && <Alert tone="error">{texts.failed}</Alert>}
      {!isFresh && (
        <SignInAgain
          own={own}
          session={paths.session}
          doors={doors}
          texts={texts}
          onFailed={() => {
            setHasFailed(true);
          }}
        />
      )}
      {aboutCopy}
      {isFresh && <Copy path={paths.copy} content={{ language }} texts={texts} onStale={refresh} />}
      <Departure
        own={own}
        path={paths.departure}
        language={language}
        texts={texts}
        onStay={() => {
          setOwn({ ...own, leavesAt: null });
        }}
        onStale={refresh}
      >
        {aboutLeaving}
      </Departure>
    </>
  );
}
