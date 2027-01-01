'use client';

import type { ReviewQueue } from '@rodnapamet/contracts';
import { Notice } from '@rodnapamet/ui';
import { useRef, useState, type ComponentProps } from 'react';
import { flushSync } from 'react-dom';
import { withDay, withMoment } from '../accounts/day.ts';
import css from '../accounts/Devices.module.css';
import { filled } from '../forms/filled.ts';
import type { Locale } from '../i18n/locales.ts';
import { OnlyTeam } from '../team/OnlyTeam.tsx';
import { Open } from '../team/Open.tsx';
import { Rest, usePages } from '../team/Pages.tsx';
import { ReviewLater } from './later.tsx';
import { sayPlace } from './say.ts';
import type { ReviewPaths, ReviewTexts } from './texts.ts';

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
  const [opened, setOpened] = useState<string>();
  const [said, setSaid] = useState<string>();
  const place = useRef<HTMLDivElement>(null);

  const show = (id: string | undefined, words?: string) => {
    flushSync(() => {
      setOpened(id);
    });
    // The button that asked for this goes away, and the focus would go with it.
    place.current?.focus();
    setSaid(words);
  };
  return (
    <div ref={place} tabIndex={-1}>
      {opened === undefined ? (
        <List onOpened={show} {...about} />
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
  paths,
  language,
  texts,
  missing,
  onStale,
  onOpened,
}: About & { readonly onStale: () => void; readonly onOpened: (id: string) => void }) {
  const pages = usePages<ReviewQueue>(`${paths.list}?`, onStale);
  const items = pages.parts.flatMap((part) => part.items);
  return (
    <>
      {pages.state === 'resting' && items.length === 0 && <p>{texts.none}</p>}
      <ul className={css['devices']}>
        {items.map(({ id, kind, title, sentAt, places, reasons, notBefore, taken }) => {
          const name = title ?? texts.untitled;
          return (
            <li key={id}>
              <div>
                <b>{name}</b>
                <span>{[texts.kinds[kind], ...places.map(sayPlace)].join(', ')}</span>
                <span>{withDay(texts.since, sentAt, language)}</span>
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
