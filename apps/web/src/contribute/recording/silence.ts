import { clockOf, MOST_MUTED } from '@rodnapamet/domain';
import { useState } from 'react';
import { filled } from '../../forms/filled.ts';
import { type Heard, type InFile, type Muted, type Part, placeIn } from './interview.ts';

type Words = 'full' | 'begins' | 'from' | 'goOn' | 'add' | 'list' | 'none' | 'listen' | 'remove';

export type SilenceTexts = Readonly<Record<Words, string>>;

/** What the button says that makes the silence. */
export const addSilence = (texts: SilenceTexts, parts: readonly Part[], { file, moment }: InFile) =>
  filled(texts.add, {
    from: placeIn(parts, { file, second: moment.from }),
    to: clockOf(moment.to),
  });

/** A silence that somebody makes: first they say where it begins, then they let the recording run to where it ends. */
export interface Silence {
  readonly from: Heard | undefined;
  /** Once the recording is where it ends. */
  readonly next: InFile | undefined;
  /** No more of them fit into this recording. */
  readonly isFull: boolean;
  readonly onBegin: () => void;
  readonly onForget: () => void;
}

/** @param now where the player is, or nothing while there is nothing to play */
export function useSilence(now: Heard | undefined, muted: readonly Muted[]): Silence {
  const [from, setFrom] = useState<Heard>();
  const isFull = muted.some(
    ({ file, moments }) => file === now?.file && moments.length >= MOST_MUTED,
  );
  const hasPassed = from && from.file === now?.file && from.second <= now.second && !isFull;
  return {
    ...{ from, isFull },
    // The second in which it ends is silent as well.
    next: hasPassed
      ? { file: from.file, moment: { from: from.second, to: now.second + 1 } }
      : undefined,
    onBegin: () => {
      setFrom(now);
    },
    onForget: () => {
      setFrom(undefined);
    },
  };
}
