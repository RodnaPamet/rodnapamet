'use client';

import type { OwnAccount } from '@rodnapamet/contracts';
import { Alert, Dialog, RibbonButton } from '@rodnapamet/ui';
import { useState, type ReactNode } from 'react';
import { ask } from '../forms/ask.ts';
import { Done } from '../forms/Done.tsx';
import type { Locale } from '../i18n/routing.ts';
import { withLeavingDay } from './leaving-day.ts';
import { NotThere, useOwn, type MissingText } from './own.tsx';
import { SignInAgain } from './SignInAgain.tsx';
import { Sure } from './Sure.tsx';

type Text =
  | MissingText
  | 'leave'
  | 'leaveTitle'
  | 'leaveHow'
  /** With {day} in the place of the day on which the account goes. */
  | 'leaving'
  | 'stay'
  | 'sending'
  | 'stays'
  | 'failed'
  | 'close'
  | 'signInAgain'
  | 'signInAgainHow';

/** Where members ask us to delete their account, and where they can think again. */
export function Departure({
  paths,
  doors,
  language,
  texts,
  children,
}: {
  readonly paths: Readonly<Record<'account' | 'departure' | 'session', string>>;
  /** Where one signs in. */
  readonly doors: Readonly<Record<'home' | 'email' | 'phone', string>>;
  readonly language: Locale;
  readonly texts: Readonly<Record<Text, string>>;
  /** Says what it means to go. */
  readonly children: ReactNode;
}) {
  const { own, setOwn, refresh } = useOwn<OwnAccount>(paths.account);
  const [isOpen, setIsOpen] = useState(false);
  const [state, setState] = useState<'ready' | 'sending' | 'failed'>('ready');
  /** What the member has just done here. */
  const [done, setDone] = useState<'left' | 'stayed'>();

  if (typeof own === 'string') {
    const again = () => {
      setOwn('loading');
      refresh();
    };
    return (
      <NotThere reason={own} home={doors.home} onAgain={again} texts={texts}>
        {children}
      </NotThere>
    );
  }

  const stay = async () => {
    if (state === 'sending') return;
    setState('sending');
    const { outcome } = await ask('DELETE', paths.departure);
    if (outcome === 'done') {
      setDone('stayed');
      setIsOpen(false);
      setOwn({ ...own, leavesAt: null });
    } else if (outcome === 'notYou') {
      refresh();
    }
    setState(outcome === 'done' || outcome === 'notYou' ? 'ready' : 'failed');
  };

  const refused = state === 'failed' && <Alert tone="error">{texts.failed}</Alert>;
  if (own.leavesAt !== null) {
    const words = withLeavingDay(texts.leaving, own.leavesAt, language);
    return (
      <>
        {done === 'left' ? <Done>{words}</Done> : <Alert>{words}</Alert>}
        {refused}
        <RibbonButton onClick={() => void stay()}>
          {state === 'sending' ? texts.sending : texts.stay}
        </RibbonButton>
      </>
    );
  }

  const close = () => {
    setIsOpen(false);
  };
  return (
    <>
      {done === 'stayed' && <Done>{texts.stays}</Done>}
      {children}
      {refused}
      {own.canChangeUntil === null ? (
        <SignInAgain
          own={own}
          session={paths.session}
          doors={doors}
          texts={texts}
          onFailed={() => {
            setState('failed');
          }}
        />
      ) : (
        <RibbonButton
          onClick={() => {
            setIsOpen(true);
          }}
        >
          {texts.leave}
        </RibbonButton>
      )}
      <Dialog title={texts.leaveTitle} closeLabel={texts.close} open={isOpen} onClose={close}>
        {isOpen && (
          <Sure
            method="POST"
            path={paths.departure}
            how={texts.leaveHow}
            button={texts.leave}
            failed={texts.failed}
            // The dialog goes once we know the day.
            onDone={() => {
              setDone('left');
              setState('ready');
              refresh();
            }}
            onStale={() => {
              close();
              refresh();
            }}
          />
        )}
      </Dialog>
    </>
  );
}
