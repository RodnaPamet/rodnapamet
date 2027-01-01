'use client';

import type { OpenedText } from '@rodnapamet/contracts';
import { Player, type PlayerWords } from '@rodnapamet/ui';
import { filled } from '../forms/filled.ts';

/** Where one hears what stands on a page. Whoever wants to hear more may go on. */
export function PageSound({
  item,
  sound: { part, seconds, from },
  path,
  name,
  words,
}: {
  readonly item: string;
  readonly sound: NonNullable<OpenedText['sound']>;
  /** Of the API, for a part of a recording. */
  readonly path: string;
  readonly name: string;
  readonly words: PlayerWords;
}) {
  const src = filled(path, { id: item, number: part });
  return (
    <Player label={name} parts={[{ name, src, seconds, wave: [] }]} from={from} words={words} />
  );
}
