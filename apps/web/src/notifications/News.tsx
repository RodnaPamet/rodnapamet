'use client';

import type { NotificationsPage } from '@rodnapamet/contracts';
import { useEffect } from 'react';
import css from '../accounts/Devices.module.css';
import { withDay } from '../accounts/day.ts';
import { ask } from '../forms/ask.ts';
import type { Locale } from '../i18n/routing.ts';
import { Rest, usePages } from '../team/Pages.tsx';
import { whereItLeads, type NewsPages } from './where.ts';

type News = NotificationsPage['notifications'][number];

export type NewsTexts = Readonly<
  Record<
    'title' | 'none' | 'untitled' | 'gone' | 'near' | 'isNew' | 'more' | 'loading' | 'notLoaded',
    string
  >
> & {
  /** What happened, by the kind of the notification. */
  readonly kinds: Readonly<Record<string, string>>;
};

/** What has happened to what the member brought or suggested. Whoever looks at it has seen it. */
export function NewsList({
  paths,
  pages,
  texts,
  again,
  language,
  onStale,
}: {
  readonly paths: Readonly<Record<'news' | 'seen', string>>;
  readonly pages: NewsPages;
  readonly texts: NewsTexts;
  readonly again: string;
  readonly language: Locale;
  readonly onStale: () => void;
}) {
  const list = usePages<NotificationsPage>(`${paths.news}?`, onStale);
  const news = list.parts.flatMap((part) => part.notifications);
  const newest = news[0]?.isNew ? news[0].id : undefined;
  useEffect(() => {
    // If this does not arrive, they stay new: no harm is done.
    if (newest !== undefined) void ask('PUT', paths.seen, { last: newest });
  }, [newest, paths.seen]);

  return (
    <>
      <h2>{texts.title}</h2>
      {list.state === 'resting' && news.length === 0 && <p>{texts.none}</p>}
      <ul className={css['devices']}>
        {news.map((one) => (
          <li key={one.id}>
            <div>
              <b>{texts.kinds[one.kind]}</b>
              <About news={one} pages={pages} texts={texts} />
              <small>{withDay(one.isNew ? texts.isNew : '{day}', one.at, language)}</small>
            </div>
          </li>
        ))}
      </ul>
      <Rest of={list} texts={texts} again={again} />
    </>
  );
}

function About({
  news,
  pages,
  texts,
}: {
  readonly news: News;
  readonly pages: NewsPages;
  readonly texts: NewsTexts;
}) {
  const address = whereItLeads(news, pages);
  if (address === undefined) return <span>{texts.gone}</span>;
  return (
    <span>
      <a href={address}>{nameOf(news, texts)}</a>
    </span>
  );
}

function nameOf({ kind, item, settlement }: News, texts: NewsTexts): string {
  if (item) return item.title ?? texts.untitled;
  const name = settlement?.name ?? '';
  // The place itself is not there: all we have is the one that it lies near to.
  return kind === 'place_declined' ? texts.near.replace('{name}', name) : name;
}
