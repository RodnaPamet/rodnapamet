'use client';

import type { Acts as SomeActs } from '@rodnapamet/contracts';
import { Alert } from '@rodnapamet/ui';
import type { ComponentProps, ReactNode } from 'react';
import css from '../accounts/Devices.module.css';
import { useBehindHash } from '../forms/hooks.ts';
import type { Locale } from '../i18n/routing.ts';
import { OnlyTeam } from './OnlyTeam.tsx';
import { Rest, usePages } from './Pages.tsx';
import { filled, type RecordWords, type TeamTexts } from './texts.ts';
import { isAccountNumber } from './wish.ts';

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
  readonly paths: Readonly<
    Record<'profile' | 'acts' | 'team' | 'requests' | 'village' | 'archive', string>
  >;
  readonly home: string;
  readonly language: Locale;
  readonly texts: TeamTexts['record'];
  readonly words: Pick<RecordWords, 'actions' | 'purposes'>;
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
          <List
            key={behindHash}
            path={part ? `${paths.acts}?${part.how}=${part.id}` : `${paths.acts}?`}
            paths={paths}
            again={missing.again}
            onStale={onStale}
            {...about}
          />
        </>
      )}
    </OnlyTeam>
  );
}

function List({
  path,
  paths,
  again,
  language,
  texts,
  words,
  onStale,
}: {
  readonly path: string;
  readonly paths: Readonly<Record<'team' | 'requests' | 'village' | 'archive', string>>;
  readonly again: string;
  readonly language: Locale;
  readonly texts: TeamTexts['record'];
  readonly words: Pick<RecordWords, 'actions' | 'purposes'>;
  readonly onStale: () => void;
}) {
  const pages = usePages<SomeActs>(path, onStale);
  const acts = pages.parts.flatMap((part) => part.acts);
  /** An older page may not know the newest of them. */
  const actions: Readonly<Record<string, string>> = words.actions;
  const moment = new Intl.DateTimeFormat(language, {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'Europe/Sofia',
  });
  return (
    <>
      {pages.state === 'resting' && acts.length === 0 && <p>{texts.none}</p>}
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
                    <a href={`${paths.team}#${act.to}`}>{act.to}</a>{' '}
                    <a href={`#to-${act.to}`}>{texts.allTo}</a>
                  </Line>
                )}
                {act.request !== null && (
                  <Line name={texts.subject}>
                    <a href={`${paths.requests}#${act.request.id}`}>{act.request.number}</a>
                  </Line>
                )}
                {act.settlement !== null && (
                  <Line name={texts.subject}>
                    <a href={`${paths.village}/${act.settlement.id}`}>{act.settlement.name}</a>
                  </Line>
                )}
                {act.item !== null && (
                  <Line name={texts.subject}>
                    <a href={`${paths.archive}/${act.item.id}`}>{act.item.title ?? act.item.id}</a>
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
      <Rest of={pages} texts={texts} again={again} />
    </>
  );
}

const asTitle = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);

const Line = ({ name, children }: { readonly name: string; readonly children: ReactNode }) => (
  <span>
    {name} {children}
  </span>
);
