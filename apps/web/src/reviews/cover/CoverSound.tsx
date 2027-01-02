'use client';

import type { OpenedReview } from '@rodnapamet/contracts';
import { type Moment, Player, type PlayerControl, TextButton } from '@rodnapamet/ui';
import { useRef, useState } from 'react';
import {
  type Heard,
  type Muted,
  placeIn,
  withMoment,
} from '../../contribute/recording/interview.ts';
import { addSilence, useSilence } from '../../contribute/recording/silence.ts';
import { Begins, Silences } from '../../contribute/recording/Silences.tsx';
import { filled } from '../../forms/filled.ts';
import { soundsOf } from '../sounds.ts';
import { type About, CoverForm } from './CoverForm.tsx';
import { COVER } from './words.ts';

/** Plays all of it, also what is silent for the others already. */
export function CoverSound({
  review,
  ...about
}: About & { readonly review: Pick<OpenedReview, 'files'> }) {
  const words = COVER[about.language].heard;
  const player = useRef<PlayerControl>(null);
  const [{ part, second }, setMoment] = useState<Moment>({ part: 0, second: 0 });
  const [muted, setMuted] = useState<readonly Muted[]>([]);

  const parts = soundsOf({ ...about, review }, 'whole');
  const [first, ...others] = parts;
  const at = parts[part];
  const now = at && { file: at.file, second: Math.floor(second) };
  const silence = useSilence(now, muted);
  const { from, next } = silence;
  if (!first) return null;

  const listen = (place: Heard) => {
    const where = parts.findIndex(({ file }) => file === place.file);
    player.current?.playFrom({ part: where, second: place.second });
  };
  return (
    <>
      <p>{words.about}</p>
      <Player
        label={words.title}
        parts={[first, ...others]}
        words={about.texts.player}
        control={player}
        onMove={setMoment}
      />
      <CoverForm
        {...about}
        part="muted"
        unfinished={from && filled(words.open, { place: placeIn(parts, from) })}
        wish={{ hidden: [], muted }}
      >
        <Begins {...{ silence, now, parts, texts: words }} />
        {from && (
          <>
            {next && (
              <TextButton
                onClick={() => {
                  setMuted(withMoment(muted, next));
                  silence.onForget();
                }}
              >
                {addSilence(words, parts, next)}
              </TextButton>
            )}
            <TextButton onClick={silence.onForget}>{words.forget}</TextButton>
          </>
        )}
        <Silences {...{ muted, parts, texts: words, onListen: listen, onMuted: setMuted }} />
      </CoverForm>
    </>
  );
}
