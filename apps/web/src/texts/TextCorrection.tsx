'use client';

import type { OpenedText, TextAnswer } from '@rodnapamet/contracts';
import { Alert, Notice, RibbonLink, type PlayerWords } from '@rodnapamet/ui';
import { useState } from 'react';
import { withDay } from '../accounts/day.ts';
import { NotThere, useOwn, type MissingText } from '../accounts/own.tsx';
import { Done } from '../forms/Done.tsx';
import { filled } from '../forms/filled.ts';
import { useBehindHash, useWorks } from '../forms/hooks.ts';
import type { Locale } from '../i18n/routing.ts';
import { wayTo } from '../item/moment.ts';
import { PagePicture, type PagePictureTexts } from './PagePicture.tsx';
import { PageSoundLater } from './later.tsx';
import { TextForm, type TextFormTexts } from './TextForm.tsx';
import css from './Texts.module.css';
import { TextVersions, type TextVersionsTexts } from './TextVersions.tsx';
import { useUnsent } from './use-unsent.ts';
import { behindFor, pageIn, type WhichPage } from './which-page.ts';
import { nameOf, type PageWords, type SoundWords } from './words.ts';

export interface TextCorrectionTexts extends Readonly<
  Record<'choose' | 'toChoose' | 'leave' | 'decide' | 'atOnce' | 'later', string>
> {
  /** About a page of a book, and about a part of a recording. */
  readonly page: PageWords;
  readonly sound: SoundWords;
  readonly picture: PagePictureTexts;
  readonly player: PlayerWords;
  readonly own: Readonly<Record<'waiting' | 'overtaken' | 'accepted' | 'declined', string>>;
  readonly form: TextFormTexts;
  readonly done: Readonly<Record<TextAnswer['state'], string>>;
  readonly versions: TextVersionsTexts;
}

interface About {
  /** Of the API. All of them name the page. */
  readonly paths: Readonly<
    Record<'open' | 'correct' | 'versions' | 'restore' | 'picture' | 'sound', string>
  >;
  /** Other pages: where one signs in, looks for a book, and decides; the page of an item; that of our team. */
  readonly pages: Readonly<Record<'home' | 'places' | 'decide' | 'item' | 'team', string>>;
  readonly texts: TextCorrectionTexts;
  readonly missing: Readonly<Record<MissingText, string>>;
  readonly language: Locale;
}

/** A correction of what a program has read on a page, or of what is said in a recording. The address says behind its "#" on which. */
export function TextCorrection(about: About) {
  const behind = useBehindHash();
  const works = useWorks();
  if (!works) return null;
  const page = pageIn(behind);
  if (!page) {
    const { pages, texts } = about;
    return (
      <Notice action={<RibbonLink href={pages.places}>{texts.toChoose}</RibbonLink>}>
        {texts.choose}
      </Notice>
    );
  }
  return <OfPage key={behind} which={page} {...about} />;
}

function OfPage({
  which,
  paths,
  pages,
  texts,
  missing,
  language,
}: About & { readonly which: WhichPage }) {
  const ofPage = (path: string) => filled(path, { ...which });
  const { own: page, setOwn, refresh } = useOwn<OpenedText>(ofPage(paths.open));
  /** What was done here last, and how often something was. */
  const [did, setDid] = useState<{ readonly words: string; readonly time: number }>();
  const unsent = useUnsent(texts.leave);
  if (typeof page === 'string') {
    return (
      <NotThere reason={page} home={pages.home} onAgain={refresh} texts={missing}>
        {null}
      </NotThere>
    );
  }
  const { item, number, size, sound, version, isChecked, takesEffect, canDecide, own } = page;
  const words = sound ? texts.sound : texts.page;
  const name = nameOf({ page: texts.page.name, sound: texts.sound.name }, item.title, page);
  const place = sound ? wayTo({ part: sound.part - 1, second: sound.from }) : `#p${String(number)}`;
  const onStale = () => {
    setOwn('notYou');
  };
  const onDone = (said: string) => {
    unsent.forget();
    setDid({ words: said, time: (did?.time ?? 0) + 1 });
    refresh();
  };
  const toPage = (other: number, said: string) =>
    other >= 1 &&
    other <= item.pages && (
      <a href={behindFor({ ...which, number: other })} onClick={unsent.ask}>
        {said}
      </a>
    );
  return (
    <>
      <p>
        <a href={`${pages.item}/${item.id}${place}`}>{name}</a>
      </p>
      {canDecide && (
        <p>
          <a href={pages.decide}>{texts.decide}</a>
        </p>
      )}
      {did && <Done key={did.time}>{did.words}</Done>}
      {own && !did && <Alert>{aboutOwn(own, texts.own, language)}</Alert>}
      <p>{words.rules}</p>
      {isChecked && <p>{words.checked}</p>}
      <p>{takesEffect ? texts.atOnce : texts.later}</p>
      <div className={css['beside']}>
        {size && (
          <PagePicture
            page={which}
            path={paths.picture}
            size={size}
            name={name}
            texts={texts.picture}
          />
        )}
        {sound && (
          <PageSoundLater
            item={item.id}
            sound={sound}
            path={paths.sound}
            name={name}
            words={texts.player}
          />
        )}
        <TextForm
          // What stands in it is another text afterwards.
          key={`${String(version)} ${own?.sentAt ?? ''} ${own?.state ?? ''}`}
          path={ofPage(paths.correct)}
          page={page}
          texts={texts.form}
          words={words}
          stray={texts.sound.stray}
          onWrite={unsent.remember}
          onDone={(state) => {
            onDone(texts.done[state]);
          }}
          onStale={onStale}
        />
      </div>
      <p className={css['ways']}>
        {toPage(number - 1, words.back)}
        {toPage(number + 1, words.on)}
      </p>
      {canDecide && (
        <TextVersions
          key={`versions-${String(version)}`}
          version={version}
          path={ofPage(paths.versions)}
          restore={ofPage(paths.restore)}
          team={pages.team}
          texts={texts.versions}
          words={words}
          again={missing.again}
          language={language}
          onRestored={(back) => {
            onDone(filled(texts.versions.restore.done, { number: back }));
          }}
          onStale={onStale}
        />
      )}
    </>
  );
}

/** What became of the last correction by whoever has the page open. */
function aboutOwn(
  { state, sentAt, reason, text }: NonNullable<OpenedText['own']>,
  texts: TextCorrectionTexts['own'],
  language: Locale,
): string {
  const words = texts[state === 'waiting' && text === null ? 'overtaken' : state];
  return filled(withDay(words, sentAt, language), { reason: reason ?? '' });
}
