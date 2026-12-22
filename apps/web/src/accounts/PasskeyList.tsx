'use client';

import type { OwnAccount, PasskeyWish } from '@rodnapamet/contracts';
import { Alert, Dialog, Notice, RibbonButton, TextButton } from '@rodnapamet/ui';
import { useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { ask, type Answer } from '../forms/ask.ts';
import type { Locale } from '../i18n/routing.ts';
import css from './Devices.module.css';
import { NotThere, useOwn, type MissingText } from './own.tsx';
import { makePasskey, useHasPasskeys } from './passkey-browser.ts';
import { SignInAgain } from './SignInAgain.tsx';
import { Sure } from './Sure.tsx';

/** Why there is no new passkey. */
type Refused = 'stopped' | 'has' | 'many' | 'tooMany' | 'failed';

type Text =
  | MissingText
  | Refused
  | 'none'
  | 'unknown'
  | 'since'
  | 'lastUsed'
  | 'add'
  | 'adding'
  | 'added'
  | 'cannot'
  | 'remove'
  | 'removeTitle'
  | 'removeHow'
  | 'removed'
  | 'close'
  | 'signInAgain'
  | 'signInAgainHow';

/** The passkeys of a member. After a fresh sign-in this device can make one, and any can be removed. */
export function PasskeyList({
  paths,
  doors,
  language,
  texts,
  children,
}: {
  readonly paths: Readonly<Record<'account' | 'session' | 'begin' | 'all' | 'one', string>>;
  /** Where one signs in. */
  readonly doors: Readonly<Record<'home' | 'email' | 'phone', string>>;
  readonly language: Locale;
  readonly texts: Readonly<Record<Text, string>>;
  /** Stands above the list, and only if somebody is signed in. */
  readonly children: ReactNode;
}) {
  const { own, setOwn, refresh } = useOwn<OwnAccount>(paths.account);
  const hasPasskeys = useHasPasskeys();
  const [state, setState] = useState<'ready' | 'sending' | Refused>('ready');
  /** The one that somebody is about to remove. */
  const [leaving, setLeaving] = useState<string>();
  const [news, setNews] = useState<string>();
  const place = useRef<HTMLDivElement>(null);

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

  const add = async () => {
    if (state === 'sending') return;
    setState('sending');
    setNews(undefined);
    const outcome = await addHere(paths);
    setState(outcome === 'done' || outcome === 'stale' ? 'ready' : outcome);
    if (outcome === 'done') setNews(texts.added);
    if (outcome === 'done' || outcome === 'stale') refresh();
  };

  const end = (words?: string) => {
    flushSync(() => {
      setLeaving(undefined);
      setState('ready');
    });
    // The button that opened the dialog goes away now, and the focus would go with it.
    place.current?.focus();
    setNews(words);
    refresh();
  };

  const isFresh = own.canChangeUntil !== null;
  const format = new Intl.DateTimeFormat(language, { dateStyle: 'long' });
  const day = (time: string) => format.format(new Date(time));

  return (
    <div ref={place} tabIndex={-1}>
      {children}
      {own.passkeys.length === 0 && <p>{texts.none}</p>}
      {own.passkeys.length > 0 && (
        <ul className={css['devices']}>
          {own.passkeys.map((passkey) => {
            const { id, since, lastUsedAt } = passkey;
            const device = passkey.device || texts.unknown;
            return (
              <li key={id}>
                <div>
                  <b>{device}</b>
                  <span>
                    {texts.since} {day(since)}
                  </span>
                  {lastUsedAt && (
                    <span>
                      {texts.lastUsed} {day(lastUsedAt)}
                    </span>
                  )}
                </div>
                {isFresh && (
                  <TextButton
                    aria-label={`${texts.remove}: ${device}, ${day(since)}`}
                    onClick={() => {
                      setNews(undefined);
                      setLeaving(id);
                    }}
                  >
                    {texts.remove}
                  </TextButton>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {state !== 'ready' && state !== 'sending' && <Alert tone="error">{texts[state]}</Alert>}
      {!hasPasskeys && <p>{texts.cannot}</p>}
      {isFresh && hasPasskeys && (
        <RibbonButton onClick={() => void add()}>
          {state === 'sending' ? texts.adding : texts.add}
        </RibbonButton>
      )}
      {!isFresh && (
        <SignInAgain
          own={own}
          session={paths.session}
          doors={doors}
          texts={texts}
          onFailed={() => {
            setState('failed');
          }}
        />
      )}
      {leaving && (
        <Dialog
          title={texts.removeTitle}
          closeLabel={texts.close}
          open
          onClose={() => {
            setLeaving(undefined);
          }}
        >
          <Sure
            method="DELETE"
            path={paths.one.replace('{id}', leaving)}
            how={texts.removeHow}
            button={texts.remove}
            failed={texts.failed}
            onDone={() => {
              end(texts.removed);
            }}
            onStale={() => {
              end();
            }}
          />
        </Dialog>
      )}
      <Notice>{news}</Notice>
    </div>
  );
}

const refusalOf = ({ outcome }: Answer): Refused | 'stale' =>
  outcome === 'notYou'
    ? 'stale'
    : outcome === 'taken'
      ? 'many'
      : outcome === 'tooMany'
        ? 'tooMany'
        : 'failed';

/** Has this device make a passkey and hands it to our server. */
async function addHere({
  begin,
  all,
}: Readonly<Record<'begin' | 'all', string>>): Promise<'done' | 'stale' | Refused> {
  const wish = await ask('POST', begin);
  if (wish.outcome !== 'done') return refusalOf(wish);
  const made = await makePasskey(wish.body as PasskeyWish);
  if (typeof made === 'string') return made;
  const answer = await ask('POST', all, made);
  return answer.outcome === 'done' ? 'done' : refusalOf(answer);
}
