'use client';

import type { ListedRequests, OpenedRequest } from '@rodnapamet/contracts';
import { requestNumber } from '@rodnapamet/domain';
import { Alert, Notice, TextButton } from '@rodnapamet/ui';
import { useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import css from '../accounts/Devices.module.css';
import { useBehindHash } from '../forms/hooks.ts';
import { Open } from './Open.tsx';
import { OnlyTeam } from './OnlyTeam.tsx';
import { Rest, usePages } from './Pages.tsx';
import { Request, stateOf, type AboutRequest } from './Request.tsx';
import { filled } from './texts.ts';
import { isAccountNumber } from './wish.ts';

type Listed = ListedRequests['requests'][number];

interface About extends AboutRequest {
  readonly paths: AboutRequest['paths'] & Readonly<Record<'list' | 'open', string>>;
}

/** The requests about personal data, for whoever of our team answers them. */
export function Requests({
  profile,
  home,
  missing,
  ...about
}: Omit<About, 'onStale'> & {
  /** Where one asks who is signed in. */
  readonly profile: string;
  readonly home: string;
  readonly missing: ComponentProps<typeof OnlyTeam>['texts'];
}) {
  return (
    <OnlyTeam profile={profile} home={home} texts={missing}>
      {({ isAdmin }, onStale) =>
        isAdmin ? (
          <Desk {...about} again={missing.again} onStale={onStale} />
        ) : (
          <Alert>{about.texts.notAdmin}</Alert>
        )
      }
    </OnlyTeam>
  );
}

function Desk({ again, ...about }: About & { readonly again: string }) {
  const named = useBehindHash();
  const [isAnswered, setIsAnswered] = useState(false);
  const [opened, setOpened] = useState<OpenedRequest>();
  const [said, setSaid] = useState<string>();
  const place = useRef<HTMLDivElement>(null);
  const { paths, texts, onStale } = about;

  const show = (request: OpenedRequest | undefined, words?: string) => {
    flushSync(() => {
      setOpened(request);
    });
    // The button that asked for this goes away, and the focus would go with it.
    place.current?.focus();
    setSaid(words);
  };
  const open = {
    path: paths.open,
    texts,
    onOpened: (request: unknown) => {
      show(request as OpenedRequest);
    },
    onStale,
  };

  return (
    <div ref={place} tabIndex={-1}>
      {opened ? (
        <Request
          key={opened.id}
          request={opened}
          onChange={show}
          onCopied={setOpened}
          open={(id, number) => (
            <Open {...open} id={id}>
              {filled(texts.openOne, { number })}
            </Open>
          )}
          {...about}
        />
      ) : (
        <>
          {/* It comes with a link from the record. */}
          {isAccountNumber(named) && (
            <p>
              <Open {...open} id={named}>
                {filled(texts.openOne, { number: requestNumber(named) })}
              </Open>
            </p>
          )}
          <List
            key={String(isAnswered)}
            path={`${paths.list}?${isAnswered ? 'answered=yes' : ''}`}
            none={isAnswered ? texts.noneAnswered : texts.none}
            again={again}
            open={(request) => (
              <Open
                {...open}
                id={request.id}
                name={filled(texts.openOne, { number: request.number })}
              >
                {texts.open}
              </Open>
            )}
            {...about}
          />
          <p>
            <TextButton
              onClick={() => {
                setIsAnswered(!isAnswered);
              }}
            >
              {isAnswered ? texts.showWaiting : texts.showAnswered}
            </TextButton>
          </p>
        </>
      )}
      <Notice>{said}</Notice>
    </div>
  );
}

function List({
  path,
  none,
  again,
  open,
  language,
  texts,
  onStale,
}: Pick<About, 'language' | 'texts' | 'onStale'> & {
  readonly path: string;
  /** What to say of an empty list. */
  readonly none: string;
  readonly again: string;
  readonly open: (request: Listed) => ReactNode;
}) {
  const pages = usePages<ListedRequests>(path, onStale);
  const requests = pages.parts.flatMap((part) => part.requests);
  return (
    <>
      {pages.state === 'resting' && requests.length === 0 && <p>{none}</p>}
      {requests.length > 0 && (
        <ul className={css['devices']}>
          {requests.map((request) => (
            <li key={request.id}>
              <div>
                <b>{request.number}</b>
                <span>
                  {texts.wishes[request.wish]}, {texts.subjects[request.subject]}
                </span>
                <span>{stateOf(request, texts.states, language)}</span>
              </div>
              {open(request)}
            </li>
          ))}
        </ul>
      )}
      <Rest of={pages} texts={texts} again={again} />
    </>
  );
}
