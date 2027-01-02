'use client';

import type { ReviewQueue } from '@rodnapamet/contracts';
import { Fold, Notice, TextButton } from '@rodnapamet/ui';
import { useRef, useState, type ComponentProps } from 'react';
import { flushSync } from 'react-dom';
import { withDay, withMoment } from '../accounts/day.ts';
import css from '../accounts/Devices.module.css';
import { filled } from '../forms/filled.ts';
import type { Locale } from '../i18n/locales.ts';
import { OnlyTeam } from '../team/OnlyTeam.tsx';
import { Open } from '../team/Open.tsx';
import { Rest, usePages } from '../team/Pages.tsx';
import { ReviewLater, SealLater, TakeDownLater } from './later.tsx';
import { sayPlace } from './say.ts';
import type { ReviewPaths, ReviewTexts } from './texts.ts';

/** What has never been published, or what nobody can see any more. */
type Which = 'new' | 'hidden';

interface About {
  readonly home: string;
  readonly paths: ReviewPaths;
  readonly language: Locale;
  readonly texts: ReviewTexts;
  /** What to say while it is not known who asks, or if they are not one of us. */
  readonly missing: ComponentProps<typeof OnlyTeam>['texts'];
}

/** What waits for one of us before everybody can see it, and the one thing that somebody has opened. */
export function Reviews({ profile, ...about }: About & { readonly profile: string }) {
  return (
    <OnlyTeam profile={profile} home={about.home} texts={about.missing}>
      {(_, onStale) => <Desk onStale={onStale} {...about} />}
    </OnlyTeam>
  );
}

function Desk(about: About & { readonly onStale: () => void }) {
  const [which, setWhich] = useState<Which>('new');
  const [opened, setOpened] = useState<string>();
  const [takingDown, setTakingDown] = useState(false);
  const [sealing, setSealing] = useState(false);
  /** A new list whenever something has happened, because it may hold something else now. */
  const [visit, setVisit] = useState(0);
  const [said, setSaid] = useState<string>();
  const place = useRef<HTMLDivElement>(null);

  const show = (id: string | undefined, words?: string) => {
    flushSync(() => {
      setOpened(id);
      setVisit((last) => last + 1);
    });
    // The button that asked for this goes away, and the focus would go with it.
    place.current?.focus();
    setSaid(words);
  };
  const { waiting } = about.texts;
  const other = which === 'new' ? 'hidden' : 'new';
  return (
    <div ref={place} tabIndex={-1}>
      {opened === undefined ? (
        <>
          <h2>{waiting[which].title}</h2>
          <p>
            <TextButton
              onClick={() => {
                setWhich(other);
              }}
            >
              {waiting[other].show}
            </TextButton>
          </p>
          <List key={`${which} ${String(visit)}`} which={which} onOpened={show} {...about} />
          <Fold
            key={visit}
            title={waiting.elsewhere}
            onOpen={() => {
              setTakingDown(true);
            }}
          >
            {takingDown && (
              <TakeDownLater
                path={about.paths.takedown}
                language={about.language}
                texts={about.texts}
                onDone={(words) => {
                  show(undefined, words);
                }}
                onStale={about.onStale}
              />
            )}
          </Fold>
          <Fold
            key={`seal ${String(visit)}`}
            title={waiting.seal}
            onOpen={() => {
              setSealing(true);
            }}
          >
            {sealing && (
              <SealLater
                path={about.paths.seal}
                language={about.language}
                texts={about.texts}
                onDone={(words) => {
                  show(undefined, words);
                }}
                onStale={about.onStale}
              />
            )}
          </Fold>
        </>
      ) : (
        <ReviewLater
          id={opened}
          onSaid={setSaid}
          onClose={(words) => {
            show(undefined, words);
          }}
          {...about}
        />
      )}
      <Notice>{said}</Notice>
    </div>
  );
}

function List({
  which,
  paths,
  language,
  texts,
  missing,
  onStale,
  onOpened,
}: About & {
  readonly which: Which;
  readonly onStale: () => void;
  readonly onOpened: (id: string) => void;
}) {
  const pages = usePages<ReviewQueue>(
    `${paths.list}?${which === 'hidden' ? 'which=hidden' : ''}`,
    onStale,
  );
  const items = pages.parts.flatMap((part) => part.items);
  return (
    <>
      {which === 'hidden' && <p>{texts.waiting.about}</p>}
      {pages.state === 'resting' && items.length === 0 && (
        <p>{which === 'hidden' ? texts.waiting.none : texts.none}</p>
      )}
      <ul className={css['devices']}>
        {items.map(({ id, kind, title, sentAt, hiddenAt, places, reasons, notBefore, taken }) => {
          const name = title ?? texts.untitled;
          return (
            <li key={id}>
              <div>
                <b>{name}</b>
                <span>{[texts.kinds[kind], ...places.map(sayPlace)].join(', ')}</span>
                <span>
                  {hiddenAt === null
                    ? withDay(texts.since, sentAt, language)
                    : withDay(texts.waiting.since, hiddenAt, language)}
                </span>
                {reasons.map((reason) => (
                  <span key={reason}>{texts.reasons[reason]}</span>
                ))}
                {notBefore !== null && (
                  <span>{withMoment(texts.notBefore, notBefore, language)}</span>
                )}
                {taken && (
                  <span>
                    {withMoment(taken.isYours ? texts.yours : texts.heldBy, taken.until, language)}
                  </span>
                )}
              </div>
              {(taken === null || taken.isYours) && (
                <Open
                  path={paths.taking}
                  id={id}
                  name={filled(taken ? texts.goOnWith : texts.openOne, { name })}
                  texts={texts}
                  onStale={onStale}
                  onOpened={() => {
                    onOpened(id);
                  }}
                >
                  {taken ? texts.goOn : texts.open}
                </Open>
              )}
            </li>
          );
        })}
      </ul>
      <Rest of={pages} texts={texts} again={missing.again} />
    </>
  );
}
