'use client';

import type { OwnStewardships } from '@rodnapamet/contracts';
import { Notice, RibbonLink } from '@rodnapamet/ui';
import { useState } from 'react';
import { NotThere, useOwn, type MissingText } from '../accounts/own.tsx';
import { isPlaceNumber } from '../corrections/words.ts';
import { Done } from '../forms/Done.tsx';
import { filled } from '../forms/filled.ts';
import { useBehindHash, useWorks } from '../forms/hooks.ts';
import type { Locale } from '../i18n/routing.ts';
import { Asked, type AskedTexts } from './Asked.tsx';
import { Wish, type WishTexts } from './Wish.tsx';
import { Yours, type PlacePages, type YoursTexts } from './Yours.tsx';

export interface StewardshipTexts {
  readonly choose: string;
  readonly toChoose: string;
  readonly notNow: string;
  readonly wish: WishTexts & { readonly done: string };
  readonly yours: YoursTexts;
  readonly asked: AskedTexts;
}

interface About {
  /** Of the API. "open" and "apply" name the settlement, "hide" and "leave" the stewardship. */
  readonly paths: Readonly<Record<'own' | 'open' | 'apply' | 'hide' | 'leave', string>>;
  /** Other pages: where one signs in, chooses a place, and answers corrections. */
  readonly pages: PlacePages & Readonly<Record<'home' | 'places' | 'corrections', string>>;
  readonly texts: StewardshipTexts;
  readonly missing: Readonly<Record<MissingText, string>>;
  readonly language: Locale;
}

/** Who looks after the archive of a place. The address may say behind its "#" which place. */
export function Stewardship(about: About) {
  const id = useBehindHash();
  const works = useWorks();
  if (!works) return null;
  return <OfMember place={isPlaceNumber(id) ? id : undefined} {...about} />;
}

function OfMember({
  place,
  paths,
  pages,
  texts,
  missing,
  language,
}: About & { readonly place: string | undefined }) {
  const { own, setOwn, refresh } = useOwn<OwnStewardships>(paths.own);
  const [said, setSaid] = useState({ words: '', times: 0 });
  const [sent, setSent] = useState<string>();
  if (typeof own === 'string') {
    return (
      <NotThere reason={own} home={pages.home} onAgain={refresh} texts={missing}>
        {null}
      </NotThere>
    );
  }
  const { mayApply, stewardships, applications } = own;
  const after = (words: string) => {
    setSaid(({ times }) => ({ words, times: times + 1 }));
    refresh();
  };
  const settled = [...stewardships, ...applications.filter(({ state }) => state === 'waiting')];
  const isSettled = sent === place || settled.some((one) => one.place.id === place);
  const wish = () => {
    if (!mayApply) return <Notice>{texts.notNow}</Notice>;
    if (place === undefined) {
      return (
        <Notice action={<RibbonLink href={pages.places}>{texts.toChoose}</RibbonLink>}>
          {texts.choose}
        </Notice>
      );
    }
    if (isSettled) return null;
    const settlement = { settlement: place };
    return (
      <Wish
        key={place}
        paths={{ open: filled(paths.open, settlement), apply: filled(paths.apply, settlement) }}
        home={pages.home}
        texts={texts.wish}
        missing={missing}
        onSent={() => {
          setSent(place);
          after(texts.wish.done);
        }}
        onStale={() => {
          setOwn('notYou');
        }}
      />
    );
  };
  return (
    <>
      {said.times > 0 && <Done key={said.times}>{said.words}</Done>}
      {wish()}
      <Yours
        {...{ stewardships, paths, pages, language }}
        texts={texts.yours}
        onDone={after}
        onStale={refresh}
      />
      <Asked {...{ applications, pages, language }} texts={texts.asked} />
    </>
  );
}
