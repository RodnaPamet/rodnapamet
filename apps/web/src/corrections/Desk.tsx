'use client';

import type { OpenedPlacePage, OwnProfile } from '@rodnapamet/contracts';
import { STAFF } from '@rodnapamet/domain';
import { Alert } from '@rodnapamet/ui';
import { useState } from 'react';
import { NotThere, useOwn, type MissingText } from '../accounts/own.tsx';
import { Done } from '../forms/Done.tsx';
import { filled } from '../forms/filled.ts';
import { useBehindHash, useWorks } from '../forms/hooks.ts';
import type { Locale } from '../i18n/routing.ts';
import { WaitingTexts, type WaitingTextsTexts } from '../texts/WaitingTexts.tsx';
import type { ChangesTexts } from './Changes.tsx';
import { Versions, type VersionsTexts } from './Versions.tsx';
import { Waiting, type WaitingTexts as Texts } from './Waiting.tsx';
import { isPlaceNumber, type NameWords } from './words.ts';

export interface DeskTexts {
  readonly notYours: string;
  readonly place: string;
  readonly all: string;
  readonly waiting: Texts & { readonly ofPlaces: string };
  readonly ofTexts: WaitingTextsTexts;
  readonly versions: VersionsTexts;
  readonly changes: ChangesTexts;
}

interface About {
  /** Of the API. Those about one place name it, and "decide" names the correction. */
  readonly paths: Readonly<
    Record<
      | 'profile'
      | 'open'
      | 'list'
      | 'decide'
      | 'versions'
      | 'restore'
      | 'listTexts'
      | 'decideText'
      | 'picture'
      | 'sound',
      string
    >
  >;
  /** Other pages, and this one without a place. */
  readonly pages: Readonly<Record<'home' | 'here' | 'team' | 'town' | 'village' | 'text', string>>;
  readonly texts: DeskTexts;
  readonly words: NameWords;
  readonly missing: Readonly<Record<MissingText, string>>;
  readonly language: Locale;
}

/**
 * Where stewards and our team decide what goes on the pages of places and into the texts of books. Behind its "#" the address can
 * say of which place. The server asks for the right again with every request.
 */
export function Desk(about: About) {
  const id = useBehindHash();
  const works = useWorks();
  if (!works) return null;
  return isPlaceNumber(id) ? <OfPlace key={id} id={id} {...about} /> : <OfAll {...about} />;
}

function OfAll({ paths, pages, texts, words, missing, language }: About) {
  const { own, setOwn, refresh } = useOwn<OwnProfile>(paths.profile);
  if (typeof own === 'string') {
    return (
      <NotThere reason={own} home={pages.home} onAgain={refresh} texts={missing}>
        {null}
      </NotThere>
    );
  }
  if (!own.roles.some((role) => role === 'steward' || STAFF.includes(role))) {
    return <Alert>{texts.notYours}</Alert>;
  }
  const onStale = () => {
    setOwn('notYou');
  };
  const about = { language, again: missing.again, onStale };
  return (
    <>
      <Waiting
        path={`${paths.list}?`}
        ofOnePlace={false}
        decide={paths.decide}
        team={pages.team}
        texts={{ ...texts.waiting, title: texts.waiting.ofPlaces }}
        changes={texts.changes}
        words={words}
        {...about}
      />
      <WaitingTexts
        path={paths.listTexts}
        paths={{ decide: paths.decideText, picture: paths.picture, sound: paths.sound }}
        pages={pages}
        texts={texts.ofTexts}
        {...about}
      />
    </>
  );
}

function OfPlace({
  id,
  paths,
  pages,
  texts,
  words,
  missing,
  language,
}: About & { readonly id: string }) {
  const ofPlace = { settlement: id };
  const { own: page, setOwn, refresh } = useOwn<OpenedPlacePage>(filled(paths.open, ofPlace));
  /** Which version was brought back last, and how often that has happened here. */
  const [restored, setRestored] = useState({ number: 0, time: 0 });
  if (typeof page === 'string') {
    return (
      <NotThere reason={page} home={pages.home} onAgain={refresh} texts={missing}>
        {null}
      </NotThere>
    );
  }
  if (!page.canDecide) return <Alert>{texts.notYours}</Alert>;
  const { name, kind, municipality } = page.place;
  const about = { words, language, again: missing.again, changes: texts.changes };
  const onStale = () => {
    setOwn('notYou');
  };
  return (
    <>
      <p>
        <a href={`${kind === 'town' ? pages.town : pages.village}/${id}`}>
          {filled(texts.place, { name })}
        </a>
        {municipality !== null && ` (${municipality})`}
      </p>
      <p>
        <a href={pages.here}>{texts.all}</a>
      </p>
      <Waiting
        // What fits the page is different afterwards.
        key={`waiting-${restored.time}`}
        path={`${paths.list}?settlement=${id}`}
        ofOnePlace
        decide={paths.decide}
        team={pages.team}
        texts={texts.waiting}
        onAccepted={refresh}
        onStale={onStale}
        {...about}
      />
      {restored.time > 0 && (
        <Done key={restored.time}>
          {filled(texts.versions.restore.done, { number: restored.number })}
        </Done>
      )}
      <Versions
        key={`versions-${page.version}`}
        page={page}
        path={filled(paths.versions, ofPlace)}
        restore={filled(paths.restore, ofPlace)}
        texts={texts.versions}
        onRestored={(number) => {
          setRestored(({ time }) => ({ number, time: time + 1 }));
          refresh();
        }}
        onStale={onStale}
        {...about}
      />
    </>
  );
}
