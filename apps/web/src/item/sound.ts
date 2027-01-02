import type { PublicRecording } from '@rodnapamet/core/archive';
import { clockOf } from '@rodnapamet/domain';
import type { Chapter, PlayerPart } from '@rodnapamet/ui';
import { filled } from '../forms/filled.ts';

/** What the player needs to know of a recording: its parts below an address of our server, and what is in them. */
export function soundOf(
  { sounds, chapters }: Pick<PublicRecording, 'sounds' | 'chapters'>,
  address: string,
  /** "Част {number}", and the questions of our interview in their order. */
  { part: words, questions }: { readonly part: string; readonly questions: readonly string[] },
) {
  const nameOf = (number: number) => filled(words, { number });
  const [first, ...others] = sounds.map(({ seconds, wave }, place): PlayerPart => ({
    ...{ name: nameOf(place + 1), seconds, wave },
    src: `${address}/parts/${String(place + 1)}/sound`,
  }));
  if (!first) return undefined;
  const parts: readonly [PlayerPart, ...PlayerPart[]] = [first, ...others];
  return {
    parts,
    chapters: chapters.map(({ part, second, question, title }): Chapter => ({
      ...{ part: part - 1, second },
      name: title ?? questions[(question ?? 0) - 1] ?? '',
      at: others.length > 0 ? `${nameOf(part)}, ${clockOf(second)}` : clockOf(second),
    })),
  };
}
