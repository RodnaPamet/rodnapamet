import { soundOf, type NameLanguage } from '@rodnapamet/domain';

/** A name in any language, word by word as it sounds. */
export type Sounds = readonly string[];

export function soundsIn(name: string, language: NameLanguage): Sounds {
  return name.split(/[ -]/u).map((word) => soundOf(word, language));
}

/**
 * How much two names differ, from 0 for the same to 1 for nothing in common. Names of as many words
 * differ as much as the words that differ most: Горна and Долна Митрополия are two villages.
 */
export function differenceOf(one: Sounds, other: Sounds): number {
  const words =
    one.length === other.length ? one.map((word, at) => share(word, other[at] ?? '')) : [];
  return Math.max(share(one.join(''), other.join('')), ...words);
}

function share(one: string, other: string): number {
  return editsBetween(one, other) / Math.max(one.length, other.length, 1);
}

/** Letters to put in, to leave out or to change, until one word is the other. */
function editsBetween(one: string, other: string): number {
  let before = Array.from({ length: other.length + 1 }, (_, at) => at);
  for (const [row, letter] of [...one].entries()) {
    const now = [row + 1];
    for (const [at, wanted] of [...other].entries()) {
      now.push(
        Math.min(
          (before[at + 1] ?? 0) + 1,
          (now[at] ?? 0) + 1,
          (before[at] ?? 0) + (letter === wanted ? 0 : 1),
        ),
      );
    }
    before = now;
  }
  return before.at(-1) ?? 0;
}

/**
 * What is left of a sound when foreigners write it down: Germans have "Losenez" for Лозенец and
 * the French "Choumla". Names that are one in this way differ only by who wrote them.
 */
export function roughly(sounds: Sounds): string {
  return sounds
    .join('')
    .replace(/dzh|zh|ch|sh/gu, 's')
    .replace(/ts|z/gu, 's')
    .replace(/[aou]/gu, 'a')
    .replace(/[ei]/gu, 'i')
    .replace(/f/gu, 'v')
    .replace(/(.)\1+/gu, '$1')
    .replace(/[ai]$/u, '');
}
