'use client';

import type { OwnProfile } from '@rodnapamet/contracts';
import { useState } from 'react';
import { NotThere, useOwn, type MissingText } from '../accounts/own.tsx';
import type { Locale } from '../i18n/routing.ts';
import type { Paths } from './bring.ts';
import { Choose, type ChooseTexts } from './Choose.tsx';
import { Items, type ItemsTexts } from './Items.tsx';

/** All of the page that belongs to one member: the form for new photographs, and what they have brought so far. */
export function Bring({
  paths,
  pages,
  texts,
  missing,
  language,
}: {
  readonly paths: Paths & { readonly profile: string; readonly list: string };
  readonly pages: Readonly<Record<'home' | 'tell', string>>;
  readonly texts: { readonly choose: ChooseTexts; readonly items: ItemsTexts };
  readonly missing: Readonly<Record<MissingText, string>>;
  readonly language: Locale;
}) {
  const { own, refresh } = useOwn<OwnProfile>(paths.profile);
  /** A new list after each visit to the storage, because everything in it may have moved. */
  const [visit, setVisit] = useState(0);
  if (typeof own === 'string') {
    return (
      <NotThere reason={own} home={pages.home} onAgain={refresh} texts={missing}>
        {null}
      </NotThere>
    );
  }
  return (
    <>
      <Choose
        paths={paths}
        texts={texts.choose}
        onBrought={() => {
          setVisit((last) => last + 1);
        }}
      />
      <Items
        key={visit}
        path={paths.list}
        page={pages.tell}
        texts={texts.items}
        again={missing.again}
        language={language}
        onStale={refresh}
      />
    </>
  );
}
