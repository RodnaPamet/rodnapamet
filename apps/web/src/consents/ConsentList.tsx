'use client';

import type { StandingConsent } from '@rodnapamet/contracts';
import { Dialog, Notice, TextButton } from '@rodnapamet/ui';
import { useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import css from '../accounts/Devices.module.css';
import { Sure } from '../accounts/Sure.tsx';
import type { Locale } from '../i18n/routing.ts';

export type ConsentText =
  | StandingConsent['way']
  | 'none'
  | 'about'
  | 'takeBack'
  | 'sureTitle'
  | 'sureHow'
  | 'taken'
  | 'close'
  | 'failed';

/** What every list of consents needs, on whatever page it stands. */
export interface ListWords {
  readonly texts: Readonly<Record<ConsentText, string>>;
  /** Where the page of an item is, with "{id}" in it. */
  readonly itemPage: string;
}

/** Word for word what somebody has agreed to, and a way back from each of it. */
export function ConsentList({
  consents,
  language,
  requestFor,
  texts,
  itemPage,
  onTaken,
  onStale,
  children,
}: ListWords & {
  readonly consents: readonly StandingConsent[];
  readonly language: Locale;
  /** What takes this one back. */
  readonly requestFor: (
    id: string,
  ) => Pick<ComponentProps<typeof Sure>, 'method' | 'path' | 'content'>;
  readonly onTaken: (id: string) => void;
  /** This one can not be taken back any more, or not by this visitor. */
  readonly onStale: (id: string) => void;
  /** Stands above the list. */
  readonly children: ReactNode;
}) {
  /** The one that somebody is about to take back. */
  const [leaving, setLeaving] = useState<string>();
  const [news, setNews] = useState<string>();
  const place = useRef<HTMLDivElement>(null);

  const end = (words?: string) => {
    flushSync(() => {
      setLeaving(undefined);
    });
    // The button that opened the dialog goes away now, and the focus would go with it.
    place.current?.focus();
    setNews(words);
  };

  const day = new Intl.DateTimeFormat(language, { dateStyle: 'long' });
  return (
    <div ref={place} tabIndex={-1}>
      {children}
      {consents.length === 0 && <p>{texts.none}</p>}
      {consents.length > 0 && (
        <ul className={css['devices']}>
          {consents.map((consent) => {
            const { id, way, givenAt, item } = consent;
            return (
              <li key={id}>
                <div id={id}>
                  <div lang={consent.language}>{consent.text}</div>
                  <span>
                    {texts[way]}, {day.format(new Date(givenAt))}
                  </span>
                  {item && (
                    <span>
                      {texts.about} <a href={itemPage.replace('{id}', item.id)}>{item.title}</a>
                    </span>
                  )}
                </div>
                <TextButton
                  aria-describedby={id}
                  onClick={() => {
                    setNews(undefined);
                    setLeaving(id);
                  }}
                >
                  {texts.takeBack}
                </TextButton>
              </li>
            );
          })}
        </ul>
      )}
      {leaving && (
        <Dialog
          title={texts.sureTitle}
          closeLabel={texts.close}
          open
          onClose={() => {
            setLeaving(undefined);
          }}
        >
          <Sure
            {...requestFor(leaving)}
            how={texts.sureHow}
            button={texts.takeBack}
            failed={texts.failed}
            onDone={() => {
              end(texts.taken);
              onTaken(leaving);
            }}
            onStale={() => {
              end();
              onStale(leaving);
            }}
          />
        </Dialog>
      )}
      <Notice>{news}</Notice>
    </div>
  );
}
