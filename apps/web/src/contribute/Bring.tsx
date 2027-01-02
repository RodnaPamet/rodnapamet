'use client';

import type { OpenedPlacePage, OwnProfile, PlaceOfPage } from '@rodnapamet/contracts';
import { useEffect, useState, type ReactNode } from 'react';
import { NotThere, useOwn, type MissingText } from '../accounts/own.tsx';
import { isPlaceNumber } from '../corrections/words.ts';
import { ask } from '../forms/ask.ts';
import { filled } from '../forms/filled.ts';
import { useBehindHash } from '../forms/hooks.ts';
import type { Locale } from '../i18n/routing.ts';
import type { Paths } from './bring.ts';
import { Choose, type ChooseTexts } from './Choose.tsx';
import { Items, type ItemsTexts } from './Items.tsx';
import { TakenDown } from './taken-down/TakenDown.tsx';

/**
 * All of the page that belongs to one member: the form for something new, and what they have brought so far. The
 * address may say behind its "#" for which place the new ones are.
 */
export function Bring({
  paths,
  pages,
  texts,
  guide,
  missing,
  language,
}: {
  /** Of the API. "place" names the settlement. */
  readonly paths: Paths & Readonly<Record<'profile' | 'list' | 'takedowns' | 'place', string>>;
  readonly pages: Readonly<Record<'home' | 'tell' | 'interview' | 'shown' | 'records', string>>;
  readonly texts: {
    readonly choose: ChooseTexts;
    readonly items: ItemsTexts;
    readonly toPlace: string;
  };
  /** Leads whoever has not recorded anybody yet to how one does it. */
  readonly guide: ReactNode;
  readonly missing: Readonly<Record<MissingText, string>>;
  readonly language: Locale;
}) {
  const { own, refresh } = useOwn<OwnProfile>(paths.profile);
  /** A new list after each visit to the storage, because everything in it may have moved. */
  const [visit, setVisit] = useState(0);
  const place = usePlace(paths.place, useBehindHash());
  if (typeof own === 'string') {
    return (
      <NotThere reason={own} home={pages.home} onAgain={refresh} texts={missing}>
        {null}
      </NotThere>
    );
  }
  return (
    <>
      {place && <p>{filled(texts.toPlace, { name: place.name })}</p>}
      <Choose
        paths={paths}
        settlement={place?.id}
        texts={texts.choose}
        guide={guide}
        onBrought={() => {
          setVisit((last) => last + 1);
        }}
      />
      <TakenDown path={paths.takedowns} home={pages.home} missing={missing} language={language} />
      <Items
        key={visit}
        path={paths.list}
        pages={pages}
        texts={texts.items}
        again={missing.again}
        language={language}
        onStale={refresh}
      />
    </>
  );
}

/** The settlement with this number. Without an answer the member names the place later, as all others do. */
function usePlace(path: string, id: string): PlaceOfPage | undefined {
  const [place, setPlace] = useState<PlaceOfPage>();
  useEffect(() => {
    if (!isPlaceNumber(id)) return;
    let isGone = false;
    void ask('GET', filled(path, { settlement: id })).then((answer) => {
      if (isGone || answer.outcome !== 'done') return;
      setPlace((answer.body as OpenedPlacePage).place);
    });
    return () => {
      isGone = true;
    };
  }, [path, id]);
  return place?.id === id ? place : undefined;
}
