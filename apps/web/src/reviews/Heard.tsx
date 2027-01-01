'use client';

import type { OpenedReview } from '@rodnapamet/contracts';
import { clockOf, pagesOfSounds, SECONDS_ON_PAGE, type PageOfSounds } from '@rodnapamet/domain';
import {
  Chapters,
  Player,
  TextButton,
  type Moment,
  type PlayerControl,
  type PlayerPart,
} from '@rodnapamet/ui';
import { useRef, useState } from 'react';
import { filled } from '../forms/filled.ts';
import type { Locale } from '../i18n/locales.ts';
import { isHeardBy } from '../item/moment.ts';
import { Numbers } from './Numbers.tsx';
import { sayMoment } from './say.ts';
import { Speakers } from './Speakers.tsx';
import type { ReviewPaths, ReviewTexts } from './texts.ts';
import { Written } from './Written.tsx';

interface About {
  readonly id: string;
  readonly review: OpenedReview;
  readonly paths: ReviewPaths;
  readonly language: Locale;
  readonly texts: ReviewTexts;
}

/** All that can be heard in a recording, also what is silent for others, and how each speaker agrees. */
export function Heard({ id, review, paths, language, texts }: About) {
  const player = useRef<PlayerControl>(null);
  const [now, setNow] = useState<Moment>();
  const { heard: words, player: playerWords } = texts;

  const sounds = review.files;
  const nameOf = (part: number) => filled(words.part, { number: String(part + 1) });
  const partsOf = (name: 'whole' | 'sound'): readonly PlayerPart[] =>
    sounds.map(({ id: file, seconds = 0, wave = [] }, part) => ({
      name: nameOf(part),
      src: filled(paths.view, { id, file, name }),
      seconds,
      wave,
    }));
  const [first, ...others] = partsOf('whole');
  const [firstForAll, ...othersForAll] = partsOf('sound');
  if (!first || !firstForAll) return null;

  const isOnly = sounds.length === 1;
  const momentOf = ({ part, second }: Moment) =>
    sayMoment(isOnly ? undefined : nameOf(part), second);
  const partOf = (file: string) => sounds.findIndex((sound) => sound.id === file);
  const play = (moment: Moment) => {
    player.current?.playFrom(moment);
  };
  const questions = Object.values(texts.questions);
  const chapters = (review.interview?.chapters ?? []).map(({ file, second, question, title }) => {
    const moment = { part: partOf(file), second };
    return { ...moment, name: title ?? questions[(question ?? 0) - 1] ?? '', at: momentOf(moment) };
  });
  const last = now ? chapters.findLastIndex((chapter) => isHeardBy(chapter, now)) : -1;
  const muted = sounds.flatMap((sound, part) => sound.muted.map((moment) => ({ part, ...moment })));
  return (
    <>
      <h2>{words.title}</h2>
      <p>{words.about}</p>
      <Player
        label={words.title}
        parts={[first, ...others]}
        marks={chapters}
        words={playerWords}
        control={player}
        onMove={setNow}
      />
      {chapters.length > 0 && (
        <Chapters
          label={words.chapters}
          chapters={chapters}
          now={last < 0 ? undefined : last}
          onChoose={play}
        />
      )}
      {review.interview && (
        <Speakers
          interview={review.interview}
          language={language}
          texts={texts}
          onPlay={({ file, from }) => {
            play({ part: partOf(file), second: from });
          }}
        />
      )}
      {muted.length > 0 && (
        <>
          <h3>{words.muted}</h3>
          {muted.map(({ part, from, to }) => (
            <p key={`${String(part)}-${String(from)}`}>
              <TextButton
                onClick={() => {
                  play({ part, second: from });
                }}
              >
                {filled(words.play, { from: momentOf({ part, second: from }), to: clockOf(to) })}
              </TextButton>
            </p>
          ))}
          <h3>{words.asOthers}</h3>
          <Player
            label={words.asOthers}
            parts={[firstForAll, ...othersForAll]}
            words={playerWords}
          />
        </>
      )}
      <Said
        id={id}
        sounds={sounds}
        numbers={review.numbers}
        nameOf={nameOf}
        {...{ paths, texts }}
      />
    </>
  );
}

/** What is said in it, ten minutes at a time. */
function Said({
  id,
  sounds,
  numbers,
  nameOf,
  paths,
  texts,
}: Pick<About, 'id' | 'paths' | 'texts'> &
  Pick<OpenedReview, 'numbers'> & {
    readonly sounds: OpenedReview['files'];
    readonly nameOf: (part: number) => string;
  }) {
  const [at, setAt] = useState(0);
  const { heard: words } = texts;
  const pages = pagesOfSounds(sounds.map(({ seconds = 0 }) => seconds));
  const pageOf = ({ from }: PageOfSounds) => from / SECONDS_ON_PAGE + 1;
  const nameOfPage = ({ part, from, to }: PageOfSounds) =>
    filled(words.minutes, {
      name: nameOf(part),
      from: clockOf(from),
      to: clockOf(Math.min(to, sounds[part]?.seconds ?? 0)),
    });
  const page = pages[at];
  if (!page) return null;
  return (
    <>
      <h3>{words.said}</h3>
      <Numbers
        places={pages.flatMap((one, place) =>
          numbers.some(
            (number) => number.file === sounds[one.part]?.id && number.page === pageOf(one),
          )
            ? [
                {
                  name: nameOfPage(one),
                  onShow: () => {
                    setAt(place);
                  },
                },
              ]
            : [],
        )}
        texts={texts}
      />
      <p aria-live="polite">
        <b>{nameOfPage(page)}</b>
      </p>
      <Written
        path={filled(paths.page, {
          id,
          file: sounds[page.part]?.id ?? '',
          page: String(pageOf(page)),
        })}
        linesOf={(text) => text.split(/\n+/u)}
        texts={texts}
      />
      {at > 0 && (
        <p>
          <TextButton
            onClick={() => {
              setAt(at - 1);
            }}
          >
            {words.back}
          </TextButton>
        </p>
      )}
      {at < pages.length - 1 && (
        <p>
          <TextButton
            onClick={() => {
              setAt(at + 1);
            }}
          >
            {words.on}
          </TextButton>
        </p>
      )}
    </>
  );
}
