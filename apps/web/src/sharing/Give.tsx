'use client';

import type { LinksPage } from '@rodnapamet/contracts';
import { Fold, Notice, RibbonButton } from '@rodnapamet/ui';
import { useState } from 'react';
import { withDay } from '../accounts/day.ts';
import { NotThere, useOwn, type MissingText } from '../accounts/own.tsx';
import { filled } from '../forms/filled.ts';
import type { Locale } from '../i18n/routing.ts';
import { useShare } from '../item/use-share.ts';
import { Open } from '../team/Open.tsx';

export type GiveTexts = Readonly<
  Record<
    | 'title'
    | 'how'
    | 'make'
    | 'making'
    | 'ready'
    | 'send'
    | 'copied'
    | 'address'
    | 'made'
    | 'waits'
    | 'by'
    | 'bySomebody'
    | 'withdraw'
    | 'withdrawing'
    | 'withdrawn'
    | 'failed'
    | 'taken'
    | 'tooMany',
    string
  >
>;

interface About {
  readonly item: string;
  readonly title: string;
  /** From the contracts, with "{id}" and "{link}" in them. */
  readonly paths: Readonly<Record<'links' | 'withdraw', string>>;
  readonly pages: Readonly<Record<'home' | 'shared', string>>;
  readonly texts: GiveTexts;
  readonly missing: Readonly<Record<MissingText, string>>;
  readonly language: Locale;
}

type Link = LinksPage['links'][number];

/** Where a contributor makes links by which others can look at an item that is not public yet. */
export function Give(about: About) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <Fold
      title={about.texts.title}
      onOpen={() => {
        setIsOpen(true);
      }}
    >
      <p>{about.texts.how}</p>
      {isOpen && <Links {...about} />}
    </Fold>
  );
}

function Links({ item, title, paths, pages, texts, missing, language }: About) {
  const path = paths.links.replace('{id}', item);
  const { own, refresh } = useOwn<LinksPage>(path);
  /** The one that was made just now. Only the answer to that had its secret. */
  const [made, setMade] = useState<{ readonly id: string; readonly token: string }>();
  const [said, setSaid] = useState<string>();
  const { failed, taken, tooMany } = texts;
  if (typeof own === 'string') {
    return (
      <NotThere {...{ reason: own, home: pages.home, onAgain: refresh, texts: missing }}>
        {null}
      </NotThere>
    );
  }
  return (
    <>
      {made && (
        <Made
          key={made.id}
          {...{ title, texts }}
          address={`${location.origin}${pages.shared}#${made.token}`}
        />
      )}
      <Open
        path={path}
        id={item}
        name={`${texts.make}: ${title}`}
        texts={{ opening: texts.making, failed, gone: failed, tooMany, taken }}
        onOpened={(answer) => {
          setSaid(undefined);
          setMade(answer as { readonly id: string; readonly token: string });
          refresh();
        }}
        onStale={refresh}
      >
        {texts.make}
      </Open>
      <Notice>{said}</Notice>
      <ul style={{ padding: 0 }}>
        {own.links.map((link) => (
          <li key={link.id}>
            {withDay(texts.made, link.madeAt, language)}
            <br />
            {sayOpened(link, texts, language)}
            <br />
            <Open
              method="DELETE"
              path={paths.withdraw.replace('{id}', item).replace('{link}', link.id)}
              id={link.id}
              texts={{ opening: texts.withdrawing, failed, gone: texts.withdrawn, tooMany }}
              onOpened={() => {
                setSaid(texts.withdrawn);
                setMade((last) => (last?.id === link.id ? undefined : last));
                refresh();
              }}
              onStale={refresh}
            >
              {texts.withdraw}
            </Open>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Who has opened a link and when, or until when somebody can. */
function sayOpened(
  { endsAt, openedAt, openedBy }: Link,
  { waits, by, bySomebody }: GiveTexts,
  language: Locale,
): string {
  if (openedAt === null) return withDay(waits, endsAt, language);
  // A name can hold anything, so it goes in last.
  const words = withDay(openedBy === null ? bySomebody : by, openedAt, language);
  return openedBy === null ? words : filled(words, { name: openedBy });
}

/** The address itself. Whoever loses it makes another. */
function Made({
  title,
  address,
  texts,
}: {
  readonly title: string;
  readonly address: string;
  readonly texts: GiveTexts;
}) {
  const { send: action, copied, address: shown } = texts;
  const { said, share } = useShare({ action, copied, address: shown });
  return (
    <>
      <p role="status">{texts.ready}</p>
      <p style={{ overflowWrap: 'anywhere' }}>{address}</p>
      <RibbonButton
        onClick={() => {
          void share(title, address);
        }}
      >
        {action}
      </RibbonButton>
      <Notice>{said}</Notice>
    </>
  );
}
