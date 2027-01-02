'use client';

import type { SharedItemPage } from '@rodnapamet/contracts';
import { paragraphsOf, WRITTEN } from '@rodnapamet/domain';
import { Facts, Lead, RibbonLink } from '@rodnapamet/ui';
import type { ComponentProps, ReactNode } from 'react';
import { NotThere, useOwn, type MissingText } from '../accounts/own.tsx';
import type { Locale } from '../i18n/routing.ts';
import { knownOf, type KnownTexts } from '../item/known.ts';
import { ListeningLater, PicturesLater } from '../item/later.tsx';
import { soundOf } from '../item/sound.ts';
import { sayPlace } from '../reviews/say.ts';

type Private = Extract<SharedItemPage, { isPublic: false }>;
type Item = Private['item'];

export interface SeenTexts extends Readonly<
  Record<'only' | 'hint' | 'isPublic' | 'toPage', string>
> {
  readonly kinds: Readonly<Record<Item['kind'], string>>;
  readonly known: KnownTexts;
  /** What the regions are called, by the number that they have with us. */
  readonly regions: Readonly<Record<string, string>>;
  readonly reader: ComponentProps<typeof PicturesLater>['words'];
  readonly listen: ComponentProps<typeof ListeningLater>['words'] & { readonly part: string };
  readonly questions: readonly string[];
}

/** An item that is not public yet, for a member who has opened a link to it. */
export function Shown({
  link,
  paths,
  pages,
  texts,
  missing,
  report,
  language,
}: {
  readonly link: string;
  readonly paths: Readonly<Record<'look', string>>;
  readonly pages: Readonly<Record<'home' | 'shown', string>>;
  readonly texts: SeenTexts;
  readonly missing: Readonly<Record<MissingText, string>>;
  readonly report: ReactNode;
  readonly language: Locale;
}) {
  const address = paths.look.replace('{link}', link);
  const { own: seen, refresh } = useOwn<SharedItemPage>(address);
  if (typeof seen === 'string') {
    return (
      <NotThere {...{ reason: seen, home: pages.home, onAgain: refresh, texts: missing }}>
        {null}
      </NotThere>
    );
  }
  if (seen.isPublic) {
    return (
      <>
        <Lead>{texts.isPublic}</Lead>
        <RibbonLink href={`${pages.shown}/${seen.id}`}>{texts.toPage}</RibbonLink>
      </>
    );
  }
  const { item, places, homes } = seen;
  const facts = knownOf(
    {
      item,
      where: places.map(sayPlace),
      homeOf({ settlement, region = '' }) {
        const home = homes.find(({ id }) => id === settlement);
        return home ? sayPlace(home) : texts.regions[region];
      },
    },
    texts.known,
    language,
  );
  return (
    <>
      <p>{texts.only}</p>
      <h2>{item.title}</h2>
      <Lead>{texts.kinds[item.kind]}</Lead>
      <ToSee {...{ item, address, texts }} />
      {item.description !== null &&
        paragraphsOf(item.description).map((part, place) => <Lead key={place}>{part}</Lead>)}
      <Facts facts={facts} />
      <p>{report}</p>
    </>
  );
}

/** Its pictures or its sound. What is written or said in it can be read once it is public. */
function ToSee({
  item,
  address,
  texts,
}: {
  readonly item: Item;
  readonly address: string;
  readonly texts: SeenTexts;
}) {
  const { title } = item;
  if (item.kind === 'audio') {
    const { listen, questions } = texts;
    const sound = soundOf(item, address, { part: listen.part, questions });
    return (
      sound && <ListeningLater {...{ title, ...sound }} isMuted={item.isMuted} words={listen} />
    );
  }
  return (
    <>
      <PicturesLater
        {...{ address, title, pictures: item.pictures, words: texts.reader }}
        isBook={WRITTEN.includes(item.kind)}
        language={item.language ?? undefined}
      />
      <p>{texts.hint}</p>
    </>
  );
}
