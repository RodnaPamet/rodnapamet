'use client';

import type { OwnAccount } from '@rodnapamet/contracts';
import { Alert, Choices, Dialog, FormColumn, RibbonButton } from '@rodnapamet/ui';
import { useState, type ReactNode } from 'react';
import { ask } from '../forms/ask.ts';
import { Done } from '../forms/Done.tsx';
import { filled } from '../forms/filled.ts';
import type { Locale } from '../i18n/routing.ts';
import { withDay } from './day.ts';

export type DepartureText =
  | 'leave'
  | 'leaveTitle'
  | 'leaveHow'
  /** With {day} in the place of the day on which the account goes. */
  | 'leaving'
  /** The same, when what everybody sees stays. */
  | 'leavingWithout'
  | 'stay'
  | 'sending'
  | 'stays'
  | 'failed'
  | 'close'
  /** What becomes of what everybody sees. With {count} in the place of how much that is. */
  | 'remains'
  | 'remainsGo'
  | 'remainsStay'
  | 'remainsStayHow'
  | 'remainsOpen';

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
    const said = own.itemsStay ? texts.leavingWithout : texts.leaving;
    const words = withDay(said, own.leavesAt, language);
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
          <Leave
            path={path}
            items={own.itemsThatMayStay}
            texts={texts}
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

/** The last question before an account goes. Whoever has brought something that everybody sees also says what becomes of it. */
function Leave({
  path,
  items,
  texts,
  onDone,
  onStale,
}: {
  readonly path: string;
  /** How many could stay. */
  readonly items: number;
  readonly texts: Readonly<Record<DepartureText, string>>;
  readonly onDone: () => void;
  readonly onStale: () => void;
}) {
  const [state, setState] = useState<'asking' | 'open' | 'sending' | 'failed'>('asking');

  const go = async (choice: FormDataEntryValue | null) => {
    if (state === 'sending') return;
    if (items > 0 && choice === null) {
      setState('open');
      return;
    }
    setState('sending');
    const { outcome } = await ask('POST', choice === 'stay' ? `${path}?items=stay` : path);
    if (outcome === 'done') onDone();
    else if (outcome === 'notYou' || outcome === 'gone') onStale();
    else setState('failed');
  };
  return (
    <FormColumn
      onSubmit={(event) => {
        event.preventDefault();
        void go(new FormData(event.currentTarget).get('items'));
      }}
    >
      <p>{texts.leaveHow}</p>
      {items > 0 && (
        <Choices
          question={texts.remains}
          name="items"
          options={[
            { value: 'go', text: texts.remainsGo },
            {
              ...{ value: 'stay', text: texts.remainsStay },
              hint: filled(texts.remainsStayHow, { count: String(items) }),
            },
          ]}
        />
      )}
      {state === 'open' && <Alert tone="error">{texts.remainsOpen}</Alert>}
      {state === 'failed' && <Alert tone="error">{texts.failed}</Alert>}
      <RibbonButton type="submit">{texts.leave}</RibbonButton>
    </FormColumn>
  );
}
