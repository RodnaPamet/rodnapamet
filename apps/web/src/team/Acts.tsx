'use client';

import type { Acts as SomeActs } from '@rodnapamet/contracts';
import { Alert, Loading, TextButton } from '@rodnapamet/ui';
import { useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import css from '../accounts/Devices.module.css';
import { ask } from '../forms/ask.ts';
import { useBehindHash } from '../forms/hooks.ts';
import type { Locale } from '../i18n/routing.ts';
import { OnlyTeam } from './OnlyTeam.tsx';
import { filled, type RecordWords, type TeamTexts } from './texts.ts';
import { isAccountNumber } from './wish.ts';

type Act = SomeActs['acts'][number];

/** Which part of the record the address asks for: what was done to an account, or what it did. */
interface Part {
  readonly how: 'to' | 'by';
  readonly id: string;
}

function partOf(words: string): Part | undefined {
  const how = words.slice(0, 2);
  const id = words.slice(3);
  return (how === 'to' || how === 'by') && words[2] === '-' && isAccountNumber(id)
    ? { how, id }
    : undefined;
}

/** Shows our team who did what, and why. A second person sees here what the first one did. */
export function Acts({
  paths,
  home,
  missing,
  ...about
}: {
  readonly paths: Readonly<Record<'profile' | 'acts' | 'team', string>>;
  readonly home: string;
  readonly language: Locale;
  readonly texts: TeamTexts['record'];
  readonly words: RecordWords;
  readonly missing: ComponentProps<typeof OnlyTeam>['texts'];
}) {
  const behindHash = useBehindHash();
  const part = partOf(behindHash);
  const { texts } = about;
  return (
    <OnlyTeam profile={paths.profile} home={home} texts={missing}>
      {(_viewer, onStale) => (
        <>
          {part && (
            <Alert>
              {filled(part.how === 'to' ? texts.onlyTo : texts.onlyBy, { id: part.id })}{' '}
              <a href="#">{texts.all}</a>
            </Alert>
          )}
          <Pages
            key={behindHash}
            path={part ? `${paths.acts}?${part.how}=${part.id}` : `${paths.acts}?`}
            team={paths.team}
            again={missing.again}
            onStale={onStale}
            {...about}
          />
        </>
      )}
    </OnlyTeam>
  );
}

function Pages({
  path,
  team,
  again,
  language,
  texts,
  words,
  onStale,
}: {
  readonly path: string;
  readonly team: string;
  readonly again: string;
  readonly language: Locale;
  readonly texts: TeamTexts['record'];
  readonly words: RecordWords;
  readonly onStale: () => void;
}) {
  const [acts, setActs] = useState<readonly Act[]>([]);
  /** From where the record goes on: undefined at its beginning, null at its end. */
  const [next, setNext] = useState<string | null>();
  const [state, setState] = useState<'loading' | 'resting' | 'failed'>('loading');
  /** Counted, so that one can ask for the same part again. */
  const [asked, setAsked] = useState({ time: 1, after: undefined as string | undefined });

  useEffect(() => {
    let isGone = false;
    const { after } = asked;
    void ask('GET', after === undefined ? path : `${path}&after=${after}`).then((answer) => {
      if (isGone) return;
      if (answer.outcome === 'done') {
        const more = answer.body as SomeActs;
        setActs((all) => [...all, ...more.acts]);
        setNext(more.next);
        setState('resting');
      } else {
        setState('failed');
        if (answer.outcome === 'notYou') onStale();
      }
    });
    return () => {
      isGone = true;
    };
  }, [path, asked, onStale]);

  /** An older page may not know the newest of them. */
  const actions: Readonly<Record<string, string>> = words.actions;
  const goOn = () => {
    setState('loading');
    setAsked(({ time }) => ({ time: time + 1, after: next ?? undefined }));
  };
  const moment = new Intl.DateTimeFormat(language, {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'Europe/Sofia',
  });
  return (
    <>
      {state === 'resting' && acts.length === 0 && <p>{texts.none}</p>}
      {acts.length > 0 && (
        <ul className={css['devices']}>
          {acts.map((act) => (
            <li key={act.id}>
              <div>
                <b>{asTitle(actions[act.action] ?? act.action)}</b>
                <span>{moment.format(new Date(act.at))}</span>
                <Line name={texts.by}>
                  {act.by ? (
                    <a href={`#by-${act.by.id}`}>{act.by.name ?? act.by.id}</a>
                  ) : (
                    texts.site
                  )}
                </Line>
                {act.to !== null && (
                  <Line name={texts.to}>
                    <a href={`${team}#${act.to}`}>{act.to}</a>{' '}
                    <a href={`#to-${act.to}`}>{texts.allTo}</a>
                  </Line>
                )}
                {act.purpose !== null && (
                  <Line name={texts.reason}>
                    {words.purposes[act.purpose]}. {act.reason}
                  </Line>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {state === 'loading' && <Loading label={texts.loading} />}
      {state === 'failed' && (
        <>
          <Alert tone="error">{texts.notLoaded}</Alert>
          <TextButton onClick={goOn}>{again}</TextButton>
        </>
      )}
      {state === 'resting' && typeof next === 'string' && (
        <TextButton onClick={goOn}>{texts.more}</TextButton>
      )}
    </>
  );
}

const asTitle = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);

const Line = ({ name, children }: { readonly name: string; readonly children: ReactNode }) => (
  <span>
    {name} {children}
  </span>
);
