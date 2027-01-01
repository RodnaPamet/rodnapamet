'use client';

import { clockOf } from '@rodnapamet/domain';
import { type Ref, useId, useImperativeHandle, useRef, useState } from 'react';
import css from './Player.module.css';

/** One file of a recording. */
export interface PlayerPart {
  /** What it is called among the others, such as "Част 2". */
  readonly name: string;
  /** Our own address. It leads to the storage with a link that is good for some minutes only. */
  readonly src: string;
  readonly seconds: number;
  /** How loud it is from its beginning to its end, from 0 to 255. */
  readonly wave: readonly number[];
}

/** A place in a recording. */
export interface Moment {
  /** Which of its parts, from 0. */
  readonly part: number;
  readonly second: number;
}

export interface PlayerWords {
  readonly play: string;
  readonly pause: string;
  /** As "15 секунди назад". */
  readonly back: string;
  readonly on: string;
  /** Names the line to pull. */
  readonly place: string;
  /** Between where one is and how long it is: "2:05 от 10:00". */
  readonly of: string;
  readonly failed: string;
}

export interface PlayerControl {
  /** Goes there and plays. */
  readonly playFrom: (moment: Moment) => void;
  /** For whoever can not see it, when something led there. */
  readonly focus: () => void;
}

const STEP = 15;

/**
 * The upper half of the sound, above the line in the middle. It is written in steps from one point to the next, which
 * makes a page with a long recording much smaller.
 */
function outlineOf(wave: readonly number[]): string {
  const heights = wave.map((height) => 1 + Math.round((height / 255) * 47));
  const steps = heights.map((height, place) => {
    const last = heights[place - 1];
    return last === undefined ? `v${String(-height)}l0 0` : `1 ${String(last - height)}`;
  });
  return `M0 0${steps.join(' ')}V0z`;
}

/**
 * Plays a recording in one or several parts, with a picture of how loud it is. "marks": where its chapters begin.
 */
export function Player({
  label,
  parts,
  marks = [],
  from = 0,
  words,
  control,
  onMove,
}: {
  readonly label: string;
  readonly parts: readonly [PlayerPart, ...PlayerPart[]];
  readonly marks?: readonly Moment[];
  /** The second at which it begins, in the first part. */
  readonly from?: number;
  readonly words: PlayerWords;
  readonly control?: Ref<PlayerControl>;
  /** It is at another second now. */
  readonly onMove?: (moment: Moment) => void;
}) {
  const whole = useRef<HTMLDivElement>(null);
  const sound = useRef<HTMLAudioElement>(null);
  const [at, setAt] = useState<Moment>({ part: 0, second: from });
  const [isPlaying, setPlaying] = useState(false);
  const [hasFailed, setFailed] = useState(false);
  /** Where it shall go on once the browser knows the file. */
  const wanted = useRef<number | undefined>(from === 0 ? undefined : from);
  /** Where a link had to be asked for again. */
  const asked = useRef<number>(undefined);
  const colours = useId();
  const part = parts[at.part] ?? parts[0];

  function move(moment: Moment) {
    setAt(moment);
    onMove?.(moment);
  }

  function play(audio: HTMLAudioElement) {
    setFailed(false);
    if (audio.error) {
      wanted.current = at.second;
      audio.load();
    }
    // What goes wrong is heard as "error" too. It is no mistake if somebody has chosen another place meanwhile.
    audio.play().catch(() => undefined);
  }

  function goTo({ part: next, second }: Moment, { plays }: { readonly plays: boolean }) {
    const audio = sound.current;
    const file = parts[next];
    if (!audio || !file) return;
    // An iPhone lets only the one go on by itself that somebody has started, so all parts share it.
    if (next !== at.part) audio.src = file.src;
    if (next === at.part && audio.readyState > 0) audio.currentTime = second;
    else wanted.current = second;
    move({ part: next, second });
    if (plays) play(audio);
  }

  useImperativeHandle(control, () => ({
    playFrom: (moment) => {
      goTo(moment, { plays: true });
    },
    focus: () => {
      whole.current?.focus();
    },
  }));

  /** A link to the storage is good for some minutes only. Whoever goes on after a rest needs a new one. */
  function askAgain(audio: HTMLAudioElement) {
    if (asked.current === at.second) {
      setPlaying(false);
      setFailed(true);
      return;
    }
    asked.current = at.second;
    wanted.current = at.second;
    const wasPlaying = !audio.paused;
    audio.load();
    if (wasPlaying) play(audio);
  }

  const jump = (seconds: number) => {
    const second = Math.min(Math.max(0, at.second + seconds), part.seconds);
    goTo({ part: at.part, second }, { plays: false });
  };
  const outline = outlineOf(part.wave);
  const played = part.seconds === 0 ? 0 : Math.min(1, at.second / part.seconds);
  return (
    <div ref={whole} role="group" aria-label={label} tabIndex={-1} className={css['player']}>
      {parts.length > 1 && (
        <div className={css['parts']}>
          {parts.map(({ name, src }, place) => (
            <button
              key={src}
              type="button"
              aria-pressed={place === at.part}
              onClick={() => {
                goTo({ part: place, second: 0 }, { plays: isPlaying });
              }}
            >
              {name}
            </button>
          ))}
        </div>
      )}
      <div className={css['line']}>
        <svg
          viewBox={`0 -50 ${String(Math.max(1, part.wave.length - 1))} 100`}
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <linearGradient id={colours}>
            <stop offset={played} className={css['played']} />
            <stop offset={played} className={css['ahead']} />
          </linearGradient>
          <path d={outline} fill={`url(#${colours})`} />
          <path d={outline} fill={`url(#${colours})`} transform="scale(1 -1)" />
        </svg>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {marks
            .filter((mark) => mark.part === at.part)
            .map(({ second }) => (
              <path
                key={second}
                className={css['mark']}
                d={`M${String((second / (part.seconds || 1)) * 100)} 0v100`}
              />
            ))}
        </svg>
        <input
          type="range"
          aria-label={words.place}
          aria-valuetext={`${clockOf(at.second)} ${words.of} ${clockOf(part.seconds)}`}
          min={0}
          max={part.seconds}
          value={Math.floor(at.second)}
          onChange={({ currentTarget }) => {
            goTo({ part: at.part, second: currentTarget.valueAsNumber }, { plays: false });
          }}
        />
      </div>
      <div className={css['tools']}>
        <button
          type="button"
          className={css['play']}
          onClick={() => {
            const audio = sound.current;
            if (isPlaying) audio?.pause();
            else if (audio) play(audio);
          }}
        >
          <svg viewBox="0 0 10 10" aria-hidden="true">
            <path d={isPlaying ? 'M1 0h3v10H1zM6 0h3v10H6z' : 'M1 0l9 5-9 5z'} />
          </svg>
          {isPlaying ? words.pause : words.play}
        </button>
        <span className={css['time']}>
          {clockOf(at.second)} {words.of} {clockOf(part.seconds)}
        </span>
        <div className={css['parts']}>
          <button
            type="button"
            onClick={() => {
              jump(-STEP);
            }}
          >
            <span aria-hidden="true">‹ </span>
            {words.back}
          </button>
          <button
            type="button"
            onClick={() => {
              jump(STEP);
            }}
          >
            {words.on}
            <span aria-hidden="true"> ›</span>
          </button>
        </div>
      </div>
      {hasFailed && (
        <p role="alert" className={css['failed']}>
          {words.failed}
        </p>
      )}
      <audio
        ref={sound}
        // The first one stands here for good: see goTo().
        src={parts[0].src}
        preload="none"
        onPlay={() => {
          setPlaying(true);
        }}
        onPause={() => {
          setPlaying(false);
        }}
        onLoadedMetadata={({ currentTarget }) => {
          if (wanted.current !== undefined) currentTarget.currentTime = wanted.current;
          wanted.current = undefined;
        }}
        onTimeUpdate={({ currentTarget }) => {
          if (wanted.current === undefined) {
            move({ part: at.part, second: currentTarget.currentTime });
          }
        }}
        onEnded={() => {
          if (at.part + 1 < parts.length) goTo({ part: at.part + 1, second: 0 }, { plays: true });
        }}
        onError={({ currentTarget }) => {
          askAgain(currentTarget);
        }}
      />
    </div>
  );
}
