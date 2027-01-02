'use client';

import type { NotificationWishes } from '@rodnapamet/contracts';
import type { ReactNode } from 'react';
import { NotThere, useOwn, type MissingText } from '../accounts/own.tsx';
import type { Locale } from '../i18n/routing.ts';
import { NewsList, type NewsTexts } from './News.tsx';
import type { NewsPages } from './where.ts';
import { Wishes, type WishesTexts } from './Wishes.tsx';

/** The news of a member, and what they want to hear of outside the site. */
export function OwnNotifications({
  paths,
  pages,
  language,
  texts,
  children,
}: {
  readonly paths: Readonly<Record<'news' | 'seen' | 'wishes', string>>;
  readonly pages: NewsPages & { readonly home: string };
  readonly language: Locale;
  readonly texts: Readonly<Record<MissingText, string>> & {
    readonly news: NewsTexts;
    readonly wishes: WishesTexts;
  };
  /** Stands above it, and only if somebody may be signed in. */
  readonly children: ReactNode;
}) {
  const { own, setOwn, refresh } = useOwn<NotificationWishes>(paths.wishes);
  if (typeof own === 'string') {
    return (
      <NotThere reason={own} home={pages.home} onAgain={refresh} texts={texts}>
        {children}
      </NotThere>
    );
  }
  const onStale = () => {
    setOwn('notYou');
  };
  return (
    <>
      {children}
      <NewsList {...{ paths, pages, language, onStale }} texts={texts.news} again={texts.again} />
      <Wishes path={paths.wishes} texts={texts.wishes} {...{ own, language, onStale }} />
    </>
  );
}
