'use client';

import type { OwnAccount } from '@rodnapamet/contracts';
import { Alert, Dialog, RibbonButton } from '@rodnapamet/ui';
import { useState, type ReactNode } from 'react';
import { ask } from '../forms/ask.ts';
import { Done } from '../forms/Done.tsx';
import type { Locale } from '../i18n/routing.ts';
import { withLeavingDay } from './leaving-day.ts';
import { Sure } from './Sure.tsx';

export type DepartureText =
  | 'leave'
  | 'leaveTitle'
  | 'leaveHow'
  /** With {day} in the place of the day on which the account goes. */
  | 'leaving'
  | 'stay'
  | 'sending'
  | 'stays'
  | 'failed'
  | 'close';

/** Where members ask us to delete their account, and where they can think again. */
export function Departure({
  own,
  path,
  language,
  texts,
  onStay,
  onStale,
  children,
}: {
  readonly own: OwnAccount;
  readonly path: string;
  readonly language: Locale;
  readonly texts: Readonly<Record<DepartureText, string>>;
  readonly onStay: () => void;
  /** Called when what we know about the account is out of date. */
  readonly onStale: () => void;
  /** Says what it means to go. */
  readonly children: ReactNode;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [state, setState] = useState<'ready' | 'sending' | 'failed'>('ready');
  /** What the member has just done here. */
  const [done, setDone] = useState<'left' | 'stayed'>();

  const stay = async () => {
    if (state === 'sending') return;
    setState('sending');
    const { outcome } = await ask('DELETE', path);
    if (outcome === 'done') {
      setDone('stayed');
      setIsOpen(false);
      onStay();
    } else if (outcome === 'notYou') {
      onStale();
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
      {own.canChangeUntil !== null && (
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
            path={path}
            how={texts.leaveHow}
            button={texts.leave}
            failed={texts.failed}
            // The dialog goes once we know the day.
            onDone={() => {
              setDone('left');
              setState('ready');
              onStale();
            }}
            onStale={() => {
              close();
              onStale();
            }}
          />
        )}
      </Dialog>
    </>
  );
}
