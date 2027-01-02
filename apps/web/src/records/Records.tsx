'use client';

import type { OwnItemsInSum } from '@rodnapamet/contracts';
import { Facts, Parchment, RibbonLink, Stripe } from '@rodnapamet/ui';
import type { ReactNode } from 'react';
import { NotThere, useOwn, type MissingText } from '../accounts/own.tsx';
import { ItemList, type Item, type ItemListTexts } from '../contribute/ItemList.tsx';
import { filled } from '../forms/filled.ts';
import type { Locale } from '../i18n/routing.ts';
import { ToAnswer } from '../recognised/deciding/ToAnswer.tsx';
import { Give, type GiveTexts } from '../sharing/Give.tsx';
import { OwnTexts } from './corrections/OwnTexts.tsx';
import { Later } from './Later.tsx';

export interface RecordsTexts extends Readonly<
  Record<'new' | 'counting' | 'opened' | 'corrections' | 'recognised', string>
> {
  readonly sums: Readonly<Record<keyof OwnItemsInSum, string>>;
  readonly drafts: Readonly<Record<'title' | 'none', string>>;
  readonly sent: Readonly<Record<'title' | 'none', string>>;
  readonly give: GiveTexts;
}

/** An item that everybody can see needs no link of its own, and one without a title is nothing to show yet. */
const canBeGiven = ({ title, state }: Item): boolean =>
  title !== null && state !== 'published' && state !== 'hidden';

/** Everything that a member has brought: how much it is, what is not ready yet, and what has become of the rest. */
export function Records({
  paths,
  pages,
  texts,
  items,
  missing,
  language,
  children,
}: {
  /** From the contracts, with "{id}" in them. */
  readonly paths: Readonly<
    Record<
      'sum' | 'list' | 'links' | 'withdraw' | 'corrections' | 'recognised' | 'answer' | 'views',
      string
    >
  >;
  readonly pages: Readonly<
    Record<'home' | 'bring' | 'tell' | 'interview' | 'shown' | 'shared' | 'correct', string>
  >;
  readonly texts: RecordsTexts;
  readonly items: Omit<ItemListTexts, 'none'>;
  readonly missing: Readonly<Record<MissingText, string>>;
  readonly language: Locale;
  /** What the page is for. */
  readonly children: ReactNode;
}) {
  const { own: sums, refresh } = useOwn<OwnItemsInSum>(paths.sum);
  if (typeof sums === 'string') {
    return (
      <Parchment>
        {children}
        <NotThere {...{ reason: sums, home: pages.home, onAgain: refresh, texts: missing }}>
          {null}
        </NotThere>
      </Parchment>
    );
  }
  const about = (item: Item) => (
    <>
      {item.views > 0 && <small>{filled(texts.opened, { count: item.views })}</small>}
      {canBeGiven(item) && (
        <Give
          {...{ paths, pages, texts: texts.give, missing, language }}
          item={item.id}
          title={item.title ?? ''}
        />
      )}
    </>
  );
  const listOf = (only: 'drafts' | 'sent') => (
    <>
      <Stripe tone="red">{texts[only].title}</Stripe>
      <Parchment>
        <ItemList
          path={`${paths.list}?only=${only}`}
          texts={{ ...items, none: texts[only].none }}
          again={missing.again}
          onStale={refresh}
          {...{ pages, language, about }}
        />
        {only === 'sent' && (
          <>
            <Later title={texts.recognised}>
              <ToAnswer
                paths={{ ...paths, items: pages.shown }}
                again={missing.again}
                onStale={refresh}
                language={language}
              />
            </Later>
            <Later title={texts.corrections}>
              <OwnTexts
                path={paths.corrections}
                page={pages.correct}
                again={missing.again}
                onStale={refresh}
                language={language}
              />
            </Later>
          </>
        )}
      </Parchment>
    </>
  );
  const shown = (['drafts', 'waiting', 'published', 'hidden', 'views'] as const).filter(
    // Only very few ever have something that is hidden.
    (name) => name !== 'hidden' || sums.hidden > 0,
  );
  return (
    <>
      <Parchment>
        {children}
        <Facts
          facts={shown.map((name) => ({ name: texts.sums[name], value: String(sums[name]) }))}
        />
        <p>{texts.counting}</p>
        <RibbonLink href={pages.bring}>{texts.new}</RibbonLink>
      </Parchment>
      {listOf('drafts')}
      {listOf('sent')}
    </>
  );
}
