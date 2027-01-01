'use client';

import {
  type Chapter,
  Chapters,
  type Moment,
  Player,
  type PlayerControl,
  type PlayerPart,
  type PlayerWords,
} from '@rodnapamet/ui';
import { useEffect, useRef, useState } from 'react';
import { useBehindHash } from '../forms/hooks.ts';
import { isHeardBy, momentBehind } from './moment.ts';
import { ReadAlong, type ReadAlongTexts, type Reads } from './ReadAlong.tsx';

export type ListeningTexts = PlayerWords &
  Readonly<Record<'chapters' | 'choose' | 'silent' | 'part', string>>;

/** What somebody can read while they listen. */
export interface ToRead {
  /** Of the recording on our server. */
  readonly address: string;
  /** The page on which the text is corrected. Behind it stands the number of a page. */
  readonly toCorrect: string;
  /** In which language they speak. */
  readonly language: string | undefined;
  readonly words: ReadAlongTexts;
}

const START: Moment = { part: 0, second: 0 };

/**
 * A recording with its chapters, and with what is said in it. Whoever chooses a chapter or a line hears it from there,
 * and the ones that are heard are marked. An address that ends in "#2-125" leads to the second part at 2:05.
 */
export function Listening({
  title,
  parts,
  chapters,
  isMuted,
  text,
  words,
}: {
  readonly title: string;
  readonly parts: readonly [PlayerPart, ...PlayerPart[]];
  /** In the order in which they are heard. */
  readonly chapters: readonly Chapter[];
  readonly isMuted: boolean;
  /** Nothing if nobody has written down what is said. */
  readonly text?: ToRead | undefined;
  readonly words: ListeningTexts;
}) {
  const player = useRef<PlayerControl>(null);
  const [heard, setHeard] = useState<Moment>();
  const [reads, setReads] = useState<Reads>('nothing');
  const wanted = useBehindHash();
  const [led, setLed] = useState('');
  if (wanted !== led) {
    setLed(wanted);
    const moment = momentBehind(wanted);
    if (moment && parts[moment.part]) {
      // Whoever comes for certain words would like to see them, at once and not first those at the beginning.
      setHeard(moment);
      setReads('along');
    }
  }

  useEffect(() => {
    const moment = momentBehind(wanted);
    if (!moment || !parts[moment.part]) return;
    player.current?.focus();
    player.current?.playFrom(moment);
    // If it stayed in the address, nobody could choose the same place again.
    history.replaceState(null, '', location.pathname + location.search);
  }, [wanted, parts]);

  const now = heard ? chapters.findLastIndex((chapter) => isHeardBy(chapter, heard)) : -1;
  return (
    <>
      <Player
        label={title}
        parts={parts}
        marks={chapters}
        words={words}
        control={player}
        onMove={setHeard}
      />
      {isMuted && <p>{words.silent}</p>}
      {text && (
        <ReadAlong
          {...text}
          {...{ parts, reads, heard: heard ?? START }}
          onRead={setReads}
          onChoose={(moment) => {
            player.current?.playFrom(moment);
          }}
        />
      )}
      {chapters.length > 0 && (
        <>
          <p>{words.choose}</p>
          <Chapters
            label={words.chapters}
            chapters={chapters}
            now={now === -1 ? undefined : now}
            onChoose={(chapter) => {
              player.current?.playFrom(chapter);
            }}
          />
        </>
      )}
    </>
  );
}
