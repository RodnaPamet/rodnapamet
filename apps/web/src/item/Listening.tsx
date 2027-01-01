'use client';

import {
  type Chapter,
  Chapters,
  Player,
  type PlayerControl,
  type PlayerPart,
  type PlayerWords,
} from '@rodnapamet/ui';
import { useRef, useState } from 'react';

export type ListeningTexts = PlayerWords &
  Readonly<Record<'chapters' | 'choose' | 'silent' | 'part', string>>;

/** A recording with its chapters. Whoever chooses one hears it from there, and the one that is heard is marked. */
export function Listening({
  title,
  parts,
  chapters,
  isMuted,
  words,
}: {
  readonly title: string;
  readonly parts: readonly [PlayerPart, ...PlayerPart[]];
  /** In the order in which they are heard. */
  readonly chapters: readonly Chapter[];
  readonly isMuted: boolean;
  readonly words: ListeningTexts;
}) {
  const player = useRef<PlayerControl>(null);
  const [now, setNow] = useState<number>();
  return (
    <>
      <Player
        label={title}
        parts={parts}
        marks={chapters}
        words={words}
        control={player}
        onMove={({ part, second }) => {
          // A browser goes to a place a little before the one that it was asked for.
          const place = chapters.findLastIndex(
            (one) => one.part < part || (one.part === part && one.second <= second + 0.5),
          );
          setNow(place === -1 ? undefined : place);
        }}
      />
      {isMuted && <p>{words.silent}</p>}
      {chapters.length > 0 && (
        <>
          <p>{words.choose}</p>
          <Chapters
            label={words.chapters}
            chapters={chapters}
            now={now}
            onChoose={(chapter) => {
              player.current?.playFrom(chapter);
            }}
          />
        </>
      )}
    </>
  );
}
